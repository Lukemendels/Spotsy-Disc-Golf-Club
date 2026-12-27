import React from "react";
import { Home, Calendar, Users, UserCheck, MessagesSquare, Menu } from "lucide-react";

interface MobileBottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  mobileMenuOpen: boolean;
  onToggleMenu: () => void;
}

const SECONDARY_TABS = new Set(["courses", "clubOps", "beginner", "join", "leadership", "admin"]);

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  mobileMenuOpen,
  onToggleMenu,
}) => {
  const primaryTabs = [
    { id: "home", label: "Home", icon: Home },
    { id: "member", label: "League", icon: UserCheck },
    { id: "events", label: "Events", icon: Calendar },
    { id: "rounds", label: "Rounds", icon: Users },
    { id: "community", label: "Feed", icon: MessagesSquare },
  ];

  const isMoreActive = mobileMenuOpen || SECONDARY_TABS.has(activeTab);

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900/95 backdrop-blur border-t border-slate-800 text-slate-400 py-1.5 px-1 shadow-lg"
    >
      <div className="flex items-center justify-around">
        {primaryTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = !mobileMenuOpen && activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                if (mobileMenuOpen) onToggleMenu();
              }}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-0.5 transition-all ${
                isActive ? "text-emerald-400 font-bold scale-105" : "hover:text-slate-200"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight mt-0.5">{tab.label}</span>
            </button>
          );
        })}
        <button
          onClick={onToggleMenu}
          aria-expanded={mobileMenuOpen}
          className={`flex flex-col items-center justify-center flex-1 py-1 px-0.5 transition-all ${
            isMoreActive ? "text-amber-400 font-bold scale-105" : "hover:text-slate-200"
          }`}
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] tracking-tight mt-0.5">More</span>
        </button>
      </div>
    </nav>
  );
};
