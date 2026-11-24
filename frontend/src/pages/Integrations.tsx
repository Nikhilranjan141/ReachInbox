import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  CheckCircle,
  ExternalLink,
  Mail,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import api from "../services/api";

type ConnectionStatus = "Connected" | "Configured" | "Not Configured";

type IntegrationStatus = {
  slack: ConnectionStatus;
  slackWorkspace: string | null;
  notifications: "Active" | "Not Active";
  google: ConnectionStatus;
  googleProfile: {
    name: string | null;
    email: string;
    picture: string | null;
  } | null;
};

type Notice = {
  kind: "success" | "error";
  text: string;
};

const initialStatus: IntegrationStatus = {
  slack: "Not Configured",
  slackWorkspace: null,
  notifications: "Not Active",
  google: "Not Configured",
  googleProfile: null,
};

function StatusBadge({ value }: { value: string }) {
  const connected = value === "Connected" || value === "Active";
  const configured = value === "Configured";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium ${
        connected
          ? "bg-green-50 text-green-700"
          : configured
            ? "bg-amber-50 text-amber-700"
            : "bg-slate-100 text-slate-600"
      }`}
    >
      {connected ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
      {value}
    </span>
  );
}

export default function Integrations() {
  const [status, setStatus] = useState(initialStatus);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const fetchStatus = useCallback(async (showRefreshNotice = false) => {
    try {
      setLoading(true);
      if (showRefreshNotice) {
        setNotice(null);
      }
      const response = await api.get("/settings", {
        params: { _refresh: Date.now() },
        headers: { "Cache-Control": "no-cache" },
      });
      setStatus({
        ...initialStatus,
        ...response.data.integrations,
      });
      if (showRefreshNotice) {
        setNotice({ kind: "success", text: "Integration status refreshed." });
      }
    } catch (error) {
      console.error("Integration status error:", error);
      setStatus(initialStatus);
      setNotice({
        kind: "error",
        text: "Unable to load integration status. Check that the backend is running, then refresh.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchStatus();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchStatus]);

  useEffect(() => {
    const googleResult = searchParams.get("google");
    const slackResult = searchParams.get("slack");
    const reason = searchParams.get("reason");

    if (!googleResult && !slackResult) {
      return;
    }

    const timer = window.setTimeout(() => {
      const integrationName = googleResult ? "Google" : "Slack";
      const result = googleResult || slackResult;
      setNotice(
        result === "connected"
          ? {
              kind: "success",
              text: `${integrationName} connected successfully.`,
            }
          : {
              kind: "error",
              text: reason || `${integrationName} connection failed.`,
            }
      );
      void fetchStatus();
      setSearchParams({}, { replace: true });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchStatus, searchParams, setSearchParams]);

  const testSlack = async () => {
    try {
      setTesting(true);
      setNotice(null);
      const response = await api.get("/slack/test-notification");
      setNotice({
        kind: "success",
        text: response.data.message || "Slack test notification sent.",
      });
      await fetchStatus();
    } catch (error) {
      console.error("Slack test error:", error);
      const message =
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        error.response &&
        typeof error.response === "object" &&
        "data" in error.response &&
        error.response.data &&
        typeof error.response.data === "object" &&
        "message" in error.response.data &&
        typeof error.response.data.message === "string"
          ? error.response.data.message
          : "Slack notification failed. Check the Slack bot token and channel configuration.";
      setNotice({ kind: "error", text: message });
    } finally {
      setTesting(false);
    }
  };

  const startGoogleOAuth = () => {
    window.location.assign(
      `${api.defaults.baseURL}/auth/google?returnTo=%2Fintegrations`
    );
  };

  const startSlackOAuth = () => {
    window.location.assign(`${api.defaults.baseURL}/slack/auth`);
  };

  const disconnectIntegration = async (integration: "google" | "slack") => {
    try {
      setLoading(true);
      setNotice(null);
      const response = await api.post(
        `/settings/integrations/${integration}/disconnect`
      );
      await fetchStatus();
      setNotice({
        kind: "success",
        text: response.data.message || `${integration} disconnected.`,
      });
    } catch (error) {
      console.error(`${integration} disconnect error:`, error);
      setNotice({
        kind: "error",
        text: `Unable to disconnect ${integration}. Please try again.`,
      });
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Integrations</h1>
          <p className="mt-1 text-gray-500">
            Connect Google and Slack, and verify their live status.
          </p>
        </div>

        <button
          onClick={() => void fetchStatus(true)}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-lg border p-4 text-sm ${
            notice.kind === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Mail className="text-red-500" size={28} />
              <h2 className="text-lg font-semibold">Google</h2>
            </div>
            {loading ? (
              <span className="text-sm text-slate-500">Checking...</span>
            ) : (
              <StatusBadge value={status.google} />
            )}
          </div>

          <p className="mb-5 mt-4 text-sm text-slate-600">
            Sign in with Google OAuth. Your profile is saved to PostgreSQL and
            the session is retained in Redis for seven days.
          </p>
          <div className="mb-5 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            Authentication: Google OAuth 2.0
          </div>

          {status.googleProfile && (
            <div className="mb-5 flex items-center gap-3 rounded-lg bg-slate-50 p-3">
              {status.googleProfile.picture ? (
                <img
                  src={status.googleProfile.picture}
                  alt=""
                  className="h-10 w-10 rounded-full"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-700">
                  {(status.googleProfile.name || status.googleProfile.email)
                    .charAt(0)
                    .toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-800">
                  {status.googleProfile.name || "Google account"}
                </p>
                <p className="truncate text-sm text-slate-500">
                  {status.googleProfile.email}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              onClick={startGoogleOAuth}
              disabled={loading || status.google === "Connected"}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status.google === "Connected" ? "Google Connected" : "Connect Google"}
              {status.google !== "Connected" && <ExternalLink size={16} />}
            </button>
            {status.google === "Connected" && (
              <button
                onClick={() => void disconnectIntegration("google")}
                disabled={loading}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Disconnect
              </button>
            )}
          </div>
        </section>

        <section className="rounded-xl border bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <MessageSquare className="text-purple-600" size={28} />
              <h2 className="text-lg font-semibold">Slack</h2>
            </div>
            {loading ? (
              <span className="text-sm text-slate-500">Checking...</span>
            ) : (
              <StatusBadge value={status.slack} />
            )}
          </div>

          <p className="mb-5 mt-4 text-sm text-slate-600">
            Connect a Slack workspace to deliver test and email rate-limit
            notifications.
          </p>

          <div className="mb-5 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <p className="mb-3">Notifications: Rate limit alerts</p>
            <div className="flex items-center justify-between gap-3">
              <span>Workspace</span>
              <span className="truncate font-medium">
                {status.slackWorkspace || "Not connected"}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span>Notifications</span>
              {loading ? (
                <span className="text-slate-500">Checking...</span>
              ) : (
                <StatusBadge value={status.notifications} />
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={startSlackOAuth}
              disabled={loading || status.slack === "Connected"}
              className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-5 py-2 text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status.slack === "Connected" ? "Slack Connected" : "Connect Slack"}
              {status.slack !== "Connected" && <ExternalLink size={16} />}
            </button>
            {status.slack === "Connected" && (
              <button
                onClick={() => void disconnectIntegration("slack")}
                disabled={loading}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Disconnect
              </button>
            )}

            <button
              onClick={() => void testSlack()}
              disabled={
                testing ||
                loading ||
                status.slack === "Not Configured"
              }
              className="inline-flex items-center gap-2 rounded-lg border border-purple-300 px-4 py-2 text-purple-700 hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Bell size={16} />
              {testing ? "Sending..." : "Test Notification"}
            </button>
          </div>
        </section>
      </div>

      <section className="rounded-xl border bg-white p-6">
        <h2 className="mb-4 font-semibold text-gray-800">
          Integration Overview
        </h2>
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-gray-600">Google OAuth</span>
            {loading ? (
              <span className="text-sm text-slate-500">Checking...</span>
            ) : (
              <StatusBadge value={status.google} />
            )}
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-gray-600">Slack Workspace</span>
            {loading ? (
              <span className="text-sm text-slate-500">Checking...</span>
            ) : (
              <StatusBadge value={status.slack} />
            )}
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-gray-600">Slack Notifications</span>
            {loading ? (
              <span className="text-sm text-slate-500">Checking...</span>
            ) : (
              <StatusBadge value={status.notifications} />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
