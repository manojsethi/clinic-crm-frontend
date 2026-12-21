import React, { useState } from "react";
import { Form, Input, Button, Alert } from "antd";
import {
  UserOutlined,
  LockOutlined,
  QrcodeOutlined,
  ThunderboltOutlined,
  SafetyCertificateOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";
import { useAuth } from "../context/AuthContext";
import { useNavigate, useLocation } from "react-router-dom";
import { LoginRequest } from "../types";
import useApp from "antd/es/app/useApp";
import { Brand } from "../components/ui";

const features = [
  {
    icon: <QrcodeOutlined />,
    title: "QR self check-in",
    text: "Patients scan a code at the device and fill their own intake form.",
  },
  {
    icon: <ThunderboltOutlined />,
    title: "Real-time sessions",
    text: "Each device is paired with a doctor; new codes appear instantly.",
  },
  {
    icon: <SafetyCertificateOutlined />,
    title: "Role-based access",
    text: "Admins, doctors and front-desk staff each see only what they need.",
  },
];

export const Login: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { login } = useAuth();
  const navigate = useNavigate();
  const { notification } = useApp();
  const location = useLocation();

  const from = location.state?.from?.pathname || "/dashboard";

  const onFinish = async (values: LoginRequest) => {
    try {
      setLoading(true);
      setError(null);
      await login(values);
      notification.success({ message: "Welcome back!", placement: "topRight" });
      navigate(from, { replace: true });
    } catch (err: any) {
      setError(err.response?.data?.msg || "Login failed. Check your username and password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-white">
      {/* Brand panel */}
      <aside className="brand-gradient relative hidden w-[48%] max-w-[680px] flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <div className="grid-pattern absolute inset-0 opacity-60" />
        <div className="relative">
          <Brand dark subtitle="Patient intake platform" />
        </div>

        <div className="relative">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-teal-200 ring-1 ring-white/15">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-teal-300" />
            Clinic workspace
          </div>
          <h1 className="m-0 text-[44px] font-extrabold leading-[1.08] tracking-tight text-white">
            Patient intake,
            <br />
            <span className="text-shimmer">
              without the clipboard.
            </span>
          </h1>
          <p className="m-0 mt-4 max-w-md text-[15.5px] leading-relaxed text-slate-300">
            Run registration from a tablet, route every patient to the right
            doctor, and keep notes in one place.
          </p>

          {/* Floating product preview */}
          <div className="relative mt-12 h-[250px]">
            <div className="glass float-slow absolute left-0 top-0 w-[290px] rounded-2xl p-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-300/20 text-sm font-bold text-teal-100">
                  RM
                </div>
                <div className="flex-1">
                  <div className="text-[13.5px] font-semibold text-white">New check-in</div>
                  <div className="text-[12px] text-slate-300">Fever, sore throat · 32y</div>
                </div>
                <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  just now
                </span>
              </div>
              <div className="mt-3 flex gap-2 text-[11.5px]">
                <span className="rounded-md bg-white/10 px-2 py-1 text-slate-200">Room 2 kiosk</span>
                <span className="rounded-md bg-white/10 px-2 py-1 text-slate-200">Assigned to doctor</span>
              </div>
            </div>

            <div className="glass float-slower absolute right-0 top-16 w-[200px] rounded-2xl p-4 shadow-2xl xl:right-6">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-200/80">Today</div>
              <div className="font-display mt-1 text-[34px] font-extrabold leading-none text-white">48</div>
              <div className="text-[12px] text-slate-300">patients checked in</div>
              <div className="mt-3 flex h-10 items-end gap-1">
                {[30, 55, 40, 70, 50, 85, 100].map((h, i) => (
                  <div key={i} className={`flex-1 rounded-sm ${i === 6 ? "bg-teal-300" : "bg-white/30"}`} style={{ height: `${h}%` }} />
                ))}
              </div>
            </div>

            <div className="glass float-slow absolute bottom-0 left-12 flex items-center gap-3 rounded-2xl p-3 pr-5 shadow-2xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-2xl text-slate-900">
                <QrcodeOutlined />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-white">Scan to register</div>
                <div className="text-[11.5px] text-slate-300">New code after every patient</div>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap gap-2">
            {features.map((f) => (
              <span
                key={f.title}
                title={f.text}
                className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-[12.5px] text-slate-300 ring-1 ring-white/10"
              >
                <span className="text-teal-300">{f.icon}</span>
                {f.title}
              </span>
            ))}
          </div>
        </div>

        <div className="relative text-xs text-slate-500">
          © {new Date().getFullYear()} Clinic CRM
        </div>
      </aside>

      {/* Form panel */}
      <main className="soft-canvas flex flex-1 items-center justify-center px-6 py-12 lg:bg-white lg:[background:white]">
        <div className="w-full max-w-[400px] animate-fade-up">
          <div className="mb-10 lg:hidden">
            <Brand />
          </div>

          <h2 className="m-0 text-[30px] font-extrabold tracking-tight text-slate-900">
            Welcome back
          </h2>
          <p className="m-0 mt-1.5 text-[15px] text-slate-500">
            Use the account your clinic administrator created for you.
          </p>

          {error && (
            <Alert
              className="!mt-6"
              type="error"
              showIcon
              message={error}
              closable
              onClose={() => setError(null)}
            />
          )}

          <Form
            name="login"
            onFinish={onFinish}
            layout="vertical"
            size="large"
            requiredMark={false}
            className="!mt-7"
          >
            <Form.Item
              name="username"
              label={<span className="font-medium text-slate-700">Username</span>}
              rules={[{ required: true, message: "Enter your username" }]}
            >
              <Input
                autoFocus
                autoComplete="username"
                prefix={<UserOutlined className="!text-slate-400" />}
                placeholder="e.g. frontdesk"
              />
            </Form.Item>

            <Form.Item
              name="password"
              label={<span className="font-medium text-slate-700">Password</span>}
              rules={[{ required: true, message: "Enter your password" }]}
            >
              <Input.Password
                autoComplete="current-password"
                prefix={<LockOutlined className="!text-slate-400" />}
                placeholder="••••••••"
              />
            </Form.Item>

            <Form.Item className="!mb-0 !mt-8">
              <Button
                type="primary"
                htmlType="submit"
                block
                loading={loading}
                className="!h-12 !text-[15px] !font-semibold"
              >
                {loading ? "Signing in…" : (
                  <>
                    Sign in <ArrowRightOutlined />
                  </>
                )}
              </Button>
            </Form.Item>
          </Form>

          <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4 text-[13px] leading-relaxed text-slate-500">
            <span className="font-semibold text-slate-700">Patient?</span> You
            don't need an account. Scan the QR code shown on the clinic device
            to register.
          </div>
        </div>
      </main>
    </div>
  );
};
