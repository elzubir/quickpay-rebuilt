/**
 * Validate profile fields before they are written to the personal profile row.
 * Plain JavaScript keeps this helper directly testable with node:test.
 */
export function normaliseProfilePatch(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Enter valid profile details." };
  }

  const allowed = new Set(["fullName", "phone", "timezone"]);
  if (Object.keys(input).some((key) => !allowed.has(key))) {
    return { ok: false, error: "Only name, phone number and time zone can be changed here." };
  }

  const fullName = typeof input.fullName === "string"
    ? input.fullName.trim().replace(/\s+/g, " ")
    : "";
  if (fullName.length < 2 || fullName.length > 100) {
    return { ok: false, error: "Your name must be between 2 and 100 characters." };
  }

  let phone = null;
  if (input.phone !== undefined && input.phone !== null) {
    if (typeof input.phone !== "string") {
      return { ok: false, error: "Enter a valid phone number." };
    }
    phone = input.phone.trim().replace(/\s+/g, " ");
    if (
      phone.length > 40 ||
      (phone && !/^[+0-9(). -]+$/.test(phone)) ||
      (phone && phone.replace(/\D/g, "").length < 7)
    ) {
      return { ok: false, error: "Enter a phone number with at least 7 digits." };
    }
    if (!phone) phone = null;
  }

  const timezone = typeof input.timezone === "string" ? input.timezone.trim() : "";
  if (timezone.length < 1 || timezone.length > 64) {
    return { ok: false, error: "Choose a valid time zone." };
  }
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: timezone }).format(new Date(0));
  } catch {
    return { ok: false, error: "Choose a valid time zone." };
  }

  return { ok: true, value: { fullName, phone, timezone } };
}
