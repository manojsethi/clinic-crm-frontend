import React, { useEffect, useMemo, useState } from "react";
import { Layout as AntLayout, Menu, Button, Dropdown, Drawer, Grid, Tooltip, Breadcrumb } from "antd";
import type { MenuProps } from "antd";
import {
  AppstoreOutlined,
  TeamOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  QrcodeOutlined,
  FolderOpenOutlined,
  SolutionOutlined,
  TabletOutlined,
  BugOutlined,
  MenuOutlined,
  DownOutlined,
  HomeOutlined,
  SearchOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";
import { useAuth } from "../context/AuthContext";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Brand, PersonAvatar } from "./ui";
import { roleMeta, isMac } from "../utils/format";
import { CommandPalette } from "./CommandPalette";
import { errorLogService } from "../services/api";

const { Header, Sider, Content } = AntLayout;

const routeTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/registrations": "Patients",
  "/registration-detail": "Patient details",
  "/scan": "Start intake session",
  "/users": "Staff & doctors",
  "/devices": "Devices",
  "/file-manager": "Files & QR codes",
  "/error-logs": "Error log",
};

const SIDER_KEY = "clinic-crm:sider-collapsed";

const LiveClock: React.FC = () => {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="hidden items-center gap-2 text-[13px] text-slate-500 lg:inline-flex">
      <span className="font-semibold tabular-nums text-slate-800">
        {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
      </span>
      {now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
    </span>
  );
};

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const screens = Grid.useBreakpoint();
  const isDesktop = !!screens.lg;
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDER_KEY) === "1");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => localStorage.setItem(SIDER_KEY, collapsed ? "1" : "0"), [collapsed]);
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const role = user?.role;

  // Live count of problems in the last 24h, shown next to "Error log"
  const [errorCount, setErrorCount] = useState(0);
  useEffect(() => {
    if (role !== "admin") return;
    let alive = true;
    const fetchCount = () =>
      errorLogService
        .summary()
        .then((r) => alive && setErrorCount(r.last24h.total))
        .catch(() => undefined);
    fetchCount();
    const t = setInterval(fetchCount, 120000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [role, location.pathname]);
  const menuItems: MenuProps["items"] = useMemo(() => {
    const groups: MenuProps["items"] = [
      { type: "group", label: "Overview", children: [{ key: "/dashboard", icon: <AppstoreOutlined />, label: "Dashboard" }] },
      {
        type: "group",
        label: "Patients",
        children: [
          { key: "/registrations", icon: <SolutionOutlined />, label: role === "doctor" ? "My patients" : "Patients" },
          ...(role === "admin" ? [{ key: "/scan", icon: <QrcodeOutlined />, label: "Intake session" }] : []),
        ],
      },
    ];
    if (role === "admin" || role === "doctor")
      groups.push({ type: "group", label: "Resources", children: [{ key: "/file-manager", icon: <FolderOpenOutlined />, label: "Files & QR codes" }] });
    if (role === "admin")
      groups.push({
        type: "group",
        label: "Administration",
        children: [
          { key: "/users", icon: <TeamOutlined />, label: "Staff & doctors" },
          { key: "/devices", icon: <TabletOutlined />, label: "Devices" },
          {
            key: "/error-logs",
            icon: <BugOutlined />,
            label: (
              <span className="flex items-center justify-between gap-2">
                Error log
                {errorCount > 0 && (
                  <span className="min-w-5 rounded-full bg-rose-500 px-1.5 text-center text-[11px] font-bold leading-5 text-white">
                    {errorCount > 99 ? "99+" : errorCount}
                  </span>
                )}
              </span>
            ),
          },
        ],
      });
    return groups;
  }, [role, errorCount]);

  const collapsedItems: MenuProps["items"] = useMemo(
    () => (menuItems ?? []).flatMap((g: any) => (g?.type === "group" ? g.children : [g])),
    [menuItems]
  );

  const selectedKey = "/" + (location.pathname.split("/")[1] || "dashboard");
  const activeMenuKey = selectedKey === "/registration-detail" ? "/registrations" : selectedKey;
  const pageTitle = routeTitles[selectedKey] ?? "";
  const meta = roleMeta[role ?? "staff"];

  const userMenu: MenuProps["items"] = [
    {
      key: "who",
      disabled: true,
      label: (
        <div className="flex items-center gap-3 py-1.5">
          <PersonAvatar name={user?.username} size={38} />
          <div>
            <div className="font-semibold text-slate-900">
              {role === "doctor" ? "Dr. " : ""}
              {user?.username}
            </div>
            <div className="text-xs text-slate-500">{meta?.label} account</div>
          </div>
        </div>
      ),
    },
    { type: "divider" },
    { key: "search", icon: <SearchOutlined />, label: "Search", extra: isMac ? "⌘K" : "Ctrl K", onClick: () => setPaletteOpen(true) },
    { key: "logout", icon: <LogoutOutlined />, danger: true, label: "Sign out", onClick: handleLogout },
  ];

  const nav = (isCollapsed: boolean) => (
    <div className="sidebar-glow flex h-full flex-col">
      <div className={`flex h-[68px] shrink-0 items-center ${isCollapsed ? "justify-center" : "px-5"}`}>
        <Link to="/dashboard">
          <Brand dark compact={isCollapsed} subtitle="Clinic workspace" />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        <Menu
          theme="dark"
          mode="inline"
          inlineCollapsed={isCollapsed}
          selectedKeys={[activeMenuKey]}
          items={isCollapsed ? collapsedItems : menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ border: "none", background: "transparent" }}
        />
      </div>

      {!isCollapsed && role === "admin" && (
        <div className="mx-3 mb-3 overflow-hidden rounded-2xl p-4 hero-gradient">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-lg text-white">
            <QrcodeOutlined />
          </div>
          <div className="mt-3 text-[14px] font-semibold text-white">Ready for patients?</div>
          <div className="mt-0.5 text-[12px] leading-relaxed text-teal-50/80">
            Turn a tablet into a self check-in kiosk.
          </div>
          <button
            onClick={() => navigate("/scan")}
            className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border-0 bg-white py-2 text-[13px] font-semibold text-teal-800 transition hover:bg-teal-50"
          >
            Start session <ArrowRightOutlined />
          </button>
        </div>
      )}

      <div className="shrink-0 border-t border-white/5 p-3">
        {isCollapsed ? (
          <Tooltip title="Sign out" placement="right">
            <button
              onClick={handleLogout}
              className="mx-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border-0 bg-white/5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
            >
              <LogoutOutlined />
            </button>
          </Tooltip>
        ) : (
          <div className="flex items-center gap-3 rounded-xl p-2">
            <div className="relative">
              <PersonAvatar name={user?.username} size={36} />
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0a101d] bg-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-semibold text-white">
                {role === "doctor" ? "Dr. " : ""}
                {user?.username}
              </div>
              <div className="text-[11.5px] text-slate-400">{meta?.label}</div>
            </div>
            <Tooltip title="Sign out">
              <button
                onClick={handleLogout}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
              >
                <LogoutOutlined />
              </button>
            </Tooltip>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <AntLayout style={{ height: "100vh", overflow: "hidden" }}>
      {isDesktop ? (
        <Sider
          trigger={null}
          collapsible
          collapsed={collapsed}
          width={260}
          collapsedWidth={80}
          style={{ height: "100vh", zIndex: 20, background: "#0a101d" }}
        >
          {nav(collapsed)}
        </Sider>
      ) : (
        <Drawer
          placement="left"
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          width={280}
          closable={false}
          styles={{ body: { padding: 0, background: "#0a101d" } }}
        >
          {nav(false)}
        </Drawer>
      )}

      <AntLayout className="app-canvas" style={{ height: "100vh", overflow: "hidden" }}>
        <Header
          className="!flex !h-[68px] items-center justify-between gap-4 border-b border-slate-200/70 !bg-white/70 !px-4 backdrop-blur-xl sm:!px-6"
          style={{ position: "sticky", top: 0, zIndex: 10, lineHeight: "normal" }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="text"
              aria-label="Toggle navigation"
              icon={isDesktop ? (collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />) : <MenuOutlined />}
              onClick={() => (isDesktop ? setCollapsed((c) => !c) : setDrawerOpen(true))}
              className="!text-slate-500"
            />
            <Breadcrumb
              className="hidden md:block"
              items={[
                { title: <Link to="/dashboard"><HomeOutlined /></Link> },
                ...(selectedKey === "/registration-detail" ? [{ title: <Link to="/registrations">Patients</Link> }] : []),
                { title: <span className="font-semibold text-slate-800">{pageTitle}</span> },
              ]}
            />
            <span className="truncate font-semibold text-slate-800 md:hidden">{pageTitle}</span>
          </div>

          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden h-10 w-full max-w-[380px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white/80 px-3.5 text-left text-[13.5px] text-slate-400 shadow-sm transition hover:border-slate-300 hover:text-slate-500 sm:flex"
          >
            <SearchOutlined />
            <span className="flex-1">
              {role === "staff" ? "Search pages…" : "Search patients, pages…"}
            </span>
            <span className="kbd">{isMac ? "⌘" : "Ctrl"}</span>
            <span className="kbd">K</span>
          </button>

          <div className="flex shrink-0 items-center gap-3">
            <Button
              type="text"
              className="sm:!hidden"
              icon={<SearchOutlined />}
              onClick={() => setPaletteOpen(true)}
            />
            <LiveClock />
            <span className="hidden h-6 w-px bg-slate-200 lg:inline-block" />
            <Dropdown menu={{ items: userMenu }} placement="bottomRight" trigger={["click"]}>
              <button className="flex cursor-pointer items-center gap-2.5 rounded-full border-0 bg-transparent py-1 pl-1 pr-2 transition hover:bg-slate-100">
                <PersonAvatar name={user?.username} size={34} />
                <span className="hidden text-left leading-tight xl:block">
                  <span className="block text-[13px] font-semibold text-slate-800">{user?.username}</span>
                  <span className="block text-[11.5px] text-slate-500">{meta?.label}</span>
                </span>
                <DownOutlined className="text-[10px] text-slate-400" />
              </button>
            </Dropdown>
          </div>
        </Header>

        <Content style={{ overflowY: "auto" }}>
          <div
            key={location.pathname}
            className="animate-fade-up mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
          >
            {children}
          </div>
        </Content>
      </AntLayout>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </AntLayout>
  );
};
