import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import WhimLogo from "../components/WhimLogo.jsx";
import { useAuth } from "../context/AuthContext";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/events" replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter both your email and password.");
      return;
    }

    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
      navigate("/events", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-screen bg-midnight text-cloud flex items-center justify-center px-4 py-12"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 0%, rgba(155, 123, 255, 0.16), transparent 55%)",
      }}
    >
      <main className="w-full max-w-md animate-fade-slide-up">
        <div className="bg-surface border border-graphite rounded-2xl p-8 shadow-2xl">
          <div className="mb-8 flex flex-col gap-4">
            <WhimLogo variant="full" />
            <div>
              <h1 className="font-display text-3xl font-bold text-cloud">
                Welcome back.
              </h1>
              <p className="mt-1.5 text-sm text-cloud/65">
                Sign in to snag last-minute tickets and manage your passes.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-coral-pop/40 bg-coral-pop/10 px-4 py-3 text-sm text-coral-pop"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium uppercase tracking-wider text-cloud/70 mb-2"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-graphite bg-midnight px-4 py-3 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium uppercase tracking-wider text-cloud/70 mb-2"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-graphite bg-midnight px-4 py-3 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-lime-electric px-4 py-3 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed transition-all"
            >
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-cloud/65">
            New to WHIM?{" "}
            <Link
              to="/register"
              className="font-medium text-lime-electric hover:underline"
            >
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export default LoginPage;
