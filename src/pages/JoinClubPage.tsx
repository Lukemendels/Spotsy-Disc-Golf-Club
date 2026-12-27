import React, { useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { useAuth } from "../context/AuthContext";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import {
  Sparkles,
  ShieldCheck,
  Tag,
  CreditCard,
  Mail,
  CheckCircle2,
  Lock,
  Gift,
  Send,
} from "lucide-react";

export const JoinClubPage: React.FC = () => {
  const { user, signInWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg("");
    try {
      const activeUser = user || (await signInWithGoogle());
      if (!activeUser) {
        setSubmitting(false);
        return;
      }
      if (!activeUser.email || !activeUser.emailVerified) {
        throw new Error("A verified Google account email is required to subscribe.");
      }

      const subRef = doc(db, "announcementSubscriptions", activeUser.uid);
      const existing = await getDoc(subRef);
      const createdAt = existing.exists()
        ? String(existing.data().createdAt || new Date().toISOString())
        : new Date().toISOString();

      try {
        await setDoc(subRef, {
          uid: activeUser.uid,
          email: activeUser.email,
          createdAt,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `announcementSubscriptions/${activeUser.uid}`);
      }

      setSubmitting(false);
      setSubscribed(true);
    } catch (err) {
      console.error("Error subscribing:", err);
      setErrorMsg(err instanceof Error ? err.message : "Could not save subscription.");
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl text-white shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-green-400 text-xs font-bold uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" />
            <span>2026 Membership Drive</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Join Spotsy Disc Golf Club
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl">
            Support course maintenance, compete in weekly tag battles, and unlock member-only access to Wilderness Ridge & Hazel Run.
          </p>
        </div>

        {/* Pricing Badge */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 shrink-0 text-center">
          <span className="text-2xl font-extrabold text-green-400">$25</span>
          <span className="text-xs text-slate-300 font-bold block">/ Annual Membership</span>
        </div>
      </div>

      {/* Benefits Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Private Access */}
        <div className="bg-white border border-slate-200 card-shadow p-5 rounded-xl space-y-2">
          <div className="p-2 bg-green-50 text-green-700 rounded-lg w-fit border border-green-100">
            <Lock className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Private Course Access</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your member badge grants full playing privileges at <strong className="text-green-700">Wilderness Ridge DGC</strong> and <strong className="text-teal-700">Hazel Run DGC</strong>—two premier championship layouts reserved exclusively for Spotsy Club members.
          </p>
        </div>

        {/* Physical Bag Tag */}
        <div className="bg-white border border-slate-200 card-shadow p-5 rounded-xl space-y-2">
          <div className="p-2 bg-green-50 text-green-700 rounded-lg w-fit border border-green-100">
            <Tag className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Official 2026 Bag Tag</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Every member receives a laser-etched physical metal/acrylic bag tag. Battle for lower tag numbers during weekly Sunday matches at Loriella Park!
          </p>
        </div>

        {/* Discounts & Perks */}
        <div className="bg-white border border-slate-200 card-shadow p-5 rounded-xl space-y-2">
          <div className="p-2 bg-green-50 text-green-700 rounded-lg w-fit border border-green-100">
            <Gift className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Tournament Discounts</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Save $5-$10 on entry fees for all club-hosted PDGA tournaments and seasonal specials, plus access to member-only CTP prizes and ace pots.
          </p>
        </div>

        {/* Voice in Community */}
        <div className="bg-white border border-slate-200 card-shadow p-5 rounded-xl space-y-2">
          <div className="p-2 bg-green-50 text-green-700 rounded-lg w-fit border border-green-100">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Voting Rights & Representation</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Participate in annual officer elections, vote on new course tee pad installations, and influence Parks & Rec liaisons.
          </p>
        </div>
      </div>

      {/* Payment & Tag Delivery Steps */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 card-shadow">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="p-2 bg-green-100 text-green-800 rounded-lg">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">How to Get Your 2026 Tag</h2>
            <p className="text-xs text-slate-500">Simple 3-step membership payment & physical tag pick-up</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-700">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
            <span className="w-5 h-5 rounded-full bg-green-600 text-white font-bold inline-flex items-center justify-center text-xs">
              1
            </span>
            <h4 className="font-bold text-slate-900 text-xs">Confirm dues with the treasurer</h4>
            <p className="text-slate-600 leading-relaxed">
              Demo payment instructions are intentionally withheld. The treasurer must confirm the official amount, membership period, benefits and approved payment channel. Demo login and payment requests do not establish paid membership.
            </p>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
            <span className="w-5 h-5 rounded-full bg-green-600 text-white font-bold inline-flex items-center justify-center text-xs">
              2
            </span>
            <h4 className="font-bold text-slate-900 text-xs">Tag Pick-up Steps</h4>
            <p className="text-slate-600 leading-relaxed">
              Pick up your physical tag at any Sunday Morning Tag Match at Loriella Park (9:00 AM at Hole 1 shelter) or contact Treasurer.
            </p>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
            <span className="w-5 h-5 rounded-full bg-green-600 text-white font-bold inline-flex items-center justify-center text-xs">
              3
            </span>
            <h4 className="font-bold text-slate-900 text-xs">Unlock App Badge</h4>
            <p className="text-slate-600 leading-relaxed">
              Once dues are logged, your app profile role will automatically display the official Club Member badge for casual round verification!
            </p>
          </div>
        </div>
      </section>

      {/* Non-Facebook Email Subscription Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 card-shadow">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-green-100 text-green-800 rounded-lg">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Don't Use Facebook? Get Email Updates!</h3>
            <p className="text-xs text-slate-500">
              Concept: a non-Facebook announcement pathway. Use a fictional email for the local form; delivery and consent handling require future club approval.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="bg-rose-50 border border-rose-200 p-3 rounded-lg text-xs text-rose-800 font-medium">
            {errorMsg}
          </div>
        )}

        {subscribed ? (
          <div className="bg-green-50 border border-green-200 p-3 rounded-lg flex items-center gap-2 text-xs text-green-800 font-medium">
            <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
            <span>Saved to Firestore (`announcementSubscriptions`). Delivery workflow still requires club approval.</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubscribe(e)} className="flex flex-col sm:flex-row gap-2 pt-1">
            <div className="flex-1 bg-slate-100 border border-slate-200 text-slate-700 rounded-lg px-3 py-2 text-xs">
              {user?.email
                ? `Subscribing verified Google email: ${user.email}`
                : "Sign in with Google to save updates to your verified Google email"}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="bg-green-600 hover:bg-green-500 text-white font-bold px-5 py-2 rounded-lg text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? "Saving..." : user ? "Save email updates" : "Sign in & save"}</span>
            </button>
          </form>
        )}
      </section>
    </div>
  );
};

