import React, { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Spin } from "antd";
import {
  SearchOutlined,
  AppstoreOutlined,
  SolutionOutlined,
  QrcodeOutlined,
  FolderOpenOutlined,
  TeamOutlined,
  TabletOutlined,
  BugOutlined,
  LogoutOutlined,
  EnterOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { registrationService } from "../services/api";
import { Registration } from "../types";
import { PersonAvatar } from "./ui";
import { ageInDays, formatAge, isMac } from "../utils/format";

type Item = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
};


export const CommandPalette: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [patients, setPatients] = useState<Registration[]>([]);
  const [searching, setSearching] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const role = user?.role;
  const canSearchPatients = role === "admin" || role === "doctor";

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      setPatients([]);
      // antd's modal manages focus itself; focus the input once it has opened
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [open]);

  // live patient search
  useEffect(() => {
    if (!open || !canSearchPatients || q.trim().length < 2 || !user) {
      setPatients([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const params = { search: q.trim(), limit: 5 };
        const res =
          role === "doctor"
            ? await registrationService.getRegistrationsByDoctor(user.id, params)
            : await registrationService.getRegistrations(params);
        setPatients(res.registrations);
      } catch {
        setPatients([]);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, open, canSearchPatients, role, user]);

  const go = (path: string) => () => {
    onClose();
    navigate(path);
  };

  const pages: Item[] = useMemo(() => {
    const list: Item[] = [
      { id: "dash", group: "Pages", label: "Dashboard", icon: <AppstoreOutlined />, run: go("/dashboard") },
      { id: "pat", group: "Pages", label: role === "doctor" ? "My patients" : "Patients", icon: <SolutionOutlined />, run: go("/registrations") },
    ];
    if (role === "admin")
      list.push({ id: "scan", group: "Actions", label: "Start intake session", hint: "Pair device & doctor", icon: <QrcodeOutlined />, run: go("/scan") });
    if (role === "admin" || role === "doctor")
      list.push({ id: "files", group: "Pages", label: "Files & QR codes", icon: <FolderOpenOutlined />, run: go("/file-manager") });
    if (role === "admin") {
      list.push({ id: "users", group: "Pages", label: "Staff & doctors", icon: <TeamOutlined />, run: go("/users") });
      list.push({ id: "dev", group: "Pages", label: "Devices", icon: <TabletOutlined />, run: go("/devices") });
      list.push({ id: "errs", group: "Pages", label: "Error log", hint: "Problems on phones & server", icon: <BugOutlined />, run: go("/error-logs") });
    }
    list.push({
      id: "out",
      group: "Account",
      label: "Sign out",
      icon: <LogoutOutlined />,
      run: async () => {
        onClose();
        await logout();
        navigate("/login");
      },
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const items: Item[] = useMemo(() => {
    const term = q.trim().toLowerCase();
    const filtered = term ? pages.filter((p) => p.label.toLowerCase().includes(term)) : pages;
    const pat: Item[] = patients.map((r) => ({
      id: "p" + r._id,
      group: "Patients",
      label: r.name,
      hint: `${formatAge(ageInDays(r))} · ${r.sex}`,
      icon: <PersonAvatar name={r.name} size={26} />,
      run: go(`/registration-detail/${r._id}`),
    }));
    const order = ["Pages", "Actions", "Account"];
    const sorted = [...filtered].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
    return [...pat, ...sorted];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, pages, patients]);

  useEffect(() => setActive(0), [items.length]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[active]?.run();
    }
  };

  let lastGroup = "";

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={600}
      destroyOnHidden
      styles={{ content: { padding: 0, overflow: "hidden", borderRadius: 18 }, mask: { backdropFilter: "blur(4px)" } }}
      style={{ top: 96 }}
    >
      <div onKeyDown={onKey}>
        <div className="flex items-center gap-3 border-b border-slate-100 px-5">
          <SearchOutlined className="text-lg text-slate-400" />
          <input
            ref={inputRef}
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={canSearchPatients ? "Search patients, pages, actions…" : "Search pages and actions…"}
            className="h-14 flex-1 border-0 bg-transparent text-[15.5px] text-slate-900 outline-none placeholder:text-slate-400"
          />
          {searching && <Spin size="small" />}
          <span className="kbd">Esc</span>
        </div>

        <div ref={listRef} className="max-h-[380px] overflow-y-auto p-2">
          {items.length === 0 && !searching && (
            <div className="px-4 py-10 text-center text-[13.5px] text-slate-400">
              <UserOutlined className="mb-2 block text-2xl" />
              No results for “{q}”
            </div>
          )}
          {items.map((it, idx) => {
            const header = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <React.Fragment key={it.id}>
                {header && (
                  <div className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {header}
                  </div>
                )}
                <button
                  data-idx={idx}
                  onMouseMove={() => setActive(idx)}
                  onClick={it.run}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 px-3 py-2.5 text-left transition ${
                    idx === active ? "bg-teal-50 text-teal-900" : "bg-transparent text-slate-700"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      idx === active ? "bg-white text-teal-700 shadow-sm" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {it.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{it.label}</span>
                    {it.hint && <span className="block truncate text-[12px] text-slate-500">{it.hint}</span>}
                  </span>
                  {idx === active && <EnterOutlined className="text-slate-400" />}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center gap-4 border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[12px] text-slate-500">
          <span className="flex items-center gap-1.5"><span className="kbd">↑</span><span className="kbd">↓</span> navigate</span>
          <span className="flex items-center gap-1.5"><span className="kbd">↵</span> open</span>
          <span className="ml-auto flex items-center gap-1.5">
            <span className="kbd">{isMac ? "⌘" : "Ctrl"}</span><span className="kbd">K</span> anywhere
          </span>
        </div>
      </div>
    </Modal>
  );
};
