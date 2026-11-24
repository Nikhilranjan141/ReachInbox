
import { useCallback, useEffect, useState } from "react";
import { Search, RefreshCw, XCircle, Mail } from "lucide-react";
import api from "../services/api";

type Email = {
  id: string;
  recipientEmail: string;
  subject: string;
  scheduledAt: string;
  status: string;
};

type EmailsProps = {
  initialStatus?: string;
};

const filters = ["ALL", "SCHEDULED", "QUEUED", "PROCESSING", "SENT", "FAILED", "CANCELLED"];

export default function Emails({ initialStatus = "ALL" }: EmailsProps) {
  const [emails, setEmails] = useState<Email[]>([]);
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const fetchEmails = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) {
        setLoading(true);
      }
      setMessage("");

      const endpoint =
        status === "ALL" ? "/emails" : `/emails/status/${status}`;

      const response = await api.get(endpoint, {
        params: { _refresh: Date.now() },
        headers: { "Cache-Control": "no-cache" },
      });

      const result = response.data;
      const records = Array.isArray(result)
        ? result
        : result.data ?? result.emails ?? result.jobs ?? [];

      setEmails(records);
    } catch (error) {
      if (showLoading) {
        console.error("Fetch emails error:", error);
      }
      setMessage("Emails load nahi ho paaye. Backend API check karo.");
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }, [status]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchEmails();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchEmails]);

  useEffect(() => {
    if (search.trim()) {
      return;
    }

    let timer: number;
    const refreshInterval = ["QUEUED", "PROCESSING"].includes(status)
      ? 1000
      : 5000;

    const refresh = async () => {
      await fetchEmails(false);
      timer = window.setTimeout(() => {
        void refresh();
      }, refreshInterval);
    };

    timer = window.setTimeout(() => {
      void refresh();
    }, refreshInterval);

    return () => window.clearTimeout(timer);
  }, [fetchEmails, search, status]);

  
const handleSearch = async () => {
  const query = search.trim().toLowerCase();

  if (!query) {
    fetchEmails();
    return;
  }

  try {
    setLoading(true);
    setMessage("");

    const endpoint =
      status === "ALL" ? "/emails" : `/emails/status/${status}`;

    const response = await api.get(endpoint, {
      params: { _refresh: Date.now() },
      headers: { "Cache-Control": "no-cache" },
    });

    const result = response.data;
    const records = Array.isArray(result)
      ? result
      : result.data ?? result.emails ?? result.jobs ?? [];

    const filteredEmails = records.filter((email: Email) =>
      email.recipientEmail?.toLowerCase().includes(query) ||
      email.subject?.toLowerCase().includes(query)
    );

    setEmails(filteredEmails);
  } catch (error) {
    console.error("Search error:", error);
    setMessage("Search failed. Backend API check karo.");
  } finally {
    setLoading(false);
  }
};


  const cancelEmail = async (id: string) => {
    const confirmCancel = window.confirm(
      "Are you sure you want to cancel this email?"
    );

    if (!confirmCancel) return;

    try {
      await api.post(`/emails/${id}/cancel`);
      alert("Email cancelled successfully!");
      fetchEmails();
    } catch (error) {
      console.error("Cancel error:", error);
      alert("Email cancellation failed!");
    }
  };

  const getStatusStyle = (value: string) => {
    switch (value) {
      case "SENT":
        return "bg-green-100 text-green-700";
      case "SCHEDULED":
      case "QUEUED":
        return "bg-orange-100 text-orange-700";
      case "PROCESSING":
        return "bg-blue-100 text-blue-700";
      case "FAILED":
        return "bg-red-100 text-red-700";
      case "CANCELLED":
        return "bg-slate-200 text-slate-700";
      default:
        return "bg-slate-100 text-slate-700";
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
        <div>
          <h2 className="text-2xl font-bold">All Emails</h2>
          <p className="text-sm text-slate-500 mt-1">
            Manage and monitor all your scheduled emails.
          </p>
        </div>

        <button
          onClick={() => void fetchEmails()}
          disabled={loading}
          className="flex items-center justify-center gap-2 border border-slate-300 bg-white px-4 py-2.5 rounded-lg text-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row gap-4 justify-between mb-6">
          <div className="flex flex-wrap gap-2">
            {filters.map((filter) => (
              <button
                key={filter}
                onClick={() => setStatus(filter)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  status === filter
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {filter}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <div className="flex items-center gap-2 border border-slate-300 rounded-lg px-3 flex-1">
              <Search size={17} className="text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSearch();
                }}
                placeholder="Search emails..."
                className="outline-none py-2 text-sm w-full"
              />
            </div>

            <button
              onClick={handleSearch}
              className="bg-blue-600 text-white px-4 rounded-lg text-sm"
            >
              Search
            </button>
          </div>
        </div>

        {message && (
          <p className="bg-red-50 text-red-700 p-3 rounded-lg text-sm mb-4">
            {message}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px] text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-4">Recipient</th>
                <th className="p-4">Subject</th>
                <th className="p-4">Scheduled At</th>
                <th className="p-4">Status</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-500">
                    Loading emails...
                  </td>
                </tr>
              ) : emails.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center">
                    <Mail className="mx-auto text-slate-300 mb-2" size={32} />
                    <p className="text-slate-500 text-sm">
                      {status === "QUEUED"
                        ? "No emails are currently waiting in the queue. Future-dated emails appear under Scheduled Emails."
                        : status === "PROCESSING"
                          ? "No emails are being processed right now."
                          : status === "FAILED"
                            ? "No failed emails to show."
                            : "No emails found."}
                    </p>
                  </td>
                </tr>
              ) : (
                emails.map((email) => (
                  <tr
                    key={email.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="p-4 text-sm font-medium">
                      {email.recipientEmail}
                    </td>

                    <td className="p-4 text-sm text-slate-600">
                      {email.subject}
                    </td>

                    <td className="p-4 text-sm text-slate-500">
                      {new Date(email.scheduledAt).toLocaleString()}
                    </td>

                    <td className="p-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusStyle(email.status)}`}
                      >
                        {email.status}
                      </span>
                    </td>

                    <td className="p-4">
                      {["SCHEDULED", "QUEUED"].includes(email.status) && (
                        <button
                          onClick={() => cancelEmail(email.id)}
                          title="Cancel email"
                          className="flex items-center gap-1 text-red-600 hover:text-red-800 text-xs font-semibold"
                        >
                          <XCircle size={16} />
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 text-xs text-slate-500">
          Showing {emails.length} emails
        </div>
      </div>
    </div>
  );
}
