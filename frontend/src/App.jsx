import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import MobileNav from "./components/MobileNav.jsx";
import Navbar from "./components/Navbar.jsx";
import { AdminRoute, ProtectedRoute } from "./components/ProtectedRoute.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import EventsPage from "./pages/EventsPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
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

function PlaceholderView({ title, subtitle }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-graphite bg-surface p-8 text-center animate-fade-slide-up">
        <h1 className="font-display text-2xl font-bold text-cloud">{title}</h1>
        <p className="mt-2 text-sm text-cloud/70">{subtitle}</p>
      </div>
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
                  <PlaceholderView
                    title="My Bookings"
                    subtitle="Your ticket wallet will be built in Slice 3.3."
                  />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AppLayout>
                  <PlaceholderView
                    title="Admin Studio"
                    subtitle="Event management studio will be built in Slice 3.4."
                  />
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
