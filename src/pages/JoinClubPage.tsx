import { Contact } from './LeadershipPage';
import { useClub } from '../lib/clubhouse';
import React, { useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType, actionMessage } from '../lib/firebase';
import { Sparkles, ShieldCheck, Tag, CreditCard, Mail, CheckCircle2, Lock, Gift, Send } from 'lucide-react';

export const JoinClubPage: React.FC = () => {
  const { user, signInWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    try {
      const activeUser = user || (await signInWithGoogle());
      if (!activeUser) {
        setSubmitting(false);
        return;
      }
      if (!activeUser.email || !activeUser.emailVerified) {
        throw new Error('A verified Google account email is required to subscribe.');
      }

      const subRef = doc(db, 'announcementSubscriptions', activeUser.uid);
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
      console.error('Error subscribing:', err);
      setErrorMsg(actionMessage(err));
      setSubmitting(false);
    }
  };

  const { info } = useClub();
  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <section className="panel space-y-4">
        <p className="eyebrow">Membership</p>
        <h1 className="title">Join Spotsy Disc Golf Club</h1>
        <p>
          Your dues help maintain our local courses. A current club tag covers play at{' '}
          <a className="textlink" href="#/courses/wilderness-ridge">
            Wilderness Ridge
          </a>{' '}
          and lets you take part in bag tag rounds.
        </p>
        <p>
          Bring your numbered tag to the check-in table. After the round, a lower score can earn you a lower
          number.
        </p>
        <h2 className="font-bold text-lg">Dues and tag pickup</h2>
        <p className="whitespace-pre-line">
          {info.membership ||
            'Ask about current dues, payment and tag pickup before joining. Signing in to play is free.'}
        </p>
        <Contact />
      </section>
      {/* Non-Facebook Email Subscription Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 card-shadow">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-green-100 text-green-800 rounded-lg">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Interested in email updates?</h3>
            <p className="text-xs text-slate-500">
              Join the interest list. Email updates haven’t started yet.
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

        {subscribed ? (
          <div className="bg-green-50 border border-green-200 p-3 rounded-lg flex items-center gap-2 text-xs text-green-800 font-medium">
            <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
            <span>You’re on the list. Email updates haven’t started yet.</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubscribe(e)} className="flex flex-col sm:flex-row gap-2 pt-1">
            <div className="flex-1 bg-slate-100 border border-slate-200 text-slate-700 rounded-lg px-3 py-2 text-xs">
              {user?.email ? `Updates will go to ${user.email}` : 'Sign in with Google to join the list.'}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="bg-green-600 hover:bg-green-500 text-white font-bold px-5 py-2 rounded-lg text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Saving...' : user ? 'Save email updates' : 'Sign in & save'}</span>
            </button>
          </form>
        )}
      </section>
    </div>
  );
};
