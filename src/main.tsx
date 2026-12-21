import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App as AntdApp, ConfigProvider } from "antd";
import { StyleProvider } from "@ant-design/cssinjs";
import "@ant-design/v5-patch-for-react-19";
import "./index.css";
import App from "./App.tsx";
import { theme } from "./theme/theme";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { installErrorReporting } from "./utils/errorReporter";

// Report crashes and failed requests to the admin Error log
installErrorReporting();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Put antd styles in the `antd` CSS layer so Tailwind utilities can override them */}
    <StyleProvider layer>
      <ConfigProvider theme={theme}>
        <AntdApp>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </AntdApp>
      </ConfigProvider>
    </StyleProvider>
  </StrictMode>
);
