// In-memory fixed-window failure counter. Counts reset when the server restarts.
export function failureLimiter({ max, windowMs }) {
  const hits = new Map(); // key -> { count, resetAt }
  const live = (key) => {
    const h = hits.get(key);
    if (h && h.resetAt <= Date.now()) {
      hits.delete(key);
      return undefined;
    }
    return h;
  };
  // Drop expired keys so the map does not grow without bound.
  setInterval(() => { for (const key of hits.keys()) live(key); }, windowMs).unref();

  return {
    // Seconds until the key may try again, or 0 if it is not blocked.
    retryAfter(key) {
      const h = live(key);
      return h && h.count >= max ? Math.ceil((h.resetAt - Date.now()) / 1000) : 0;
    },
    fail(key) {
      const h = live(key);
      if (h) h.count++;
      else hits.set(key, { count: 1, resetAt: Date.now() + windowMs });
    },
    reset(key) { hits.delete(key); },
  };
}
