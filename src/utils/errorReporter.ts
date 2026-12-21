/**
 * Sends problems that happen in the browser/phone to the backend Error log.
 * Works without login (patients) and survives being offline: reports are
 * queued on the device and sent when the connection comes back.
 */
import { getUser } from "./token";

const ENDPOINT = `${import.meta.env.VITE_CLINIC_BACKEND_URL}/api/logs/client`;
const QUEUE_KEY = "clinic-crm:error-queue";
const MAX_QUEUE = 20;

export type ClientReport = {
  kind?: "request_failed" | "network" | "app_crash";
  level?: "error" | "warning";
  message: string;
  action?: string;
  method?: string;
  endpoint?: string;
  statusCode?: number;
  responseMessage?: string;
  errorCode?: string;
  requestId?: string;
  durationMs?: number;
  stack?: string;
  context?: Record<string, unknown>;
};

/** Random id sent as X-Request-Id so phone + server entries can be matched. */
export const newRequestId = (): string => {
  try {
    return crypto.randomUUID();
  } catch {
    return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
};

const networkInfo = () => {
  const c: any = (navigator as any).connection;
  return {
    online: navigator.onLine,
    type: c?.type,
    effectiveType: c?.effectiveType,
    rttMs: typeof c?.rtt === "number" ? c.rtt : undefined,
    downlinkMbps: typeof c?.downlink === "number" ? c.downlink : undefined,
    saveData: typeof c?.saveData === "boolean" ? c.saveData : undefined,
  };
};

const basePayload = () => {
  const u = getUser();
  return {
    page: window.location.pathname + window.location.search,
    screen: `${window.screen?.width}x${window.screen?.height}`,
    language: navigator.language,
    network: networkInfo(),
    user: u ? { id: u.id ?? u._id, role: u.role } : undefined,
    occurredAt: new Date().toISOString(),
  };
};

/* ---------------- queue (offline) ---------------- */

const readQueue = (): any[] => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
};
const writeQueue = (q: any[]) => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-MAX_QUEUE)));
  } catch {
    /* storage full / private mode */
  }
};

const post = async (body: any): Promise<boolean> => {
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
      credentials: "omit",
    });
    return res.ok || res.status === 429; // 429: rate-limited, don't retry
  } catch {
    return false;
  }
};

let flushing = false;
export const flushQueue = async () => {
  if (flushing || !navigator.onLine) return;
  const q = readQueue();
  if (!q.length) return;
  flushing = true;
  writeQueue([]);
  const failed: any[] = [];
  for (const item of q) if (!(await post({ ...item, queuedOffline: true }))) failed.push(item);
  if (failed.length) writeQueue([...failed, ...readQueue()]);
  flushing = false;
};

/* ---------------- public API ---------------- */

const recent = new Map<string, number>();

export const reportError = (r: ClientReport) => {
  const key = `${r.message}|${r.endpoint}|${location.pathname}`;
  const now = Date.now();
  if ((recent.get(key) ?? 0) > now - 10_000) return; // same problem twice in 10s
  recent.set(key, now);

  const body = { ...basePayload(), ...r };
  // Send now; if it can't be sent (offline / server unreachable) keep it for later
  void post(body).then((ok) => {
    if (!ok) writeQueue([...readQueue(), body]);
  });
};

/* ---------------- axios integration ---------------- */

/** Public (patient) endpoints whose 4xx answers are worth reporting. */
const PATIENT_URL = /^\/(registration\/[^/]+$|registration\/token\/|qr\/validate\/|files\/qr\/)/;

export const reportAxiosError = (error: any) => {
  const cfg = error?.config;
  if (!cfg || error?.code === "ERR_CANCELED") return;
  const url: string = (cfg.url || "").split("?")[0];
  if (url.includes("/logs/client")) return;

  const status: number | undefined = error.response?.status;
  const method = (cfg.method || "get").toUpperCase();
  const startedAt = cfg.metadata?.startedAt as number | undefined;
  const data = error.response?.data;
  const responseMessage = typeof data === "object" && data ? data.msg ?? data.message : undefined;

  let level: "error" | "warning" = "error";
  if (status) {
    if (status === 401 || status === 403) return; // handled by sign-in / refresh
    if (/^\/auth\//.test(url)) return; // wrong password etc. is not a system problem
    if (status < 500) {
      if (!PATIENT_URL.test(url)) return; // staff form mistakes (e.g. duplicate username)
      if (method === "GET" && url.startsWith("/registration/token/") && status === 404) return; // normal
      level = "warning";
    }
  }

  reportError({
    kind: status ? "request_failed" : "network",
    level,
    action: cfg.action,
    message: status
      ? `${method} ${url} failed with ${status}${responseMessage ? `: ${responseMessage}` : ""}`
      : `${method} ${url}: no response (${error.code || error.message || "network error"})`,
    method,
    endpoint: url,
    statusCode: status,
    responseMessage,
    errorCode: error.code,
    requestId: cfg.headers?.["X-Request-Id"] ?? cfg.headers?.["x-request-id"],
    durationMs: startedAt ? Date.now() - startedAt : undefined,
  });
};

/* ---------------- global crash handlers ---------------- */

let installed = false;
export const installErrorReporting = () => {
  if (installed) return;
  installed = true;

  window.addEventListener("error", (e) => {
    const file = (e as ErrorEvent).filename || "";
    if (/extension:\/\//.test(file)) return; // browser extensions
    const msg = (e as ErrorEvent).message || "Script error";
    if (/ResizeObserver loop/.test(msg)) return; // harmless browser noise
    reportError({
      kind: "app_crash",
      message: msg.slice(0, 300),
      stack: (e as ErrorEvent).error?.stack,
      context: { file: file.split("/").pop(), line: (e as ErrorEvent).lineno },
    });
  });

  window.addEventListener("unhandledrejection", (e) => {
    const reason: any = (e as PromiseRejectionEvent).reason;
    if (reason?.isAxiosError) return; // already reported by the axios interceptor
    reportError({
      kind: "app_crash",
      message: `Unhandled: ${reason?.message ?? String(reason)}`.slice(0, 300),
      stack: reason?.stack,
    });
  });

  window.addEventListener("online", () => void flushQueue());
  setTimeout(() => void flushQueue(), 3000);
};
