import dayjs from "dayjs";

/** Age in days → "3y 2m", "5 months", "12 days" (short) or "3 years 2 months old" (long). */
export const formatAge = (ageInDays: number, variant: "short" | "long" = "short"): string => {
  if (!Number.isFinite(ageInDays) || ageInDays < 0) return "—";
  const years = Math.floor(ageInDays / 365);
  const rem = ageInDays % 365;
  const months = Math.floor(rem / 30);
  const days = rem % 30;

  if (variant === "short") {
    if (years > 0) return months > 0 ? `${years}y ${months}m` : `${years}y`;
    if (months > 0) return days > 0 ? `${months}m ${days}d` : `${months}m`;
    return days <= 0 ? "< 1 day" : `${days}d`;
  }

  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const parts: string[] = [];
  if (years) parts.push(plural(years, "year"));
  if (months) parts.push(plural(months, "month"));
  if (days && !years) parts.push(plural(days, "day"));
  return parts.length ? `${parts.join(" ")} old` : "Less than 1 day old";
};

/** Age in days from a registration (prefers DOB over stored age). */
export const ageInDays = (r: { dob?: string; age?: number }): number =>
  r.dob ? dayjs().diff(dayjs(r.dob), "day") : r.age ?? 0;

export const initials = (name?: string): string => {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
};

export const formatBytes = (bytes?: number): string => {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(n < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
};

export const greeting = (): string => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

/** Deterministic pastel avatar colour from a string. */
const avatarPalette = [
  ["#ccfbf1", "#0f766e"],
  ["#dbeafe", "#1d4ed8"],
  ["#ede9fe", "#6d28d9"],
  ["#fce7f3", "#be185d"],
  ["#fef3c7", "#b45309"],
  ["#dcfce7", "#15803d"],
  ["#e0f2fe", "#0369a1"],
];
export const avatarColors = (seed = ""): { bg: string; fg: string } => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const [bg, fg] = avatarPalette[h % avatarPalette.length];
  return { bg, fg };
};

export const roleMeta: Record<string, { label: string; color: string; description: string }> = {
  admin: { label: "Admin", color: "magenta", description: "Full access: staff, devices, intake sessions & files" },
  doctor: { label: "Doctor", color: "cyan", description: "Sees assigned patients, writes advice, manages files" },
  staff: { label: "Staff", color: "geekblue", description: "Front desk: views patient registrations" },
};

export const isMac =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
