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

const API_BASE_URL = `${import.meta.env.VITE_CLINIC_BACKEND_URL}/api`;

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Important for cookie-based auth
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    // Skip authentication for public endpoints
    if (config.url?.includes('/files/qr/')) {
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
    const originalRequest = error.config;
    const status = error.response?.status;
    // A failed login/refresh is a real answer, not an expired session:
    // let it reach the caller instead of reloading the page.
    const isAuthCall = /\/auth\/(login|refresh)/.test(originalRequest?.url ?? "");
    const shouldRetry =
      (status === 401 || status === 403) && !originalRequest._retry && !isAuthCall;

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

export const authService = {
  login: async (credentials: LoginRequest): Promise<LoginResponse> => {
    const response: AxiosResponse<LoginResponse> = await api.post(
      "/auth/login",
      credentials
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
    }> = await api.get(`/qr/validate/${tokenId}`);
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
  ): Promise<{ msg: string; registration: Registration }> => {
    const response: AxiosResponse<{ msg: string; registration: Registration }> =
      await api.post(`/registration/${tokenId}`, data);
    return response.data;
  },
  getRegistrationByToken: async (tokenId: string): Promise<Registration> => {
    const response: AxiosResponse<Registration> = await api.get(
      `/registration/token/${tokenId}`
    );
    return response.data;
  },
  updateRegistrationByToken: async (
    tokenId: string,
    data: RegistrationData
  ): Promise<{ msg: string; registration: Registration }> => {
    const response: AxiosResponse<{ msg: string; registration: Registration }> =
      await api.put(`/registration/token/${tokenId}`, data);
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
      `/files/qr/${fileId}`
    );
    return response.data;
  },

  /** Public (no login) download for patients who scanned a file's QR code. */
  downloadFileByQR: async (fileId: string): Promise<Blob> => {
    const response: AxiosResponse<Blob> = await api.get(`/files/qr/${fileId}/download`, {
      responseType: "blob",
    });
    return response.data;
  },
};

export default api;
