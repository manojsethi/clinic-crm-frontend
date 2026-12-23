import React, { useState, useEffect } from "react";
import {
  Form,
  Input,
  Button,
  message,
  Radio,
  Spin,
  Alert,
} from "antd";
import {
  UserOutlined,
  MedicineBoxOutlined,
  MailOutlined,
  ContactsOutlined,
  LockOutlined,
  CheckCircleFilled,
  InfoCircleFilled,
  ExclamationCircleFilled,
  SafetyCertificateOutlined,
  CheckOutlined,
  CheckCircleOutlined,
  PlusOutlined,
  EditOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";
import { useSearchParams } from "react-router-dom";
import { qrService, registrationService } from "../services/api";
import { RegistrationData } from "../types";
import useApp from "antd/es/app/useApp";
import { useSocket } from "../hooks/useSocket";
import { useRegistrationContext } from "../context/RegistrationContext";
import dayjs from "dayjs";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";
import { isValidPhoneNumber } from "libphonenumber-js";
import { PublicShell, CenterCard } from "../components/ui";
import { DobSelect } from "../components/DobSelect";
import { formatAge } from "../utils/format";

const { TextArea } = Input;

const editKeyName = (token: string) => `clinic-crm:edit:${token}`;
const getEditKey = (token: string) => {
  try {
    return localStorage.getItem(editKeyName(token));
  } catch {
    return null;
  }
};
const saveEditKey = (token: string, key: string) => {
  try {
    localStorage.setItem(editKeyName(token), key);
  } catch {
    // private mode: editing later just won't be available
  }
};

const STEPS = [
  { key: "about", short: "You", title: "About you", sub: "Tell us who you are", icon: <UserOutlined />, fields: ["name", "dob", "sex"] },
  { key: "contact", short: "Contact", title: "Contact details", sub: "So the clinic can reach you", icon: <ContactsOutlined />, fields: ["contactNumber", "email", "address"] },
  { key: "health", short: "Health", title: "Health information", sub: "Helps the doctor prepare for your visit", icon: <MedicineBoxOutlined />, fields: ["symptoms", "allergies", "currentMedicalIllness"] },
  { key: "review", short: "Review", title: "Review & confirm", sub: "Check your answers before submitting", icon: <CheckCircleOutlined />, fields: [] as string[] },
];

type LinkState = "valid" | "used" | "invalid" | "offline" | "ended" | "expired";

/** Screen to show for a link the server says is no longer valid. */
const closedState = (endedReason?: string): LinkState =>
  endedReason === "session_ended" ? "ended" : endedReason === "expired" ? "expired" : "used";

export const Registration: React.FC = () => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [validatingToken, setValidatingToken] = useState(true);
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);
  const [existingRegistration, setExistingRegistration] = useState<any>(null);
  const [selectedCountry, setSelectedCountry] = useState<any>("in");
  const [calculatedAge, setCalculatedAge] = useState<string>("");
  const [searchParams, setSearchParams] = useSearchParams();
  const [done, setDone] = useState<null | "created" | "updated" | "used">(null);
  const [linkState, setLinkState] = useState<LinkState>("valid");
  // Device this link belongs to: lets us react when its kiosk session ends
  const [tokenDeviceId, setTokenDeviceId] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [step, setStep] = useState(0);
  const allValues = Form.useWatch([], form);

  const goTo = (i: number) => {
    setStep(i);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** Validate only the current step's fields before moving on. */
  const next = async () => {
    try {
      await form.validateFields(STEPS[step].fields);
      goTo(step + 1);
    } catch {
      // antd shows the inline errors
    }
  };

  /** Final submit: validate everything; jump back to the first step with an error. */
  const submitAll = async () => {
    try {
      const values = await form.validateFields();
      await onFinish(values);
    } catch (err: any) {
      const firstName = err?.errorFields?.[0]?.name?.[0];
      const idx = STEPS.findIndex((s) => s.fields.includes(firstName));
      if (idx >= 0) goTo(idx);
    }
  };

  const { notification } = useApp();
  // Anonymous socket: only used to hear SESSION_ENDED for this kiosk
  const { socket } = useSocket();
  const { clearRegistrationContext } = useRegistrationContext();
  const tokenId = searchParams.get("token");

  // Function to calculate age from date of birth
  const calculateAge = (dob: dayjs.Dayjs | null) => {
    setCalculatedAge(dob ? formatAge(dayjs().diff(dob, "day"), "long") : "");
  };


  // Open the link on page load. The QR on the clinic screen is shared by
  // everyone who scans it: the server swaps it for this phone's own
  // single-use ticket, and the URL is switched to that ticket (so a reload
  // keeps the same form instead of taking another ticket).
  useEffect(() => {
    let switchingToTicket = false;
    const validateToken = async () => {
      if (!tokenId) {
        setLinkState("invalid");
        setTokenValid(false);
        setValidatingToken(false);
        return;
      }

      try {
        const opened = await qrService.openLink(tokenId);
        if (opened.ticket && opened.ticket !== tokenId) {
          switchingToTicket = true;
          setSearchParams({ token: opened.ticket }, { replace: true });
          return;
        }
        const info = opened.tokenInfo;
        const valid = !!info?.valid;
        setTokenValid(valid);
        setLinkState(valid ? "valid" : closedState(info?.endedReason));
        setTokenDeviceId(info?.deviceId ? String(info.deviceId) : null);

        // A used link only opens for editing on the phone that submitted it
        // (it holds the private edit key). Everyone else sees "already used".
        const key = getEditKey(tokenId);
        if (!valid && key) {
          try {
            const registration = await registrationService.getRegistrationByToken(tokenId, key);
            setExistingRegistration(registration);
          } catch {
            setExistingRegistration(null);
          }
        }
      } catch (err: any) {
        setTokenValid(false);
        // Only a real answer from the server means the link is bad.
        // No response = the phone couldn't connect: let them retry.
        const code = err?.response?.data?.code;
        setLinkState(
          !err?.response ? "offline"
          : code === "SESSION_ENDED" ? "ended"
          : code === "EXPIRED" ? "expired"
          : "invalid"
        );
      } finally {
        if (!switchingToTicket) setValidatingToken(false);
      }
    };

    setValidatingToken(true);
    validateToken();
    // setSearchParams is stable for this page; re-run only for a new link / retry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenId, retryCount]);

  // Calculate age when existing registration data is loaded
  useEffect(() => {
    if (existingRegistration && existingRegistration.dob) {
      calculateAge(dayjs(existingRegistration.dob));
    }
  }, [existingRegistration]);

  // Returning patients land on the review step with their saved details
  useEffect(() => {
    if (!validatingToken && existingRegistration && !tokenValid) setStep(STEPS.length - 1);
  }, [validatingToken, existingRegistration, tokenValid]);

  // The kiosk ended its session: close this form right away (unless the
  // patient already submitted and is only editing their own registration).
  useEffect(() => {
    if (!socket || !tokenDeviceId) return;
    const handleSessionEnded = (data: { deviceId: string; reason?: string }) => {
      if (data.deviceId !== tokenDeviceId || existingRegistration || done) return;
      // Session ran out of time: a form already open may still be finished
      if (data.reason === "time_up") return;
      setTokenValid(false);
      setLinkState("ended");
    };
    socket.on("SESSION_ENDED", handleSessionEnded);
    return () => {
      socket.off("SESSION_ENDED", handleSessionEnded);
    };
  }, [socket, tokenDeviceId, existingRegistration, done]);

  // Phones drop sockets while locked/backgrounded: re-check the link when the
  // patient comes back to the page, so a missed SESSION_ENDED still applies.
  useEffect(() => {
    if (!tokenId || done || existingRegistration || linkState !== "valid") return;
    const recheck = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await qrService.validateToken(tokenId);
        const info = res.token?.tokenInfo;
        if (info && !info.valid) {
          setTokenValid(false);
          setLinkState(closedState(info.endedReason));
        }
      } catch {
        /* offline: the submit itself will report problems */
      }
    };
    document.addEventListener("visibilitychange", recheck);
    return () => document.removeEventListener("visibilitychange", recheck);
  }, [tokenId, done, existingRegistration, linkState]);

  // Listen for device available event to clear registration context
  useEffect(() => {
    if (!socket) return;

    const handleDeviceAvailable = (data: { deviceId: string }) => {
      console.log(
        "📡 [REGISTRATION] Device available event received:",
        data.deviceId
      );
      // Clear the registration context when device becomes available
      clearRegistrationContext();
    };

    socket.on("DEVICE_AVAILABLE", handleDeviceAvailable);

    return () => {
      socket.off("DEVICE_AVAILABLE", handleDeviceAvailable);
    };
  }, [socket, clearRegistrationContext]);

  const onFinish = async (values: any) => {
    if (!tokenId) {
      message.error("Invalid registration link");
      return;
    }

    try {
      setLoading(true);

      // Transform form values to match the expected format
      const registrationData: RegistrationData = {
        // Patient Information
        name: values.name,
        age: values.dob ? dayjs().diff(values.dob, "day") : 0, // Store age in days for precision
        sex: values.sex,
        dob: values.dob ? values.dob.format("YYYY-MM-DD") : undefined,

        // Contact Information
        address: values.address,
        contactNumber: values.contactNumber,
        email: values.email,

        // Medical Information
        allergies: values.allergies,
        currentMedicalIllness: values.currentMedicalIllness,
        symptoms: values.symptoms,
      };

      if (existingRegistration) {
        // Same phone, editing its own submission (authorised by the edit key)
        try {
          const response = await registrationService.updateRegistrationByToken(
            tokenId,
            registrationData,
            getEditKey(tokenId) ?? ""
          );
          notification.success({ message: response.msg || "Your details were updated" });
          setDone("updated");
        } catch (error: any) {
          message.error(
            error.response?.data?.msg ||
              "Couldn't save your changes. Please check your internet connection and try again."
          );
        }
        return;
      }

      try {
        // The server claims this phone's ticket (single-use),
        // so nothing here depends on the phone's live connection.
        const response = await registrationService.createRegistration(tokenId, registrationData);
        if (response.editKey) saveEditKey(tokenId, response.editKey);
        setDone("created");
      } catch (error: any) {
        if (error.response?.status === 409) {
          // This phone's ticket was already submitted (double tap / another tab)
          setDone("used");
        } else if (error.response?.status === 410) {
          // The kiosk session ended, or the form timed out, while filling it in
          setTokenValid(false);
          setLinkState(error.response?.data?.code === "EXPIRED" ? "expired" : "ended");
        } else if (!error.response) {
          message.error("No internet connection. Please check your connection and tap Confirm again.");
        } else {
          message.error(error.response?.data?.msg || "Registration failed. Please try again.");
        }
      }
    } catch (error: any) {
      message.error(error.response?.data?.msg || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------- render
  if (done) {
    const copy = {
      created: {
        title: "You're checked in!",
        text: "Thank you. Please take a seat — you'll be called shortly.",
        tone: "teal" as const,
        icon: <CheckCircleFilled />,
      },
      updated: {
        title: "Details updated",
        text: "Your information has been saved. Please let the front desk know if anything else changed.",
        tone: "teal" as const,
        icon: <CheckCircleFilled />,
      },
      used: {
        title: "This form was already submitted",
        text: "This form has already been sent (maybe from another tab). To register someone else, scan the code on the clinic screen again, or ask the front desk for help.",
        tone: "amber" as const,
        icon: <InfoCircleFilled />,
      },
    }[done];
    return (
      <PublicShell>
        <CenterCard icon={copy.icon} tone={copy.tone} title={copy.title} description={copy.text}>
          <div className="surface p-4 text-left text-[13.5px] text-slate-500">
            You can safely close this page now.
          </div>
        </CenterCard>
      </PublicShell>
    );
  }

  if (validatingToken) {
    return (
      <PublicShell>
        <CenterCard
          icon={<Spin />}
          title="Checking your link…"
          description="This only takes a moment."
        />
      </PublicShell>
    );
  }

  if (linkState === "offline") {
    return (
      <PublicShell>
        <CenterCard
          icon={<ExclamationCircleFilled />}
          tone="amber"
          title="Couldn't connect"
          description="We couldn't reach the clinic server. Check your internet connection and try again — your link is still fine."
        >
          <Button
            type="primary"
            size="large"
            block
            onClick={() => {
              setLinkState("valid");
              setRetryCount((c) => c + 1);
            }}
          >
            Try again
          </Button>
        </CenterCard>
      </PublicShell>
    );
  }

  if (linkState === "invalid") {
    return (
      <PublicShell>
        <CenterCard
          icon={<ExclamationCircleFilled />}
          tone="rose"
          title="Invalid link"
          description="This registration link isn't valid. Please scan the QR code on the clinic screen again."
        />
      </PublicShell>
    );
  }

  if (linkState === "ended") {
    return (
      <PublicShell>
        <CenterCard
          icon={<InfoCircleFilled />}
          tone="amber"
          title="This check-in session has ended"
          description="The clinic closed the session this QR code belonged to, so this form can no longer be submitted."
        >
          <div className="surface p-4 text-left text-[14px] text-slate-600">
            Please scan the QR code shown on the clinic screen again, or ask the front desk for help.
          </div>
        </CenterCard>
      </PublicShell>
    );
  }

  if (linkState === "expired") {
    return (
      <PublicShell>
        <CenterCard
          icon={<InfoCircleFilled />}
          tone="amber"
          title="This link has expired"
          description="QR codes on the clinic screen change every minute, and each form stays open for 30 minutes."
        >
          <div className="surface p-4 text-left text-[14px] text-slate-600">
            Please scan the QR code shown on the clinic screen again to get a fresh form.
          </div>
        </CenterCard>
      </PublicShell>
    );
  }

  if (linkState === "used" && !existingRegistration) {
    return (
      <PublicShell>
        <CenterCard
          icon={<InfoCircleFilled />}
          tone="amber"
          title="This form was already submitted"
          description="Each scan gives one person their own form, and this one has already been sent."
        >
          <div className="surface space-y-3 p-4 text-left text-[14px] text-slate-600">
            <div>
              <b className="text-slate-900">Just registered?</b> You're all set — please take a seat.
            </div>
            <div>
              <b className="text-slate-900">Registering someone else?</b> Scan the code on the clinic screen again for a new form.
            </div>
          </div>
        </CenterCard>
      </PublicShell>
    );
  }

  /* ------------------------------------------------------------ wizard */
  const current = STEPS[step];
  const isReview = step === STEPS.length - 1;
  const v = allValues ?? {};

  const field = (label: string, value: React.ReactNode) => (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:gap-4">
      <div className="w-40 shrink-0 text-[13px] text-slate-500">{label}</div>
      <div className="min-w-0 flex-1 break-words text-[14.5px] font-medium text-slate-900">
        {value || <span className="font-normal text-rose-500">Missing</span>}
      </div>
    </div>
  );

  const noneChip = (name: string, text: string) => (
    <button
      type="button"
      onClick={() => form.setFieldsValue({ [name]: "None" })}
      className={`mb-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-medium transition ${
        v[name] === "None"
          ? "border-teal-500 bg-teal-50 text-teal-800"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
      }`}
    >
      {v[name] === "None" ? <CheckOutlined /> : <PlusOutlined />} {text}
    </button>
  );

  return (
    <PublicShell
      right={
        <span className="hidden items-center gap-1.5 text-[12.5px] text-slate-500 sm:inline-flex">
          <LockOutlined /> Private & secure
        </span>
      }
    >
      <div className="mx-auto max-w-2xl px-4 pb-10 pt-5 sm:px-6 sm:pt-10">
        {/* Header */}
        <div className="mb-6 text-center animate-fade-up">
          <h1 className="m-0 text-[26px] font-extrabold leading-tight text-slate-900 sm:text-[32px]">
            {tokenValid ? "Patient check-in" : "Your registration"}
          </h1>
          <p className="m-0 mt-2 text-[15px] text-slate-500">
            {tokenValid
              ? "4 quick steps · about 2 minutes"
              : existingRegistration
              ? "You've already registered. Review your details and update anything that changed."
              : "Please provide your information to complete registration."}
          </p>
        </div>

        {!tokenValid && existingRegistration && (
          <Alert
            className="!mb-5"
            type="success"
            showIcon
            message={`Registered on ${dayjs(existingRegistration.createdAt).format("D MMMM YYYY, h:mm A")}`}
          />
        )}

        {/* Stepper */}
        <nav aria-label="Registration steps" className="mb-6">
          <ol className="m-0 flex list-none items-start p-0">
            {STEPS.map((s, i) => {
              const state = i < step ? "done" : i === step ? "current" : "todo";
              return (
                <li key={s.key} className="relative flex flex-1 flex-col items-center">
                  {i > 0 && (
                    <span
                      className={`absolute right-1/2 top-[18px] h-[3px] w-full -translate-y-1/2 rounded-full ${
                        i <= step ? "bg-teal-500" : "bg-slate-200"
                      }`}
                      style={{ marginRight: 20, width: "calc(100% - 40px)" }}
                    />
                  )}
                  <button
                    type="button"
                    disabled={i > step}
                    onClick={() => i < step && goTo(i)}
                    aria-current={state === "current" ? "step" : undefined}
                    className={`relative z-[1] flex h-9 w-9 items-center justify-center rounded-full border-0 text-[15px] font-bold transition ${
                      state === "done"
                        ? "cursor-pointer bg-teal-600 text-white hover:bg-teal-700"
                        : state === "current"
                        ? "bg-teal-600 text-white shadow-[0_0_0_5px_rgba(13,148,136,0.18)]"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {state === "done" ? <CheckOutlined /> : i + 1}
                  </button>
                  <span
                    className={`mt-2 text-center text-[12px] font-semibold sm:text-[13px] ${
                      state === "todo" ? "text-slate-400" : "text-slate-800"
                    }`}
                  >
                    {s.short}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>

        <Form
          form={form}
          name="registration"
          layout="vertical"
          size="large"
          requiredMark={(label, { required }) => (
            <>
              {label}
              {required && <span className="ml-1 text-rose-500">*</span>}
            </>
          )}
          initialValues={
            existingRegistration
              ? {
                  name: existingRegistration.name,
                  sex: existingRegistration.sex,
                  dob: existingRegistration.dob ? dayjs(existingRegistration.dob) : undefined,
                  address: existingRegistration.address,
                  contactNumber: existingRegistration.contactNumber,
                  email: existingRegistration.email,
                  allergies: existingRegistration.allergies,
                  currentMedicalIllness: existingRegistration.currentMedicalIllness,
                  symptoms: existingRegistration.symptoms,
                }
              : undefined
          }
          onValuesChange={(changedValues) => {
            if ("dob" in changedValues) calculateAge(changedValues.dob ?? null);
          }}
        >
          <section key={current.key} className="surface p-5 animate-fade-up sm:p-7">
            <div className="mb-6 flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-xl text-teal-700 ring-1 ring-teal-100">
                {current.icon}
              </span>
              <div>
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-teal-700">
                  Step {step + 1} of {STEPS.length}
                </div>
                <h2 className="m-0 text-[20px] font-bold text-slate-900">{current.title}</h2>
                <p className="m-0 text-[13.5px] text-slate-500">{current.sub}</p>
              </div>
            </div>

            {/* Step 1 — About you */}
            <div hidden={step !== 0}>
              <Form.Item
                name="name"
                label="Full name"
                rules={[
                  { required: true, message: "Please enter your full name" },
                  { min: 2, message: "Name must be at least 2 characters" },
                  { max: 50, message: "Name cannot exceed 50 characters" },
                  { pattern: /^[a-zA-Z\s]+$/, message: "Use letters and spaces only" },
                ]}
              >
                <Input prefix={<UserOutlined className="!text-slate-400" />} placeholder="e.g. Riya Sharma" autoComplete="name" />
              </Form.Item>
              <Form.Item
                name="dob"
                label="Date of birth"
                rules={[
                  { required: true, message: "Please choose your day, month and year of birth" },
                  {
                    validator: (_, val) =>
                      val && dayjs(val).isAfter(dayjs(), "day")
                        ? Promise.reject(new Error("Date of birth can't be in the future"))
                        : Promise.resolve(),
                  },
                ]}
                extra={
                  calculatedAge ? (
                    <span className="font-medium text-teal-700">Age: {calculatedAge}</span>
                  ) : undefined
                }
              >
                <DobSelect />
              </Form.Item>
              <Form.Item name="sex" label="Sex" rules={[{ required: true, message: "Please choose one" }]} className="!mb-0">
                <Radio.Group
                  optionType="button"
                  buttonStyle="solid"
                  className="sex-picker !flex w-full"
                  options={["Male", "Female", "Other"]}
                />
              </Form.Item>
            </div>

            {/* Step 2 — Contact */}
            <div hidden={step !== 1}>
              <Form.Item
                name="contactNumber"
                label="Mobile number"
                required
                rules={[
                  {
                    validator: (_, value) => {
                      if (!value) return Promise.reject(new Error("Please enter your mobile number"));
                      if (!isValidPhoneNumber(value, selectedCountry.toUpperCase()))
                        return Promise.reject(new Error("Please enter a valid mobile number"));
                      return Promise.resolve();
                    },
                  },
                ]}
              >
                <PhoneInput
                  containerClass="phone-input"
                  country={selectedCountry}
                  placeholder="Mobile number"
                  countryCodeEditable={false}
                  specialLabel=""
                  inputProps={{ autoComplete: "tel" }}
                  onChange={(_, country: any) => {
                    if (country && country.countryCode) setSelectedCountry(country.countryCode);
                  }}
                />
              </Form.Item>
              <Form.Item
                name="email"
                label="Email"
                rules={[
                  { required: true, message: "Please enter your email address" },
                  { type: "email", message: "Please enter a valid email, e.g. name@gmail.com" },
                  { max: 100, message: "Email cannot exceed 100 characters" },
                ]}
              >
                <Input prefix={<MailOutlined className="!text-slate-400" />} placeholder="name@gmail.com" inputMode="email" autoComplete="email" />
              </Form.Item>
              <Form.Item
                name="address"
                label="Home address"
                className="!mb-0"
                rules={[
                  { required: true, message: "Please enter your address" },
                  { min: 10, message: "Please add a little more detail (min 10 characters)" },
                  { max: 200, message: "Address cannot exceed 200 characters" },
                ]}
              >
                <TextArea rows={2} placeholder="House no., street, city, PIN code" showCount maxLength={200} autoComplete="street-address" />
              </Form.Item>
            </div>

            {/* Step 3 — Health */}
            <div hidden={step !== 2}>
              <Form.Item
                name="symptoms"
                label="What brings you in today?"
                rules={[
                  { required: true, message: "Please describe your problem" },
                  { min: 10, message: "Please add a little more detail (min 10 characters)" },
                  { max: 500, message: "Cannot exceed 500 characters" },
                ]}
              >
                <TextArea rows={4} placeholder="e.g. Fever and sore throat for 3 days, worse at night" showCount maxLength={500} />
              </Form.Item>
              <div className="mb-1 text-[14px] text-slate-800">
                Any allergies? <span className="text-rose-500">*</span>
              </div>
              {noneChip("allergies", "No known allergies")}
              <Form.Item
                name="allergies"
                rules={[
                  { required: true, message: "Enter your allergies, or tap “No known allergies”" },
                  { min: 4, message: "Please add a little more detail" },
                  { max: 300, message: "Cannot exceed 300 characters" },
                ]}
              >
                <TextArea rows={2} placeholder="e.g. Penicillin, peanuts" showCount maxLength={300} />
              </Form.Item>
              <div className="mb-1 text-[14px] text-slate-800">
                Ongoing illnesses or regular medicines? <span className="text-rose-500">*</span>
              </div>
              {noneChip("currentMedicalIllness", "Nothing ongoing")}
              <Form.Item
                name="currentMedicalIllness"
                className="!mb-0"
                rules={[
                  { required: true, message: "Enter conditions/medicines, or tap “Nothing ongoing”" },
                  { min: 4, message: "Please add a little more detail" },
                  { max: 300, message: "Cannot exceed 300 characters" },
                ]}
              >
                <TextArea rows={2} placeholder="e.g. Diabetes — Metformin 500mg daily" showCount maxLength={300} />
              </Form.Item>
            </div>

            {/* Step 4 — Review */}
            {isReview && (
              <div className="space-y-4">
                {STEPS.slice(0, 3).map((s, i) => (
                  <div key={s.key} className="rounded-2xl border border-slate-200 p-4">
                    <div className="mb-1 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
                        <span className="text-teal-700">{s.icon}</span> {s.title}
                      </div>
                      <Button size="small" type="link" icon={<EditOutlined />} onClick={() => goTo(i)} className="!px-0">
                        Edit
                      </Button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {i === 0 && (
                        <>
                          {field("Full name", v.name)}
                          {field("Date of birth", v.dob ? `${dayjs(v.dob).format("D MMMM YYYY")}${calculatedAge ? ` (${calculatedAge})` : ""}` : null)}
                          {field("Sex", v.sex)}
                        </>
                      )}
                      {i === 1 && (
                        <>
                          {field("Mobile", v.contactNumber ? `+${String(v.contactNumber).replace(/^\+/, "")}` : null)}
                          {field("Email", v.email)}
                          {field("Address", v.address)}
                        </>
                      )}
                      {i === 2 && (
                        <>
                          {field("Reason for visit", v.symptoms)}
                          {field("Allergies", v.allergies)}
                          {field("Conditions / medicines", v.currentMedicalIllness)}
                        </>
                      )}
                    </div>
                  </div>
                ))}
                <div className="flex gap-3 rounded-2xl bg-slate-50 p-4 text-[13px] leading-relaxed text-slate-600 ring-1 ring-slate-100">
                  <SafetyCertificateOutlined className="mt-0.5 text-base text-teal-600" />
                  <span>
                    By submitting, I confirm this information is true and accurate to the best of my
                    knowledge. It is kept confidential and used for medical purposes only.
                  </span>
                </div>
              </div>
            )}
          </section>
        </Form>

        {/* Actions (inline — a fixed bar jumps around when the phone keyboard opens) */}
        <div className="mt-5">
        <div className="flex items-center gap-3">
          {step > 0 ? (
            <Button size="large" icon={<ArrowLeftOutlined />} onClick={() => goTo(step - 1)} className="!h-[52px]">
              Back
            </Button>
          ) : (
            <span className="hidden text-[12.5px] text-slate-500 sm:block">
              Fields marked <span className="text-rose-500">*</span> are required
            </span>
          )}
          <Button
            type="primary"
            size="large"
            loading={loading}
            onClick={isReview ? submitAll : next}
            className="!ml-auto !h-[52px] flex-1 !text-[16px] !font-semibold sm:!flex-none sm:!px-10"
          >
            {isReview ? (
              loading ? "Submitting…" : tokenValid ? "Confirm & check in" : existingRegistration ? "Save my details" : "Submit"
            ) : (
              <>
                Continue <ArrowRightOutlined />
              </>
            )}
          </Button>
        </div>
      </div>
      </div>

    </PublicShell>
  );
};
