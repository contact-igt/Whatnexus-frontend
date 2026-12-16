/* eslint-disable @typescript-eslint/no-explicit-any */
import axios, { AxiosError, AxiosInstance, AxiosRequestConfig, AxiosResponse } from "axios";
import { persistor, store } from "../redux/store";
import type { RootState } from "../redux/store";
import {
  clearAuthData,
  setSessionInitialized,
  setAuthData,
} from "@/redux/slices/auth/authSlice";
import { resetFeatureAccessState } from "@/redux/slices/featureAccess/featureAccessSlice";
import { queryClient } from "@/lib/queryClient";
import { connectSocketWithToken, disconnectSocket, socket } from "@/utils/socket";
import { toast } from "@/lib/toast";
import {
  createSingleFlight,
  getLoginPath,
  getTokenExpiryMs,
  isAuthEndpoint,
  isDefinitiveRefreshFailure,
  tokenNeedsRefresh,
} from "@/lib/authSessionUtils";

export type AxiosErrorCategory =
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "CORS_OR_SERVER_UNREACHABLE"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "SERVER_ERROR"
  | "UNKNOWN_ERROR";

export interface NormalizedAxiosErrorInfo {
  category: AxiosErrorCategory;
  message: string;
  status?: number;
  code?: string;
  isNetworkError: boolean;
  isTimeout: boolean;
  isAuthError: boolean;
  endpoint?: string;
  method?: string;
}

const DEFAULT_TIMEOUT = Number(process.env.NEXT_PUBLIC_AXIOS_TIMEOUT || 15000);
const DEFAULT_MAX_RETRIES = Number(process.env.NEXT_PUBLIC_AXIOS_MAX_RETRIES || 3);
const DEFAULT_RETRY_DELAY_MS = Number(process.env.NEXT_PUBLIC_AXIOS_RETRY_DELAY_MS || 300);

const isPrivateIpv4Host = (hostname: string) => {
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(hostname);
};

const isLocalBrowserHost = () => {
  if (typeof window === "undefined") return true;
  const hostname = window.location.hostname;
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    isPrivateIpv4Host(hostname)
  );
};

const isNgrokBrowserHost = () => {
  if (typeof window === "undefined") return false;
  const hostname = window.location.hostname;
  return hostname.includes("ngrok-free.dev") || hostname.includes("ngrok.io");
};

const normalizeBaseUrl = (value?: string) => {
  const raw = (value || "").trim();
  if (!raw) return "";
  return raw.replace(/\/+$/, "");
};

const getHostBasedApiFallback = () => {
  const localhostUrl = normalizeBaseUrl(process.env.NEXT_PUBLIC_LOCALHOST_API_URL);
  const ngrokUrl = normalizeBaseUrl(process.env.NEXT_PUBLIC_NGROK_URL);
  if (typeof window !== "undefined" && !isLocalBrowserHost() && !isNgrokBrowserHost()) {
    return normalizeBaseUrl(`${window.location.origin}/api`);
  }
  if (isNgrokBrowserHost() && ngrokUrl) return ngrokUrl;
  if (isLocalBrowserHost() && localhostUrl) return localhostUrl;
  return ngrokUrl || localhostUrl;
};

const joinBaseAndPath = (baseUrl: string, requestPath: string) => {
  const normalizedBase = normalizeBaseUrl(baseUrl);
  const normalizedPath = requestPath.startsWith("/") ? requestPath : `/${requestPath}`;
  return `${normalizedBase}${normalizedPath}`;
};

const getApiBaseUrl = (): string => {
  const env = (process.env.NEXT_PUBLIC_ENV || "").trim();
  const directApiUrl = normalizeBaseUrl(process.env.NEXT_PUBLIC_API_URL);
  const envApiUrlMap: Record<string, string> = {
    ngrok: normalizeBaseUrl(process.env.NEXT_PUBLIC_NGROK_URL),
    production: normalizeBaseUrl(process.env.NEXT_PUBLIC_PRODUCTION_API_URL),
    development: normalizeBaseUrl(process.env.NEXT_PUBLIC_DEVELOPMENT_API_URL),
    stage: normalizeBaseUrl(process.env.NEXT_PUBLIC_STAGE_API_URL),
    local: normalizeBaseUrl(process.env.NEXT_PUBLIC_LOCALHOST_API_URL),
  };

  const envSelected = env ? envApiUrlMap[env] || "" : "";
  const selected = envSelected || directApiUrl || getHostBasedApiFallback();

  const normalized = normalizeBaseUrl(selected);

  if (!normalized && process.env.NODE_ENV !== "production") {
    console.error(
      "[Axios][Config] API base URL is empty. Check NEXT_PUBLIC_API_URL or environment-specific NEXT_PUBLIC_*_API_URL values.",
    );
  }

  return normalized;
};

// Plain axios without our interceptors (used for refresh token calls)
const plainAxios = axios.create({
  timeout: DEFAULT_TIMEOUT,
  transitional: { clarifyTimeoutError: true },
});

// Main axios instance used across the app
const axiosInstance: AxiosInstance = axios.create({
  timeout: DEFAULT_TIMEOUT,
  transitional: { clarifyTimeoutError: true },
});

const refreshSingleFlight = createSingleFlight();
let lastTerminatedSessionVersion: number | null = null;

type SessionEndReason = "expired" | "invalidated" | "manual";

const getSessionIdentity = (auth: RootState["auth"]) =>
  auth.user?.user_type === "management"
    ? `management:${auth.user.management_id || auth.user.unique_id || auth.user.id || ""}`
    : auth.user?.user_type === "tenant"
      ? `tenant:${auth.user.tenant_user_id || auth.user.unique_id || auth.user.id || ""}:${auth.user.tenant_id || ""}`
      : "unknown";

export const terminateAuthSession = (reason: SessionEndReason = "manual") => {
  const auth = store.getState().auth;
  const accessToken = auth.token;
  if (!accessToken && !auth.refreshToken && !auth.user) return;
  if (lastTerminatedSessionVersion === auth.sessionVersion) return;
  lastTerminatedSessionVersion = auth.sessionVersion;

  void queryClient.cancelQueries();
  queryClient.clear();
  disconnectSocket();
  delete axiosInstance.defaults.headers.common.Authorization;
  store.dispatch(clearAuthData());
  store.dispatch(resetFeatureAccessState());

  if (reason === "expired") {
    toast.error("Your session has expired. Please log in again.", { id: "auth-session-expired" });
  } else if (reason === "invalidated") {
    toast.error("Your account is no longer active. Contact your administrator.", { id: "auth-session-invalidated" });
  }

  if (typeof window !== "undefined") {
    const loginPath = getLoginPath(auth.user?.user_type, window.location.pathname);
    void persistor.flush().catch(() => undefined).finally(() => window.location.replace(loginPath));
  }
};

export const markAuthSessionRecoveryPending = () => {
  void queryClient.cancelQueries();
  store.dispatch(setSessionInitialized(false));
};

class SessionRecoveryError extends Error {
  definitive: boolean;
  sessionChanged: boolean;
  reason: SessionEndReason;
  constructor(message: string, definitive = false, sessionChanged = false, reason: SessionEndReason = "expired") {
    super(message);
    this.name = "SessionRecoveryError";
    this.definitive = definitive;
    this.sessionChanged = sessionChanged;
    this.reason = reason;
  }
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

const isRetryableStatus = (status?: number) => {
  if (!status) return false;
  // Only retry on server errors and rate limits — never on network/CORS errors
  return status >= 500 || status === 429;
};
const normalizeAxiosError = (
  error: any,
  endpoint?: string,
): NormalizedAxiosErrorInfo => {
  const status = error?.response?.status;
  const code = error?.code;
  const method = error?.config?.method?.toUpperCase?.();
  const rawMessage = String(error?.response?.data?.message || error?.message || "");
  const isTimeout =
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT" ||
    /timeout/i.test(rawMessage);
  const hasResponse = Boolean(error?.response);
  const isCanceled = code === "ERR_CANCELED";
  const isOffline =
    typeof navigator !== "undefined" && typeof navigator.onLine === "boolean"
      ? !navigator.onLine
      : false;

  let category: AxiosErrorCategory = "UNKNOWN_ERROR";

  if (isTimeout) {
    category = "TIMEOUT";
  } else if (!hasResponse && (code === "ERR_NETWORK" || isOffline)) {
    category = isOffline ? "NETWORK_ERROR" : "CORS_OR_SERVER_UNREACHABLE";
  } else if (!hasResponse && !isCanceled) {
    category = "NETWORK_ERROR";
  } else if (status === 401) {
    category = "UNAUTHORIZED";
  } else if (status === 403) {
    category = "FORBIDDEN";
  } else if (status === 400 || status === 422) {
    category = "VALIDATION_ERROR";
  } else if (typeof status === "number" && status >= 500) {
    category = "SERVER_ERROR";
  }

  const categoryMessages: Record<AxiosErrorCategory, string> = {
    NETWORK_ERROR: "Network connection issue. Please check internet connectivity.",
    TIMEOUT: "Request timed out. Please try again.",
    CORS_OR_SERVER_UNREACHABLE:
      "Unable to reach server. This can be a CORS, mixed-content, or server availability issue.",
    UNAUTHORIZED: "Session expired or unauthorized request.",
    FORBIDDEN: "You do not have permission to perform this action.",
    VALIDATION_ERROR: "Request validation failed.",
    SERVER_ERROR: "Server error occurred. Please try again later.",
    UNKNOWN_ERROR: "Unexpected error occurred while processing request.",
  };

  const fallbackMessage = categoryMessages[category];
  const message = rawMessage || fallbackMessage;

  return {
    category,
    message,
    status,
    code,
    isNetworkError:
      category === "NETWORK_ERROR" || category === "CORS_OR_SERVER_UNREACHABLE",
    isTimeout,
    isAuthError: category === "UNAUTHORIZED",
    endpoint,
    method,
  };
};

// Attach authorization header, meta token and debug logging
axiosInstance.interceptors.request.use(
  async (config) => {
    try {
      const state: RootState = store.getState();
      const activeTab = state?.auth?.activeTabData;
      let token = state?.auth?.token;
      const requestedSessionVersion = (config as any).__authSessionVersion;
      if (requestedSessionVersion != null && requestedSessionVersion !== state.auth.sessionVersion) {
        throw new SessionRecoveryError("Authentication changed before request dispatch", false, true);
      }
      (config as any).__authSessionVersion = state.auth.sessionVersion;

      if (token && !isAuthEndpoint(config.url)) {
        token = await ensureFreshAccessToken();
      }
      if ((config as any).__authSessionVersion !== store.getState().auth.sessionVersion) {
        throw new SessionRecoveryError("Authentication changed before request dispatch", false, true);
      }

      if (!config.headers) config.headers = {} as any;

      // Skip auth header when explicitly requested
      if (!config.headers["x-skip-auth"] && token) {
        config.headers.Authorization = `Bearer ${token}`;
      } else if (!token) {
        delete config.headers.Authorization;
      }

      // Attach meta token for chat flows when applicable
      const metaToken = state?.auth?.whatsappApiDetails?.accessToken;
      if (activeTab === "chats" && metaToken) {
        config.headers["x-meta-token"] = metaToken;
      }

      // ngrok helper header (backend expects it)
      config.headers["ngrok-skip-browser-warning"] = true;

      // Basic debug
      if (process.env.NODE_ENV !== "production") {
        console.debug(`[Axios][Request] ${config.method?.toUpperCase()} ${config.url}`);
      }

      return config;
    } catch (err) {
      return Promise.reject(err);
    }
  },
  (error) => Promise.reject(error),
);

// Response interceptor coordinates auth recovery for protected requests.
axiosInstance.interceptors.response.use(
  (res) => {
    if (process.env.NODE_ENV !== "production") {
      console.debug(`[Axios][Response] ${res.config.method?.toUpperCase()} ${res.config.url} -> ${res.status}`);
    }
    return res;
  },
  async (error: AxiosError & { config?: any }) => {
    const originalRequest = error.config;

    // If no response - it's a network-level error; let caller handle retries
    if (!error.response) return Promise.reject(error);

    const status = error.response?.status;

    const responseCode = (error.response?.data as { code?: string } | undefined)?.code;
    const requestSessionVersion = (originalRequest as any)?.__authSessionVersion;
    if (requestSessionVersion != null && requestSessionVersion !== store.getState().auth.sessionVersion) {
      return Promise.reject(error);
    }
    if (status === 403 && ["ACCOUNT_INACTIVE", "TENANT_INACTIVE"].includes(responseCode || "")) {
      terminateAuthSession("invalidated");
      return Promise.reject(error);
    }
    if (status === 401 && responseCode === "ACCOUNT_DELETED") {
      terminateAuthSession("invalidated");
      return Promise.reject(error);
    }

    const authFailureCodes = ["ACCESS_TOKEN_EXPIRED", "ACCESS_TOKEN_INVALID", "AUTH_TOKEN_MISSING"];
    const currentToken = store.getState().auth.token;
    const tokenIsExpired = currentToken ? tokenNeedsRefresh(currentToken) : false;
    const isRecoverableAuthFailure = authFailureCodes.includes(responseCode || "") || tokenIsExpired;

    if (
      status === 401 && isRecoverableAuthFailure && originalRequest &&
      !originalRequest._retry && !isAuthEndpoint(originalRequest.url)
    ) {
      originalRequest._retry = true;
      try {
        const newToken = await refreshAuthSession();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return axiosInstance(originalRequest);
      } catch (refreshError) {
        if (refreshError instanceof SessionRecoveryError && refreshError.sessionChanged) {
          return Promise.reject(error);
        } else if (refreshError instanceof SessionRecoveryError && refreshError.definitive) {
          terminateAuthSession(refreshError.reason);
        } else {
          markAuthSessionRecoveryPending();
        }
        return Promise.reject(refreshError || error);
      }
    }

    return Promise.reject(error);
  },
);

// The existing backend refresh route is mounted at /management/refresh-token
// and validates signed tokens for both tenant and management users.
const performTokenRefresh = async (refreshToken: string): Promise<string> => {
  const startingAuth = store.getState().auth;
  if (startingAuth.refreshToken !== refreshToken) {
    throw new SessionRecoveryError("Authentication changed before refresh started", false, true);
  }
  const startingIdentity = getSessionIdentity(startingAuth);
  const startingSessionVersion = startingAuth.sessionVersion;
  const wasSocketConnected = socket.connected || socket.active;
  let response;
  try {
    response = await plainAxios.post(`${getApiBaseUrl()}/management/refresh-token`, { refreshToken });
  } catch (error) {
    if (isDefinitiveRefreshFailure(error)) {
      const code = (error as AxiosError<{ code?: string }>)?.response?.data?.code;
      const invalidated = ["ACCOUNT_DELETED", "ACCOUNT_INACTIVE", "TENANT_INACTIVE"].includes(code || "");
      throw new SessionRecoveryError(
        invalidated ? "Account is no longer active" : "Refresh credentials are no longer valid",
        true,
        false,
        invalidated ? "invalidated" : "expired",
      );
    }
    throw error;
  }

  const accessToken = response?.data?.accessToken || response?.data?.token;
  const rotatedRefreshToken = response?.data?.refreshToken || refreshToken;
  const expiry = getTokenExpiryMs(accessToken);
  if (!accessToken || !expiry || expiry <= Date.now()) {
    throw new SessionRecoveryError("Refresh response did not contain a valid access token", true);
  }

  const currentAuth = store.getState().auth;
  if (
    currentAuth.refreshToken !== refreshToken ||
    getSessionIdentity(currentAuth) !== startingIdentity ||
    currentAuth.sessionVersion !== startingSessionVersion
  ) {
    throw new SessionRecoveryError("Authentication changed while refresh was in progress", false, true);
  }

  store.dispatch(setAuthData({
    token: accessToken,
    refreshToken: rotatedRefreshToken,
    user: currentAuth.user
      ? {
          ...currentAuth.user,
          user_type: response?.data?.user_type || currentAuth.user.user_type,
          tenant_id: response?.data?.tenant_id ?? currentAuth.user.tenant_id,
          role: response?.data?.role || currentAuth.user.role,
        }
      : currentAuth.user,
    preserveSession: true,
  }));
  lastTerminatedSessionVersion = null;

  // Existing socket consumers reconnect from the Redux token change and restore
  // their authorized tenant/management subscriptions. Force the old identity off now.
  if (wasSocketConnected) connectSocketWithToken(accessToken);
  return accessToken;
};

export const refreshAuthSession = async (): Promise<string> => {
  const refreshToken = store.getState().auth.refreshToken;
  if (!refreshToken) throw new SessionRecoveryError("No refresh token is available", true);
  return refreshSingleFlight(() => performTokenRefresh(refreshToken));
};

export const initializeAuthSession = async (forceRefresh = false): Promise<"ready" | "deferred" | "ended"> => {
  const auth = store.getState().auth;
  if (!auth.token && !auth.refreshToken) {
    if (auth.user || auth.whatsappApiDetails) {
      terminateAuthSession("expired");
      return "ended";
    }
    return "ready";
  }
  if (!forceRefresh && auth.token && !tokenNeedsRefresh(auth.token)) return "ready";

  try {
    await refreshAuthSession();
    return "ready";
  } catch (error) {
    const currentAuth = store.getState().auth;
    if (error instanceof SessionRecoveryError && error.sessionChanged) {
      return currentAuth.token ? "ready" : "ended";
    }
    if (error instanceof SessionRecoveryError && error.definitive) {
      terminateAuthSession(error.reason);
      return "ended";
    }
    return "deferred";
  }
};

export const ensureFreshAccessToken = async (): Promise<string> => {
  const token = store.getState().auth.token;
  if (!token) return "";
  if (!tokenNeedsRefresh(token)) return token;

  try {
    return await refreshAuthSession();
  } catch (error) {
    if (error instanceof SessionRecoveryError && error.sessionChanged) {
      return store.getState().auth.token || "";
    }
    if (error instanceof SessionRecoveryError && error.definitive) {
      terminateAuthSession(error.reason);
    } else {
      markAuthSessionRecoveryPending();
    }
    throw error;
  }
};

// Generic request wrapper with retry + exponential backoff
async function requestWithRetry<T = any>(
  config: AxiosRequestConfig,
  maxRetries = DEFAULT_MAX_RETRIES,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
): Promise<AxiosResponse<T>> {
  let attempt = 0;
  let lastError: any = null;

  while (attempt <= maxRetries) {
    try {
      const start = Date.now();
      const res = await axiosInstance.request<T>(config);
      if (process.env.NODE_ENV !== "production") {
        const time = Date.now() - start;
        console.debug(`[Axios][Timing] ${config.method?.toUpperCase()} ${config.url} - ${time}ms`);
      }
      return res;
    } catch (err: any) {
      lastError = err;

      // If it's a 401 we should not retry here (interceptor handles refresh)
      const status = err?.response?.status;
      if (status === 401) throw err;

      // Only retry on server-side failures (5xx, 429).
      // Network errors and CORS failures are not retryable here.
      if (!isRetryableStatus(status)) {
        throw err;
      }

      attempt += 1;
      if (attempt > maxRetries) break;

      const backoff = Math.pow(2, attempt - 1) * retryDelayMs;
      const jitter = Math.floor(Math.random() * 100);
      const wait = backoff + jitter;
      console.warn(`[Axios][Retry] attempt ${attempt}/${maxRetries} for ${config.url}, waiting ${wait}ms`);
      await sleep(wait);
      // retry loop
    }
  }

  throw lastError;
}

export const _axios = async (
  method: string,
  url?: string,
  body?: any,
  contentType: string = "application/json",
  params?: any,
  requestConfig: AxiosRequestConfig = {},
) => {
  const APIURL = getApiBaseUrl();
  const requestPath = url || "";
  const isAbsoluteUrl = /^https?:\/\//i.test(requestPath);
  const endpoint = isAbsoluteUrl ? requestPath : joinBaseAndPath(APIURL, requestPath);
  const state: RootState = store.getState();
  const activeTab = state?.auth?.activeTabData;

  if (!isAbsoluteUrl && !APIURL) {
    const configError = new Error(
      "API base URL is not configured. Set NEXT_PUBLIC_API_URL or NEXT_PUBLIC_*_API_URL variables.",
    );
    (configError as any).category = "UNKNOWN_ERROR";
    (configError as any).normalized = {
      category: "UNKNOWN_ERROR",
      message: configError.message,
      isNetworkError: false,
      isTimeout: false,
      isAuthError: false,
      endpoint: requestPath,
      method: method?.toUpperCase?.(),
    } satisfies NormalizedAxiosErrorInfo;
    throw configError;
  }

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const headers: Record<string, any> = {
    ...(isFormData ? {} : { "Content-Type": contentType }),
    "ngrok-skip-browser-warning": true,
  };

  if (activeTab === "chats" && state?.auth?.whatsappApiDetails?.accessToken) {
    headers["x-meta-token"] = state.auth.whatsappApiDetails.accessToken;
  }

  const axiosConfig: AxiosRequestConfig = {
    method: method as any,
    url: endpoint,
    data: body,
    params: params,
    headers: { ...(requestConfig.headers || {}), ...headers },
    timeout: requestConfig.timeout || DEFAULT_TIMEOUT,
    ...requestConfig,
  };
  (axiosConfig as any).__authSessionVersion = state.auth.sessionVersion;

  try {
    const res = await requestWithRetry(axiosConfig);
    return res.data;
  } catch (err: any) {
    const normalized = normalizeAxiosError(err, endpoint);

    if (err && typeof err === "object") {
      err.category = normalized.category;
      err.normalized = normalized;
    }

    // Normalize billing guard errors: backend sends `reason` but frontend expects `message`
    if (err?.response?.data?.blocked && err?.response?.data?.reason && !err?.response?.data?.message) {
      err.response.data.message = err.response.data.reason;
    }

    const status = err?.response?.status;
    const isExpectedAuthFailure = isAuthEndpoint(endpoint) && (status === 400 || status === 401);

    // Avoid noisy stack dumps for expected login/auth failures
    if (isExpectedAuthFailure) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("Axios auth request failed:", {
          message: err?.response?.data?.message || err?.message,
          method,
          url: endpoint,
          status,
        });
      }
    } else if (!isFormData && body?.message_type === "location") {
      // The request body and config carry precise coordinates and customer identifiers.
      console.error("Axios error:", {
        category: normalized.category,
        method,
        url: endpoint,
        status,
        code: err?.code,
      });
    } else {
      // Log detailed debug info (include request for CORS/network issues)
      console.error("Axios error:", {
        category: normalized.category,
        message: err?.message,
        method,
        url: endpoint,
        status,
        code: err?.code,
        online: typeof navigator !== "undefined" ? navigator.onLine : undefined,
        response: err?.response?.data,
        responseHeaders: err?.response?.headers,
        request: err?.request,
        errorJSON: typeof err?.toJSON === "function" ? err.toJSON() : undefined,
        config: err?.config,
        normalized,
      });
    }

    throw err;
  }
};

export const getWebhookBaseURL = (): string => {
  return getApiBaseUrl() || "";
};

