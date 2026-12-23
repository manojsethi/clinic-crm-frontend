import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Input, Spin, message } from "antd";
import { DesktopOutlined, FullscreenOutlined, LinkOutlined } from "@ant-design/icons";
import { CenterCard } from "../components/ui";
import { KioskScreen } from "../components/KioskScreen";
import { useSocket } from "../hooks/useSocket";
import { kioskService, KioskSessionInfo } from "../services/api";

/** The paired screen's secret. Kept across reloads and restarts until staff disconnect it. */
const STORAGE_KEY = "clinicKioskToken";
/** How often the screen shows a fresh code (server accepts each code for 3 minutes). */
const ROTATE_MS = 60 * 1000;
const CLIENT_URL = import.meta.env.VITE_CLINIC_CLIENT_URL;

const readToken = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};
const writeToken = (t: string | null) => {
  try {
    if (t) localStorage.setItem(STORAGE_KEY, t);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode: works until the tab closes */
  }
};

const isUnauthorized = (e: any) => e?.response?.status === 401;

/** Keep a TV / tablet from dimming while it shows the code (where the browser allows it). */
const useWakeLock = (active: boolean) => {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: any = null;
    const request = async () => {
      try {
        lock = await (navigator as any).wakeLock.request("screen");
      } catch {
        /* not allowed (e.g. battery saver) */
      }
    };
    const onVisible = () => document.visibilityState === "visible" && request();
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release?.();
    };
  }, [active]);
};

/**
 * Public counter screen (reception tablet, waiting-room TV).
 * Paired once with a code from a staff member's session screen; afterwards it
 * shows the rotating check-in QR with no sign-in, across reloads, until the
 * session ends or staff disconnect it.
 */
export const Kiosk: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [token, setToken] = useState<string | null>(() => readToken());
  const [session, setSession] = useState<KioskSessionInfo | null>(null);
  const [checking, setChecking] = useState(!!readToken() || !!params.get("code"));
  const [endedReason, setEndedReason] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);

  const [qrToken, setQrToken] = useState("");
  const [offline, setOffline] = useState(false);

  const { isConnected, currentRoom, joinDeviceDoctorRoom, kioskRejected, socket, qr: socketQr } = useSocket(
    session ? token : null
  );
  const currentRoomRef = useRef<string | null>(null);
  currentRoomRef.current = currentRoom;

  /** This screen can no longer show the session: forget it and ask for a new code. */
  const unpair = useCallback((reason: string) => {
    writeToken(null);
    setToken(null);
    setSession(null);
    setQrToken("");
    setEndedReason(reason);
  }, []);

  const pair = useCallback(
    async (raw: string) => {
      const clean = raw.toUpperCase().replace(/[\s-]/g, "");
      if (clean.length !== 6) {
        setPairError("Enter the 6-character code shown on the staff screen.");
        return;
      }
      try {
        setPairing(true);
        setPairError(null);
        const res = await kioskService.pair(clean);
        writeToken(res.kioskToken);
        setToken(res.kioskToken);
        setSession(res.session);
        setEndedReason(null);
        message.success("Screen connected");
      } catch (e: any) {
        setPairError(e?.response?.data?.msg || "Couldn't connect. Check the internet connection and try again.");
      } finally {
        setPairing(false);
        setChecking(false);
      }
    },
    []
  );

  // First load: a code in the link (scanned from the staff screen), or a saved pairing
  useEffect(() => {
    const urlCode = params.get("code");
    if (urlCode) {
      // Drop the one-time code from the address bar either way
      params.delete("code");
      setParams(params, { replace: true });
      void pair(urlCode);
      return;
    }
    const saved = readToken();
    if (!saved) return;
    kioskService
      .session(saved)
      .then(setSession)
      .catch((e) => {
        if (isUnauthorized(e)) unpair("This screen was disconnected or its session has ended.");
        else setPairError("Can't reach the server. Check this screen's internet connection, then reload.");
      })
      .finally(() => setChecking(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Join this session's live room once the socket is up (again after reconnects)
  useEffect(() => {
    if (session && isConnected && !currentRoom) {
      joinDeviceDoctorRoom(session.deviceId, session.doctorId);
    }
  }, [session, isConnected, currentRoom, joinDeviceDoctorRoom]);

  const fetchQR = useCallback(async () => {
    if (!token) return;
    try {
      const res = await kioskService.getQR(token, currentRoomRef.current ?? undefined);
      setQrToken(res.token);
      setOffline(false);
    } catch (e) {
      if (isUnauthorized(e)) unpair("This screen was disconnected or its session has ended.");
      else setOffline(true);
    }
  }, [token, unpair]);

  // A code right away, then a fresh one every minute
  useEffect(() => {
    if (!session) return;
    void fetchQR();
    const t = setInterval(fetchQR, ROTATE_MS);
    return () => clearInterval(t);
  }, [session, fetchQR]);

  // Codes pushed to this screen's room
  useEffect(() => {
    if (socketQr) setQrToken(socketQr);
  }, [socketQr]);

  // Staff disconnected this screen / session ended
  useEffect(() => {
    if (kioskRejected) unpair("This screen was disconnected or its session has ended.");
  }, [kioskRejected, unpair]);

  useEffect(() => {
    if (!socket || !session) return;
    const onEnded = (data: { deviceId?: string; reason?: string }) => {
      if (data?.deviceId === session.deviceId)
        unpair(data.reason === "time_up" ? "The check-in session's time is over." : "The check-in session has ended.");
    };
    socket.on("SESSION_ENDED", onEnded);
    return () => {
      socket.off("SESSION_ENDED", onEnded);
    };
  }, [socket, session, unpair]);

  useWakeLock(!!session);

  const goFullscreen = () => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  if (checking) {
    return (
      <div className="brand-gradient flex min-h-screen items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="soft-canvas flex min-h-screen items-center justify-center p-4">
        <CenterCard
          icon={<DesktopOutlined />}
          tone={endedReason ? "amber" : "teal"}
          title={endedReason ? "Screen disconnected" : "Connect this screen"}
          description={
            <>
              {endedReason && <span className="mb-2 block">{endedReason}</span>}
              On the staff screen showing the check-in QR, press <b>Counter screen</b> and type the code here.
            </>
          }
        >
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void pair(code);
            }}
          >
            <Input
              autoFocus
              size="large"
              value={code}
              maxLength={7}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABC-123"
              prefix={<LinkOutlined className="!text-slate-400" />}
              className="!font-mono !text-2xl !tracking-[0.2em]"
              status={pairError ? "error" : undefined}
            />
            {pairError && <div className="text-left text-[13px] text-rose-600">{pairError}</div>}
            <Button type="primary" size="large" htmlType="submit" loading={pairing} disabled={!code.trim()}>
              Connect screen
            </Button>
          </form>
        </CenterCard>
      </div>
    );
  }

  const qrValue = qrToken ? `${CLIENT_URL}/register?token=${encodeURIComponent(qrToken)}` : "";

  return (
    <KioskScreen
      deviceName={session.deviceName}
      doctorName={session.doctorName}
      qrValue={qrValue}
      statusText={offline ? "Can't reach the server — retrying…" : "Preparing QR code…"}
      live={!!qrToken && !offline && isConnected}
      liveBadLabel={offline || !isConnected ? "Offline" : "Setting up"}
      onRetry={offline ? fetchQR : undefined}
      headerActions={
        document.fullscreenEnabled && !document.fullscreenElement ? (
          <Button ghost icon={<FullscreenOutlined />} onClick={goFullscreen} className="!border-white/20 !text-slate-200">
            Full screen
          </Button>
        ) : undefined
      }
    />
  );
};
