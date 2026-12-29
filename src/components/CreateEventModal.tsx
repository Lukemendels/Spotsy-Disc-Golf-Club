import { virginiaStart } from "../lib/leagueDates";
import React, { useEffect, useMemo, useState } from "react";
import { ScheduleNight } from "./LeagueSchedule";
import { saveEvent } from "../lib/clubhouse";
import { CategoryType, Course, Event } from "../types";
import { useAuth } from "../context/AuthContext";
import { db, handleFirestoreError, OperationType, actionMessage } from "../lib/firebase";
import { X, Calendar, MapPin, Tag, AlignLeft, ShieldCheck, Layers, Wand2 } from "lucide-react";

interface CreateEventModalProps {
  courses: Course[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initial?: Partial<Event>;
  onCreateEvent?: (event: Event) => Promise<void> | void;
}

export const CreateEventModal: React.FC<CreateEventModalProps> = ({
  courses,
  isOpen,
  onClose,
  onSuccess,
  onCreateEvent,
  initial,
}) => {
  const { user, isAdmin, signInWithGoogle } = useAuth();
  const [title, setTitle] = useState(initial?.title || "");
  const [category, setCategory] = useState<CategoryType>(initial?.category || "League");
  const [courseId, setCourseId] = useState(initial ? initial.courseId || "" : courses[0]?.id || "loriella-park");
  const selectedCourse = useMemo(
    () => courses.find((course) => course.id === courseId) || courses[0],
    [courses, courseId],
  );
  const [layout, setLayout] = useState("");
  const [date, setDate] = useState(
    initial ? initial.startDateTime || "" : new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }),
  );
  const [time, setTime] = useState(initial ? "" : "18:00");
  const [officialUrl, setOfficialUrl] = useState(initial?.officialUrl || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (layout && !selectedCourse?.layouts.includes(layout)) {
      setLayout("");
    }
  }, [selectedCourse, layout]);

  const [league, setLeague] = useState(false);
  if (!isOpen) return null;
  if (league)
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
        <ScheduleNight
          cancel={() => setLeague(false)}
          onSave={() => {
            setLeague(false);
            onSuccess?.();
            onClose();
          }}
        />
      </div>
    );

  const resetForm = () => {
    setTitle("");
    setCategory("League");
    setCourseId(courses[0]?.id || "loriella-park");
    setLayout("");
    setTime("18:00");
    setDescription("");
    setOfficialUrl("");
    setErrorMsg("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setErrorMsg("Please fill out all required fields.");
      return;
    }

    const trimmedUrl = officialUrl.trim();
    if (trimmedUrl && !/^https:\/\//i.test(trimmedUrl)) {
      setErrorMsg("Quicklink must be an HTTPS URL");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");

    try {
      const activeUser = user || (await signInWithGoogle());
      if (!activeUser) {
        setSubmitting(false);
        return;
      }

      const startDateTimeIso = virginiaStart(date, time);
      const eventId = `event-${Date.now()}`;
      const now = new Date().toISOString();
      const event: Event = {
        id: eventId,
        title: title.trim().slice(0, 160),
        category,
        courseId,
        layout: layout || "",
        startDateTime: startDateTimeIso,
        description: description.trim().slice(0, 2000),
        officialUrl: trimmedUrl || "",
        isOfficial: Boolean(isAdmin),
        isDemo: false,
        createdBy: activeUser.uid,
        createdAt: now,
      };

      await (onCreateEvent || saveEvent)(event);

      setSubmitting(false);
      if (onSuccess) onSuccess();
      resetForm();
      onClose();
    } catch (err) {
      console.error("Error creating event:", err);
      setErrorMsg(actionMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl my-8">
        <div className="bg-gradient-to-r from-amber-900/60 to-slate-900 p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Create Club Event</h3>
              <p className="text-xs text-amber-300">
                This will be public. Check the date, time and course. Leave out personal details.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-950 border border-rose-800 text-rose-200 text-xs rounded-xl">{errorMsg}</div>
          )}

          <button
            type="button"
            onClick={() => setLeague(true)}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-amber-700 bg-amber-950/40 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-950/70"
          >
            <Wand2 className="w-3.5 h-3.5" /> Schedule Thursday Night League
          </button>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Event Title *</label>
            <input
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Thursday Night League"
              required
              className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-amber-400" /> Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryType)}
                className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="League">League</option>
                <option value="Tournament">Tournament</option>
                <option value="Beginner">Beginner Clinic</option>
                <option value="Meeting">Meeting</option>
                <option value="Workday">Course Workday</option>
                <option value="Closure">Course Closure / Alert</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400" /> Host Course
              </label>
              <select
                required
                aria-label="Host course"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">Choose a course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-amber-400" /> Layout
            </label>
            <select
              value={layout}
              onChange={(e) => setLayout(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="">No layout specified</option>
              {(selectedCourse?.layouts || []).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-400" /> Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Time (Virginia)</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
              <AlignLeft className="w-3.5 h-3.5 text-amber-400" /> Event Description *
            </label>
            <textarea
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Check-in, fees, divisions, format, or other current details..."
              rows={3}
              required
              className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <label className="block text-xs text-slate-300">
            Event quicklink (optional HTTPS URL)
            <input
              type="url"
              maxLength={2048}
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://udisc.com/…"
              className="mt-1 w-full rounded border border-slate-700 bg-slate-800 p-3 text-white"
            />
          </label>
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-900/40 transition disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Publish event"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
