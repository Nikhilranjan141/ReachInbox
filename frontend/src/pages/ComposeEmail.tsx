
import { useState } from "react";
import { Send } from "lucide-react";
import api from "../services/api";

export default function ComposeEmail() {
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      setLoading(true);
      setMessage("");

      const response = await api.post("/emails/schedule", {
        recipient,
        subject,
        body,
        scheduledAt: new Date(scheduledAt).toISOString(),
      });

      setMessage(response.data.message || "Email scheduled successfully!");

      setRecipient("");
      setSubject("");
      setBody("");
      setScheduledAt("");
    } catch (error: any) {
      setMessage(
        error.response?.data?.message || "Failed to schedule email. Check backend."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <h2 className="text-2xl font-bold text-slate-900">
        Compose Email
      </h2>

      <p className="text-sm text-slate-500 mt-1 mb-7">
        Create and schedule your emails.
      </p>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-sm"
      >
        <div>
          <label className="block text-sm font-medium mb-2">
            Recipient Email
          </label>
          <input
            type="email"
            required
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="recipient@example.com"
            className="w-full border border-slate-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Subject</label>
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Enter email subject"
            className="w-full border border-slate-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Email Body</label>
          <textarea
            required
            rows={7}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your email..."
            className="w-full border border-slate-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">
            Schedule Date & Time
          </label>
          <input
            type="datetime-local"
            required
            min={new Date().toISOString().slice(0, 16)}
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {message && (
          <p className="text-sm font-medium text-blue-700 bg-blue-50 p-3 rounded-lg">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-semibold"
        >
          <Send size={18} />
          {loading ? "Scheduling..." : "Schedule Email"}
        </button>
      </form>
    </div>
  );
}
