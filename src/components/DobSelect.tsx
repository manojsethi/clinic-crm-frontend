import React, { useEffect, useMemo, useState } from "react";
import dayjs, { Dayjs } from "dayjs";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Date of birth as three native dropdowns (Day / Month / Year).
 * On phones these open the OS scroll-wheel, which is far easier than a
 * calendar for picking a year decades back. Works as an antd Form control:
 * emits a Dayjs once all three parts form a real date, otherwise undefined.
 */
export const DobSelect: React.FC<{
  value?: Dayjs | null;
  onChange?: (v: Dayjs | undefined) => void;
  id?: string;
  status?: "error" | "";
}> = ({ value, onChange, id }) => {
  const [d, setD] = useState<string>("");
  const [m, setM] = useState<string>("");
  const [y, setY] = useState<string>("");

  // Sync from the form (prefill for returning patients)
  useEffect(() => {
    if (value && dayjs(value).isValid()) {
      const v = dayjs(value);
      setD(String(v.date()));
      setM(String(v.month()));
      setY(String(v.year()));
    }
  }, [value]);

  const thisYear = dayjs().year();
  const years = useMemo(
    () => Array.from({ length: thisYear - 1900 + 1 }, (_, i) => String(thisYear - i)),
    [thisYear]
  );
  const daysInMonth =
    m !== "" ? dayjs(`${y || 2000}-${Number(m) + 1}-01`).daysInMonth() : 31;

  const emit = (nd: string, nm: string, ny: string) => {
    if (nd && nm !== "" && ny) {
      const date = dayjs(new Date(Number(ny), Number(nm), Number(nd)));
      onChange?.(date.isValid() ? date : undefined);
    } else {
      onChange?.(undefined);
    }
  };

  const update = (part: "d" | "m" | "y", val: string) => {
    let nd = part === "d" ? val : d;
    const nm = part === "m" ? val : m;
    const ny = part === "y" ? val : y;
    // Keep the day valid when month/year change (e.g. 31 → Feb)
    if (nd && nm !== "") {
      const max = dayjs(`${ny || 2000}-${Number(nm) + 1}-01`).daysInMonth();
      if (Number(nd) > max) nd = String(max);
    }
    setD(nd);
    setM(nm);
    setY(ny);
    emit(nd, nm, ny);
  };

  const cls = (filled: boolean) =>
    `dob-select h-[46px] w-full cursor-pointer appearance-none rounded-[10px] border border-[#dbe2ea] bg-white pl-3.5 pr-8 text-[16px] outline-none transition focus:border-teal-600 focus:shadow-[0_0_0_3px_rgba(13,148,136,0.15)] ${
      filled ? "text-slate-900" : "text-slate-400"
    }`;

  const Chevron = () => (
    <svg className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4z" />
    </svg>
  );

  return (
    <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2" id={id}>
      <label className="relative">
        <span className="sr-only">Day</span>
        <select aria-label="Day of birth" className={cls(!!d)} value={d} onChange={(e) => update("d", e.target.value)}>
          <option value="" disabled>Day</option>
          {Array.from({ length: daysInMonth }, (_, i) => (
            <option key={i + 1} value={String(i + 1)}>{i + 1}</option>
          ))}
        </select>
        <Chevron />
      </label>
      <label className="relative">
        <span className="sr-only">Month</span>
        <select aria-label="Month of birth" className={cls(m !== "")} value={m} onChange={(e) => update("m", e.target.value)}>
          <option value="" disabled>Month</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={String(i)}>{name}</option>
          ))}
        </select>
        <Chevron />
      </label>
      <label className="relative">
        <span className="sr-only">Year</span>
        <select aria-label="Year of birth" className={cls(!!y)} value={y} onChange={(e) => update("y", e.target.value)}>
          <option value="" disabled>Year</option>
          {years.map((yr) => (
            <option key={yr} value={yr}>{yr}</option>
          ))}
        </select>
        <Chevron />
      </label>
    </div>
  );
};
