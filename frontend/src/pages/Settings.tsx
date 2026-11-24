
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import api from "../services/api";
import {
  KeyRound,
  Server,
  Database,
  Mail,
  Settings as SettingsIcon,
  ShieldCheck,
  Plug,
  RefreshCw,
} from "lucide-react";

type SettingsData = {
  system: {
    backend: string;
    database: string;
    redis: string;
    queue: string;
    emailProvider: string;
    searchEngine: string;
  };
  worker: {
    concurrency: number;
    retryAttempts: number;
    retryStrategy: string;
  };
  scheduling: {
    minimumSenderInterval: string;
    idempotency: string;
    delayedJobs: string;
  };
  rateLimits: {
    globalHourlyLimit: number;
    window: string;
    onLimit: string;
  };
  integrations: {
    slack: string;
    google: string;
  };
  senderAccounts: {
    id: string;
    email: string;
    hourlyLimit: number;
    minIntervalSeconds: number;
    isActive: boolean;
  }[];
};

export default function Settings() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/settings", {
        params: { _refresh: Date.now() },
        headers: { "Cache-Control": "no-cache" },
      });
      setData(response.data);
    } catch (err) {
      console.error("Settings error:", err);
      setError("Unable to load settings. Check backend server.");
    } finally {
      setLoading(false);
    }
  }, []);

  const setAccountPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");

    if (newPassword.length < 8 || newPassword.length > 128) {
      setPasswordError("Password must be between 8 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    try {
      setSavingPassword(true);
      const response = await api.put("/auth/password", {
        password: newPassword,
      });
      setPasswordMessage(response.data.message);
      setNewPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      const message = isAxiosError<{ message?: string }>(requestError)
        ? requestError.response?.data?.message
        : null;
      setPasswordError(message || "Unable to set password. Please try again.");
    } finally {
      setSavingPassword(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchSettings();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchSettings]);

  if (loading) {
    return <div className="p-6 text-gray-500">Loading settings...</div>;
  }

  if (error || !data) {
    return (
      <div className="p-6">
        <p className="text-red-600">{error}</p>
        <button
          onClick={fetchSettings}
          className="mt-4 bg-blue-600 text-white px-4 py-2 rounded-lg"
        >
          Retry
        </button>
      </div>
    );
  }

  const sections = [
    {
      title: "System Configuration",
      icon: Server,
      items: [
        ["Backend Server", data.system.backend],
        ["Database", data.system.database],
        ["Redis", data.system.redis],
        ["Queue System", data.system.queue],
        ["Email Provider", data.system.emailProvider],
        ["Search Engine", data.system.searchEngine],
      ],
    },
    {
      title: "Worker Configuration",
      icon: SettingsIcon,
      items: [
        ["Worker Concurrency", data.worker.concurrency],
        ["Retry Attempts", data.worker.retryAttempts],
        ["Retry Strategy", data.worker.retryStrategy],
      ],
    },
    {
      title: "Email Scheduling",
      icon: Mail,
      items: [
        ["Delayed Jobs", data.scheduling.delayedJobs],
        ["Minimum Sender Interval", data.scheduling.minimumSenderInterval],
        ["Duplicate Prevention", data.scheduling.idempotency],
      ],
    },
    {
      title: "Rate Limit Configuration",
      icon: ShieldCheck,
      items: [
        ["Global Hourly Limit", `${data.rateLimits.globalHourlyLimit} emails`],
        ["Rate Limit Window", data.rateLimits.window],
        ["When Limit Is Reached", data.rateLimits.onLimit],
      ],
    },
    {
      title: "Integrations",
      icon: Plug,
      items: [
        ["Slack OAuth", data.integrations.slack],
        ["Google OAuth", data.integrations.google],
      ],
    },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Settings</h1>
          <p className="text-gray-500 mt-1">
            Live application configuration and system information.
          </p>
        </div>

        <button
          onClick={fetchSettings}
          disabled={loading}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          ["Database", data.system.database],
          ["Redis", data.system.redis],
          ["Backend", data.system.backend],
        ].map(([name, value]) => (
          <div key={name} className="bg-white border rounded-xl p-5">
            <div className="flex items-center gap-2 text-gray-500 text-sm">
              <Database size={18} />
              {name}
            </div>
            <p className="text-lg font-semibold mt-3 text-gray-800">
              {value}
            </p>
          </div>
        ))}
      </div>

      {sections.map((section) => {
        const Icon = section.icon;

        return (
          <div
            key={section.title}
            className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm"
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="bg-blue-50 text-blue-600 p-2 rounded-lg">
                <Icon size={20} />
              </div>
              <h2 className="text-lg font-semibold text-gray-800">
                {section.title}
              </h2>
            </div>

            <div className="space-y-4">
              {section.items.map(([name, value]) => (
                <div
                  key={String(name)}
                  className="flex flex-col sm:flex-row sm:justify-between gap-2 border-b border-gray-100 pb-3 last:border-0 last:pb-0"
                >
                  <span className="text-sm text-gray-600">{name}</span>
                  <span className="text-sm font-medium text-gray-800 sm:text-right">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
            <KeyRound size={20} />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-800">
              Email Password
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Google se signed in users yahan apna email login password set ya
              update kar sakte hain.
            </p>
          </div>
        </div>

        {passwordMessage && (
          <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
            {passwordMessage}
          </p>
        )}
        {passwordError && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {passwordError}
          </p>
        )}

        <form onSubmit={setAccountPassword} className="grid gap-3 sm:max-w-md">
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            placeholder="New password (at least 8 characters)"
            aria-label="New password"
            className="rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Confirm new password"
            aria-label="Confirm new password"
            className="rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={savingPassword}
            className="w-fit rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {savingPassword ? "Saving..." : "Set email password"}
          </button>
        </form>
      </section>

      <div className="bg-white border rounded-xl p-6">
        <h2 className="text-lg font-semibold mb-4">Sender Accounts</h2>
        <p className="mb-4 text-sm text-gray-500">
          Each sender has its own hourly cap in addition to the global cap.
          Emails that exceed either limit are rescheduled, not discarded.
        </p>

        {data.senderAccounts.length === 0 ? (
          <p className="text-sm text-gray-500">No sender accounts found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-3">Sender Email</th>
                  <th className="p-3">Hourly Limit</th>
                  <th className="p-3">Minimum Interval</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.senderAccounts.map((sender) => (
                  <tr key={sender.id} className="border-t">
                    <td className="p-3">{sender.email}</td>
                    <td className="p-3">{sender.hourlyLimit} / UTC hour</td>
                    <td className="p-3">{sender.minIntervalSeconds}s</td>
                    <td className="p-3">
                      {sender.isActive ? "Active" : "Inactive"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
