import { useClub } from "../lib/clubhouse";
import { EventCard } from "./EventsPage";
import React, { useEffect, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { Course } from "../types";
import { useAuth } from "../context/AuthContext";
import { db, handleFirestoreError, OperationType, actionMessage } from "../lib/firebase";
import { GraduationCap, Sparkles, BookOpen, Compass, CheckCircle2, Send, Award, Heart } from "lucide-react";

interface NewToDiscGolfPageProps {
  courses: Course[];
}

export const NewToDiscGolfPage: React.FC<NewToDiscGolfPageProps> = () => {
  const beginner = useClub().events.find((e) => e.category === "Beginner");
  const { user, userProfile, signInWithGoogle } = useAuth();
  const [name, setName] = useState("");
  const [experience, setExperience] = useState("Brand New / First Time");
  const [interest, setInterest] = useState("Looking for beginner clinic & disc loaner info");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!name && (userProfile?.displayName || user?.displayName)) {
      setName((userProfile?.displayName || user?.displayName || "").trim());
    }
  }, [name, userProfile?.displayName, user?.displayName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSubmitting(true);
    setErrorMsg("");
    try {
      const activeUser = user || (await signInWithGoogle());
      if (!activeUser) {
        setSubmitting(false);
        return;
      }
      if (!activeUser.email || !activeUser.emailVerified) {
        throw new Error("A verified Google account email is required to submit this form.");
      }

      const signupRef = doc(db, "beginnerSignups", activeUser.uid);
      const existing = await getDoc(signupRef);
      const createdAt = existing.exists()
        ? String(existing.data().createdAt || new Date().toISOString())
        : new Date().toISOString();

      try {
        await setDoc(signupRef, {
          uid: activeUser.uid,
          name: name.trim().slice(0, 120),
          email: activeUser.email,
          experience: experience.slice(0, 160),
          interest: interest.slice(0, 200),
          createdAt,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `beginnerSignups/${activeUser.uid}`);
      }

      setSubmitting(false);
      setSubmitted(true);
    } catch (err) {
      console.error("Error submitting beginner signup:", err);
      setErrorMsg(actionMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="panel space-y-4">
        <p className="eyebrow">New to disc golf?</p>
        <h1 className="title">Your first round with Spotsy</h1>
        <p>
          Come on your own or bring a friend. Start with one disc, comfortable shoes and water. Tell the group it’s
          your first round so someone can show you the ropes.
        </p>
        <div className="flex gap-2 flex-wrap">
          <a className="primary" href="#/rounds/beginner">
            Find a beginner-friendly round
          </a>
          <a className="secondary" href="#/leadership">
            Ask a question
          </a>
        </div>
        {beginner && <EventCard event={beginner} />}
        <p>
          <b>Playing on your own?</b> Try the red tees to red baskets at{" "}
          <a className="textlink" href="#/courses/loriella-park">
            Loriella Park
          </a>
          . It’s free and you don’t need a club tag.
        </p>
      </section>
      <details className="panel">
        <summary className="font-bold mb-3">Rules, etiquette and beginner layouts</summary>
        {/* Guide Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Core Rules & Objective */}
          <div className="bg-white border border-slate-200 card-shadow p-5 rounded-xl space-y-2">
            <div className="p-2 bg-green-50 text-green-700 rounded-lg w-fit border border-green-100">
              <BookOpen className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">1. Basic Objective & Rules</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              The goal is simple: complete each hole in the fewest total throws. Play begins from the teeing area and
              subsequent throws are taken from directly behind where your previous throw came to rest (your lie).
            </p>
            <ul className="text-xs text-slate-600 space-y-1.5 pt-1">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-800">Mandatories (Mando):</strong> Required routes around marked trees
                  for course safety.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-800">Out-of-Bounds (OB):</strong> Check the tee sign for boundaries.
                  Ask your group where to throw next if a disc goes out.
                </span>
              </li>
            </ul>
          </div>

          {/* Etiquette & Courtesy */}
          <div className="bg-white border border-slate-200 card-shadow p-5 rounded-xl space-y-2">
            <div className="p-2 bg-green-50 text-green-700 rounded-lg w-fit border border-green-100">
              <Heart className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">2. Course Etiquette</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Spotsy park courses are shared with walkers, families, and wildlife. Always yell "FORE!" immediately if
              a disc strays towards another person.
            </p>
            <ul className="text-xs text-slate-600 space-y-1.5 pt-1">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-800">Pack It In, Pack It Out:</strong> Keep Loriella, Curtis Memorial,
                  and every local park clean—never leave trash or bottle caps on the course.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-800">Throwing Order:</strong> Player furthest from the basket throws
                  first. Honor lowest score on previous hole tees off first.
                </span>
              </li>
            </ul>
          </div>

          {/* Local Beginner Divisions (MA4) */}
          <div className="bg-white border border-slate-200 card-shadow p-5 rounded-xl space-y-2">
            <div className="p-2 bg-green-50 text-green-700 rounded-lg w-fit border border-green-100">
              <Award className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">3. Choosing a division</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              At some events, you’ll see a <strong className="text-green-700">MA4 (Novice)</strong> or{" "}
              <strong className="text-teal-700">FA4 (Women's Novice)</strong> division.
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              No need to pick a division for a casual round. At league, the organizer can help you choose.
            </p>
          </div>

          {/* Recommended Layouts */}
          <div className="bg-white border border-slate-200 card-shadow p-5 rounded-xl space-y-2">
            <div className="p-2 bg-green-50 text-green-700 rounded-lg w-fit border border-green-100">
              <Compass className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">4. Best Local Beginner Layouts</h3>
            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-800">Loriella Park (Red Tees → Red Baskets)</p>
                <p className="text-slate-500">
                  Shorter tee positions designed for approachable distances and shot-shaping practice.
                </p>
              </div>
              <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-800">
                  Curtis Memorial Park (Red Tees → Short Baskets) &amp; 6 Bears &amp; a Goat
                </p>
                <p className="text-slate-500">
                  Beginner-friendly short tees at Curtis plus the 9-hole putting/approach course behind 6 Bears &amp;
                  a Goat (max ~100 ft). Check UDisc before visiting John Lee Pratt Park due to back-nine condition
                  advisories.
                </p>
              </div>
            </div>
          </div>
        </div>
      </details>
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 card-shadow">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-green-100 text-green-800 rounded-xl">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Need a disc or a playing partner?</h2>
            <p className="text-xs text-slate-500">
              Send your interest to the club with your Google email. Ask about availability before heading out.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 p-3 rounded-lg text-xs text-rose-800 font-medium"
          >
            {errorMsg}
          </div>
        )}

        {submitted ? (
          <div className="bg-green-50 border border-green-200 p-6 rounded-xl text-center space-y-1">
            <CheckCircle2 className="w-8 h-8 text-green-600 mx-auto" />
            <h4 className="text-base font-bold text-slate-900">Welcome to the Club Community!</h4>
            <p className="text-xs text-slate-600">You’re on the interest list. The club will review your request.</p>
            <button
              onClick={() => setSubmitted(false)}
              className="text-xs text-green-700 underline font-bold pt-2 block mx-auto"
            >
              Submit another response
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Your Full Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Jordan Smith"
                  required
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-green-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Verified Google Email</label>
                <div className="w-full bg-slate-100 border border-slate-200 text-slate-700 rounded-lg px-3 py-2 text-xs">
                  {user?.email || "Verified Google account email (filled on sign-in)"}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Current Experience Level</label>
                <select
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-green-500"
                >
                  <option value="Brand New / First Time">Brand New / First Time</option>
                  <option value="Played a few times with friends">Played a few times with friends</option>
                  <option value="Regular casual player looking for advice">
                    Regular casual player looking for advice
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Primary Interest</label>
                <select
                  value={interest}
                  onChange={(e) => setInterest(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-green-500"
                >
                  <option value="Looking for beginner clinic & disc loaner info">
                    Looking for beginner clinic & disc loaner info
                  </option>
                  <option value="Want a casual round buddy to show me Loriella">
                    Want a casual round buddy to show me Loriella
                  </option>
                  <option value="Interested in joining MA4 / Novice league">
                    Interested in joining MA4 / Novice league
                  </option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="bg-green-600 hover:bg-green-500 text-white font-bold px-5 py-2.5 rounded-lg text-xs shadow-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? "Submitting..." : "Send my request"}</span>
            </button>
          </form>
        )}
      </section>
    </div>
  );
};
