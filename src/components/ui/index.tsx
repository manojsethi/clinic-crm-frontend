import React from "react";
import { Avatar, Skeleton } from "antd";
import { avatarColors, initials } from "../../utils/format";
import { AnimatedNumber } from "./AnimatedNumber";
import { Sparkline } from "../charts";
export { AnimatedNumber };

/* ------------------------------------------------------------------ */
/* Brand                                                               */
/* ------------------------------------------------------------------ */

export const BrandMark: React.FC<{ size?: number; className?: string }> = ({
  size = 36,
  className = "",
}) => {
  // Unique gradient id per instance: a shared id breaks when the first
  // instance in the DOM is hidden (e.g. desktop-only brand panel on mobile).
  const gradId = `brand-g-${React.useId().replace(/:/g, "")}`;
  return (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    className={className}
    aria-hidden
  >
    <defs>
      <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#2dd4bf" />
        <stop offset="1" stopColor="#0f766e" />
      </linearGradient>
    </defs>
    <rect width="32" height="32" rx="9" fill={`url(#${gradId})`} />
    <path d="M13.5 8h5v5.5H24v5h-5.5V24h-5v-5.5H8v-5h5.5z" fill="#fff" />
  </svg>
  );
};

export const Brand: React.FC<{
  dark?: boolean;
  compact?: boolean;
  subtitle?: string;
}> = ({ dark, compact, subtitle = "Patient intake platform" }) => (
  <div className="flex items-center gap-3">
    <BrandMark size={compact ? 32 : 38} />
    {!compact && (
      <div className="leading-tight">
        <div
          className={`text-[15px] font-bold tracking-tight ${
            dark ? "text-white" : "text-slate-900"
          }`}
        >
          Clinic CRM
        </div>
        <div
          className={`text-[11.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}
        >
          {subtitle}
        </div>
      </div>
    )}
  </div>
);

/* ------------------------------------------------------------------ */
/* Page header                                                         */
/* ------------------------------------------------------------------ */

export const PageHeader: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
}> = ({ title, subtitle, actions, eyebrow }) => (
  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
      <h1 className="m-0 text-[28px] font-extrabold tracking-tight text-slate-900">
        {title}
      </h1>
      {subtitle && (
        <p className="m-0 mt-1 text-[14.5px] text-slate-500">{subtitle}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/* ------------------------------------------------------------------ */
/* Stat card                                                           */
/* ------------------------------------------------------------------ */

const tones = {
  teal: "bg-teal-50 text-teal-700 ring-teal-100",
  blue: "bg-blue-50 text-blue-700 ring-blue-100",
  violet: "bg-violet-50 text-violet-700 ring-violet-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
  rose: "bg-rose-50 text-rose-700 ring-rose-100",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
} as const;
export type Tone = keyof typeof tones;

export const StatCard: React.FC<{
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  tone?: Tone;
  hint?: React.ReactNode;
  loading?: boolean;
  onClick?: () => void;
  trend?: number[];
  delta?: number | null;
}> = ({ label, value, icon, tone = "teal", hint, loading, onClick, trend, delta }) => (
  <div
    onClick={onClick}
    className={`surface surface-hover group relative overflow-hidden p-5 ${onClick ? "cursor-pointer" : ""}`}
  >
    <div className="flex items-center gap-3">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl text-lg ring-1 ${tones[tone]}`}
      >
        {icon}
      </div>
      <div className="text-[13px] font-medium text-slate-500">{label}</div>
    </div>
    <div className="mt-4 flex items-end justify-between gap-2">
      <div className="font-display text-[32px] font-bold leading-none tracking-tight text-slate-900">
        {loading ? (
          <Skeleton.Button active size="small" style={{ width: 64, height: 30 }} />
        ) : typeof value === "number" ? (
          <AnimatedNumber value={value} />
        ) : (
          value
        )}
      </div>
      {trend && !loading && <Sparkline data={trend} id={label.replace(/\W/g, "")} />}
    </div>
    <div className="mt-3 flex items-center gap-2 whitespace-nowrap text-[12.5px]">
      {delta != null && !loading && (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${
            delta >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}
        >
          {delta >= 0 ? "↑" : "↓"} {Math.abs(delta)}%
        </span>
      )}
      {hint && <span className="truncate text-slate-500">{hint}</span>}
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* Section card                                                        */
/* ------------------------------------------------------------------ */

export const Section: React.FC<{
  title?: React.ReactNode;
  icon?: React.ReactNode;
  extra?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}> = ({ title, icon, extra, description, children, className = "", bodyClassName = "p-5" }) => (
  <section className={`surface overflow-hidden ${className}`}>
    {(title || extra) && (
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          {icon && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h3 className="m-0 truncate text-[15px] font-semibold text-slate-900">
              {title}
            </h3>
            {description && (
              <p className="m-0 text-[12.5px] text-slate-500">{description}</p>
            )}
          </div>
        </div>
        {extra}
      </header>
    )}
    <div className={bodyClassName}>{children}</div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Person avatar                                                       */
/* ------------------------------------------------------------------ */

export const PersonAvatar: React.FC<{ name?: string; size?: number }> = ({
  name,
  size = 36,
}) => {
  const { bg, fg } = avatarColors(name);
  return (
    <Avatar
      size={size}
      style={{
        background: bg,
        color: fg,
        fontWeight: 600,
        fontSize: size * 0.38,
        flexShrink: 0,
      }}
    >
      {initials(name)}
    </Avatar>
  );
};

/* ------------------------------------------------------------------ */
/* Status pill                                                         */
/* ------------------------------------------------------------------ */

export const StatusPill: React.FC<{
  ok: boolean;
  okLabel?: string;
  badLabel?: string;
  dark?: boolean;
}> = ({ ok, okLabel = "Live", badLabel = "Offline", dark }) => (
  <span
    className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12.5px] font-medium ring-1 ${
      ok
        ? dark
          ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30"
          : "bg-emerald-50 text-emerald-700 ring-emerald-200"
        : dark
        ? "bg-rose-400/10 text-rose-300 ring-rose-400/30"
        : "bg-rose-50 text-rose-700 ring-rose-200"
    }`}
  >
    <span
      className={`h-2 w-2 rounded-full ${ok ? "live-dot bg-emerald-500" : "bg-rose-500"}`}
    />
    {ok ? okLabel : badLabel}
  </span>
);

/* ------------------------------------------------------------------ */
/* Empty / info states                                                 */
/* ------------------------------------------------------------------ */

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl text-slate-400">
      {icon}
    </div>
    <div className="text-[15px] font-semibold text-slate-800">{title}</div>
    {description && (
      <div className="mt-1 max-w-sm text-[13.5px] text-slate-500">{description}</div>
    )}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const Field: React.FC<{
  label: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}> = ({ label, children, icon }) => (
  <div>
    <div className="mb-1 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-slate-400">
      {icon}
      {label}
    </div>
    <div className="text-[14.5px] text-slate-800">{children || <span className="text-slate-400">—</span>}</div>
  </div>
);

/** Full-screen centered message shell used for public pages (patient-facing). */
export const PublicShell: React.FC<{ children: React.ReactNode; right?: React.ReactNode }> = ({
  children,
  right,
}) => (
  <div className="soft-canvas flex min-h-screen flex-col">
    <header className="sticky top-0 z-10 border-b border-slate-200/70 bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Brand />
        {right}
      </div>
    </header>
    <main className="flex-1">{children}</main>
    <footer className="py-6 text-center text-[12.5px] text-slate-400">
      Your information is encrypted and used for medical purposes only.
    </footer>
  </div>
);

export const CenterCard: React.FC<{
  icon: React.ReactNode;
  tone?: Tone;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ icon, tone = "teal", title, description, children }) => (
  <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center animate-fade-up">
    <div
      className={`mb-5 flex h-16 w-16 items-center justify-center rounded-2xl text-3xl ring-1 ${tones[tone]}`}
    >
      {icon}
    </div>
    <h2 className="m-0 text-2xl font-bold tracking-tight text-slate-900">{title}</h2>
    {description && <p className="m-0 mt-2 text-[15px] text-slate-500">{description}</p>}
    {children && <div className="mt-6 w-full">{children}</div>}
  </div>
);
