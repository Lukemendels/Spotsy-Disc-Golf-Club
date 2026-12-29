import { listRound, route, localDate, useClub, courseFor, link } from "../lib/clubhouse";
import React, { useState } from "react";
import { arrayRemove, arrayUnion, deleteField, doc, writeBatch, getDoc } from "firebase/firestore";
import { Course, Round } from "../types";
import { useAuth } from "../context/AuthContext";
import { CreateRoundModal } from "../components/CreateRoundModal";
import { RoundChatThread } from "../components/RoundChatThread";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import {
  Users,
  Plus,
  Clock,
  Sparkles,
  UserCheck,
  UserPlus,
  UserMinus,
  CheckCircle,
  XCircle,
  Activity,
} from "lucide-react";

interface RoundsPageProps {
  rounds: Round[];
  courses: Course[];
  onRefresh?: () => void;
}

export const RoundsPage: React.FC<RoundsPageProps> = ({ rounds, courses, onRefresh }) => {
  const { user, userProfile, isAdmin, signInWithGoogle, ensureUserProfile } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filterCourse, setFilterCourse] = useState<string>("All");
  const [filterBeginner, setFilterBeginner] = useState(route()[1] === "beginner");
  const { listings, roundsReady } = useClub();
  async function updateRound(round: Round, patch: Record<string, any>, spots: number) {
    const ref = doc(db, "openRounds", round.id);
    const batch = writeBatch(db);
    batch.update(doc(db, "rounds", round.id), patch);
    if ((await getDoc(ref)).exists()) {
      if (spots < 0) batch.delete(ref);
      else listRound(batch, round.id, round, spots);
    }
    await batch.commit();
  }
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const currentUserId = user?.uid || "";

  const filteredRounds = rounds.filter((r) => {
    if (
      (!["open", "full"].includes(r.status) || Date.parse(r.teeTime) < Date.now()) &&
      !r.participantIds.includes(currentUserId)
    )
      return false;
    if (filterCourse !== "All" && r.courseId !== filterCourse) return false;
    if (filterBeginner && !r.isBeginnerFriendly) return false;
    return true;
  });

  const sortedRounds = [...filteredRounds].sort(
    (a, b) => new Date(a.teeTime).getTime() - new Date(b.teeTime).getTime(),
  );

  const handleJoinRound = async (round: Round) => {
    const activeUser = user || (await signInWithGoogle());
    if (!activeUser) return;

    if (round.status !== "open") {
      alert(`This round is ${round.status} and cannot be joined.`);
      return;
    }
    if (round.participantIds?.includes(activeUser.uid)) {
      alert("You are already on this card.");
      return;
    }
    if ((round.participantIds?.length || 0) >= round.maxCapacity) {
      alert("This casual round card is already full!");
      return;
    }

    setActionLoadingId(round.id);
    try {
      const activeProfile = userProfile?.uid === activeUser.uid ? userProfile : await ensureUserProfile(activeUser);
      const displayName = activeProfile.displayName.trim().slice(0, 100);
      const isFullNow = (round.participantIds?.length || 0) + 1 >= round.maxCapacity;

      await updateRound(
        round,
        {
          participantIds: arrayUnion(activeUser.uid),
          [`participantNames.${activeUser.uid}`]: displayName,
          status: isFullNow ? "full" : "open",
        },
        round.maxCapacity - round.participantIds.length - 1,
      );

      if (onRefresh) onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rounds/${round.id}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleLeaveRound = async (round: Round) => {
    if (
      !currentUserId ||
      !round.participantIds?.includes(currentUserId) ||
      !["open", "full"].includes(round.status)
    ) {
      return;
    }
    setActionLoadingId(round.id);
    try {
      await updateRound(
        round,
        {
          participantIds: arrayRemove(currentUserId),
          [`participantNames.${currentUserId}`]: deleteField(),
          status: "open",
        },
        round.maxCapacity - round.participantIds.length + 1,
      );
      if (onRefresh) onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rounds/${round.id}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUpdateStatus = async (roundId: string, newStatus: "open" | "completed" | "cancelled") => {
    setActionLoadingId(roundId);
    try {
      const round = rounds.find((r) => r.id === roundId)!;
      await updateRound(
        round,
        { status: newStatus },
        newStatus === "open" ? round.maxCapacity - round.participantIds.length : -1,
      );
      if (onRefresh) onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rounds/${roundId}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  if (!user) {
    const open = listings.filter((l) => !filterBeginner || l.isBeginnerFriendly);
    return (
      <section className="panel space-y-4">
        <h1 className="title">Find a casual round</h1>
        <label className="flex gap-2">
          <input type="checkbox" checked={filterBeginner} onChange={(e) => setFilterBeginner(e.target.checked)} />
          Beginner friendly only
        </label>
        {open.map((r) => (
          <div key={r.id} className="border-t border-slate-200 pt-4">
            <a className="font-bold text-emerald-800" href={link("courses", r.courseId)}>
              {courseFor(r.courseId)?.name}
            </a>
            <p>
              {localDate(r.teeTime)} · {r.spots} open {r.isBeginnerFriendly ? "· Beginners welcome" : ""}
            </p>
          </div>
        ))}
        {!open.length && (
          <p>
            {roundsReady ? "No matching public rounds yet." : "Checking public rounds…"}{" "}
            <a className="textlink" href={link("community")}>
              See community posts
            </a>
          </p>
        )}
        <button className="primary" onClick={() => void signInWithGoogle()}>
          Sign in to join or post a round
        </button>
      </section>
    );
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl text-white shadow-xl">
        <div>
          <div className="flex items-center gap-1.5 text-green-400 text-xs font-bold uppercase tracking-wider mb-1">
            <Users className="w-4 h-4" />
            <span>Casual Player Board</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Spotsylvania Casual Rounds</h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Post an open card, join local players, and coordinate tee times live with your cardmates.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1.5 bg-green-500 hover:bg-green-400 text-slate-950 font-bold px-4 py-2.5 rounded-xl text-xs shadow-md transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Organize a Round</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 card-shadow p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 font-semibold">
            <span>Course:</span>
            <select
              value={filterCourse}
              onChange={(e) => setFilterCourse(e.target.value)}
              className="bg-slate-50 border border-slate-300 text-slate-800 rounded-lg px-2.5 py-1 text-xs focus:outline-none"
            >
              <option value="All">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setFilterBeginner(!filterBeginner)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border transition ${
              filterBeginner
                ? "bg-green-100 text-green-800 border-green-300"
                : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-green-600" />
            <span>Beginner Friendly Only</span>
          </button>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Showing <span className="font-bold text-slate-900">{sortedRounds.length}</span> casual rounds
        </div>
      </div>

      <div className="space-y-4">
        {sortedRounds.length === 0 ? (
          <div className="bg-white border border-slate-200 p-10 rounded-xl text-center space-y-2 card-shadow">
            <Users className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">
              {user ? "No rounds found" : "Sign in to see open rounds"}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">Post a tee time to invite other players.</p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-green-600 hover:bg-green-500 text-white font-bold px-4 py-2 rounded-lg text-xs inline-flex items-center gap-1 mt-2"
            >
              <Plus className="w-4 h-4" /> Post a Round
            </button>
          </div>
        ) : (
          sortedRounds.map((round) => {
            const course = courses.find((c) => c.id === round.courseId);
            const isJoined = currentUserId ? round.participantIds?.includes(currentUserId) : false;
            const isOrganizer = currentUserId && round.organizerId === currentUserId;
            const canManage = isOrganizer || isAdmin;
            const currentCount = round.participantIds?.length || 0;
            const isFull = currentCount >= round.maxCapacity;
            const spotsLeft = round.maxCapacity - currentCount;
            const teeTimeDate = new Date(round.teeTime);

            return (
              <div
                key={round.id}
                className="bg-white border border-slate-200 rounded-xl p-5 card-shadow space-y-3 hover:border-slate-300 transition border-l-4 border-l-green-500"
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                        {round.status}
                      </span>
                      {round.isBeginnerFriendly && (
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-green-100 text-green-800 px-2 py-0.5 rounded flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Beginner Friendly
                        </span>
                      )}
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Activity className="w-3.5 h-3.5 text-slate-400" /> Pace: {round.pace}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{course?.name || "Spotsylvania Course"}</h3>
                    <p className="text-xs text-slate-500">Layout: {round.layout}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-1.5 text-right">
                      <p className="text-xs font-bold text-green-700 flex items-center gap-1 justify-end">
                        <Clock className="w-3.5 h-3.5" />
                        {teeTimeDate.toLocaleTimeString([], {
                          timeZone: "America/New_York",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {teeTimeDate.toLocaleDateString([], {
                          timeZone: "America/New_York",
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>

                    <div
                      className={`px-3 py-1.5 rounded-xl border text-center ${isFull ? "bg-rose-50 border-rose-200 text-rose-700" : "bg-green-50 border-green-200 text-green-800"}`}
                    >
                      <p className="text-xs font-extrabold">
                        {currentCount} / {round.maxCapacity}
                      </p>
                      <p className="text-[9px] uppercase font-bold">{isFull ? "Full Card" : `${spotsLeft} Open`}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                  <div>
                    <span className="text-slate-500 font-semibold block mb-0.5">Organizer:</span>
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-green-600" />
                      {round.organizerName}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold block mb-0.5">Notes:</span>
                    <p className="text-slate-600 italic">{round.notes}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs font-semibold text-slate-500">Card Players:</span>
                  {round.participantIds?.map((id) => {
                    const name =
                      round.participantNames?.[id] || (id === currentUserId ? userProfile?.displayName : "Player");
                    return (
                      <span
                        key={id}
                        className={`text-xs px-2.5 py-0.5 rounded-lg font-medium border flex items-center gap-1 ${
                          id === currentUserId
                            ? "bg-green-100 text-green-800 border-green-300 font-bold"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        <UserCheck className="w-3 h-3 text-green-600" />
                        {name} {id === round.organizerId && "(Host)"}
                      </span>
                    );
                  })}
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    {isJoined ? (
                      isOrganizer && ["open", "full"].includes(round.status) ? (
                        <span className="bg-slate-100 text-slate-600 font-semibold px-3 py-1.5 rounded-lg text-xs border border-slate-200">
                          You are hosting — cancel or complete to close
                        </span>
                      ) : (
                        <button
                          onClick={() => void handleLeaveRound(round)}
                          disabled={!["open", "full"].includes(round.status) || actionLoadingId === round.id}
                          className="bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold px-3.5 py-1.5 rounded-lg text-xs border border-rose-200 flex items-center gap-1.5 transition"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                          <span>
                            {["open", "full"].includes(round.status) ? "Leave Card" : "Closed card — read only"}
                          </span>
                        </button>
                      )
                    ) : (
                      <button
                        onClick={() => void handleJoinRound(round)}
                        disabled={isFull || round.status !== "open" || actionLoadingId === round.id}
                        className="bg-green-600 hover:bg-green-500 disabled:opacity-40 text-white font-bold px-4 py-1.5 rounded-lg text-xs shadow-xs flex items-center gap-1.5 transition"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{isFull ? "Card Full" : "Join Card"}</span>
                      </button>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-2">
                      {(round.status === "open" || round.status === "full") && (
                        <>
                          <button
                            onClick={() => void handleUpdateStatus(round.id, "completed")}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1"
                          >
                            <CheckCircle className="w-3.5 h-3.5 text-green-600" />
                            <span>Mark Completed</span>
                          </button>
                          <button
                            onClick={() => void handleUpdateStatus(round.id, "cancelled")}
                            className="bg-slate-100 hover:bg-slate-200 text-rose-600 px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel Round</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <RoundChatThread round={round} />
              </div>
            );
          })
        )}
      </div>

      <CreateRoundModal
        courses={courses}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={onRefresh}
      />
    </div>
  );
};
