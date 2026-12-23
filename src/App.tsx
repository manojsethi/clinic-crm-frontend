import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { RegistrationProvider } from "./context/RegistrationContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { Layout } from "./components/Layout";
import { Login } from "./pages/Login";
import { Registration } from "./pages/Registration";
import { QRScanner } from "./pages/QRScanner";
import { QRHandler } from "./pages/QRHandler";
import { RegistrationSetup } from "./pages/RegistrationSetup";
import { Kiosk } from "./pages/Kiosk";
import { Dashboard } from "./pages/Dashboard";
import { RegistrationManagement } from "./pages/RegistrationManagement";
import { RegistrationDetail } from "./pages/RegistrationDetail";
import { UserManagement } from "./pages/UserManagement";
import Devices from "./pages/Devices";
import FileManager from "./pages/FileManager";
import ErrorLogs from "./pages/ErrorLogs";

function App() {
  return (
    <>
      <AuthProvider>
        <RegistrationProvider>
          <Router>
            <Routes>
              {/* Public Routes */}
              <Route
                path="/login"
                element={
                  <ProtectedRoute isAuthenticate={false}>
                    <Login />
                  </ProtectedRoute>
                }
              />
              <Route path="/register" element={<Registration />} />
              <Route path="/qr/:fileId" element={<QRHandler />} />
              {/* Paired counter screen: no sign-in, shows only the check-in QR */}
              <Route path="/kiosk" element={<Kiosk />} />

              {/* Protected Routes */}
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <Navigate to="/dashboard" replace />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <Dashboard />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/registrations"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <RegistrationManagement />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/file-manager"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <FileManager />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/registration-detail/:id"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <RegistrationDetail />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/scan"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <QRScanner />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/registration-setup"
                element={
                  <ProtectedRoute>
                    <RegistrationSetup />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/users"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Layout>
                      <UserManagement />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/devices"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Layout>
                      <Devices />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/error-logs"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Layout>
                      <ErrorLogs />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              {/* Catch all route */}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Router>
        </RegistrationProvider>
      </AuthProvider>
    </>
  );
}

export default App;
