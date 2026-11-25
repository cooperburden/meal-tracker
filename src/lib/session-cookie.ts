// No server-only/runtime dependencies — safe to import from middleware
// (edge runtime) as well as server actions and Server Components.
export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // 400 days — the max Chrome/Safari allow
