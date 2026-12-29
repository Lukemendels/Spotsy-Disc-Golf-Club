import { ClubEditor } from "./CommunityFeedPage";
import { useClub, changeListing, route } from "../lib/clubhouse";
import React, { useState, useEffect } from "react";
import { collection, deleteDoc, doc, getDocs, updateDoc, writeBatch } from "firebase/firestore";
import { Course, Event, Officer, Round } from "../types";
import { useAuth } from "../context/AuthContext";
import { CreateEventModal } from "../components/CreateEventModal";
import { ClubOpsPage } from "./ClubOpsPage";
import { nightDate } from "../lib/leagueDates";
import { CoursePhotos } from "../components/CoursePhotos";
import { PresidentAccess } from "../components/PresidentAccess";
import { seedFirestoreIfEmpty } from "../data/seedData";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { ShieldAlert, Plus, Trash2, RefreshCw, ShieldCheck, LogIn } from "lucide-react";

interface AdminPageProps {
  events: Event[];
  rounds: Round[];
  courses: Course[];
  officers: Officer[];
  onRefresh?: () => void;
}

type AdminTab =
  | "leagueOps"
  | "events"
  | "rounds"
  | "beginnerSignups"
  | "subs"
  | "seed"
  | "access"
  | "photos"
  | "details"
  | "overview";

export const AdminPage: React.FC<AdminPageProps> = ({ events, rounds, courses, onRefresh }) => {
  const { user, isAdmin, isMaintainer, signInWithGoogle, ensureUserProfile } = useAuth();
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<AdminTab>(route()[1] === "league" ? "leagueOps" : "overview");
  const club = useClub();
  const [notice, setNotice] = useState("");
  const [beginnerSignups, setBeginnerSignups] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [loadingSignups, setLoadingSignups] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    void fetchSignupsAndSubs();
  }, [activeSubTab, isAdmin]);

  const fetchSignupsAndSubs = async () => {
    if (!isAdmin) return;
    if (activeSubTab === "beginnerSignups") {
      setLoadingSignups(true);
      try {
        const snap = await getDocs(collection(db, "beginnerSignups"));
        const list: any[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        setBeginnerSignups(list);
      } catch (e) {
        try {
          handleFirestoreError(e, OperationType.LIST, "beginnerSignups");
        } catch (wrapped) {
          console.warn("Fetch beginner signups error:", wrapped);
        }
      } finally {
        setLoadingSignups(false);
      }
    } else if (activeSubTab === "subs") {
      setLoadingSignups(true);
      try {
        const snap = await getDocs(collection(db, "announcementSubscriptions"));
        const list: any[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        setSubscriptions(list);
      } catch (e) {
        try {
          handleFirestoreError(e, OperationType.LIST, "announcementSubscriptions");
        } catch (wrapped) {
          console.warn("Fetch subs error:", wrapped);
        }
      } finally {
        setLoadingSignups(false);
      }
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!confirm("Delete this event from the club calendar? This cannot be undone.")) return;
    try {
      await changeListing(
        events.find((e) => e.id === eventId)!,
        false,
        true,
      );
      if (onRefresh) onRefresh();
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `events/${eventId}`);
    }
  };

  const handleDeleteRound = async (roundId: string) => {
    if (!confirm("Remove this round and all its messages? This cannot be undone.")) return;
    try {
      const roundRef = doc(db, "rounds", roundId);
      const cancel = writeBatch(db);
      cancel.update(roundRef, { status: "cancelled" });
      cancel.delete(doc(db, "openRounds", roundId));
      await cancel.commit();
      const messagesSnap = await getDocs(collection(db, "rounds", roundId, "messages"));
      if (messagesSnap.docs.length === 0) {
        await deleteDoc(roundRef);
      } else {
        for (let i = 0; i < messagesSnap.docs.length; i += 400) {
          const slice = messagesSnap.docs.slice(i, i + 400);
          const batch = writeBatch(db);
          for (const msgDoc of slice) {
            batch.delete(msgDoc.ref);
          }
          if (i + 400 >= messagesSnap.docs.length) {
            batch.delete(roundRef);
          }
          await batch.commit();
        }
      }
      if (onRefresh) onRefresh();
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `rounds/${roundId}`);
    }
  };

  const handleTriggerSeed = async () => {
    if (!user || !isMaintainer) return;
    try {
      const profile = await ensureUserProfile(user);
      await seedFirestoreIfEmpty(user, profile.displayName);
      alert("Sample listings added where the calendar or rounds list was empty.");
      if (onRefresh) onRefresh();
    } catch (e) {
      console.error("Seed error:", e);
    }
  };

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 card-shadow rounded-xl p-6 max-w-md mx-auto text-center space-y-3 my-8">
        <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Admin Access Restricted</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Sign in with your organizer account to manage the club.
        </p>
        {!user && (
          <button
            onClick={() => void signInWithGoogle()}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-4 py-2 rounded-lg text-xs inline-flex items-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign in with Google</span>
          </button>
        )}
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "leagueOps", label: "League night" },
    { id: "events", label: `Manage Events (${events.length})` },
    { id: "rounds", label: `Moderation / Rounds (${rounds.length})` },
    { id: "beginnerSignups", label: "Beginner Signups" },
    { id: "details", label: "Club information" },
    { id: "photos", label: "Course photos" },
    { id: "subs", label: "Newsletter Emails" },
  ];
  if (isMaintainer) tabs.push({ id: "access", label: "President access" }, { id: "seed", label: "Practice data" });

  return (
    <div className="space-y-6">
      <div
        className={
          activeSubTab === "leagueOps"
            ? "hidden sm:flex justify-between"
            : "flex justify-between flex-wrap gap-2 items-center"
        }
      >
        <h1 className="title">Manage club</h1>
        <button className="secondary" onClick={() => setIsEventModalOpen(true)}>
          New Club Event
        </button>
      </div>
      <select
        aria-label="Manage club sections"
        className="sm:hidden entry"
        value={activeSubTab}
        onChange={(e) => setActiveSubTab(e.target.value as AdminTab)}
      >
        {tabs.map((tab) => (
          <option key={tab.id} value={tab.id}>
            {tab.label}
          </option>
        ))}
      </select>
      <div className="hidden sm:flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 card-shadow text-xs font-bold">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg transition ${
              activeSubTab === tab.id
                ? tab.id === "leagueOps"
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeSubTab === "overview" && (
        <section className="panel space-y-4">
          <p className="eyebrow">{club.tonight ? "On the course today" : "This week"}</p>
          <h2 className="title">
            {club.tonight
              ? courses.find((c) => c.id === club.tonight.courseId)?.name + " · Thursday league"
              : "Plan the next round"}
          </h2>
          <div className="flex gap-3 flex-wrap">
            <button className="primary" onClick={() => setActiveSubTab("leagueOps")}>
              Run league night
            </button>
            <a className="secondary" href="#/community">
              Review group posts
            </a>
            <button className="secondary" onClick={() => setActiveSubTab("details")}>
              Post an announcement
            </button>
            <button className="secondary" onClick={() => setActiveSubTab("beginnerSignups")}>
              Review new player requests
            </button>
          </div>
          {!club.info.email && <p>Add a public club email under Club information so players can reach you.</p>}
        </section>
      )}
      {activeSubTab === "details" && (club.infoReady ? <ClubEditor /> : <p>Connecting to club information…</p>)}
      {notice && <p role="status">{notice}</p>}
      {activeSubTab === "leagueOps" && <ClubOpsPage events={events} />}

      {activeSubTab === "photos" && <CoursePhotos courses={courses} />}

      {activeSubTab === "events" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Events Directory</h3>
            <button
              onClick={() => setIsEventModalOpen(true)}
              className="text-xs text-green-700 font-bold hover:underline"
            >
              + Create Event
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5">
            {events.map((evt) => (
              <div
                key={evt.id}
                className="bg-white border border-slate-200 p-4 rounded-xl card-shadow flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] bg-green-100 text-green-800 border border-green-200 px-2 py-0.5 rounded font-bold uppercase">
                      {evt.category}
                    </span>
                    <span className="text-xs text-slate-500">{new Date(evt.startDateTime).toLocaleString()}</span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm">{evt.title}</h4>
                  <p className="text-xs text-slate-500 line-clamp-1">{evt.description}</p>
                </div>
                {evt.isOfficial && !evt.isDemo && club.calendar === "ready" && evt.startDateTime >= club.today && (
                  <button
                    className="secondary"
                    onClick={async () => {
                      const publish = !club.events.some((e) => e.id === evt.id);
                      if (
                        !confirm(
                          publish
                            ? "Publish these event details on the public calendar?"
                            : "Remove this public listing? The member event will remain.",
                        )
                      )
                        return;
                      try {
                        await changeListing(evt, publish);
                        setNotice(publish ? "Event published." : "Listing removed.");
                      } catch {
                        setNotice("Couldn’t update this listing.");
                      }
                    }}
                  >
                    {club.events.some((e) => e.id === evt.id) ? "Unlist" : "Publish"}
                  </button>
                )}
                {nightDate(evt.id) ? (
                  <span className="text-xs font-bold text-green-800">Managed under Run league night</span>
                ) : (
                  <button
                    onClick={() => void handleDeleteEvent(evt.id)}
                    className="bg-rose-50 hover:bg-rose-100 text-rose-700 p-1.5 rounded-lg border border-rose-200 text-xs flex items-center gap-1 shrink-0 font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeSubTab === "rounds" && (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">Casual Round Posts Queue</h3>
          <div className="grid grid-cols-1 gap-2.5">
            {rounds.map((rnd) => (
              <div
                key={rnd.id}
                className="bg-white border border-slate-200 p-4 rounded-xl card-shadow flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded uppercase font-bold">
                      {rnd.status}
                    </span>
                    <span className="text-xs text-slate-500">Org: {rnd.organizerName}</span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {courses.find((course) => course.id === rnd.courseId)?.name || "Course to be confirmed"} (
                    {rnd.layout})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Tee: {new Date(rnd.teeTime).toLocaleString()} | Players: {rnd.participantIds?.length}/
                    {rnd.maxCapacity}
                  </p>
                </div>
                <button
                  onClick={() => void handleDeleteRound(rnd.id)}
                  className="bg-rose-50 hover:bg-rose-100 text-rose-700 p-1.5 rounded-lg border border-rose-200 text-xs flex items-center gap-1 shrink-0 font-bold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Post</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeSubTab === "beginnerSignups" && (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">Beginner Clinic & Loaner Submissions</h3>
          {loadingSignups ? (
            <p className="text-slate-500 text-xs italic">Loading signups…</p>
          ) : beginnerSignups.length === 0 ? (
            <p className="text-slate-500 text-xs italic">No beginner signups submitted yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {beginnerSignups.map((s) => (
                <div key={s.id} className="bg-white border border-slate-200 p-4 rounded-xl card-shadow space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-900 text-sm">{s.name}</span>
                    <span className="text-slate-500">{s.email}</span>
                  </div>
                  <p className="text-xs text-green-700 font-semibold">Experience: {s.experience}</p>
                  <p className="text-xs text-slate-600">Interest: {s.interest}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === "subs" && (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">Newsletter Email List</h3>
          {loadingSignups ? (
            <p className="text-slate-500 text-xs italic">Loading subscribers…</p>
          ) : subscriptions.length === 0 ? (
            <p className="text-slate-500 text-xs italic">No newsletter subscriptions yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {subscriptions.map((s) => (
                <div
                  key={s.id}
                  className="bg-white border border-slate-200 p-3 rounded-lg text-xs font-mono text-slate-800 card-shadow"
                >
                  {s.email}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isMaintainer && activeSubTab === "access" && <PresidentAccess />}
      {isMaintainer && activeSubTab === "seed" && (
        <div className="bg-white border border-slate-200 p-5 rounded-xl space-y-3 max-w-xl card-shadow">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-amber-600" /> Sample listings
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Adds a sample event or round if its list is empty. Signed-in players will see these listings.
          </p>
          <button
            onClick={() => void handleTriggerSeed()}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-4 py-2 rounded-lg text-xs shadow-xs flex items-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Add sample listings</span>
          </button>
        </div>
      )}

      <CreateEventModal
        courses={courses}
        isOpen={isEventModalOpen}
        onClose={() => setIsEventModalOpen(false)}
        onSuccess={onRefresh}
      />
    </div>
  );
};
