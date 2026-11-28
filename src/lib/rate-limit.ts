// Best-effort per-IP fixed-window limiter.
// shortcut: in-memory, so it is per-serverless-instance and resets on cold start.
// Upgrade to @upstash/ratelimit + Redis for a shared, durable limit in production.

const hits = new Map<string, number[]>();

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  return xff ? xff.split(",")[0].trim() : "local";
}

/** Returns true if this ip is allowed another request in the window. */
export function allow(ip: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear(); // crude guard against unbounded growth
  return true;
}
