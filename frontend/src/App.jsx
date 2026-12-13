import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminRoute, ProtectedRoute } from "./components/ProtectedRoute.jsx";
import WhimLogo from "./components/WhimLogo.jsx";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

function PlaceholderView({ title, subtitle }) {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-midnight text-cloud flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-md rounded-2xl border border-graphite bg-surface p-8 text-center animate-fade-slide-up">
        <div className="mb-5 flex justify-center">
          <WhimLogo variant="full" />
        </div>
        <h1 className="font-display text-2xl font-bold text-cloud">{title}</h1>
        <p className="mt-2 text-sm text-cloud/70">{subtitle}</p>
        {user && (
          <p className="mt-4 text-xs text-cloud/50">
            Signed in as {user.email} ({user.role})
          </p>
        )}
        <button
          type="button"
          onClick={logout}
          className="mt-6 rounded-xl border border-graphite bg-midnight px-4 py-2 text-sm font-medium text-cloud hover:border-coral-pop/60 hover:text-coral-pop transition-colors"
        >
          Sign out
        </button>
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
                <PlaceholderView
                  title="Discover Events"
                  subtitle="Upcoming events discovery will be built in Slice 3.2."
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute>
                <PlaceholderView
                  title="My Bookings"
                  subtitle="Your ticket wallet will be built in Slice 3.3."
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <PlaceholderView
                  title="Admin Studio"
                  subtitle="Event management studio will be built in Slice 3.4."
                />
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
