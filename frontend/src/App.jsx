import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import MobileNav from "./components/MobileNav.jsx";
import Navbar from "./components/Navbar.jsx";
import { AdminRoute, ProtectedRoute } from "./components/ProtectedRoute.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import AdminDashboardPage from "./pages/AdminDashboardPage.jsx";
import EventsPage from "./pages/EventsPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import MyBookingsPage from "./pages/MyBookingsPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

function AppLayout({ children }) {
  return (
    <div className="min-h-screen bg-midnight text-cloud">
      <Navbar />
      <main className="pb-24 md:pb-10">{children}</main>
      <MobileNav />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/events"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <EventsPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <MyBookingsPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AppLayout>
                  <AdminDashboardPage />
                </AppLayout>
              </AdminRoute>
            }
          />
          <Route path="*" element={<Navigate to="/events" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
