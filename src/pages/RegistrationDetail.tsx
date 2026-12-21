import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Tag, Button, Skeleton, message, Alert } from "antd";
import {
  CalendarOutlined,
  MedicineBoxOutlined,
  ClockCircleOutlined,
  ArrowLeftOutlined,
  ReloadOutlined,
  EditOutlined,
  SaveOutlined,
  PhoneOutlined,
  MailOutlined,
  EnvironmentOutlined,
  WarningOutlined,
  HeartOutlined,
  FileSearchOutlined,
  UserOutlined,
  TabletOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import MDEditor from "@uiw/react-md-editor";
import rehypeSanitize from "rehype-sanitize";
import { registrationService } from "../services/api";
import { PopulatedRegistration } from "../types";
import { useAuth } from "../context/AuthContext";
import { Section, PersonAvatar, Field, EmptyState, CenterCard } from "../components/ui";
import { ageInDays, formatAge } from "../utils/format";

export const RegistrationDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [registration, setRegistration] = useState<PopulatedRegistration | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditingAdvice, setIsEditingAdvice] = useState(false);
  const [adviceContent, setAdviceContent] = useState("");
  const [savingAdvice, setSavingAdvice] = useState(false);

  const fetchRegistrationDetails = async () => {
    if (!id) {
      setError("Invalid registration ID");
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const response = await registrationService.getRegistrationById(id);
      setRegistration(response as unknown as PopulatedRegistration);
    } catch (err: any) {
      setError(err.response?.data?.msg || "Failed to fetch registration details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRegistrationDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleSaveAdvice = async () => {
    if (!id) return;
    try {
      setSavingAdvice(true);
      const response = await registrationService.updateRegistrationAdvice(id, adviceContent);
      setRegistration(response.registration as PopulatedRegistration);
      setIsEditingAdvice(false);
      message.success("Advice saved");
    } catch (err: any) {
      message.error(err.response?.data?.msg || "Failed to save advice");
    } finally {
      setSavingAdvice(false);
    }
  };

  const canEditAdvice =
    !!user &&
    !!registration &&
    user.role === "doctor" &&
    registration.doctorId?._id === user.id;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="surface p-6">
          <Skeleton avatar={{ size: 72 }} active paragraph={{ rows: 2 }} />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="surface p-6 lg:col-span-2">
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
          <div className="surface p-6">
            <Skeleton active paragraph={{ rows: 4 }} />
          </div>
        </div>
      </div>
    );
  }

  if (error || !registration) {
    return (
      <CenterCard
        icon={<FileSearchOutlined />}
        tone="rose"
        title="Record not available"
        description={
          error || "The registration you're looking for doesn't exist or was removed."
        }
      >
        <div className="flex justify-center gap-2">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate("/registrations")}>
            Back to patients
          </Button>
          <Button type="primary" icon={<ReloadOutlined />} onClick={fetchRegistrationDetails}>
            Try again
          </Button>
        </div>
      </CenterCard>
    );
  }

  const r = registration;
  const hasAllergies =
    !!r.allergies && !/^(none|no|nil|n\/a|na|no allergies)\.?$/i.test(r.allergies.trim());

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate("/registrations")}
          className="!-ml-3 !text-slate-500"
        >
          All patients
        </Button>
        <Button icon={<ReloadOutlined />} onClick={fetchRegistrationDetails}>
          Refresh
        </Button>
      </div>

      {/* Hero */}
      <div className="surface relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-teal-500/15 via-sky-500/10 to-violet-500/10" />
        <div className="relative flex flex-col gap-6 p-6 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-5">
            <div className="rounded-full bg-white p-1 shadow-sm">
              <PersonAvatar name={r.name} size={76} />
            </div>
            <div className="min-w-0">
              <h1 className="m-0 text-[26px] font-bold tracking-tight text-slate-900">{r.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Tag color="cyan" className="!m-0 !rounded-full !px-3">
                  {formatAge(ageInDays(r), "long")}
                </Tag>
                <Tag className="!m-0 !rounded-full !px-3">{r.sex}</Tag>
                {hasAllergies && (
                  <Tag color="red" icon={<WarningOutlined />} className="!m-0 !rounded-full !px-3">
                    Has allergies
                  </Tag>
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-3 md:grid-cols-3">
            <Field label="Doctor" icon={<UserOutlined />}>
              {r.doctorId?.username ? `Dr. ${r.doctorId.username}` : "Unassigned"}
            </Field>
            <Field label="Registered" icon={<ClockCircleOutlined />}>
              {dayjs(r.createdAt).format("D MMM YYYY, h:mm A")}
            </Field>
            {r.deviceId?.deviceName && (
              <Field label="Device" icon={<TabletOutlined />}>
                {r.deviceId.deviceName}
              </Field>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: clinical */}
        <div className="space-y-6 lg:col-span-2">
          <Section title="Today's visit" icon={<HeartOutlined />} description="Reported by the patient at check-in">
            <div className="rounded-xl bg-slate-50 p-4 text-[15px] leading-relaxed text-slate-800">
              {r.symptoms || <span className="text-slate-400">No symptoms provided</span>}
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div
                className={`rounded-xl p-4 ring-1 ${
                  hasAllergies ? "bg-rose-50 ring-rose-100" : "bg-slate-50 ring-slate-100"
                }`}
              >
                <div
                  className={`mb-1 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide ${
                    hasAllergies ? "text-rose-600" : "text-slate-400"
                  }`}
                >
                  <WarningOutlined /> Allergies
                </div>
                <div className="text-[14.5px] text-slate-800">{r.allergies || "—"}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-100">
                <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-400">
                  <MedicineBoxOutlined /> Current conditions
                </div>
                <div className="text-[14.5px] text-slate-800">{r.currentMedicalIllness || "—"}</div>
              </div>
            </div>
          </Section>

          {/* Advice */}
          <Section
            title="Doctor's advice"
            icon={<MedicineBoxOutlined />}
            description={
              canEditAdvice
                ? "Supports Markdown — headings, lists, bold."
                : "Written by the assigned doctor"
            }
            extra={
              canEditAdvice &&
              !isEditingAdvice && (
                <Button
                  type="primary"
                  icon={<EditOutlined />}
                  onClick={() => {
                    setAdviceContent(r.doctorAdvice || "");
                    setIsEditingAdvice(true);
                  }}
                >
                  {r.doctorAdvice ? "Edit advice" : "Write advice"}
                </Button>
              )
            }
          >
            {isEditingAdvice ? (
              <div data-color-mode="light">
                <MDEditor
                  value={adviceContent}
                  onChange={(val) => setAdviceContent(val || "")}
                  height={320}
                  preview="live"
                  previewOptions={{ rehypePlugins: [[rehypeSanitize]] }}
                />
                <div className="mt-4 flex justify-end gap-2">
                  <Button
                    onClick={() => {
                      setIsEditingAdvice(false);
                      setAdviceContent("");
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="primary"
                    icon={<SaveOutlined />}
                    onClick={handleSaveAdvice}
                    loading={savingAdvice}
                  >
                    Save advice
                  </Button>
                </div>
              </div>
            ) : r.doctorAdvice ? (
              <div data-color-mode="light">
                <MDEditor.Markdown
                  source={r.doctorAdvice}
                  className="advice-markdown"
                  rehypePlugins={[rehypeSanitize]}
                />
              </div>
            ) : (
              <EmptyState
                icon={<EditOutlined />}
                title="No advice yet"
                description={
                  canEditAdvice
                    ? "Add your diagnosis notes, prescriptions or follow-up instructions."
                    : "Only the assigned doctor can add advice for this patient."
                }
              />
            )}
          </Section>
        </div>

        {/* Right column: contact */}
        <div className="space-y-6">
          <Section title="Contact" icon={<PhoneOutlined />}>
            <div className="space-y-4">
              <Field label="Phone" icon={<PhoneOutlined />}>
                {r.contactNumber && (
                  <a href={`tel:+${r.contactNumber.replace(/^\+/, "")}`} className="text-teal-700">
                    +{r.contactNumber.replace(/^\+/, "")}
                  </a>
                )}
              </Field>
              <Field label="Email" icon={<MailOutlined />}>
                {r.email && (
                  <a href={`mailto:${r.email}`} className="break-all text-teal-700">
                    {r.email}
                  </a>
                )}
              </Field>
              <Field label="Address" icon={<EnvironmentOutlined />}>
                {r.address}
              </Field>
            </div>
          </Section>

          <Section title="Personal" icon={<CalendarOutlined />}>
            <div className="space-y-4">
              <Field label="Date of birth">
                {r.dob ? dayjs(r.dob).format("D MMMM YYYY") : null}
              </Field>
              <Field label="Age">{formatAge(ageInDays(r), "long")}</Field>
              <Field label="Sex">{r.sex}</Field>
            </div>
          </Section>

          {!canEditAdvice && user?.role === "doctor" && (
            <Alert
              type="info"
              showIcon
              message="Read-only"
              description="This patient is assigned to another doctor."
            />
          )}
        </div>
      </div>
    </div>
  );
};
