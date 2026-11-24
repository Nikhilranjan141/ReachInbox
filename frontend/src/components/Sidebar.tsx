
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Mail,
  Clock,
  FileSpreadsheet,
  Plug,
  Settings,
  ListChecks,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";

const links = [
  { name: "Dashboard", path: "/", icon: LayoutDashboard },
  { name: "All Emails", path: "/emails", icon: Mail },
  { name: "Scheduled Emails", path: "/scheduled", icon: Clock },
  { name: "Queued Emails", path: "/queued", icon: ListChecks },
  { name: "Processing Emails", path: "/processing", icon: LoaderCircle },
  { name: "Failed Emails", path: "/failed", icon: AlertCircle },
  { name: "CSV Upload", path: "/upload", icon: FileSpreadsheet },
  { name: "Integrations", path: "/integrations", icon: Plug },
  { name: "Settings", path: "/settings", icon: Settings },
];

export default function Sidebar() {
  return (
    <aside className="fixed left-0 top-0 hidden md:flex w-64 min-h-screen flex-col bg-slate-950 text-white">
      <div className="px-6 py-7 border-b border-slate-800">
        <h1 className="text-2xl font-bold">
          Reach<span className="text-blue-400">Inbox</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Email Scheduler Platform
        </p>
      </div>

      <nav className="p-4 space-y-2">
        <p className="text-xs text-slate-500 uppercase px-3 mb-4">
          Workspace
        </p>

        {links.map(({ name, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-3 rounded-lg text-sm ${
                isActive
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800"
              }`
            }
          >
            <Icon size={19} />
            {name}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto p-4 border-t border-slate-800">
        <p className="font-semibold text-sm">Nikhil Kumar</p>
        <p className="text-xs text-slate-400">Administrator</p>
      </div>
    </aside>
  );
}
