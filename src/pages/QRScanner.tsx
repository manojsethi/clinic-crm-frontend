import React, { useState, useEffect } from "react";
import { Button, Form, Select, message, Alert, Segmented, TimePicker } from "antd";
import dayjs, { Dayjs } from "dayjs";
import {
  PlayCircleOutlined,
  TabletOutlined,
  UserOutlined,
  QrcodeOutlined,
  FormOutlined,
  SyncOutlined,
  PlusOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { adminService, deviceDoctorMappingService } from "../services/api";
import { useSocket } from "../hooks/useSocket";
import { Device, User } from "../types";
import { useRegistrationContext } from "../context/RegistrationContext";
import { PageHeader, PersonAvatar, StatusPill } from "../components/ui";

const nextSteps = [
  {
    icon: <QrcodeOutlined />,
    title: "This screen becomes a kiosk",
    text: "A full-screen QR code is shown for patients to scan.",
  },
  {
    icon: <FormOutlined />,
    title: "Patients self-register",
    text: "They fill the form on their own phone — no login needed.",
  },
  {
    icon: <SyncOutlined />,
    title: "Many patients can scan at once",
    text: "Each phone gets its own form. The code refreshes every minute.",
  },
];

type EndChoice = "2h" | "4h" | "midnight" | "custom";

/** Today 23:59 — "until tonight" (also the safety net when nothing else is picked). */
const tonight = () => dayjs().hour(23).minute(59).second(0).millisecond(0);

const endTimeFor = (choice: EndChoice, custom: Dayjs | null): Dayjs | null => {
  if (choice === "2h") return dayjs().add(2, "hour");
  if (choice === "4h") return dayjs().add(4, "hour");
  if (choice === "midnight") return tonight();
  if (!custom) return null;
  // The picker gives a time of day: today at that time
  return dayjs().hour(custom.hour()).minute(custom.minute()).second(0).millisecond(0);
};

export const QRScanner: React.FC = () => {
  const navigate = useNavigate();
  const { setRegistrationContext } = useRegistrationContext();
  const [devices, setDevices] = useState<Device[]>([]);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [listsLoading, setListsLoading] = useState(true);
  const [mappingLoading, setMappingLoading] = useState(false);
  const [form] = Form.useForm();
  const { socket, isConnected } = useSocket();
  const selectedDoctorId = Form.useWatch("doctorId", form);
  const selectedDeviceId = Form.useWatch("deviceId", form);
  const [endChoice, setEndChoice] = useState<EndChoice>("midnight");
  const [customEnd, setCustomEnd] = useState<Dayjs | null>(null);
  const endsAt = endTimeFor(endChoice, customEnd);
  const endError =
    endChoice === "custom"
      ? !endsAt
        ? "Pick the time the session should end"
        : endsAt.isBefore(dayjs().add(5, "minute"))
        ? "That time has already passed — pick a later time today"
        : null
      : null;

  const fetchDevicesAndDoctors = async () => {
    try {
      setListsLoading(true);
      const [devicesResponse, doctorsResponse] = await Promise.all([
        adminService.getDevices({ limit: 500 }),
        adminService.getUsers({ role: "doctor", limit: 500 }),
      ]);
      setDevices(devicesResponse.devices);
      setDoctors(doctorsResponse.users);
    } catch (error: any) {
      console.error("Failed to fetch devices and doctors:", error);
      message.error("Failed to load devices and doctors");
    } finally {
      setListsLoading(false);
    }
  };

  useEffect(() => {
    fetchDevicesAndDoctors();
  }, []);

  // Live refresh devices list based on socket availability events
  useEffect(() => {
    if (!socket || !isConnected) return;
    const refresh = async () => {
      try {
        const resp = await adminService.getDevices({ limit: 500 });
        setDevices(resp.devices);
      } catch {
        // silent
      }
    };
    socket.on("DEVICE_IN_USE", refresh);
    socket.on("DEVICE_AVAILABLE", refresh);
    return () => {
      socket.off("DEVICE_IN_USE", refresh);
      socket.off("DEVICE_AVAILABLE", refresh);
    };
  }, [socket, isConnected]);

  const handleOpenRegistration = async (values: { deviceId: string; doctorId: string }) => {
    if (endError || !endsAt) {
      message.error(endError || "Pick when the session should end");
      return;
    }
    try {
      setMappingLoading(true);
      const selectedDevice = devices.find((d) => d.deviceId === values.deviceId);
      const mappingResult = await deviceDoctorMappingService.createMapping({
        deviceId: selectedDevice?._id.toString() ?? "",
        doctorId: values.doctorId,
        notes: `Registration session started at ${new Date().toLocaleString()}`,
        endsAt: endsAt.toISOString(),
      });

      if (mappingResult.success) {
        message.success("Session started");
        const selectedDoctor = doctors.find((d) => d._id === values.doctorId);
        setRegistrationContext({
          deviceId: selectedDevice?._id.toString() ?? "",
          doctorId: values.doctorId,
          deviceName: selectedDevice?.deviceName || "",
          doctorName: selectedDoctor?.username || "",
          // The server may clamp the time; prefer its answer
          endsAt: (mappingResult as any).mapping?.endsAt ?? endsAt.toISOString(),
        });
        navigate("/registration-setup");
      } else {
        message.error(mappingResult.message || "Failed to start session");
      }
    } catch (error: any) {
      console.error("Failed to create mapping:", error);
      message.error(
        error?.response?.data?.message ||
          error?.response?.data?.msg ||
          "Could not start the session. The device may already be in use."
      );
    } finally {
      setMappingLoading(false);
    }
  };

  const selectedDoctor = doctors.find((d) => d._id === selectedDoctorId);
  const selectedDevice = devices.find((d) => d.deviceId === selectedDeviceId);
  const nothingToPick = !listsLoading && (devices.length === 0 || doctors.length === 0);

  return (
    <div>
      <PageHeader
        eyebrow="Patients"
        title="Start an intake session"
        subtitle="Pair this device with the doctor on duty. Patients will then scan a QR code to register."
        actions={<StatusPill ok={isConnected} okLabel="Server connected" badLabel="Connecting…" />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="surface p-6 lg:col-span-3 lg:p-8">
          {nothingToPick && (
            <Alert
              className="!mb-6"
              type="warning"
              showIcon
              message={
                devices.length === 0
                  ? "No devices registered yet"
                  : "No doctors have been added yet"
              }
              description="You need at least one device and one doctor to start a session."
              action={
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => navigate(devices.length === 0 ? "/devices" : "/users")}
                >
                  {devices.length === 0 ? "Add device" : "Add doctor"}
                </Button>
              }
            />
          )}

          <Form
            form={form}
            onFinish={handleOpenRegistration}
            layout="vertical"
            size="large"
            requiredMark={false}
          >
            <Form.Item
              name="deviceId"
              label={
                <span className="font-semibold text-slate-800">
                  <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-xs text-white">
                    1
                  </span>
                  Which device is this?
                </span>
              }
              rules={[{ required: true, message: "Select a device" }]}
            >
              <Select
                placeholder="Choose a device"
                loading={listsLoading}
                showSearch
                optionFilterProp="label"
                suffixIcon={<TabletOutlined />}
                options={devices.map((d) => ({
                  value: d.deviceId,
                  label: `${d.deviceName} ${d.deviceId}`,
                  display: (
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium">{d.deviceName}</span>
                      <span className="font-mono text-xs text-slate-400">{d.deviceId}</span>
                    </div>
                  ),
                }))}
                optionRender={(o) => (o.data as any).display}
                labelRender={(o) => {
                  const d = devices.find((x) => x.deviceId === o.value);
                  return d ? `${d.deviceName} · ${d.deviceId}` : o.label;
                }}
              />
            </Form.Item>

            <Form.Item
              name="doctorId"
              label={
                <span className="font-semibold text-slate-800">
                  <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-xs text-white">
                    2
                  </span>
                  Which doctor will see these patients?
                </span>
              }
              rules={[{ required: true, message: "Select a doctor" }]}
            >
              <Select
                placeholder="Choose a doctor"
                loading={listsLoading}
                showSearch
                optionFilterProp="label"
                suffixIcon={<UserOutlined />}
                options={doctors.map((d) => ({
                  value: d._id,
                  label: `Dr. ${d.username}`,
                  display: (
                    <div className="flex items-center gap-2.5">
                      <PersonAvatar name={d.username} size={24} />
                      <span>Dr. {d.username}</span>
                    </div>
                  ),
                }))}
                optionRender={(o) => (o.data as any).display}
              />
            </Form.Item>

            <Form.Item
              label={
                <span className="font-semibold text-slate-800">
                  <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-xs text-white">
                    3
                  </span>
                  When should the session end?
                </span>
              }
              validateStatus={endError ? "error" : undefined}
              help={
                endError ?? (
                  <span className="text-slate-500">
                    The QR code and any counter screens stop automatically at{" "}
                    <b>{endsAt?.format("h:mm A")}</b>. You'll get a reminder 15 minutes before, with an option to extend.
                  </span>
                )
              }
            >
              <div className="flex flex-wrap items-center gap-3">
                <Segmented<EndChoice>
                  value={endChoice}
                  onChange={setEndChoice}
                  options={[
                    { label: "2 hours", value: "2h" },
                    { label: "4 hours", value: "4h" },
                    { label: "Until tonight", value: "midnight" },
                    { label: "Pick time", value: "custom" },
                  ]}
                />
                {endChoice === "custom" && (
                  <TimePicker
                    value={customEnd}
                    onChange={setCustomEnd}
                    format="h:mm A"
                    use12Hours
                    minuteStep={5}
                    needConfirm={false}
                    placeholder="e.g. 5:00 PM"
                    suffixIcon={<ClockCircleOutlined />}
                  />
                )}
              </div>
            </Form.Item>

            {selectedDoctor && selectedDevice && (
              <div className="mb-6 flex items-center gap-3 rounded-xl bg-teal-50 p-4 text-[13.5px] text-teal-900 ring-1 ring-teal-100 animate-fade-up">
                <PlayCircleOutlined className="text-lg" />
                <span>
                  Patients scanning on <b>{selectedDevice.deviceName}</b> will be registered
                  under <b>Dr. {selectedDoctor.username}</b>
                  {endsAt && !endError && <> until <b>{endsAt.format("h:mm A")}</b></>}.
                </span>
              </div>
            )}

            <Button
              type="primary"
              htmlType="submit"
              block
              icon={<PlayCircleOutlined />}
              loading={mappingLoading}
              disabled={nothingToPick}
              className="!h-12 !text-[15px] !font-semibold"
            >
              Start session & show QR code
            </Button>
          </Form>
        </div>

        <div className="brand-gradient relative overflow-hidden rounded-2xl p-6 text-white lg:col-span-2 lg:p-8">
          <div className="grid-pattern absolute inset-0 opacity-50" />
          <div className="relative">
            <div className="eyebrow !text-teal-300">What happens next</div>
            <ol className="m-0 mt-5 list-none space-y-6 p-0">
              {nextSteps.map((s) => (
                <li key={s.title} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-lg text-teal-200 ring-1 ring-white/10">
                    {s.icon}
                  </span>
                  <div>
                    <div className="text-[14.5px] font-semibold text-white">{s.title}</div>
                    <div className="text-[13px] text-slate-400">{s.text}</div>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-8 rounded-xl bg-white/5 p-4 text-[12.5px] leading-relaxed text-slate-400 ring-1 ring-white/10">
              Tip: put the device in full-screen (F11) for a clean kiosk view. Use{" "}
              <b className="text-slate-200">End session</b> on the kiosk to free the device.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
