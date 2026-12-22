import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Button, Table, Tag, Tooltip, Segmented, Skeleton } from "antd";
import {
  ReloadOutlined,
  SolutionOutlined,
  CalendarOutlined,
  RiseOutlined,
  QrcodeOutlined,
  TeamOutlined,
  FolderOpenOutlined,
  ArrowRightOutlined,
  TabletOutlined,
  FormOutlined,
  MedicineBoxOutlined,
  InboxOutlined,
  LineChartOutlined,
  PieChartOutlined,
  TrophyOutlined,
  BugOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { useAuth } from "../context/AuthContext";
import { adminService, registrationService, DashboardStats, errorLogService } from "../services/api";
import { Registration } from "../types";
import { StatCard, Section, PersonAvatar, EmptyState, AnimatedNumber } from "../components/ui";
import { RegistrationsAreaChart, SplitBar, RankedBars, DayPoint } from "../components/charts";
import { ageInDays, formatAge, greeting } from "../utils/format";

dayjs.extend(relativeTime);

const WINDOW_DAYS = 14;

const flowSteps = [
  { icon: <TabletOutlined />, title: "Start a session", text: "Admin pairs a clinic device with a doctor." },
  { icon: <QrcodeOutlined />, title: "Patient scans", text: "The device shows a one-time QR code." },
  { icon: <FormOutlined />, title: "Self registration", text: "Patient fills the form on their phone." },
  { icon: <MedicineBoxOutlined />, title: "Doctor reviews", text: "Doctor opens the record and adds advice." },
];

const pct = (cur: number, prev: number): number | null =>
  prev === 0 ? (cur === 0 ? 0 : null) : Math.round(((cur - prev) / prev) * 100);

export const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isDoctor = user?.role === "doctor";
  const isAdmin = user?.role === "admin";
  const canOpenDetail = isAdmin || isDoctor;

  const [stats, setStats] = useState<Partial<DashboardStats>>({});
  const [windowRegs, setWindowRegs] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<7 | 14>(14);
  const [setup, setSetup] = useState<{ doctors: number; devices: number } | null>(null);
  const [problems, setProblems] = useState<{ total: number; client: number; server: number; network: number } | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const since = dayjs().subtract(WINDOW_DAYS - 1, "day").startOf("day").toISOString();
      const windowParams = { startDate: since, limit: 1000 };
      if (isDoctor) {
        const [all, win] = await Promise.all([
          registrationService.getRegistrationsByDoctor(user.id, { limit: 1 }),
          registrationService.getRegistrationsByDoctor(user.id, windowParams),
        ]);
        setWindowRegs(win.registrations);
        setStats({ totalRegistrations: all.pagination?.total ?? 0 });
      } else {
        const [s, win, docs, devs] = await Promise.all([
          adminService.getStats().catch(() => ({} as DashboardStats)),
          registrationService.getRegistrations(windowParams),
          isAdmin ? adminService.getUsers({ role: "doctor", limit: 1 }).catch(() => null) : null,
          isAdmin ? adminService.getDevices({ limit: 1 }).catch(() => null) : null,
        ]);
        if (isAdmin) {
          errorLogService.summary().then((r) => setProblems(r.last24h)).catch(() => undefined);
        }
        setStats(s);
        setWindowRegs(win.registrations);
        if (isAdmin && docs && devs) {
          setSetup({
            doctors: docs.pagination?.total ?? docs.users?.length ?? 0,
            devices: devs.pagination?.total ?? devs.devices?.length ?? 0,
          });
        }
      }
    } catch {
      // widgets fall back to empty states
    } finally {
      setLoading(false);
    }
  }, [user, isDoctor, isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  /* ---- derived analytics from the 14-day window ---- */
  const analytics = useMemo(() => {
    const days: DayPoint[] = [];
    const byDay = new Map<string, number>();
    windowRegs.forEach((r) => {
      const k = dayjs(r.createdAt).format("YYYY-MM-DD");
      byDay.set(k, (byDay.get(k) ?? 0) + 1);
    });
    for (let i = WINDOW_DAYS - 1; i >= 0; i--) {
      const d = dayjs().subtract(i, "day");
      days.push({
        date: d.format("ddd, D MMM"),
        label: i === 0 ? "Today" : d.format("D MMM"),
        count: byDay.get(d.format("YYYY-MM-DD")) ?? 0,
      });
    }
    const counts = days.map((d) => d.count);
    const today = counts[counts.length - 1];
    const yesterday = counts[counts.length - 2];
    const thisWeek = counts.slice(-7).reduce((a, b) => a + b, 0);
    const lastWeek = counts.slice(0, 7).reduce((a, b) => a + b, 0);

    const sex = { Male: 0, Female: 0, Other: 0 } as Record<string, number>;
    const doctors = new Map<string, number>();
    windowRegs.forEach((r) => {
      sex[r.sex] = (sex[r.sex] ?? 0) + 1;
      const name = r.doctorId?.username ? `Dr. ${r.doctorId.username}` : "Unassigned";
      doctors.set(name, (doctors.get(name) ?? 0) + 1);
    });
    const topDoctors = [...doctors.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
    const peak = days.reduce((m, d) => (d.count > m.count ? d : m), days[0]);

    return { days, counts, today, yesterday, thisWeek, lastWeek, sex, topDoctors, peak };
  }, [windowRegs]);

  const recent = windowRegs.slice(0, 6);
  const chartData = range === 7 ? analytics.days.slice(-7) : analytics.days;
  const todayCount = isDoctor ? analytics.today : stats.todayRegistrations ?? analytics.today;
  const weekCount = isDoctor ? analytics.thisWeek : stats.weekRegistrations ?? analytics.thisWeek;

  const quickActions = [
    ...(isAdmin ? [{ icon: <QrcodeOutlined />, title: "Start intake session", text: "Pair a device & doctor", to: "/scan" }] : []),
    { icon: <SolutionOutlined />, title: isDoctor ? "My patients" : "Patient registrations", text: "Search & open records", to: "/registrations" },
    ...(isAdmin || isDoctor ? [{ icon: <FolderOpenOutlined />, title: "Files & QR codes", text: "Share handouts", to: "/file-manager" }] : []),
    ...(isAdmin ? [{ icon: <TeamOutlined />, title: "Staff & doctors", text: "Manage accounts", to: "/users" }] : []),
  ];

  return (
    <div className="space-y-6">
      {/* ---------------- Hero ---------------- */}
      <section className="hero-gradient relative overflow-hidden rounded-[24px] p-6 text-white shadow-[0_30px_60px_-30px_rgba(14,116,144,0.6)] sm:p-8 lg:p-10">
        <div className="grid-pattern pointer-events-none absolute inset-0 opacity-30" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-10 -top-10 h-52 w-52 rounded-full border border-white/10" />

        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-[1fr_auto]">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[12px] font-medium text-teal-50 ring-1 ring-white/15">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-300" />
              {dayjs().format("dddd, D MMMM")}
            </div>
            <h1 className="m-0 text-[30px] font-extrabold leading-tight text-white sm:text-[38px]">
              {greeting()}, {isDoctor ? "Dr. " : ""}
              <span className="capitalize">{user?.username}</span>
            </h1>
            <p className="m-0 mt-2 max-w-xl text-[15.5px] text-teal-50/85">
              {loading ? (
                "Loading today's activity…"
              ) : (
                <>
                  <b className="text-white">{todayCount}</b> {todayCount === 1 ? "patient has" : "patients have"} checked in
                  today{isDoctor ? " for you" : ""}.{" "}
                  {analytics.peak?.count > 0 && (
                    <>Busiest day this fortnight: <b className="text-white">{analytics.peak.date}</b>.</>
                  )}
                </>
              )}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {isAdmin ? (
                <Button
                  size="large"
                  icon={<QrcodeOutlined />}
                  onClick={() => navigate("/scan")}
                  className="!border-0 !bg-white !font-semibold !text-teal-800 hover:!bg-teal-50"
                >
                  Start intake session
                </Button>
              ) : (
                <Button
                  size="large"
                  icon={<SolutionOutlined />}
                  onClick={() => navigate("/registrations")}
                  className="!border-0 !bg-white !font-semibold !text-teal-800 hover:!bg-teal-50"
                >
                  {isDoctor ? "Open my patients" : "View patients"}
                </Button>
              )}
              <Button
                size="large"
                icon={<ReloadOutlined />}
                onClick={load}
                loading={loading}
                className="glass !text-white hover:!bg-white/15"
              >
                Refresh
              </Button>
            </div>
          </div>

          {/* glass summary */}
          <div className="glass hidden w-[300px] rounded-2xl p-5 lg:block">
            <div className="text-[12px] font-medium uppercase tracking-wider text-teal-100/80">Last 7 days</div>
            <div className="mt-1 flex items-end gap-2">
              <span className="font-display text-[44px] font-extrabold leading-none">
                {loading ? "—" : <AnimatedNumber value={weekCount} />}
              </span>
              <span className="mb-1.5 text-[13px] text-teal-50/80">check-ins</span>
            </div>
            <div className="mt-4 flex h-16 items-end gap-1.5">
              {analytics.counts.slice(-7).map((c, i, arr) => {
                const max = Math.max(...arr, 1);
                return (
                  <Tooltip key={i} title={`${analytics.days.slice(-7)[i].date}: ${c}`}>
                    <div className="flex-1 rounded-t-md bg-white/15" style={{ height: "100%", display: "flex", alignItems: "flex-end" }}>
                      <div
                        className={`w-full rounded-md ${i === arr.length - 1 ? "bg-emerald-300" : "bg-white/70"}`}
                        style={{ height: `${Math.max(6, (c / max) * 100)}%`, transition: "height .6s" }}
                      />
                    </div>
                  </Tooltip>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-teal-50/70">
              {analytics.days.slice(-7).map((d) => (
                <span key={d.date}>{d.date.slice(0, 2)}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Problems in the last 24h (admin) ---------------- */}
      {isAdmin && problems && problems.total > 0 && (
        <button
          onClick={() => navigate("/error-logs")}
          className="flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-left transition hover:bg-rose-50"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-lg text-rose-600">
            <BugOutlined />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-semibold text-rose-900">
              {problems.total} {problems.total === 1 ? "problem" : "problems"} in the last 24 hours
            </span>
            <span className="block text-[13px] text-rose-800/80">
              {problems.client} on phones/computers · {problems.server} on the server
              {problems.network > 0 && ` · ${problems.network} connection issues`}
            </span>
          </span>
          <span className="whitespace-nowrap text-[13px] font-semibold text-rose-700">
            View error log <ArrowRightOutlined />
          </span>
        </button>
      )}

      {/* ---------------- First-run setup checklist (admin) ---------------- */}
      {isAdmin && setup && !loading && (setup.doctors === 0 || setup.devices === 0 || !stats.totalRegistrations) && (() => {
        const tasks = [
          { done: setup.doctors > 0, title: "Add a doctor", text: "Patients are registered under a doctor.", to: "/users", cta: "Add doctor" },
          { done: setup.devices > 0, title: "Register a device", text: "The tablet or screen that shows the QR code.", to: "/devices", cta: "Add device" },
          { done: (stats.totalRegistrations ?? 0) > 0, title: "Start your first intake session", text: "Pair the device with a doctor and let a patient scan.", to: "/scan", cta: "Start session" },
        ];
        const doneCount = tasks.filter((t) => t.done).length;
        const nextIdx = tasks.findIndex((t) => !t.done);
        return (
          <section className="surface overflow-hidden">
            <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="m-0 text-[16px] font-semibold text-slate-900">Get your clinic ready</h3>
                <p className="m-0 text-[13px] text-slate-500">Finish these steps once, then patients can start checking in.</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-teal-500 transition-[width]" style={{ width: `${(doneCount / tasks.length) * 100}%` }} />
                </div>
                <span className="text-[13px] font-semibold text-slate-700">{doneCount}/{tasks.length} done</span>
              </div>
            </div>
            <ol className="m-0 grid list-none grid-cols-1 gap-0 p-0 md:grid-cols-3">
              {tasks.map((t, i) => (
                <li
                  key={t.title}
                  className={`flex gap-3 border-slate-100 p-5 md:border-l md:first:border-l-0 ${i === nextIdx ? "bg-teal-50/50" : ""}`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${
                      t.done ? "bg-teal-600 text-white" : i === nextIdx ? "bg-white text-teal-700 ring-2 ring-teal-500" : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {t.done ? "✓" : i + 1}
                  </span>
                  <div className="min-w-0">
                    <div className={`text-[14px] font-semibold ${t.done ? "text-slate-400 line-through" : "text-slate-900"}`}>{t.title}</div>
                    <div className="text-[12.5px] text-slate-500">{t.text}</div>
                    {!t.done && (
                      <Button
                        size="small"
                        type={i === nextIdx ? "primary" : "default"}
                        className="!mt-2"
                        onClick={() => navigate(t.to)}
                      >
                        {t.cta} <ArrowRightOutlined />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        );
      })()}

      {/* ---------------- KPIs ---------------- */}
      <div className="stagger grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Today"
          value={todayCount}
          icon={<CalendarOutlined />}
          tone="teal"
          loading={loading}
          delta={pct(analytics.today, analytics.yesterday)}
          hint="vs yesterday"
          trend={analytics.counts.slice(-7)}
        />
        <StatCard
          label="This week"
          value={weekCount}
          icon={<RiseOutlined />}
          tone="blue"
          loading={loading}
          delta={pct(analytics.thisWeek, analytics.lastWeek)}
          hint="vs last week"
          trend={analytics.counts}
        />
        <StatCard
          label={isDoctor ? "All my patients" : "Total patients"}
          value={stats.totalRegistrations ?? 0}
          icon={<SolutionOutlined />}
          tone="violet"
          loading={loading}
          hint="All time"
          onClick={() => navigate("/registrations")}
        />
        {isDoctor ? (
          <StatCard
            label="Awaiting advice"
            value={windowRegs.filter((r) => !r.doctorAdvice).length}
            icon={<MedicineBoxOutlined />}
            tone="amber"
            loading={loading}
            hint="Last 14 days"
            onClick={() => navigate("/registrations")}
          />
        ) : (
          <StatCard
            label="Forms in progress"
            value={stats.validTokens ?? 0}
            icon={<QrcodeOutlined />}
            tone="amber"
            loading={loading}
            hint={`${(stats.consumedTokens ?? 0).toLocaleString()} scans in total`}
          />
        )}
      </div>

      {/* ---------------- Charts ---------------- */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Section
          className="xl:col-span-2"
          title="Check-ins over time"
          description="Patient registrations per day"
          icon={<LineChartOutlined />}
          extra={
            <Segmented
              size="small"
              value={range}
              onChange={(v) => setRange(v as 7 | 14)}
              options={[
                { label: "7 days", value: 7 },
                { label: "14 days", value: 14 },
              ]}
            />
          }
        >
          {loading ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : (
            <>
              <div className="mb-2 flex items-baseline gap-2">
                <span className="font-display text-[26px] font-bold text-slate-900">
                  {chartData.reduce((a, b) => a + b.count, 0)}
                </span>
                <span className="text-[13px] text-slate-500">patients in the last {range} days</span>
              </div>
              <RegistrationsAreaChart data={chartData} />
            </>
          )}
        </Section>

        <div className="grid grid-cols-1 gap-6">
          <Section title="Patient mix" description="By sex · last 14 days" icon={<PieChartOutlined />}>
            {loading ? (
              <Skeleton active paragraph={{ rows: 2 }} />
            ) : (
              <SplitBar
                items={["Male", "Female", "Other"].map((k) => ({ label: k, value: analytics.sex[k] ?? 0 }))}
              />
            )}
          </Section>
          {!isDoctor ? (
            <Section title="Busiest doctors" description="Check-ins · last 14 days" icon={<TrophyOutlined />}>
              {loading ? <Skeleton active paragraph={{ rows: 3 }} /> : <RankedBars items={analytics.topDoctors} />}
            </Section>
          ) : (
            <Section title="Quick actions" icon={<ArrowRightOutlined />} bodyClassName="p-2">
              {quickActions.map((a) => (
                <button
                  key={a.to}
                  onClick={() => navigate(a.to)}
                  className="group flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 bg-transparent p-3 text-left transition hover:bg-slate-50"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">{a.icon}</span>
                  <span className="flex-1">
                    <span className="block text-[14px] font-semibold text-slate-900">{a.title}</span>
                    <span className="block text-[12.5px] text-slate-500">{a.text}</span>
                  </span>
                  <ArrowRightOutlined className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-teal-600" />
                </button>
              ))}
            </Section>
          )}
        </div>
      </div>

      {/* ---------------- Recent + flow ---------------- */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Section
          className="xl:col-span-2"
          title="Recent check-ins"
          description="Latest patients to register"
          icon={<SolutionOutlined />}
          bodyClassName=""
          extra={
            <Button type="link" onClick={() => navigate("/registrations")} className="!px-0">
              View all <ArrowRightOutlined />
            </Button>
          }
        >
          <Table<Registration>
            rowKey="_id"
            loading={loading}
            dataSource={recent}
            pagination={false}
            size="middle"
            scroll={{ x: 560 }}
            locale={{
              emptyText: (
                <EmptyState
                  icon={<InboxOutlined />}
                  title="No check-ins in the last 14 days"
                  description={isAdmin ? "Start an intake session so patients can scan and register." : "New patients will appear here."}
                  action={isAdmin && <Button type="primary" onClick={() => navigate("/scan")}>Start intake session</Button>}
                />
              ),
            }}
            rowClassName={() => (canOpenDetail ? "clickable-row" : "")}
            onRow={(r) => ({ onClick: () => canOpenDetail && navigate(`/registration-detail/${r._id}`) })}
            columns={[
              {
                title: "Patient",
                key: "name",
                render: (_, r) => (
                  <div className="flex items-center gap-3">
                    <PersonAvatar name={r.name} />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{r.name}</div>
                      <div className="text-xs text-slate-500">{formatAge(ageInDays(r))} · {r.sex}</div>
                    </div>
                  </div>
                ),
              },
              ...(!isDoctor
                ? [{
                    title: "Doctor",
                    key: "doctor",
                    render: (_: any, r: Registration) =>
                      r.doctorId?.username ? <span className="text-slate-700">Dr. {r.doctorId.username}</span> : <Tag>Unassigned</Tag>,
                  }]
                : [{
                    title: "Status",
                    key: "status",
                    render: (_: any, r: Registration) =>
                      r.doctorAdvice ? <Tag color="green" className="!rounded-full">Advised</Tag> : <Tag color="gold" className="!rounded-full">Awaiting advice</Tag>,
                  }]),
              {
                title: "Concern",
                dataIndex: "symptoms",
                ellipsis: true,
                render: (s: string) => <span className="text-slate-600">{s || "—"}</span>,
              },
              {
                title: "Checked in",
                dataIndex: "createdAt",
                width: 130,
                render: (d: string) => (
                  <Tooltip title={dayjs(d).format("D MMM YYYY, h:mm A")}>
                    <span className="text-slate-500">{dayjs(d).fromNow()}</span>
                  </Tooltip>
                ),
              },
            ]}
          />
        </Section>

        <Section title="How patient intake works" icon={<QrcodeOutlined />}>
          <ol className="m-0 list-none space-y-5 p-0">
            {flowSteps.map((s, i) => (
              <li key={s.title} className="relative flex gap-3">
                {i < flowSteps.length - 1 && (
                  <span className="absolute left-[17px] top-10 h-[calc(100%-16px)] w-px bg-gradient-to-b from-teal-200 to-transparent" />
                )}
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-50 to-teal-100 text-teal-700 ring-1 ring-teal-200">
                  {s.icon}
                </span>
                <div className="pt-0.5">
                  <div className="text-[13.5px] font-semibold text-slate-900">{i + 1}. {s.title}</div>
                  <div className="text-[12.5px] text-slate-500">{s.text}</div>
                </div>
              </li>
            ))}
          </ol>
          {isAdmin && (
            <Button block className="!mt-6" icon={<QrcodeOutlined />} onClick={() => navigate("/scan")}>
              Start a session now
            </Button>
          )}
        </Section>
      </div>
    </div>
  );
};
