export function canSearchCustomerEmail(role) {
  return role === "owner" || role === "admin";
}

export function sanitizePaymentSearch(value) {
  return String(value ?? "")
    .slice(0, 120)
    .replace(/[^a-z0-9@.+ _-]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function paymentDateCutoff(range, now = Date.now()) {
  if (range === "all") return null;
  if (range !== "7d" && range !== "30d") {
    throw new RangeError("Payment date range must be all, 7d or 30d.");
  }
  const timestamp = typeof now === "number" ? now : new Date(now).getTime();
  if (!Number.isFinite(timestamp)) throw new RangeError("Payment date range requires a valid timestamp.");
  const days = range === "7d" ? 7 : 30;
  return new Date(timestamp - days * 24 * 60 * 60 * 1000).toISOString();
}
