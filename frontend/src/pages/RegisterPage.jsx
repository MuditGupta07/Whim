import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import WhimLogo from "../components/WhimLogo.jsx";
import { useAuth } from "../context/AuthContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/events" replace />;
  }

  function validateForm() {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      return "Please enter your name.";
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      return "Please enter a valid email address.";
    }
    if (password.length < 8) {
      return "Password must be at least 8 characters long.";
    }
    if (new TextEncoder().encode(password).length > 72) {
      return "Password must not exceed 72 UTF-8 bytes.";
    }
    return "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password);
      navigate("/events", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to create account. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-screen bg-midnight text-cloud flex items-center justify-center px-4 py-12"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 0%, rgba(197, 255, 74, 0.12), transparent 55%)",
      }}
    >
      <main className="w-full max-w-md animate-fade-slide-up">
        <div className="bg-surface border border-graphite rounded-2xl p-8 shadow-2xl">
          <div className="mb-8 flex flex-col gap-4">
            <WhimLogo variant="full" />
            <div>
              <h1 className="font-display text-3xl font-bold text-cloud">
                Join the afterhours.
              </h1>
              <p className="mt-1.5 text-sm text-cloud/65">
                No plans? No problem. Grab seats in seconds.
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
                htmlFor="register-name"
                className="block text-xs font-medium uppercase tracking-wider text-cloud/70 mb-2"
              >
                Name
              </label>
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full rounded-xl border border-graphite bg-midnight px-4 py-3 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="block text-xs font-medium uppercase tracking-wider text-cloud/70 mb-2"
              >
                Email
              </label>
              <input
                id="register-email"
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
                htmlFor="register-password"
                className="block text-xs font-medium uppercase tracking-wider text-cloud/70 mb-2"
              >
                Password
              </label>
              <input
                id="register-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-xl border border-graphite bg-midnight px-4 py-3 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-lime-electric px-4 py-3 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed transition-all"
            >
              {submitting ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-cloud/65">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-medium text-lime-electric hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export default RegisterPage;
