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
import {
  clearTokens,
  clearUser,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "../utils/token";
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

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    // Shared id: lets the Error log match this request with what the server saw
    config.headers["X-Request-Id"] = newRequestId();
    (config as any).metadata = { startedAt: Date.now() };

    // Skip authentication for public endpoints
    if (config.url?.includes('/files/qr/') || (config as any).isPublic) {
      return config;
    }
    
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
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
        const response = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        const newAccessToken = response.data.accessToken as string | undefined;
        const existingRefresh = getRefreshToken();

        if (newAccessToken && existingRefresh) {
          setTokens(newAccessToken, existingRefresh);
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        }

        if (response.data.user || newAccessToken) {
          return api(originalRequest);
        }

        throw new Error("Refresh failed");
      } catch (refreshError) {
        clearTokens();
        clearUser();
        window.location.href = "/login";
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

/** GET that retries when the phone couldn't reach the server (flaky mobile data / Wi-Fi). */
const getWithRetry = async (url: string, config: any, attempts = 3) => {
  for (let i = 1; ; i++) {
    try {
      return await api.get(url, config);
    } catch (err: any) {
      if (err?.response || i >= attempts) throw err; // real server answer, or out of tries
      await sleep(800 * i);
    }
  }
};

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
    clearTokens();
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
  getCurrentQR: async (): Promise<QRData> => {
    const response: AxiosResponse<QRData> = await api.get("/qr/current");
    return response.data;
  },
  validateToken: async (
    tokenId: string
  ): Promise<{ msg: string; valid: boolean; token?: any }> => {
    const response: AxiosResponse<{
      msg: string;
      valid: boolean;
      token?: any;
    }> = await getWithRetry(`/qr/validate/${tokenId}`, asPublic("Patient opened registration link"));
    return response.data;
  },
  consumeQr: async (qr: string, roomId?: string): Promise<QRData> => {
    const params = new URLSearchParams();
    if (roomId) params.append("roomId", roomId);

    console.log("🔍 [API] Consuming QR with params:", {
      qr,
      roomId,
      params: params.toString(),
    });
    const response: AxiosResponse<QRData> = await api.post(
      `/qr/consume/${qr}?${params.toString()}`
    );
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
    status?: string;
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
      status?: string;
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
