import React, { useState, useEffect } from "react";
import { collection, onSnapshot, setDoc, doc } from "firebase/firestore";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { PWAInstaller } from "./components/PWAInstaller";
import { HomePage } from "./pages/HomePage";
import { EventsPage } from "./pages/EventsPage";
import { RoundsPage } from "./pages/RoundsPage";
import { NewToDiscGolfPage } from "./pages/NewToDiscGolfPage";
import { JoinClubPage } from "./pages/JoinClubPage";
import { CoursesPage } from "./pages/CoursesPage";
import { ClubOpsPage } from "./pages/ClubOpsPage";
import { LeagueCheckInPage } from "./pages/LeagueCheckInPage";
import { LeadershipPage } from "./pages/LeadershipPage";
import { AdminPage } from "./pages/AdminPage";
import { CommunityFeedPage } from "./pages/CommunityFeedPage";
import { INITIAL_COURSES, INITIAL_OFFICERS, INITIAL_EVENTS, INITIAL_ROUNDS } from "./data/seedData";
import { MemberLeagueDemo } from "./components/MemberLeagueDemo";
import { db, handleFirestoreError, OperationType } from "./lib/firebase";
import { Event, Round } from "./types";
import { Check, Calendar, Users, GraduationCap, Sparkles, MapPin, UserCheck, ShieldAlert, Home, Wrench, MessagesSquare } from "lucide-react";

function AppContent() {
  const [activeTab, setActiveTab] = useState<string>("home");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const courses = INITIAL_COURSES;
  const officers = INITIAL_OFFICERS;
  const [rounds, setRounds] = useState<Round[]>(INITIAL_ROUNDS);
  const [events, setEvents] = useState<Event[]>(INITIAL_EVENTS);

  const { user, isAdmin, authError, showBrowserFallback, standaloneUrl, clearAuthError } = useAuth();

  useEffect(() => {
    if (!user) {
      setEvents(INITIAL_EVENTS);
      setRounds(INITIAL_ROUNDS);
      return;
    }

    const offRounds = onSnapshot(
      collection(db, "rounds"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Round));
        setRounds(list.length > 0 ? list : INITIAL_ROUNDS);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, "rounds");
        } catch (wrapped) {
          console.error(wrapped);
        }
      },
    );

    const offEvents = onSnapshot(
      collection(db, "events"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Event));
        setEvents(list.length > 0 ? list : INITIAL_EVENTS);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, "events");
        } catch (wrapped) {
          console.error(wrapped);
        }
      },
    );

    return () => {
      offRounds();
      offEvents();
    };
  }, [user]);

  const handleJoinRoundFromHome = () => setActiveTab("rounds");

  const handleCreateEvent = async (event: Event) => {
    if (!user) throw new Error("Sign in with Google first.");
    const now = new Date().toISOString();
    const record = {
      title: event.title.trim().slice(0, 160),
      category: event.category,
      courseId: event.courseId,
      layout: event.layout || "",
      startDateTime: event.startDateTime,
      description: event.description.trim().slice(0, 2000),
      isOfficial: isAdmin ? Boolean(event.isOfficial) : false,
      isDemo: Boolean(event.isDemo),
      officialUrl: event.officialUrl || "",
      createdBy: user.uid,
      createdAt: now,
    };
    try {
      await setDoc(doc(db, "events", event.id), record);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `events/${event.id}`);
    }
  };

  const navItems = [
    { id: "member", label: "Profile & League Check-In", icon: UserCheck },
    { id: "home", label: "Dashboard", icon: Home },
    { id: "events", label: "Events", icon: Calendar },
    { id: "rounds", label: "Casual Rounds", icon: Users },
    { id: "community", label: "Community Feed", icon: MessagesSquare },
    { id: "clubOps", label: "Club Ops", icon: Wrench },
    { id: "beginner", label: "New Players", icon: GraduationCap },
    { id: "join", label: "Join Club", icon: Sparkles },
    { id: "courses", label: "Courses", icon: MapPin },
    { id: "leadership", label: "Leadership", icon: UserCheck },
  ];

  if (isAdmin) navItems.push({ id: "admin", label: "Admin Panel", icon: ShieldAlert });

  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-800 overflow-hidden font-sans">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />
      <main className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        <PWAInstaller />
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-1.5 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
          <span>
            {user
              ? `Connected to Firestore (spotsy-disc-golf-db) • signed in as ${user.displayName || user.email}`
              : "Browse freely • Sign in with Google to save profiles, check in across devices, join casual rounds, or manage club ops."}
          </span>
          {showBrowserFallback && (
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold underline text-emerald-900"
            >
              Open in Browser to Sign In
            </a>
          )}
        </div>
        {authError && (
          <div role="alert" className="bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs text-rose-900 flex items-center justify-between gap-3">
            <span>{authError}</span>
            <div className="flex items-center gap-3 shrink-0">
              {showBrowserFallback && (
                <a href={standaloneUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline">
                  Open in Browser to Sign In
                </a>
              )}
              <button onClick={clearAuthError} className="underline text-rose-700">Dismiss</button>
            </div>
          </div>
        )}
        <Header events={events} activeTab={activeTab} setActiveTab={setActiveTab} mobileMenuOpen={mobileMenuOpen} setMobileMenuOpen={setMobileMenuOpen} />

        {mobileMenuOpen && (
          <div className="lg:hidden bg-slate-900 text-slate-200 border-b border-slate-800 px-4 py-3 space-y-1 shrink-0 z-30">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button key={item.id} onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); }} className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium ${isActive ? "bg-green-600 text-white font-bold" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}>
                  <div className="flex items-center gap-2.5"><Icon className="w-4 h-4" /><span>{item.label}</span></div>
                  {isActive && <Check className="w-4 h-4" />}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6 pb-20 lg:pb-8">
          {activeTab === "member" && <MemberLeagueDemo />}
          {activeTab === "home" && <HomePage events={events} rounds={rounds} courses={courses} onNavigate={setActiveTab} onJoinRound={handleJoinRoundFromHome} />}
          {activeTab === "events" && <EventsPage events={events} courses={courses} onCreateEvent={handleCreateEvent} />}
          {activeTab === "rounds" && <RoundsPage rounds={rounds} courses={courses} />}
          {activeTab === "community" && <CommunityFeedPage />}
          {activeTab === "clubOps" && <ClubOpsPage courses={courses} events={events} onCreateEvent={handleCreateEvent} />}
          {activeTab === "beginner" && <NewToDiscGolfPage courses={courses} />}
          {activeTab === "join" && <JoinClubPage />}
          {activeTab === "courses" && <CoursesPage courses={courses} events={events} onNavigateToEvents={() => setActiveTab("events")} />}
          {activeTab === "leadership" && <LeadershipPage officers={officers} />}
          {activeTab === "admin" && <AdminPage events={events} rounds={rounds} courses={courses} officers={officers} />}
        </div>

        <footer className="h-10 bg-white border-t border-slate-200 flex items-center px-4 sm:px-6 lg:px-8 shrink-0 justify-between text-[11px] text-slate-500 z-10">
          <span className="font-medium text-slate-600">Firebase Auth + Firestore prototype • review club facts before public launch</span>
          <span className="text-[10px] text-slate-400 font-mono hidden md:block">Spotsy Disc Golf Digital Platform</span>
        </footer>
      </main>
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMenu={() => setMobileMenuOpen((open) => !open)}
      />
    </div>
  );
}

export default function App() {
  const isLeagueCheckIn = new URLSearchParams(window.location.search).has("leagueCheckIn");
  return <AuthProvider>{isLeagueCheckIn ? <LeagueCheckInPage /> : <AppContent />}</AuthProvider>;
}
