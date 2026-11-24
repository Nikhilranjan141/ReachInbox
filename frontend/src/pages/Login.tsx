import { useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Eye, EyeOff } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../services/api";

const protectedPaths = new Set([
  "/",
  "/compose",
  "/emails",
  "/scheduled",
  "/queued",
  "/processing",
  "/failed",
  "/upload",
  "/integrations",
  "/settings",
]);

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState("");
  const requestedPath = (
    location.state as { from?: { pathname?: string } } | null
  )?.from?.pathname;
  const returnTo =
    requestedPath && protectedPaths.has(requestedPath) ? requestedPath : "/";
  const error = new URLSearchParams(location.search).get("error");

  const continueWithGoogle = () => {
    window.location.assign(
      `${api.defaults.baseURL}/auth/google?returnTo=${encodeURIComponent(returnTo)}`
    );
  };

  const loginWithEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setLoginError("");

    try {
      await api.post("/auth/login", { email, password });
      navigate(returnTo, { replace: true });
    } catch (requestError) {
      const message =
        isAxiosError<{ message?: string }>(requestError)
          ? requestError.response?.data?.message
          : null;
      setLoginError(message || "Unable to log in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-white px-4 pt-[6vh]">
      <section className="mx-auto w-full max-w-[484px] rounded-xl border border-slate-200 bg-white px-8 py-12 md:px-14">
        <h1 className="mb-7 text-center text-4xl font-semibold text-slate-900">
          Login
        </h1>

        {(error || loginError) && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-center text-sm text-red-700"
          >
            {loginError || error}
          </p>
        )}

        <button
          type="button"
          onClick={continueWithGoogle}
          className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#e5f5ec] px-4 text-base font-medium text-slate-800 transition-colors hover:bg-[#d8f0e2] focus:outline-none focus:ring-2 focus:ring-green-600 focus:ring-offset-2"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            className="h-5 w-5"
          >
            <path
              fill="#4285F4"
              d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z"
            />
            <path
              fill="#34A853"
              d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5.1c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.2H5.9v5.3A20 20 0 0 0 24 44Z"
            />
            <path
              fill="#FBBC05"
              d="M12.8 27.8a12 12 0 0 1 0-7.6v-5.3H5.9a20 20 0 0 0 0 18.2l6.9-5.3Z"
            />
            <path
              fill="#EA4335"
              d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8A19.4 19.4 0 0 0 24 4 20 20 0 0 0 5.9 14.9l6.9 5.3C14.4 15.5 18.8 12 24 12Z"
            />
          </svg>
          Login with Google
        </button>

        <div className="my-5 flex items-center gap-4 text-sm text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          <span>or sign up through email</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={loginWithEmail} className="space-y-3">
          <label className="sr-only" htmlFor="login-email">
            Email ID
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email ID"
            className="h-14 w-full rounded-xl bg-[#f3f5f4] px-5 text-sm text-slate-800 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-green-600"
          />

          <label className="sr-only" htmlFor="login-password">
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Password"
              className="h-14 w-full rounded-xl bg-[#f3f5f4] px-5 pr-14 text-sm text-slate-800 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-green-600"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 hover:text-slate-800"
            >
              {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 h-12 w-full rounded-xl bg-[#00a63c] px-4 text-base font-medium text-white transition-colors hover:bg-[#009235] focus:outline-none focus:ring-2 focus:ring-green-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Logging in..." : "Login"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-500">
          Google account ke liye pehle Google se login karke Settings mein
          password set karein.
        </p>
      </section>
    </main>
  );
}
