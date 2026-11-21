function channelLuminance(hex, offset) {
  const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function hasAccessibleContrastOnWhite(color, minimumRatio = 4.5) {
  if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) return false;
  if (!Number.isFinite(minimumRatio) || minimumRatio < 1) return false;
  const luminance =
    0.2126 * channelLuminance(color, 1) +
    0.7152 * channelLuminance(color, 3) +
    0.0722 * channelLuminance(color, 5);
  return 1.05 / (luminance + 0.05) >= minimumRatio;
}
