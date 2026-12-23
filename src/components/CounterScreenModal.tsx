import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Modal, Popconfirm, Spin, message } from "antd";
import { CopyOutlined, DesktopOutlined, ReloadOutlined } from "@ant-design/icons";
import { QRCodeSVG } from "qrcode.react";
import { kioskService, KioskLinkInfo } from "../services/api";

const CLIENT_URL = import.meta.env.VITE_CLINIC_CLIENT_URL;

const formatCode = (code: string) => `${code.slice(0, 3)}-${code.slice(3)}`;

const timeAgo = (iso?: string) => {
  if (!iso) return "—";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
};

/**
 * Staff: show this session on another screen (reception counter, waiting-room TV)
 * without signing in there. Gives a one-time code / link, and lists the screens
 * already paired so they can be disconnected.
 */
export const CounterScreenModal: React.FC<{
  open: boolean;
  onClose: () => void;
  deviceId: string;
  doctorId: string;
}> = ({ open, onClose, deviceId, doctorId }) => {
  const [pairing, setPairing] = useState<{ code: string; expiresAt: number } | null>(null);
  const [creating, setCreating] = useState(false);
  const [links, setLinks] = useState<KioskLinkInfo[]>([]);
  const [now, setNow] = useState(Date.now());
  const knownLinks = useRef<Set<string> | null>(null);

  const createCode = useCallback(async () => {
    try {
      setCreating(true);
      const p = await kioskService.createPairing(deviceId, doctorId);
      setPairing({ code: p.pairingCode, expiresAt: new Date(p.pairingExpiresAt).getTime() });
    } catch (e: any) {
      message.error(e?.response?.data?.msg || "Couldn't create a code for the counter screen");
    } finally {
      setCreating(false);
    }
  }, [deviceId, doctorId]);

  const loadLinks = useCallback(async () => {
    try {
      const list = await kioskService.listLinks(deviceId);
      // A screen that paired while this window is open: confirm and start a fresh code
      if (knownLinks.current && list.some((l) => !knownLinks.current!.has(l.id))) {
        message.success("Counter screen connected");
        setPairing(null);
      }
      knownLinks.current = new Set(list.map((l) => l.id));
      setLinks(list);
    } catch {
      /* the list is a convenience; ignore failures */
    }
  }, [deviceId]);

  // On open: fresh code + list, then poll the list and tick the countdown
  useEffect(() => {
    if (!open) return;
    knownLinks.current = null;
    void createCode();
    void loadLinks();
    const poll = setInterval(loadLinks, 4000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      setPairing(null);
    };
  }, [open, createCode, loadLinks]);

  const secondsLeft = pairing ? Math.max(0, Math.round((pairing.expiresAt - now) / 1000)) : 0;
  const expired = !!pairing && secondsLeft === 0;
  const pairUrl = pairing ? `${CLIENT_URL}/kiosk?code=${pairing.code}` : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pairUrl);
      message.success("Link copied — open it on the counter screen");
    } catch {
      message.error("Failed to copy link");
    }
  };

  const revoke = async (id: string) => {
    try {
      await kioskService.revokeLink(id);
      message.success("Screen disconnected");
      void loadLinks();
    } catch (e: any) {
      message.error(e?.response?.data?.msg || "Couldn't disconnect the screen");
    }
  };

  return (
    <Modal open={open} onCancel={onClose} footer={null} title="Show on a counter screen" centered width={520} destroyOnHidden>
      <p className="mt-0 text-[13.5px] text-slate-500">
        On the reception tablet, TV or PC, open <b>{CLIENT_URL?.replace(/^https?:\/\//, "")}/kiosk</b> and enter this
        code — or scan the QR with that device. No sign-in is needed there, and it only shows the check-in QR.
      </p>

      <div className="flex flex-col items-center rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-200">
        {!pairing || creating ? (
          <div className="flex h-[260px] items-center justify-center">
            {creating ? <Spin /> : <Button onClick={createCode} icon={<ReloadOutlined />}>New code</Button>}
          </div>
        ) : expired ? (
          <div className="flex h-[260px] flex-col items-center justify-center gap-3 text-slate-500">
            This code has expired.
            <Button type="primary" icon={<ReloadOutlined />} onClick={createCode}>
              New code
            </Button>
          </div>
        ) : (
          <>
            <div className="font-mono text-4xl font-bold tracking-[0.2em] text-slate-900">{formatCode(pairing.code)}</div>
            <div className="mt-1 text-[12.5px] text-slate-500">
              Valid for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")} · works once
            </div>
            <div className="mt-4 rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <QRCodeSVG value={pairUrl} size={150} />
            </div>
            <div className="mt-4 flex gap-2">
              <Button icon={<CopyOutlined />} onClick={copyLink}>
                Copy link
              </Button>
              <Button icon={<ReloadOutlined />} onClick={createCode}>
                New code
              </Button>
            </div>
          </>
        )}
      </div>

      <div className="mt-5">
        <div className="mb-2 text-[12px] font-medium uppercase tracking-wide text-slate-400">
          Paired screens ({links.length})
        </div>
        {links.length === 0 ? (
          <div className="text-[13.5px] text-slate-500">No counter screen is paired with this session yet.</div>
        ) : (
          <ul className="m-0 list-none space-y-2 p-0">
            {links.map((l, i) => (
              <li key={l.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200">
                <span className="flex items-center gap-2 text-[13.5px] text-slate-700">
                  <DesktopOutlined />
                  Screen {links.length - i}
                  <span className={`h-2 w-2 rounded-full ${l.online ? "bg-emerald-500" : "bg-slate-300"}`} />
                  <span className="text-slate-400">{l.online ? "online" : `last seen ${timeAgo(l.lastSeenAt)}`}</span>
                </span>
                <Popconfirm
                  title="Disconnect this screen?"
                  description="It stops showing the QR code right away."
                  okText="Disconnect"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => revoke(l.id)}
                >
                  <Button size="small" danger>
                    Disconnect
                  </Button>
                </Popconfirm>
              </li>
            ))}
          </ul>
        )}
        <p className="mb-0 mt-3 text-[12.5px] text-slate-400">
          While a screen is paired, the session keeps running even if you close this page. To stop it later, start the
          same device and doctor again on “Start an intake session” and press End session — that disconnects every
          paired screen.
        </p>
      </div>
    </Modal>
  );
};
