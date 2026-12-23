import React, { useState, useEffect } from "react";
import { Button, message, Tooltip, Popconfirm, Modal, Input } from "antd";
import {
  CopyOutlined,
  DesktopOutlined,
  PoweroffOutlined,
  KeyOutlined,
  DisconnectOutlined,
  ClockCircleOutlined,
  FieldTimeOutlined,
} from "@ant-design/icons";
import { CenterCard } from "../components/ui";
import { KioskScreen } from "../components/KioskScreen";
import { CounterScreenModal } from "../components/CounterScreenModal";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../hooks/useSocket";
import { qrService, deviceDoctorMappingService } from "../services/api";
import { QRData } from "../types";
import { useRegistrationContext } from "../context/RegistrationContext";

/** How often the kiosk shows a fresh code (server accepts each code for 3 minutes). */
const KIOSK_ROTATE_MS = 60 * 1000;

export const RegistrationSetup: React.FC = () => {
  const navigate = useNavigate();
  const {
    deviceId,
    doctorId,
    deviceName,
    doctorName,
    endsAt,
    setRegistrationContext,
    setSessionEndsAt,
    clearRegistrationContext,
  } = useRegistrationContext();
  const [qrData, setQrData] = useState<QRData | null>(null);
  const [loading, setLoading] = useState(true);
  const [composedQR, setComposedQR] = useState<string>("");
  const {
    socket,
    qr: socketQr,
    isConnected,
    joinDeviceDoctorRoom,
    currentRoom,
  } = useSocket();
  const [isCopying, setIsCopying] = useState(false);
  const [counterOpen, setCounterOpen] = useState(false);
  /** Why the session stopped while this screen was open (time up / ended elsewhere). */
  const [endedReason, setEndedReason] = useState<"time_up" | "ended" | null>(null);
  const [now, setNow] = useState(Date.now());
  const [extending, setExtending] = useState(false);

  // Clock for the end-time reminder
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15 * 1000);
    return () => clearInterval(t);
  }, []);

  // The server ended this device's session (time up, or ended from another screen)
  useEffect(() => {
    if (!socket || !deviceId) return;
    const onEnded = (data: { deviceId?: string; reason?: string }) => {
      if (data?.deviceId === deviceId) setEndedReason(data.reason === "time_up" ? "time_up" : "ended");
    };
    socket.on("SESSION_ENDED", onEnded);
    return () => {
      socket.off("SESSION_ENDED", onEnded);
    };
  }, [socket, deviceId]);

  // Missed the event (offline)? The end time itself says so.
  const endsAtMs = endsAt ? new Date(endsAt).getTime() : null;
  const timeUp = endsAtMs !== null && now > endsAtMs + 60 * 1000;
  const minutesLeft = endsAtMs !== null ? Math.max(0, Math.ceil((endsAtMs - now) / 60000)) : null;

  const extend = async (minutes: number) => {
    if (!deviceId || !doctorId) return;
    try {
      setExtending(true);
      const next = await deviceDoctorMappingService.extendSession(deviceId, doctorId, minutes);
      setSessionEndsAt(next);
      message.success(`Session now ends at ${new Date(next).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
    } catch (e: any) {
      message.error(e?.response?.data?.message || "Couldn't extend the session");
    } finally {
      setExtending(false);
    }
  };
  const [, setLastJoinAttemptAt] = useState<number | null>(null);

  const fetchQR = async () => {
    try {
      setLoading(true);
      if (deviceId && doctorId && (endedReason || timeUp)) {
    const isTimeUp = endedReason === "time_up" || (!endedReason && timeUp);
    return (
      <div className="soft-canvas flex min-h-screen items-center justify-center p-4">
        <CenterCard
          icon={<FieldTimeOutlined />}
          tone="amber"
          title={isTimeUp ? "Session time is over" : "Session ended"}
          description={
            isTimeUp
              ? "The check-in session reached its end time, so the QR code and any counter screens have stopped."
              : "This check-in session was ended, so the QR code and any counter screens have stopped."
          }
        >
          <Button
            type="primary"
            size="large"
            onClick={() => {
              clearRegistrationContext();
              navigate("/scan");
            }}
          >
            Start a new session
          </Button>
        </CenterCard>
      </div>
    );
  }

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

  const retry = () => {
    if (!deviceId || !doctorId) return;
    if (!isConnected) return;
    if (!currentRoom) {
      joinDeviceDoctorRoom(deviceId, doctorId);
      setLastJoinAttemptAt(Date.now());
    } else {
      fetchQR();
    }
  };

  const ghost = "!border-white/20 !text-slate-200";

  const endLabel = endsAt ? new Date(endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
  const endingSoon = minutesLeft !== null && minutesLeft <= 15;

  return (
    <>
      <KioskScreen
        deviceName={deviceName}
        doctorName={doctorName}
        qrValue={composedQR && !loading ? composedQR : ""}
        statusText={statusText}
        live={isConnected && !!currentRoom}
        liveBadLabel={isConnected ? "Setting up" : "Offline"}
        onRetry={loading ? undefined : retry}
        retryLabel={!isConnected ? "Retry connection" : !currentRoom ? "Retry setup" : "Retry"}
        notice={
          endingSoon ? (
            <div className="relative z-10 border-b border-amber-300/20 bg-amber-400/10">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13.5px] text-amber-100 sm:px-8">
                <span className="flex items-center gap-2">
                  <ClockCircleOutlined />
                  {minutesLeft === 0
                    ? "This session is ending now."
                    : `This session ends in ${minutesLeft} min (${endLabel}).`}
                </span>
                <span className="flex gap-2">
                  <Button size="small" loading={extending} onClick={() => extend(30)}>
                    +30 min
                  </Button>
                  <Button size="small" loading={extending} onClick={() => extend(60)}>
                    +1 hour
                  </Button>
                </span>
              </div>
            </div>
          ) : undefined
        }
        headerActions={
          <>
            {endLabel && !endingSoon && (
              <Tooltip title="The session stops by itself at this time. Click to add 30 minutes.">
                <Button ghost icon={<ClockCircleOutlined />} loading={extending} onClick={() => extend(30)} className={ghost}>
                  Ends {endLabel}
                </Button>
              </Tooltip>
            )}
            <Tooltip title="Show this QR on a reception tablet, TV or PC — no sign-in needed there">
              <Button ghost icon={<DesktopOutlined />} onClick={() => setCounterOpen(true)} className={ghost}>
                Counter screen
              </Button>
            </Tooltip>
            <Popconfirm
              title="End this intake session?"
              description="The device and any paired counter screens are released and the QR code stops working."
              okText="End session"
              okButtonProps={{ danger: true }}
              onConfirm={handleBack}
              placement="bottomRight"
            >
              <Button ghost icon={<PoweroffOutlined />} className="!border-white/20 !text-slate-200 hover:!border-rose-300 hover:!text-rose-200">
                End session
              </Button>
            </Popconfirm>
          </>
        }
        qrActions={
          <>
            <Tooltip title="Copy the registration link (e.g. to send by SMS)">
              <Button ghost icon={<CopyOutlined />} onClick={handleCopyLink} loading={isCopying} className={ghost}>
                Copy link
              </Button>
            </Tooltip>
            <Button ghost icon={<KeyOutlined />} onClick={handleManualEntry} className={ghost}>
              Enter token manually
            </Button>
          </>
        }
      />

      <CounterScreenModal open={counterOpen} onClose={() => setCounterOpen(false)} deviceId={deviceId} doctorId={doctorId} />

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
    </>
  );
};
