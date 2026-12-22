import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Input, Popconfirm, Segmented, Switch, Table, Tag, Tooltip, message } from "antd";
import type { TablePaginationConfig } from "antd";
import {
  BugOutlined,
  ReloadOutlined,
  SearchOutlined,
  DeleteOutlined,
  MobileOutlined,
  DesktopOutlined,
  CloudServerOutlined,
  TabletOutlined,
  WifiOutlined,
  WarningOutlined,
  CopyOutlined,
  CheckCircleFilled,
  ApiOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { errorLogService, ErrorLogEntry } from "../services/api";
import { PageHeader, StatCard, EmptyState } from "../components/ui";

dayjs.extend(relativeTime);

/** Plain-language meaning of each diagnosis, and what to do about it. */
const DIAG: Record<string, { label: string; color: string; means: string; todo: string }> = {
  SAVED_BUT_PHONE_LOST_CONNECTION: {
    label: "Saved, but phone lost connection",
    color: "gold",
    means: "The server received and saved it, but its answer never reached the phone — the phone's internet dropped at that moment.",
    todo: "The data IS saved. If this happens often, the phone signal / clinic Wi-Fi is weak where patients stand.",
  },
  NEVER_REACHED_SERVER: {
    label: "Never reached the server",
    color: "red",
    means: "The phone could not reach the server at all (no signal, network blocked, or the server was down).",
    todo: "If one phone: its internet. If many phones at the same time: check the server / nginx is running.",
  },
  TIMED_OUT_NEVER_ARRIVED: {
    label: "Timed out on the way",
    color: "red",
    means: "The request waited 30 seconds and the server never received it — very slow or unstable connection.",
    todo: "Weak mobile network. Ask the patient to switch to Wi-Fi or move to better signal.",
  },
  SERVER_TOO_SLOW: {
    label: "Server too slow",
    color: "volcano",
    means: "The server received the request but took longer than the phone was willing to wait.",
    todo: "Check server load and database speed around this time.",
  },
  DEVICE_OFFLINE: {
    label: "Device was offline",
    color: "default",
    means: "The phone had no internet connection when it tried. The report was sent later when it came back online.",
    todo: "Ask the patient to connect to Wi-Fi or mobile data and try again.",
  },
  SERVER_ERROR: {
    label: "Server error (bug)",
    color: "red",
    means: "Something broke in the backend while handling this request.",
    todo: "Expand → “Server output” shows the exact error a developer needs to fix it.",
  },
  QR_ALREADY_USED: {
    label: "QR code already used",
    color: "blue",
    means: "Someone submitted or opened a QR link that was already used by a patient.",
    todo: "Normal when a link is reopened. Patients should scan the current code on the clinic screen.",
  },
  REJECTED_BY_SERVER: {
    label: "Rejected by server",
    color: "orange",
    means: "The server refused the request — usually an invalid link or invalid data.",
    todo: "See “Server answered” for the exact reason.",
  },
  NOT_ALLOWED: {
    label: "Not allowed",
    color: "orange",
    means: "The request was refused because of sign-in or permissions.",
    todo: "Usually an expired sign-in. Ask the user to sign in again.",
  },
  APP_CRASH: {
    label: "Page crashed on device",
    color: "magenta",
    means: "A bug in the web page itself on this phone/browser.",
    todo: "Expand → note the browser and the error/stack; a developer can reproduce it on the same browser.",
  },
  SERVER_DOWN: {
    label: "Server down / unreachable",
    color: "red",
    means: "The web server answered that the backend was not available (502/503/504) — the app server was stopped, restarting or overloaded.",
    todo: "Check the backend process on the server (e.g. pm2 status) and restart it if needed.",
  },
  DEVICE_PROBLEM: {
    label: "Problem on device",
    color: "default",
    means: "Something went wrong in the browser on this device.",
    todo: "Expand for the message and device details.",
  },
  SERVER_BACKGROUND_ERROR: {
    label: "Background server error",
    color: "volcano",
    means: "An error outside a normal request — e.g. live kiosk connection, QR refresh, or startup.",
    todo: "Expand → “Server output” for the exact error.",
  },
};
const diagOf = (d?: string) =>
  DIAG[d ?? ""] ?? { label: d ?? "Problem", color: "default", means: "", todo: "" };

const deviceIcon = (t?: string, source?: string) =>
  source === "server" ? <CloudServerOutlined /> : t === "Phone" ? <MobileOutlined /> : t === "Tablet" ? <TabletOutlined /> : <DesktopOutlined />;

const Row: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) =>
  children === undefined || children === null || children === "" ? null : (
    <div className="grid grid-cols-[130px_1fr] gap-3 py-1.5 text-[13px]">
      <div className="text-slate-500">{k}</div>
      <div className="min-w-0 break-words font-medium text-slate-800">{children}</div>
    </div>
  );

const Box: React.FC<{ title: string; icon: React.ReactNode; children: React.ReactNode }> = ({ title, icon, children }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">
      {icon} {title}
    </div>
    {children}
  </div>
);

const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    message.success("Copied");
  } catch {
    message.error("Could not copy");
  }
};

const ErrorLogs: React.FC = () => {
  const [logs, setLogs] = useState<ErrorLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<{ total: number; client: number; server: number; network: number } | null>(null);
  const [source, setSource] = useState<"all" | "client" | "server">("all");
  const [since, setSince] = useState<number>(24 * 7);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [auto, setAuto] = useState(true);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (opts?: { quiet?: boolean; p?: number; size?: number; s?: string }) => {
      if (!opts?.quiet) setLoading(true);
      try {
        const [list, sum] = await Promise.all([
          errorLogService.list({
            page: opts?.p ?? page,
            limit: opts?.size ?? pageSize,
            source: source === "all" ? undefined : source,
            search: (opts?.s ?? search) || undefined,
            sinceHours: since,
          }),
          errorLogService.summary(),
        ]);
        setLogs(list.logs);
        setTotal(list.pagination.total);
        setSummary(sum.last24h);
      } catch {
        if (!opts?.quiet) message.error("Failed to load the error log");
      } finally {
        setLoading(false);
      }
    },
    [page, pageSize, source, search, since]
  );

  useEffect(() => {
    load({ p: 1 });
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, since]);

  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => load({ quiet: true }), 30000);
    return () => clearInterval(t);
  }, [auto, load]);

  const onSearch = (v: string) => {
    setSearch(v);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      setPage(1);
      load({ p: 1, s: v });
    }, 400);
  };

  const clearAll = async () => {
    try {
      const r = await errorLogService.clear();
      message.success(r.msg);
      load({ p: 1 });
    } catch {
      message.error("Failed to clear");
    }
  };

  const columns = [
    {
      title: "When",
      dataIndex: "createdAt",
      width: 150,
      render: (d: string) => (
        <Tooltip title={dayjs(d).format("D MMM YYYY, h:mm:ss A")}>
          <div className="leading-tight">
            <div className="whitespace-nowrap text-slate-800">{dayjs(d).fromNow()}</div>
            <div className="whitespace-nowrap text-xs text-slate-400">{dayjs(d).format("D MMM, h:mm A")}</div>
          </div>
        </Tooltip>
      ),
    },
    {
      title: "Diagnosis",
      key: "diagnosis",
      width: 230,
      render: (_: any, r: ErrorLogEntry) => {
        const d = diagOf(r.diagnosis);
        return (
          <Tooltip title={d.means}>
            <Tag color={d.color} className="!m-0 !rounded-full !px-2.5 !py-0.5 !text-[12px] !font-semibold">
              {d.label}
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: "What happened",
      key: "what",
      width: 380,
      render: (_: any, r: ErrorLogEntry) => (
        <div className="min-w-0 max-w-[380px]" title={r.message}>
          <div className="truncate font-semibold text-slate-900">{r.action || r.message}</div>
          {r.action && <div className="truncate text-xs text-slate-500">{r.message}</div>}
          {!r.action && r.page && <div className="truncate text-xs text-slate-500">{r.page}</div>}
        </div>
      ),
    },
    {
      title: "Where",
      key: "where",
      width: 210,
      render: (_: any, r: ErrorLogEntry) => (
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              r.source === "server" ? "bg-violet-50 text-violet-700" : "bg-slate-100 text-slate-600"
            }`}
          >
            {deviceIcon(r.device?.type, r.source)}
          </span>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13px] font-medium text-slate-800">
              {r.source === "server" ? "Server" : r.device?.type ?? "Device"}
            </div>
            <div className="truncate text-xs text-slate-500">
              {r.source === "server"
                ? r.endpoint ?? "background"
                : [r.device?.os, r.device?.browser].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Result",
      key: "status",
      width: 120,
      render: (_: any, r: ErrorLogEntry) =>
        r.statusCode ? (
          <Tag color={r.statusCode >= 500 ? "red" : "orange"} className="!rounded-full">
            {r.statusCode}
          </Tag>
        ) : r.kind === "app_crash" ? (
          <Tag className="!rounded-full">Crash</Tag>
        ) : r.source === "client" && r.endpoint ? (
          <Tag className="!rounded-full">No response</Tag>
        ) : (
          <Tag className="!rounded-full">—</Tag>
        ),
    },
  ];

  const expanded = (r: ErrorLogEntry) => {
    const d = diagOf(r.diagnosis);
    const tech = r.details?.serverOutput?.join("\n\n") || r.details?.output || r.details?.stack;
    return (
      <div className="space-y-4 py-2">
        {d.means && (
          <div className="rounded-xl bg-amber-50/70 p-4 ring-1 ring-amber-100">
            <div className="text-[13.5px] text-slate-800">
              <b>What it means:</b> {d.means}
            </div>
            {d.todo && (
              <div className="mt-1 text-[13.5px] text-slate-700">
                <b>What to do:</b> {d.todo}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Box title="Request" icon={<ApiOutlined />}>
            <Row k="Action">{r.action}</Row>
            <Row k="Request">{r.method && `${r.method} ${r.endpoint ?? ""}`}</Row>
            <Row k="Result">{r.statusCode ? `HTTP ${r.statusCode}` : r.source === "client" && r.kind !== "app_crash" ? "No response reached the device" : undefined}</Row>
            <Row k="Server answered">{r.responseMessage}</Row>
            <Row k="Network code">{r.errorCode}</Row>
            <Row k="Took">{r.durationMs != null ? `${(r.durationMs / 1000).toFixed(1)} s` : undefined}</Row>
            <Row k="Request ID">
              {r.requestId && (
                <span className="inline-flex flex-wrap items-center gap-2">
                  <code className="text-[12px]">{r.requestId}</code>
                  <Button size="small" icon={<CopyOutlined />} onClick={() => copy(r.requestId!)} />
                  <Button size="small" type="link" className="!px-0" onClick={() => onSearch(r.requestId!)}>
                    Show related entries
                  </Button>
                </span>
              )}
            </Row>
          </Box>

          {r.source === "client" && r.serverSaw && (
            <Box title="What the server saw" icon={<CloudServerOutlined />}>
              {r.serverSaw.received ? (
                <>
                  <Row k="Received?">
                    <span className="text-emerald-700">
                      <CheckCircleFilled /> Yes
                    </span>
                  </Row>
                  <Row k="Finished?">{r.serverSaw.finished ? `Yes — answered ${r.serverSaw.status}` : "No — still working when the phone gave up"}</Row>
                  <Row k="Server time">{r.serverSaw.durationMs != null ? `${(r.serverSaw.durationMs / 1000).toFixed(2)} s` : undefined}</Row>
                  <Row k="Received at">{r.serverSaw.receivedAt && dayjs(r.serverSaw.receivedAt).format("h:mm:ss A")}</Row>
                </>
              ) : (
                <Row k="Received?">
                  <span className="text-rose-600">
                    <WarningOutlined /> No — this request never arrived at the server
                  </span>
                </Row>
              )}
            </Box>
          )}

          {r.source === "client" && (
            <Box title="Device & connection" icon={<WifiOutlined />}>
              <Row k="Device">{[r.device?.type, r.device?.os, r.device?.browser].filter(Boolean).join(" · ")}</Row>
              <Row k="Screen">{r.device?.screen}</Row>
              <Row k="Internet">
                {r.network?.online === false ? (
                  <span className="text-rose-600">Offline</span>
                ) : r.network?.online ? (
                  "Online"
                ) : undefined}
              </Row>
              <Row k="Connection">
                {[r.network?.type, r.network?.effectiveType && r.network.effectiveType.toUpperCase()].filter(Boolean).join(" · ")}
              </Row>
              <Row k="Speed">
                {[r.network?.downlinkMbps != null && `${r.network.downlinkMbps} Mbps`, r.network?.rttMs != null && `${r.network.rttMs} ms delay`]
                  .filter(Boolean)
                  .join(" · ")}
              </Row>
              <Row k="Sent later">{r.details?.queuedOffline ? "Yes — saved on the phone while offline" : undefined}</Row>
              <Row k="Browser info">{r.device?.userAgent && <span className="text-xs font-normal text-slate-500">{r.device.userAgent}</span>}</Row>
            </Box>
          )}

          <Box title="Where" icon={<SearchOutlined />}>
            <Row k="Page">{r.page}</Row>
            <Row k="Signed in as">{r.user?.role ? `${r.user.role}` : r.source === "client" ? "Not signed in (patient)" : undefined}</Row>
            <Row k="Happened at">{dayjs(r.details?.occurredAt ?? r.createdAt).format("D MMM YYYY, h:mm:ss A")}</Row>
            <Row k="Full message">{r.message}</Row>
          </Box>
        </div>

        {tech && (
          <Box title={r.details?.serverOutput || r.details?.output ? "Server output (exact error)" : "Technical details"} icon={<BugOutlined />}>
            <pre className="m-0 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-900 p-3 text-[12px] leading-relaxed text-slate-100">
              {tech}
            </pre>
          </Box>
        )}
        {r.details?.context && (
          <Box title="Extra context" icon={<BugOutlined />}>
            <pre className="m-0 overflow-auto whitespace-pre-wrap text-[12px] text-slate-700">
              {JSON.stringify(r.details.context, null, 2)}
            </pre>
          </Box>
        )}
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Error log"
        subtitle="Problems on patients' phones, staff computers and the server — captured automatically. Kept for 30 days."
        actions={
          <>
            <span className="mr-1 inline-flex items-center gap-2 text-[13px] text-slate-500">
              <Switch size="small" checked={auto} onChange={setAuto} /> Auto-refresh
            </span>
            <Button icon={<ReloadOutlined />} onClick={() => load()} loading={loading}>
              Refresh
            </Button>
            <Popconfirm
              title="Clear the whole error log?"
              description="All entries will be deleted permanently."
              okText="Clear all"
              okButtonProps={{ danger: true }}
              onConfirm={clearAll}
              placement="bottomRight"
            >
              <Button danger icon={<DeleteOutlined />}>
                Clear
              </Button>
            </Popconfirm>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Problems · last 24h" value={summary?.total ?? 0} icon={<BugOutlined />} tone="rose" loading={!summary} hint="All sources" />
        <StatCard label="On devices" value={summary?.client ?? 0} icon={<MobileOutlined />} tone="amber" loading={!summary} hint="Patients' phones & staff PCs" />
        <StatCard label="On the server" value={summary?.server ?? 0} icon={<CloudServerOutlined />} tone="violet" loading={!summary} hint="Backend errors & rejections" />
        <StatCard label="Connection problems" value={summary?.network ?? 0} icon={<WifiOutlined />} tone="blue" loading={!summary} hint="Offline, timeouts, lost replies" />
      </div>

      <div className="surface mt-6 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
          <Input
            allowClear
            size="large"
            placeholder="Search message, page, endpoint or request ID…"
            prefix={<SearchOutlined className="!text-slate-400" />}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="lg:max-w-md"
          />
          <Segmented
            value={source}
            onChange={(v) => setSource(v as typeof source)}
            options={[
              { label: "All", value: "all" },
              { label: "Devices", value: "client" },
              { label: "Server", value: "server" },
            ]}
          />
          <Segmented
            value={since}
            onChange={(v) => setSince(v as number)}
            options={[
              { label: "24 hours", value: 24 },
              { label: "7 days", value: 24 * 7 },
              { label: "30 days", value: 24 * 30 },
            ]}
          />
          <span className="text-[13px] text-slate-500 lg:ml-auto">
            <span className="font-semibold text-slate-800">{total}</span> entries
          </span>
        </div>

        <Table<ErrorLogEntry>
          rowKey="_id"
          columns={columns}
          dataSource={logs}
          loading={loading}
          scroll={{ x: 1100 }}
          tableLayout="fixed"
          expandable={{ expandedRowRender: expanded, expandRowByClick: true }}
          rowClassName={() => "clickable-row"}
          onChange={(p: TablePaginationConfig) => {
            const np = p.current ?? 1;
            const ns = p.pageSize ?? pageSize;
            setPage(np);
            setPageSize(ns);
            load({ p: np, size: ns });
          }}
          locale={{
            emptyText: (
              <EmptyState
                icon={<CheckCircleFilled className="text-emerald-500" />}
                title={search || source !== "all" ? "Nothing matches your filters" : "No problems recorded"}
                description="When something fails on a phone, a computer or the server, it will appear here automatically."
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: [25, 50, 100],
            showTotal: (t, range) => `${range[0]}–${range[1]} of ${t}`,
            className: "!px-4",
          }}
        />
      </div>
    </div>
  );
};

export default ErrorLogs;
