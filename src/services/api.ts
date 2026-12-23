import axios, { AxiosResponse } from "axios";
import {
  LoginRequest,
  LoginResponse,
  QRData,
  Registration,
  RegistrationData,
  UserManagementRequest,
  DeviceRequest,
  DeviceResult,
  CreateMappingRequest,
  MappingResult,
  Pagination,
  FileItem,
  FileManagerResult,
} from "../types";
import { clearUser } from "../utils/token";
import { newRequestId, reportAxiosError } from "../utils/errorReporter";

const API_BASE_URL = `${import.meta.env.VITE_CLINIC_BACKEND_URL}/api`;

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Important for cookie-based auth
  // Never let a request hang forever on a weak mobile network
  timeout: 30000,
});

/** Tag a request with what the user was doing — shown in the admin Error log. */
const as = (action: string, extra: Record<string, unknown> = {}) => ({ action, ...extra }) as any;

/** Patient (public) requests: no cookies and no staff token — patients aren't signed in. */
const asPublic = (action: string, extra: Record<string, unknown> = {}) =>
  as(action, { ...extra, withCredentials: false, isPublic: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Auth is carried by httpOnly cookies (withCredentials) — no token handling here.
api.interceptors.request.use(
  (config) => {
    // Shared id: lets the Error log match this request with what the server saw
    config.headers["X-Request-Id"] = newRequestId();
    (config as any).metadata = { startedAt: Date.now() };
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    // Send failures to the admin Error log (never blocks or throws)
    try {
      reportAxiosError(error);
    } catch {
      /* ignore */
    }

    const originalRequest = error.config;
    const status = error.response?.status;
    // A failed login/refresh is a real answer, not an expired session:
    // let it reach the caller instead of reloading the page.
    const isAuthCall = /\/auth\/(login|refresh)/.test(originalRequest?.url ?? "");
    const shouldRetry =
      (status === 401 || status === 403) &&
      !originalRequest._retry &&
      !isAuthCall &&
      !originalRequest?.isPublic;

    if (shouldRetry) {
      originalRequest._retry = true;

      try {
        // Server renews the access-token cookie from the refresh-token cookie
        const response = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        if (response.data?.user) {
          return api(originalRequest);
        }

        throw new Error("Refresh failed");
      } catch (refreshError) {
        clearUser();
        window.location.href = "/login";
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

/** Request that retries when the phone couldn't reach the server (flaky mobile data / Wi-Fi). */
const withRetry = async <T,>(send: () => Promise<T>, attempts = 3): Promise<T> => {
  for (let i = 1; ; i++) {
    try {
      return await send();
    } catch (err: any) {
      if (err?.response || i >= attempts) throw err; // real server answer, or out of tries
      await sleep(800 * i);
    }
  }
};

const getWithRetry = (url: string, config: any, attempts = 3) => withRetry(() => api.get(url, config), attempts);

/** Status of a registration link, as the server describes it. */
export interface LinkInfo {
  valid: boolean;
  kind: "kiosk" | "ticket";
  /** session_ended | expired */
  endedReason?: string;
  expiresAt?: string;
  deviceId?: string;
}

export const authService = {
  login: async (credentials: LoginRequest): Promise<LoginResponse> => {
    const response: AxiosResponse<LoginResponse> = await api.post(
      "/auth/login",
      credentials,
      as("Staff sign-in")
    );
    return response.data;
  },

  logout: async (): Promise<void> => {
    await api.post("/auth/logout");
  },

  refresh: async (): Promise<LoginResponse> => {
    const response: AxiosResponse<LoginResponse> = await api.post(
      "/auth/refresh"
    );
    return response.data;
  },
};

export const qrService = {
  getQR: async (deviceId?: string, doctorId?: string): Promise<QRData> => {
    const params = new URLSearchParams();
    if (deviceId) params.append("deviceId", deviceId);
    if (doctorId) params.append("doctorId", doctorId);

    const response: AxiosResponse<QRData> = await api.get(
      `/qr/generate?${params.toString()}`
    );
    return response.data;
  },
  /**
   * Patient opened a scanned link. A kiosk code is exchanged for this phone's
   * own single-use ticket; a ticket returns its status. Use `ticket` from now on.
   */
  openLink: async (token: string): Promise<{ valid: boolean; ticket: string; tokenInfo: LinkInfo }> => {
    const response = await withRetry(() =>
      api.post(`/qr/open/${encodeURIComponent(token)}`, {}, asPublic("Patient opened registration link"))
    );
    return response.data;
  },
  validateToken: async (
    tokenId: string
  ): Promise<{ msg: string; valid: boolean; token?: any }> => {
    const response: AxiosResponse<{
      msg: string;
      valid: boolean;
      token?: any;
    }> = await getWithRetry(`/qr/validate/${encodeURIComponent(tokenId)}`, asPublic("Patient rechecked registration link"));
    return response.data;
  },
  updateCurrentTokenRoomId: async (roomId: string): Promise<{ msg: string; data?: any }> => {
    const response: AxiosResponse<{ msg: string; data?: any }> = await api.put(
      "/qr/current/room",
      { roomId }
    );
    return response.data;
  },
};

export const registrationService = {
  createRegistration: async (
    tokenId: string,
    data: RegistrationData
  ): Promise<{ msg: string; registration: Registration; editKey?: string }> => {
    const response: AxiosResponse<{ msg: string; registration: Registration; editKey?: string }> =
      await api.post(`/registration/${tokenId}`, data, asPublic("Patient submitted registration"));
    return response.data;
  },
  getRegistrationByToken: async (tokenId: string, editKey: string): Promise<Registration> => {
    const response: AxiosResponse<Registration> = await api.get(
      `/registration/token/${tokenId}`,
      asPublic("Patient reopened own registration", { headers: { "x-edit-key": editKey } })
    );
    return response.data;
  },
  updateRegistrationByToken: async (
    tokenId: string,
    data: RegistrationData,
    editKey: string
  ): Promise<{ msg: string; registration: Registration }> => {
    const response: AxiosResponse<{ msg: string; registration: Registration }> =
      await api.put(
        `/registration/token/${tokenId}`,
        data,
        asPublic("Patient updated registration", { headers: { "x-edit-key": editKey } })
      );
    return response.data;
  },

  getRegistrations: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{ registrations: Registration[]; pagination: Pagination }> => {
    const response: AxiosResponse<{
      registrations: Registration[];
      pagination: Pagination;
    }> = await api.get("/registration", { params });
    return response.data;
  },

  getRegistrationById: async (id: string): Promise<Registration> => {
    const response: AxiosResponse<Registration> = await api.get(
      `/registration/${id}`
    );
    return response.data;
  },

  getRegistrationsByDoctor: async (
    doctorId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      startDate?: string;
      endDate?: string;
    }
  ): Promise<{ registrations: Registration[]; pagination: Pagination }> => {
    const response: AxiosResponse<{
      registrations: Registration[];
      pagination: Pagination;
    }> = await api.get(`/registration/doctor/${doctorId}`, { params });
    return response.data;
  },

  updateRegistrationAdvice: async (
    id: string,
    advice: string
  ): Promise<{ msg: string; registration: Registration }> => {
    const response: AxiosResponse<{ msg: string; registration: Registration }> =
      await api.put(`/registration/${id}/advice`, { advice });
    return response.data;
  },
};

export interface DashboardStats {
  totalRegistrations: number;
  todayRegistrations: number;
  weekRegistrations: number;
  totalTokens: number;
  validTokens: number;
  consumedTokens: number;
}

export type ErrorLogEntry = {
  _id: string;
  source: "client" | "server";
  level: "error" | "warning";
  kind: string;
  diagnosis?: string;
  message: string;
  action?: string;
  page?: string;
  method?: string;
  endpoint?: string;
  statusCode?: number;
  responseMessage?: string;
  errorCode?: string;
  requestId?: string;
  durationMs?: number;
  device?: { type?: string; os?: string; browser?: string; userAgent?: string; screen?: string; language?: string };
  network?: { online?: boolean; type?: string; effectiveType?: string; rttMs?: number; downlinkMbps?: number; saveData?: boolean };
  user?: { id?: string; role?: string };
  serverSaw?: { received?: boolean; status?: number; durationMs?: number; finished?: boolean; receivedAt?: string };
  details?: { stack?: string; serverOutput?: string[]; output?: string; context?: Record<string, unknown>; queuedOffline?: boolean; occurredAt?: string };
  createdAt: string;
};

export const errorLogService = {
  list: async (params: {
    page?: number;
    limit?: number;
    source?: string;
    level?: string;
    search?: string;
    sinceHours?: number;
  }): Promise<{ logs: ErrorLogEntry[]; pagination: Pagination }> => {
    const response = await api.get("/admin/error-logs", { params });
    return response.data;
  },
  summary: async (): Promise<{ last24h: { total: number; client: number; server: number; network: number } }> => {
    const response = await api.get("/admin/error-logs/summary");
    return response.data;
  },
  clear: async (): Promise<{ msg: string; deleted: number }> => {
    const response = await api.delete("/admin/error-logs");
    return response.data;
  },
};

export const adminService = {
  getStats: async (): Promise<DashboardStats> => {
    const response: AxiosResponse<DashboardStats> = await api.get("/admin/stats");
    return response.data;
  },

  getUsers: async (params?: { role?: string; page?: number; limit?: number }): Promise<any> => {
    const response: AxiosResponse<any> = await api.get("/admin/users", {
      params,
    });
    return response.data;
  },

  createUser: async (userData: UserManagementRequest): Promise<any> => {
    const response: AxiosResponse<any> = await api.post(
      "/admin/users",
      userData
    );
    return response.data;
  },

  updateUser: async (id: string, userData: Partial<UserManagementRequest>): Promise<any> => {
    const response: AxiosResponse<any> = await api.put(
      `/admin/users/${id}`,
      userData
    );
    return response.data;
  },

  deleteUser: async (id: string): Promise<{ msg: string }> => {
    const response: AxiosResponse<{ msg: string }> = await api.delete(`/admin/users/${id}`);
    return response.data;
  },

  // Devices CRUD
  getDevices: async (params?: {
    page?: number;
    limit?: number;
    onlyAvailable?: boolean;
  }): Promise<any> => {
    const response: AxiosResponse<DeviceResult> = await api.get(
      `/admin/devices`,
      { params }
    );
    return response.data;
  },
  createDevice: async (payload: DeviceRequest): Promise<DeviceResult> => {
    const response: AxiosResponse<DeviceResult> = await api.post(
      `/admin/devices`,
      payload
    );
    return response.data;
  },
  updateDevice: async (
    id: string,
    payload: Partial<DeviceRequest>
  ): Promise<DeviceResult> => {
    const response: AxiosResponse<DeviceResult> = await api.put(
      `/admin/devices/${id}`,
      payload
    );
    return response.data;
  },
  deleteDevice: async (id: string): Promise<void> => {
    await api.delete(`/admin/devices/${id}`);
  },
};

export const deviceDoctorMappingService = {
  createMapping: async (data: CreateMappingRequest): Promise<MappingResult> => {
    const response: AxiosResponse<MappingResult> = await api.post(
      "/device-doctor-mapping",
      data
    );
    return response.data;
  },

  getCurrentMapping: async (deviceId: string): Promise<MappingResult> => {
    const response: AxiosResponse<MappingResult> = await api.get(
      `/device-doctor-mapping/device/${deviceId}`
    );
    return response.data;
  },

  /** Push the session's end time back. Returns the new end time (ISO). */
  extendSession: async (deviceId: string, doctorId: string, minutes: number): Promise<string> => {
    const response = await api.post(
      `/device-doctor-mapping/${encodeURIComponent(deviceId)}/extend`,
      { doctorId, minutes },
      as("Extend intake session")
    );
    return response.data.endsAt;
  },

  endMapping: async (deviceId: string): Promise<MappingResult> => {
    const response: AxiosResponse<MappingResult> = await api.delete(
      `/device-doctor-mapping/${deviceId}`
    );
    return response.data;
  },

  getAllMappings: async (): Promise<MappingResult> => {
    const response: AxiosResponse<MappingResult> = await api.get(
      "/device-doctor-mapping"
    );
    return response.data;
  },
};

export const fileManagerService = {
  uploadFile: async (formData: FormData): Promise<FileManagerResult> => {
    const response: AxiosResponse<FileManagerResult> = await api.post(
      "/files/upload",
      formData,
      {
        timeout: 0, // uploads can take long on slow connections
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    );
    return response.data;
  },

  createUrlFile: async (data: {
    name: string;
    url: string;
    description?: string;
    tags?: string[];
  }): Promise<FileManagerResult> => {
    const response: AxiosResponse<FileManagerResult> = await api.post(
      "/files/url",
      data
    );
    return response.data;
  },

  getFiles: async (params?: {
    type?: string;
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<{ files: FileItem[]; pagination: Pagination }> => {
    const response: AxiosResponse<{
      files: FileItem[];
      pagination: Pagination;
    }> = await api.get("/files", { params });
    return response.data;
  },

  getFileById: async (id: string): Promise<{ file: FileItem }> => {
    const response: AxiosResponse<{ file: FileItem }> = await api.get(
      `/files/${id}`
    );
    return response.data;
  },

  downloadFile: async (id: string): Promise<Blob> => {
    const response: AxiosResponse<Blob> = await api.get(`/files/${id}/download`, {
      timeout: 0,
      responseType: "blob",
    });
    return response.data;
  },

  deleteFile: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response: AxiosResponse<{ success: boolean; message: string }> =
      await api.delete(`/files/${id}`);
    return response.data;
  },

  accessFileByQR: async (fileId: string): Promise<{ success: boolean; message: string; file: FileItem }> => {
    const response: AxiosResponse<{ success: boolean; message: string; file: FileItem }> = await api.get(
      `/files/qr/${fileId}`,
      as("Patient opened shared file")
    );
    return response.data;
  },

  /** Public (no login) download for patients who scanned a file's QR code. */
  downloadFileByQR: async (fileId: string): Promise<Blob> => {
    const response: AxiosResponse<Blob> = await api.get(`/files/qr/${fileId}/download`, {
      ...as("Patient downloaded shared file"),
      timeout: 0,
      responseType: "blob",
    });
    return response.data;
  },
};

export default api;

/* ------------------------------------------------------------------ */
/* Counter screens (kiosk pairing)                                     */
/* ------------------------------------------------------------------ */

export interface KioskSessionInfo {
  deviceId: string;
  doctorId: string;
  deviceName: string;
  doctorName: string;
}

export interface KioskLinkInfo {
  id: string;
  pairedAt: string;
  lastSeenAt?: string;
  online: boolean;
}

/** Requests from a paired counter screen: no cookies, its secret in a header. */
const asKiosk = (kioskToken: string, action: string) => ({
  ...asPublic(action),
  headers: { "X-Kiosk-Token": kioskToken },
});

export const kioskService = {
  /** Staff: one-time code that pairs another screen with this session. */
  createPairing: async (
    deviceId: string,
    doctorId: string
  ): Promise<{ id: string; pairingCode: string; pairingExpiresAt: string }> => {
    const response = await api.post("/kiosk/pairings", { deviceId, doctorId }, as("Create counter screen code"));
    return response.data;
  },

  /** Staff: counter screens paired to this device. */
  listLinks: async (deviceId: string): Promise<KioskLinkInfo[]> => {
    const response = await api.get("/kiosk/links", { params: { deviceId }, ...as("List counter screens") });
    return response.data.links;
  },

  /** Staff: disconnect a counter screen. */
  revokeLink: async (id: string): Promise<void> => {
    await api.delete(`/kiosk/links/${encodeURIComponent(id)}`, as("Disconnect counter screen"));
  },

  /** Counter screen: exchange the code for this screen's secret. */
  pair: async (code: string): Promise<{ kioskToken: string; session: KioskSessionInfo }> => {
    const response = await withRetry(() => api.post("/kiosk/pair", { code }, asPublic("Pair counter screen")));
    return response.data;
  },

  session: async (kioskToken: string): Promise<KioskSessionInfo> => {
    const response = await withRetry(() => api.get("/kiosk/session", asKiosk(kioskToken, "Counter screen session")));
    return response.data.session;
  },

  getQR: async (kioskToken: string, roomId?: string): Promise<{ token: string }> => {
    const response = await api.get("/kiosk/qr", {
      params: roomId ? { roomId } : {},
      ...asKiosk(kioskToken, "Counter screen QR"),
    });
    return response.data;
  },
};
