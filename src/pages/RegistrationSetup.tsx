import React, { useState, useEffect } from "react";
import { Button, message, Tooltip, Spin, Popconfirm, Modal, Input } from "antd";
import {
  QrcodeOutlined,
  CameraOutlined,
  UserOutlined,
  CopyOutlined,
  FormOutlined,
  TabletOutlined,
  PoweroffOutlined,
  KeyOutlined,
  DisconnectOutlined,
} from "@ant-design/icons";
import { QRCodeSVG } from "qrcode.react";
import { Brand, StatusPill, CenterCard } from "../components/ui";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../hooks/useSocket";
import { qrService, deviceDoctorMappingService } from "../services/api";
import { QRData } from "../types";
import { useRegistrationContext } from "../context/RegistrationContext";

/** How often the kiosk shows a fresh code (server accepts each code for 3 minutes). */
const KIOSK_ROTATE_MS = 60 * 1000;

export const RegistrationSetup: React.FC = () => {
  const navigate = useNavigate();
  const { deviceId, doctorId, deviceName, doctorName, setRegistrationContext } =
    useRegistrationContext();
  const [qrData, setQrData] = useState<QRData | null>(null);
  const [loading, setLoading] = useState(true);
  const [composedQR, setComposedQR] = useState<string>("");
  const {
    qr: socketQr,
    isConnected,
    joinDeviceDoctorRoom,
    currentRoom,
  } = useSocket();
  const [isCopying, setIsCopying] = useState(false);
  const [, setLastJoinAttemptAt] = useState<number | null>(null);

  const fetchQR = async () => {
    try {
      setLoading(true);
      if (!deviceId || !doctorId) {
        message.error(
          "Device and Doctor information is required to generate QR code"
        );
        return;
      }

      // Always ask the server for a fresh code for this kiosk (it invalidates older ones)
      const data = await qrService.getQR(deviceId, doctorId);
      setQrData(data);
      // Don't clear loading here - let the QR composition useEffect handle it
    } catch (error: any) {
      console.error("Failed to fetch QR code:", error);
      message.error("Failed to generate QR code");
      setLoading(false); // Only clear loading on error
    }
  };

  // Initial setup when component loads
  useEffect(() => {
    if (deviceId && doctorId) {
      console.log("🚀 Starting QR setup process:", { deviceId, doctorId });
      fetchQR();
    } else {
      // If no device/doctor info, show error and stop loading
      setLoading(false);
    }
    // Run only when the kiosk's device/doctor changes, not on every render of fetchQR
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId, doctorId]);

  // Rotate the shared code every minute. Each phone that scans it gets its own
  // ticket from the server, so many people can scan the same code at once.
  // Old codes keep working for ~3 minutes, so a refresh never cuts anyone off,
  // while a photo of the screen sent outside the clinic stops working quickly.
  useEffect(() => {
    if (!deviceId || !doctorId) return;
    const timer = setInterval(async () => {
      try {
        const data = await qrService.getQR(deviceId, doctorId);
        if (data?.token) setQrData(data);
      } catch (error) {
        console.error("Failed to refresh kiosk QR code:", error);
        message.warning({
          key: "qr-refresh",
          content: "Couldn't refresh the QR code — check this screen's internet connection.",
        });
      }
    }, KIOSK_ROTATE_MS);
    return () => clearInterval(timer);
  }, [deviceId, doctorId]);

  // Auto-join room when connected and have device/doctor info
  useEffect(() => {
    if (isConnected && deviceId && doctorId && !currentRoom) {
      console.log("🔗 Auto-joining device-doctor room:", {
        deviceId,
        doctorId,
      });
      joinDeviceDoctorRoom(deviceId, doctorId);
    }
  }, [isConnected, deviceId, doctorId, currentRoom, joinDeviceDoctorRoom]);

  // Update registration context with roomId when currentRoom changes
  useEffect(() => {
    if (currentRoom && deviceId && doctorId && deviceName && doctorName) {
      // Update the registration context to include roomId
      setRegistrationContext({
        deviceId,
        doctorId,
        deviceName,
        doctorName,
        roomId: currentRoom,
      });
    }
  }, [
    currentRoom,
    deviceId,
    doctorId,
    deviceName,
    doctorName,
    setRegistrationContext,
  ]);

  // Fallback timeout to clear loading if QR setup takes too long
  useEffect(() => {
    if (loading && deviceId && doctorId) {
      const timeout = setTimeout(() => {
        console.log("⏰ QR setup timeout - clearing loading state");
        setLoading(false);
      }, 10000);

      return () => clearTimeout(timeout);
    }
  }, [loading, deviceId, doctorId]);

  // Retry room join if not connected after a delay
  useEffect(() => {
    if (!deviceId || !doctorId || !isConnected || currentRoom) return;

    const timer = setTimeout(() => {
      if (!currentRoom) {
        console.log("🔄 Retrying room join after delay");
        joinDeviceDoctorRoom(deviceId, doctorId);
        setLastJoinAttemptAt(Date.now());
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, [deviceId, doctorId, isConnected, currentRoom, joinDeviceDoctorRoom]);

  // Update QR when socket receives new data
  useEffect(() => {
    if (socketQr) {
      setQrData((prev) => (prev ? { ...prev, token: socketQr } : null));
    }
  }, [socketQr]);

  // When room is joined, ensure QR is composed if we have a token
  useEffect(() => {
    if (currentRoom && (qrData?.token || socketQr)) {
      console.log("🏠 Room joined, ensuring QR is composed:", {
        currentRoom,
        hasToken: !!(qrData?.token || socketQr),
      });
      
      // Update the current token in database with roomId
      qrService.updateCurrentTokenRoomId(currentRoom)
        .then((response) => {
          console.log("✅ Current token updated with roomId:", response);
        })
        .catch((error) => {
          console.error("❌ Failed to update current token with roomId:", error);
        });
      
      // The QR composition useEffect will handle this automatically
    }
  }, [currentRoom, qrData?.token, socketQr]);

  // Compose QR with token and roomId for proper room-based targeting
  useEffect(() => {
    const currentToken = qrData?.token || socketQr || "";
    console.log("🔧 Composing QR with token and roomId:", {
      currentToken: !!currentToken,
      currentRoom: !!currentRoom,
    });

    if (currentToken && currentRoom) {
      // Generate URL with token (roomId will be extracted from token in database)
      const url = `${
        import.meta.env.VITE_CLINIC_CLIENT_URL
      }/register?token=${encodeURIComponent(
        currentToken
      )}`;

      console.log("✅ Setting composed QR URL with roomId:", url);
      setComposedQR(url);

      // Clear loading state when QR is composed
      if (loading) {
        console.log("🔄 Clearing loading state - QR composed with roomId");
        setLoading(false);
      }
    } else {
      console.log("❌ Cannot compose QR - missing token or roomId:", {
        hasToken: !!currentToken,
        hasRoom: !!currentRoom,
      });
    }
  }, [qrData, socketQr, currentRoom, loading]);

  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [manualToken, setManualToken] = useState("");

  const handleManualEntry = () => {
    setManualToken("");
    setTokenModalOpen(true);
  };

  const submitManualToken = () => {
    const token = manualToken.trim();
    if (token) {
      setTokenModalOpen(false);
      navigate(`/register?token=${encodeURIComponent(token)}`);
    }
  };

  const handleBack = async () => {
    // Clear device-doctor mapping when going back
    if (deviceId) {
      try {
        console.log(
          "🧹 Clearing device-doctor mapping on back navigation for device:",
          deviceId
        );
        await deviceDoctorMappingService.endMapping(deviceId);
      } catch (error) {
        console.error(
          "Error clearing device mapping on back navigation:",
          error
        );
      }
    }

    navigate("/scan");
  };

  const handleCopyLink = async () => {
    if (!composedQR) {
      message.warning("QR link not ready yet");
      return;
    }
    try {
      setIsCopying(true);
      await navigator.clipboard.writeText(composedQR);
      message.success("Registration link copied");
    } catch (e) {
      message.error("Failed to copy link");
    } finally {
      setIsCopying(false);
    }
  };

  const kioskSteps = [
    { icon: <CameraOutlined />, title: "Open camera", text: "Use your phone's camera app" },
    { icon: <QrcodeOutlined />, title: "Scan the code", text: "Point it at the QR code above" },
    { icon: <FormOutlined />, title: "Fill the form", text: "Takes about 2 minutes" },
  ];

  if (!deviceId || !doctorId) {
    return (
      <div className="soft-canvas flex min-h-screen items-center justify-center p-4">
        <CenterCard
          icon={<DisconnectOutlined />}
          tone="amber"
          title="No active session"
          description="This kiosk isn't paired with a device and doctor yet. Start a new intake session to show the QR code."
        >
          <Button type="primary" size="large" onClick={handleBack}>
            Start intake session
          </Button>
        </CenterCard>
      </div>
    );
  }

  const statusText = !isConnected
    ? "Connecting to server…"
    : !currentRoom
    ? "Setting up secure session…"
    : "Preparing QR code…";

  return (
    <div className="brand-gradient relative flex min-h-screen flex-col overflow-hidden text-white">
      <div className="grid-pattern pointer-events-none absolute inset-0 opacity-40" />

      {/* Top bar */}
      <header className="relative z-10 border-b border-white/10 bg-white/[0.03] backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Brand dark subtitle="Patient self check-in" />
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-[12.5px] text-slate-300 ring-1 ring-white/10 md:inline-flex">
              <TabletOutlined /> {deviceName}
            </span>
            <StatusPill dark ok={isConnected && !!currentRoom} okLabel="Session live" badLabel={isConnected ? "Setting up" : "Offline"} />
            <Popconfirm
              title="End this intake session?"
              description="The device will be released and the QR code stops working."
              okText="End session"
              okButtonProps={{ danger: true }}
              onConfirm={handleBack}
              placement="bottomRight"
            >
              <Button ghost icon={<PoweroffOutlined />} className="!border-white/20 !text-slate-200 hover:!border-rose-300 hover:!text-rose-200">
                End session
              </Button>
            </Popconfirm>
          </div>
        </div>
      </header>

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
                {composedQR && !loading ? (
                  <>
                    <QRCodeSVG value={composedQR} size={320} level="H" style={{ width: "100%", height: "100%" }} />
                    <div className="qr-scan-line" />
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-4 text-center">
                    <Spin size="large" />
                    <div className="text-[14px] font-medium text-slate-600">{statusText}</div>
                    {!loading && (
                      <Button
                        size="small"
                        onClick={() => {
                          if (deviceId && doctorId) {
                            setLoading(true);
                            if (!isConnected) {
                              setLoading(false);
                            } else if (!currentRoom) {
                              joinDeviceDoctorRoom(deviceId, doctorId);
                              setLastJoinAttemptAt(Date.now());
                            } else {
                              fetchQR();
                            }
                          }
                        }}
                      >
                        {!isConnected ? "Retry connection" : !currentRoom ? "Retry setup" : "Retry"}
                      </Button>
                    )}
                  </div>
                )}
              </div>
              {/* corner accents */}
              {["left-3 top-3 border-l-4 border-t-4 rounded-tl-xl", "right-3 top-3 border-r-4 border-t-4 rounded-tr-xl", "left-3 bottom-3 border-l-4 border-b-4 rounded-bl-xl", "right-3 bottom-3 border-r-4 border-b-4 rounded-br-xl"].map((c) => (
                <span key={c} className={`absolute h-8 w-8 border-teal-500 ${c}`} />
              ))}
            </div>

            <div className="mt-6 text-center text-[13px] text-slate-400">
              A new code appears automatically after each registration.
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Tooltip title="Copy the registration link (e.g. to send by SMS)">
                <Button ghost icon={<CopyOutlined />} onClick={handleCopyLink} loading={isCopying} className="!border-white/20 !text-slate-200">
                  Copy link
                </Button>
              </Tooltip>
              <Button ghost icon={<KeyOutlined />} onClick={handleManualEntry} className="!border-white/20 !text-slate-200">
                Enter token manually
              </Button>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 pb-6 text-center text-[12.5px] text-slate-500">
        Need help? Please ask a member of staff at the front desk.
      </footer>

      <Modal
        open={tokenModalOpen}
        title="Enter registration token"
        okText="Open form"
        onOk={submitManualToken}
        onCancel={() => setTokenModalOpen(false)}
        okButtonProps={{ disabled: !manualToken.trim() }}
        destroyOnHidden
        centered
      >
        <p className="mt-0 text-slate-500">If the camera can't scan the code, type the token given by staff.</p>
        <Input
          autoFocus
          size="large"
          value={manualToken}
          onChange={(e) => setManualToken(e.target.value)}
          onPressEnter={submitManualToken}
          placeholder="Paste or type token"
          prefix={<KeyOutlined className="!text-slate-400" />}
        />
      </Modal>
    </div>
  );
};
