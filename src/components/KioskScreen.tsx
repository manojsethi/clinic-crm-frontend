import React from "react";
import { Button, Spin } from "antd";
import { CameraOutlined, FormOutlined, QrcodeOutlined, TabletOutlined, UserOutlined } from "@ant-design/icons";
import { QRCodeSVG } from "qrcode.react";
import { Brand, StatusPill } from "./ui";

const kioskSteps = [
  { icon: <CameraOutlined />, title: "Open camera", text: "Use your phone's camera app" },
  { icon: <QrcodeOutlined />, title: "Scan the code", text: "Point it at the QR code above" },
  { icon: <FormOutlined />, title: "Fill the form", text: "Takes about 2 minutes" },
];

/**
 * The patient-facing check-in screen: big rotating QR plus instructions.
 * Used by the staff screen (RegistrationSetup) and by a paired counter screen (Kiosk).
 */
export const KioskScreen: React.FC<{
  deviceName?: string | null;
  doctorName?: string | null;
  /** The registration URL to encode; empty while it is being prepared. */
  qrValue: string;
  /** Shown under the spinner while there is no code. */
  statusText: string;
  live: boolean;
  liveBadLabel: string;
  onRetry?: () => void;
  retryLabel?: string;
  /** Extra controls at the top right (e.g. End session). */
  headerActions?: React.ReactNode;
  /** Buttons under the QR code. */
  qrActions?: React.ReactNode;
  /** Strip under the top bar (e.g. "session ends in 10 min"). */
  notice?: React.ReactNode;
}> = ({ deviceName, doctorName, qrValue, statusText, live, liveBadLabel, onRetry, retryLabel = "Retry", headerActions, qrActions, notice }) => (
  <div className="brand-gradient relative flex min-h-screen flex-col overflow-hidden text-white">
    <div className="grid-pattern pointer-events-none absolute inset-0 opacity-40" />

    {/* Top bar */}
    <header className="relative z-10 border-b border-white/10 bg-white/[0.03] backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Brand dark subtitle="Patient self check-in" />
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {deviceName && (
            <span className="hidden items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-[12.5px] text-slate-300 ring-1 ring-white/10 md:inline-flex">
              <TabletOutlined /> {deviceName}
            </span>
          )}
          <StatusPill dark ok={live} okLabel="Session live" badLabel={liveBadLabel} />
          {headerActions}
        </div>
      </div>
    </header>

    {notice}

    {/* Main */}
    <main className="relative z-10 flex flex-1 items-center">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 px-4 py-10 sm:px-8 lg:grid-cols-2 lg:gap-20">
        {/* Copy */}
        <div className="order-2 text-center lg:order-1 lg:text-left">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-teal-400/10 px-3 py-1 text-[13px] font-medium text-teal-200 ring-1 ring-teal-300/20">
            <UserOutlined /> Seeing Dr. {doctorName || "—"}
          </div>
          <h1 className="m-0 text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl xl:text-6xl">
            Welcome!
            <br />
            <span className="bg-gradient-to-r from-teal-300 to-sky-300 bg-clip-text text-transparent">
              Scan to check in.
            </span>
          </h1>
          <p className="mx-auto m-0 mt-5 max-w-lg text-[17px] leading-relaxed text-slate-300 lg:mx-0">
            Register for your visit from your own phone — no app or account needed.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-3 sm:gap-4">
            {kioskSteps.map((s, i) => (
              <div key={s.title} className="rounded-2xl bg-white/5 p-4 text-left ring-1 ring-white/10">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-400/15 text-lg text-teal-200">
                    {s.icon}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">0{i + 1}</span>
                </div>
                <div className="mt-3 text-[14px] font-semibold text-white">{s.title}</div>
                <div className="mt-0.5 hidden text-[12.5px] text-slate-400 sm:block">{s.text}</div>
              </div>
            ))}
          </div>
        </div>

        {/* QR */}
        <div className="order-1 flex flex-col items-center lg:order-2">
          <div className="relative rounded-[28px] bg-white p-6 shadow-[0_30px_80px_-20px_rgba(20,184,166,0.45)] sm:p-8">
            <div className="relative flex h-[260px] w-[260px] items-center justify-center sm:h-[320px] sm:w-[320px]">
              {qrValue ? (
                <>
                  <QRCodeSVG value={qrValue} size={320} level="H" style={{ width: "100%", height: "100%" }} />
                  <div className="qr-scan-line" />
                </>
              ) : (
                <div className="flex flex-col items-center gap-4 text-center">
                  <Spin size="large" />
                  <div className="text-[14px] font-medium text-slate-600">{statusText}</div>
                  {onRetry && (
                    <Button size="small" onClick={onRetry}>
                      {retryLabel}
                    </Button>
                  )}
                </div>
              )}
            </div>
            {/* corner accents */}
            {[
              "left-3 top-3 border-l-4 border-t-4 rounded-tl-xl",
              "right-3 top-3 border-r-4 border-t-4 rounded-tr-xl",
              "left-3 bottom-3 border-l-4 border-b-4 rounded-bl-xl",
              "right-3 bottom-3 border-r-4 border-b-4 rounded-br-xl",
            ].map((c) => (
              <span key={c} className={`absolute h-8 w-8 border-teal-500 ${c}`} />
            ))}
          </div>

          <div className="mt-6 text-center text-[13px] text-slate-400">
            A new code appears automatically after each registration.
          </div>

          {qrActions && <div className="mt-4 flex flex-wrap justify-center gap-2">{qrActions}</div>}
        </div>
      </div>
    </main>

    <footer className="relative z-10 pb-6 text-center text-[12.5px] text-slate-500">
      Need help? Please ask a member of staff at the front desk.
    </footer>
  </div>
);
