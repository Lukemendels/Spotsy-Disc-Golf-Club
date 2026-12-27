import React from "react";
import { useAuth } from "../context/AuthContext";
import {
  Home,
  Calendar,
  Users,
  GraduationCap,
  Sparkles,
  MapPin,
  UserCheck,
  ShieldAlert,
  ShieldCheck,
  LogOut,
  LogIn,
  Wrench,
  MessagesSquare,
} from "lucide-react";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab }) => {
  const { user, userProfile, isAdmin, loading, signInWithGoogle, signOut } = useAuth();

  const navItems = [
    { id: "member", label: "League check-in", icon: UserCheck },
    { id: "home", label: "Dashboard", icon: Home },
    { id: "events", label: "Events", icon: Calendar },
    { id: "rounds", label: "Casual Rounds", icon: Users },
    { id: "community", label: "Community Feed", icon: MessagesSquare },
    ...(isAdmin ? [{ id: "clubOps", label: "Run league night", icon: Wrench }] : []),
    { id: "beginner", label: "New Players", icon: GraduationCap },
    { id: "join", label: "Join the Club", icon: Sparkles },
    { id: "courses", label: "Courses", icon: MapPin },
    { id: "leadership", label: "Leadership", icon: UserCheck },
  ];

  if (isAdmin) navItems.push({ id: "admin", label: "Admin Panel", icon: ShieldAlert });

  const displayName = userProfile?.displayName || user?.displayName || "Member";

  return (
    <aside className="hidden lg:flex w-64 bg-slate-900 text-slate-300 flex-col shrink-0 border-r border-slate-800 h-screen sticky top-0 z-30">
      <div onClick={() => setActiveTab("home")} className="p-5 flex items-center gap-3 cursor-pointer group hover:bg-slate-800/50 transition-colors">
        <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center text-white font-bold text-xl shadow-md shadow-green-950/50 group-hover:scale-105 transition-transform">S</div>
        <div>
          <h1 className="text-white font-bold leading-none text-lg tracking-tight">Spotsy</h1>
          <p className="text-[10px] uppercase tracking-widest text-slate-400 mt-0.5 font-medium">Disc Golf Club</p>
        </div>
      </div>

      <nav className="flex-1 px-3 space-y-1 py-2 overflow-y-auto scroll-hide">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button key={item.id} onClick={() => setActiveTab(item.id)} className={`w-full flex items-center px-4 py-3 text-sm font-medium rounded-md transition-colors ${isActive ? item.id === "clubOps" ? "bg-amber-500 text-slate-950 border-l-4 border-amber-200 shadow-sm" : "bg-slate-800 text-white border-l-4 border-green-500 shadow-sm" : "text-slate-300 hover:bg-slate-800/70 hover:text-white"}`}>
              <Icon className={`w-4 h-4 mr-3 shrink-0 ${isActive && item.id !== "clubOps" ? "text-green-400" : ""}`} />
              <span>{item.label}</span>
              {item.id === "admin" && <span className="ml-auto px-1.5 py-0.5 text-[9px] font-bold bg-amber-500 text-slate-950 rounded uppercase">Admin</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-4 bg-slate-950/80 border-t border-slate-800/80 mt-auto space-y-3">
        {user ? (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-green-600 text-white font-bold flex items-center justify-center text-xs">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="text-xs">
                  <p className="font-semibold text-white max-w-[110px] truncate">{displayName}</p>
                  <p className="text-slate-400 text-[10px]">{isAdmin ? "Club Admin" : "Member"}</p>
                </div>
              </div>
              <button onClick={() => void signOut()} title="Sign Out" className="text-slate-400 hover:text-rose-400 p-1.5 rounded hover:bg-slate-800 transition">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
            <button onClick={() => setActiveTab(isAdmin ? "admin" : "member")} className="w-full py-2 bg-green-600 hover:bg-green-500 text-white rounded text-xs font-bold transition-colors uppercase tracking-wider shadow-sm flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{isAdmin ? "Admin Panel" : "My profile"}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              disabled={loading}
              onClick={() => void signInWithGoogle()}
              className="w-full py-2 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded text-xs font-bold transition-colors uppercase tracking-wider flex items-center justify-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
            <button onClick={() => setActiveTab("member")} className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs font-medium border border-slate-700">
              League check-in
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
