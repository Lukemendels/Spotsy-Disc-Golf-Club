import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Event } from "../types";
import { Bell, Menu, X, LogIn, ShieldCheck } from "lucide-react";

interface HeaderProps {
  events: Event[];
  activeTab: string;
  setActiveTab: (tab: string) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({ events, setActiveTab, mobileMenuOpen, setMobileMenuOpen }) => {
  const { user, userProfile, isAdmin, loading, signInWithGoogle } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);

  const upcoming = [...events]
    .filter((event) => new Date(event.startDateTime).getTime() > Date.now() - 86400000)
    .sort((a, b) => new Date(a.startDateTime).getTime() - new Date(b.startDateTime).getTime())[0];

  const displayName = userProfile?.displayName || user?.displayName || "Member";

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 lg:px-8 shrink-0 z-20 shadow-xs">
      <div className="flex items-center gap-3">
        <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 focus:outline-none">
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
        <div className="flex items-center gap-2">
          <div className="lg:hidden w-7 h-7 rounded-full bg-green-500 text-white font-bold flex items-center justify-center text-xs">S</div>
          <span className="text-slate-900 font-bold text-sm uppercase tracking-wider hidden sm:inline">Spotsy Disc Golf</span>
          {isAdmin && (
            <span className="text-amber-800 font-bold bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded text-[11px] flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              <span>Admin</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4 sm:gap-6">
        {upcoming && (
          <div className="hidden md:block text-right cursor-pointer" onClick={() => setActiveTab("events")}>
            <p className="text-[10px] uppercase font-bold text-slate-400">Next listed event</p>
            <p className="text-xs font-bold text-slate-800 hover:text-green-600 transition">{upcoming.title}</p>
          </div>
        )}

        <div className="relative">
          <button onClick={() => setNotifOpen(!notifOpen)} className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-colors" title="Notifications">
            <Bell className="w-4 h-4" />
          </button>
          {notifOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50 text-xs text-slate-700 space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="font-bold text-slate-900">Notifications</span>
                <span className="text-[10px] text-slate-600 font-semibold bg-slate-100 px-1.5 py-0.5 rounded">Planned</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Push reminders for casual rounds, event updates, and course alerts are not connected yet. Check Events and Casual Rounds for live Firestore updates.
              </p>
            </div>
          )}
        </div>

        {user ? (
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setActiveTab("member")}>
            <span className="hidden sm:block text-xs font-semibold text-slate-700 max-w-[120px] truncate">{displayName}</span>
            <div className="w-7 h-7 rounded-full bg-green-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
              {displayName.charAt(0).toUpperCase()}
            </div>
          </div>
        ) : (
          <button
            disabled={loading}
            onClick={() => void signInWithGoogle()}
            className="text-xs bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign in with Google</span>
          </button>
        )}
      </div>
    </header>
  );
};
