
import {
  BrowserRouter,
  Navigate,
  Routes,
  Route,
  useLocation,
  useNavigate,
  Link,
} from "react-router-dom";
import { Bell, LogOut, Search, Plus } from "lucide-react";
import Sidebar from "./components/Sidebar";
import ComposeEmail from "./pages/ComposeEmail";
import Emails from "./pages/Emails";
import CSVUpload from "./pages/CSVUpload";
import Integrations from "./pages/Integrations";
import ScheduledEmails from "./pages/ScheduledEmails";
import QueuedEmails from "./pages/QueuedEmails";
import ProcessingEmails from "./pages/ProcessingEmails";
import FailedEmails from "./pages/FailedEmails";
import Settings from "./pages/Settings";
import Login from "./pages/Login";
import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import api from "./services/api";

type AuthUser = {
  id: string;
  name: string | null;
  email: string;
  picture: string | null;
};

type RecentEmail = {
  id: string;
  recipientEmail: string;
  subject: string;
  status: string;
};

function Dashboard() {

  const [stats, setStats] = useState({
  total: 0,
  scheduled: 0,
  sent: 0,
  failed: 0,
  processing: 0,
});

useEffect(() => {
  const fetchStats = async () => {
    try {
      const response = await api.get("/emails/stats");
      setStats(response.data.stats);
    } catch (error) {
      console.error("Dashboard stats error:", error);
    }
  };

  fetchStats();
}, []);


const [recentEmails, setRecentEmails] = useState<RecentEmail[]>([]);

useEffect(() => {
  const fetchRecentEmails = async () => {
    try {
      const response = await api.get("/emails");
      const data = response.data;

      const emails = Array.isArray(data)
        ? data
        : data.emails || data.data || [];

      setRecentEmails(emails.slice(0, 5));
    } catch (error) {
      console.error("Recent emails error:", error);
    }
  };

  fetchRecentEmails();
}, []);

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold">Overview</h2>
          <p className="text-sm text-slate-500 mt-1">
            Track and manage your email campaigns.
          </p>
        </div>
        <Link to="/compose" className="bg-blue-600 text-white px-5 py-3 rounded-lg text-sm font-semibold">
  <Plus size={17} className="inline mr-2" />
  Compose Email
</Link>
      </div>

      
<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
  {[
    ["Total Emails", stats.total, "text-blue-600"],
    ["Scheduled", stats.scheduled, "text-orange-600"],
    ["Sent", stats.sent, "text-green-600"],
    ["Failed", stats.failed, "text-red-600"],
    ["Processing", stats.processing, "text-purple-600"],
  ].map(([title, value, color]) => (
    <div
      key={title}
      className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm"
    >
      <p className="text-sm text-slate-500">{title}</p>
      <h3 className={`text-3xl font-bold mt-3 ${color}`}>
        {value}
      </h3>
    </div>
  ))}
</div>


      
<div className="mt-8 bg-white rounded-xl border border-slate-200 p-6">
  <h3 className="font-bold text-lg mb-4">Recent Email Activity</h3>

  <div className="overflow-x-auto">
    <table className="w-full text-sm text-left">
      <thead>
        <tr className="border-b text-slate-500">
          <th className="py-3">Recipient</th>
          <th className="py-3">Subject</th>
          <th className="py-3">Status</th>
        </tr>
      </thead>
      <tbody>
        {recentEmails.length > 0 ? (
          recentEmails.map((email) => (
            <tr key={email.id} className="border-b last:border-0">
              <td className="py-3">{email.recipientEmail}</td>
              <td className="py-3">{email.subject}</td>
              <td className="py-3">
                <span className="font-semibold">{email.status}</span>
              </td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={3} className="py-5 text-center text-slate-500">
              No email activity found.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
</div>

    </div>
  );
}

function Placeholder({ title }: { title: string }) {
  return (
    <div className="bg-white p-8 rounded-xl border border-slate-200">
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="text-slate-500 mt-2">This page will be implemented next.</p>
    </div>
  );
}

function Layout({
  user,
  onLogout,
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const location = useLocation();

  const titles: Record<string, string> = {
    "/": "Dashboard",
    "/compose": "Compose Email",
    "/emails": "All Emails",
    "/scheduled": "Scheduled Emails",
    "/queued": "Queued Emails",
    "/processing": "Processing Emails",
    "/failed": "Failed Emails",
    "/upload": "CSV Upload",
    "/integrations": "Integrations",
    "/settings": "Settings",
  };

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <Sidebar />

      <main className="flex-1 md:ml-64">
        <header className="h-20 bg-white border-b border-slate-200 px-5 md:px-8 flex items-center justify-between sticky top-0 z-10">
          <div>
            <h1 className="text-lg font-bold">{titles[location.pathname] || "ReachInbox"}</h1>
            <p className="text-xs text-slate-500">Email Scheduler Platform</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 bg-slate-100 px-3 py-2 rounded-lg">
              <Search size={17} className="text-slate-400" />
              <input placeholder="Search..." className="bg-transparent outline-none text-sm w-28" />
            </div>
            <Bell size={20} className="text-slate-600" />
            {user.picture ? (
              <img
                src={user.picture}
                alt=""
                className="h-9 w-9 rounded-full"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
                {(user.name || user.email).charAt(0).toUpperCase()}
              </div>
            )}
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </header>

        <section className="p-5 md:p-8 max-w-7xl mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/compose" element={<ComposeEmail />} />
            <Route path="/emails" element={<Emails />} />
            <Route path="/scheduled" element={<ScheduledEmails />} />
            <Route path="/queued" element={<QueuedEmails />} />
            <Route path="/processing" element={<ProcessingEmails />} />
            <Route path="/failed" element={<FailedEmails />} />
            <Route path="/upload" element={<CSVUpload />} />
            <Route path="/integrations" element={<Integrations />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Placeholder title="Page Not Found" />} />
          </Routes>
        </section>
      </main>
    </div>
  );
}

function AppRoutes() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const location = useLocation();
  const navigate = useNavigate();

  const checkSession = useCallback(async () => {
    setCheckingSession(true);
    setSessionError("");

    try {
      const response = await api.get("/auth/session");
      setUser(response.data.authenticated ? response.data.user : null);
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 401) {
        setUser(null);
      } else {
        console.error("Login session check failed:", error);
        setSessionError("Unable to verify your login. Check the backend and retry.");
      }
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkSession();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [checkSession]);

  const logout = async () => {
    try {
      await api.post("/auth/logout");
      setUser(null);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
      setSessionError("Unable to log out. Please try again.");
    }
  };

  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white text-slate-500">
        Checking login...
      </main>
    );
  }

  if (sessionError) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-4 text-center">
        <p role="alert" className="text-sm text-red-700">
          {sessionError}
        </p>
        <button
          onClick={() => void checkSession()}
          className="rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-700"
        >
          Retry
        </button>
      </main>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="*"
          element={
            <Navigate
              to="/login"
              replace
              state={{ from: location }}
            />
          }
        />
      </Routes>
    );
  }

  if (location.pathname === "/login") {
    return <Navigate to="/" replace />;
  }

  return <Layout user={user} onLogout={() => void logout()} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
