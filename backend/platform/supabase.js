class ApiError extends Error {
  constructor(status, message, field = null, code = null) {
    super(message);
    this.status = status;
    this.field = field;
    this.code = code || apiErrorCode(status, field);
  }
}
function apiErrorCode(status, field = null) {
  if (field) return "invalid_field";
  return ({
    400: "invalid_request",
    401: "auth_required",
    403: "access_denied",
    404: "not_found",
    409: "conflict",
    410: "expired",
    413: "payload_too_large",
    422: "invalid_request",
    429: "rate_limited",
    502: "upstream_error",
    503: "service_unavailable",
    504: "timeout",
  })[status] || (status >= 500 ? "server_error" : "request_failed");
}
function createSupabase(env = process.env, request = fetch) {
  const url = env.SUPABASE_URL?.replace(/\/$/, "");
  const key = env.SUPABASE_ANON_KEY;
  const configured = Boolean(url && key);
  async function call(
    path,
    { token, method = "GET", body, service = false, extraHeaders = {} } = {},
  ) {
    if (!configured || (service && !env.SUPABASE_SERVICE_ROLE_KEY))
      throw new ApiError(503, "Database is not configured.");
    const headers = {
      apikey: service ? env.SUPABASE_SERVICE_ROLE_KEY : key,
      "Content-Type": "application/json",
      ...extraHeaders,
    };
    if (token) headers.Authorization = "Bearer " + token;
    // Service-role calls are restricted to server-validated quote and onboarding data.
    if (service && env.SUPABASE_SERVICE_ROLE_KEY.startsWith("ey"))
      headers.Authorization = "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY;
    let response;
    try {
      response = await request(url + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ApiError(503, "Database connection unavailable.");
    }
    let data;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) {
      // Preserve actionable Postgres validation errors instead of disguising
      // them as a generic service outage (notably seasonal-icon scheduling).
      if (["P0001", "23514", "23505", "22P02", "23P01"].includes(data?.code))
        throw new ApiError(
          409,
          typeof data?.message === "string" ? data.message.slice(0, 240) : "The requested change conflicts with existing data.",
          null,
          data?.code,
        );
      if (data?.code === "42501")
        throw new ApiError(403, "The requested change is not allowed.", null, data.code);
      if (data?.code === "PGRST202")
        throw new ApiError(503, "Seasonal scheduling is not installed in the database yet. Apply the FAMIPAY seasonal-icons migration, then retry.", null, data.code);
      if (data?.code === "PGRST205")
        throw new ApiError(503, "The seasonal icon database table is missing. Apply the FAMIPAY seasonal-icons migration, then retry.", null, data.code);
      if (data?.code === "PGRST204")
        throw new ApiError(503, "The seasonal icon database schema is out of date. Refresh the database API schema and retry.", null, data.code);
      throw new ApiError(
        response.status === 401 ? 401 : 503,
        response.status === 401
          ? "Please sign in again."
          : "Database request unavailable. Check the database connection and migration status.",
      );
    }
    return data;
  }
  return {
    configured,
    url,
    key,
    call,
    rows: (table, query, token, service = false) =>
      call("/rest/v1/" + table + "?" + query, { token, service }),
    rpc: (name, body, token, service = false) =>
      call("/rest/v1/rpc/" + name, { method: "POST", body, token, service }),
    async authenticate(token) {
      if (!token || token.length > 10000)
        throw new ApiError(401, "Please sign in.");
      const user = await call("/auth/v1/user", { token });
      if (!user?.id) throw new ApiError(401, "Please sign in again.");
      const profilePath =
        "/rest/v1/profiles?id=eq." + encodeURIComponent(user.id) + "&select=*";
      let profiles = await call(
        profilePath,
        { token },
      );
      let profile = profiles?.[0];
      if (!profile && (user.email_confirmed_at || user.phone_confirmed_at)) {
        const metadataName = user.user_metadata?.name;
        const name =
          typeof metadataName === "string" ? metadataName.trim().slice(0, 100) : "";
        await call("/rest/v1/profiles?on_conflict=id", {
          method: "POST",
          body: {
            id: user.id,
            name,
            phone: user.phone || null,
            role: "customer",
            active: true,
          },
          service: true,
          extraHeaders: {
            Prefer: "resolution=ignore-duplicates,return=minimal",
          },
        });
        profiles = await call(profilePath, { service: true });
        profile = profiles?.[0];
      }
      if (!profile?.active)
        throw new ApiError(403, "Account access is disabled.");
      return {
        ...profile,
        email: user.email || null,
        email_verified: Boolean(user.email_confirmed_at),
        phone_verified: Boolean(user.phone_confirmed_at),
      };
    },
  };
}
module.exports = { createSupabase, ApiError, apiErrorCode };
