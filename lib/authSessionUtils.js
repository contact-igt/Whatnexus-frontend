export const TOKEN_REFRESH_SKEW_MS = 60_000;

export const getTokenExpiryMs = (token) => {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded));
    return Number.isFinite(payload.exp) && payload.exp > 0 ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
};

export const tokenNeedsRefresh = (token, now = Date.now()) => {
  const expiresAt = getTokenExpiryMs(token);
  return expiresAt === null || expiresAt - now <= TOKEN_REFRESH_SKEW_MS;
};

export const isDefinitiveRefreshFailure = (error) => {
  const status = error?.response?.status;
  const code = error?.response?.data?.code;
  return [400, 401, 403].includes(status) || code === "AUTH_REFRESH_INVALID" || code === "AUTH_REFRESH_MISSING";
};

export const isAuthEndpoint = (url) => {
  if (typeof url !== "string") return false;
  const normalizedUrl = url.toLowerCase();
  return [
    "/management/login",
    "/tenant/login",
    "/tenant/user/login",
    "/management/refresh-token",
    "/tenant/user/refresh-token",
    "/management/forgot-password",
    "/management/verify-otp",
    "/management/reset-password",
    "/tenant/user/forgot-password",
    "/tenant/user/verify-otp",
    "/tenant/user/reset-password",
  ].some((path) => normalizedUrl.includes(path));
};

export const getLoginPath = (userType, pathname = "") => {
  if (userType === "management") return "/management/login";
  if (userType === "tenant") return "/login";
  return ["/management", "/organizations", "/platformAdmins", "/admin-billing", "/pricing"]
    .some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
    ? "/management/login"
    : "/login";
};

export const createSingleFlight = () => {
  let pending = null;
  return (task) => {
    if (pending) return pending;
    pending = Promise.resolve()
      .then(task)
      .finally(() => { pending = null; });
    return pending;
  };
};
