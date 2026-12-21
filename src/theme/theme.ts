import type { ThemeConfig } from "antd";

/**
 * Central design tokens. Every colour used across the app comes from here
 * (or the matching CSS variables in index.css), so the look stays consistent.
 */
export const palette = {
  primary: "#0d9488", // teal-600
  primaryHover: "#0f766e",
  primarySoft: "#ccfbf1",
  ink: "#0f172a", // slate-900
  inkSoft: "#475569", // slate-600
  muted: "#94a3b8", // slate-400
  line: "#e2e8f0", // slate-200
  surface: "#ffffff",
  canvas: "#f5f7fa",
  sidebar: "#0b1220",
  success: "#16a34a",
  warning: "#d97706",
  danger: "#dc2626",
  info: "#2563eb",
};

export const theme: ThemeConfig = {
  token: {
    colorPrimary: palette.primary,
    colorInfo: palette.info,
    colorSuccess: palette.success,
    colorWarning: palette.warning,
    colorError: palette.danger,
    colorTextBase: palette.ink,
    colorBorder: "#dbe2ea",
    colorBorderSecondary: "#edf1f5",
    colorBgLayout: palette.canvas,
    fontFamily:
      "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    fontSize: 14,
    borderRadius: 10,
    borderRadiusLG: 14,
    borderRadiusSM: 8,
    controlHeight: 38,
    controlHeightLG: 46,
    boxShadow:
      "0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)",
    boxShadowSecondary:
      "0 8px 30px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06)",
  },
  components: {
    Layout: {
      siderBg: palette.sidebar,
      headerBg: "rgba(255,255,255,0.85)",
      bodyBg: palette.canvas,
    },
    Menu: {
      darkItemBg: "transparent",
      darkSubMenuItemBg: "transparent",
      darkItemColor: "#94a3b8",
      darkItemHoverColor: "#f8fafc",
      darkItemHoverBg: "rgba(148,163,184,0.10)",
      darkItemSelectedBg: "rgba(13,148,136,0.18)",
      darkItemSelectedColor: "#5eead4",
      darkGroupTitleColor: "#475569",
      itemHeight: 42,
      itemBorderRadius: 10,
      itemMarginInline: 12,
      iconSize: 16,
      groupTitleFontSize: 11,
    },
    Card: {
      paddingLG: 22,
      headerFontSize: 15,
    },
    Table: {
      headerBg: "#f8fafc",
      headerColor: palette.inkSoft,
      headerSplitColor: "transparent",
      rowHoverBg: "#f8fafc",
      cellPaddingBlock: 14,
      borderColor: "#eef2f6",
    },
    Button: {
      fontWeight: 500,
      primaryShadow: "0 4px 14px rgba(13,148,136,0.28)",
      defaultShadow: "0 1px 2px rgba(15,23,42,0.05)",
    },
    Input: { activeShadow: "0 0 0 3px rgba(13,148,136,0.15)" },
    Select: { optionSelectedBg: "#f0fdfa" },
    Tag: { defaultBg: "#f1f5f9" },
    Modal: { titleFontSize: 17 },
    Steps: { iconSize: 34 },
    Tabs: { titleFontSize: 14, horizontalItemPadding: "12px 4px" },
  },
};
