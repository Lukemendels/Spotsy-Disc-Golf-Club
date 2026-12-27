import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { collection, query, where, doc, getDoc, onSnapshot, setDoc, updateDoc, type Unsubscribe } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, isSiteMaintainer, OperationType } from '../lib/firebase';
import { UserProfile } from '../types';

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  // Existing club screens use isAdmin. Website controls must use isMaintainer.
  isAdmin: boolean;
  isMaintainer: boolean;
  isPresident: boolean;
  loading: boolean;
  authError: string | null;
  showBrowserFallback: boolean;
  standaloneUrl: string;
  signInWithGoogle: () => Promise<User | null>;
  ensureUserProfile: (currentUser: User) => Promise<UserProfile>;
  signOut: () => Promise<void>;
  updateProfileData: (data: Partial<Pick<UserProfile, 'displayName' | 'preferredCourse' | 'experienceLevel'>>) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextType>(null!);

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/unauthorized-domain',
]);

function getStandaloneUrl(): string {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showBrowserFallback, setShowBrowserFallback] = useState(false);
  const bootstrapPromisesRef = useRef<Map<string, Promise<UserProfile>>>(new Map());

  const isMaintainer = isSiteMaintainer(user);
  const [presidentAccount, setPresidentAccount] = useState<User | null>(null);
  const isPresident = !!user && user === presidentAccount;
  const isAdmin = isMaintainer || isPresident;

  useEffect(() => {
    setPresidentAccount(null);
    if (!user?.emailVerified || !user.email || isMaintainer) return;
    const ownOffice = query(collection(db, 'clubLeadership'), where('email', '==', user.email.toLowerCase()));
    return onSnapshot(ownOffice, { includeMetadataChanges: true }, (snap) => {
      // Never elevate from a cached response or an unconfirmed local write.
      const confirmed = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
      setPresidentAccount(confirmed && snap.docs.some(d => d.id === 'president') ? user : null);
    }, () => setPresidentAccount(null));
  }, [user, isMaintainer]);
  const standaloneUrl = getStandaloneUrl();

  const ensureUserProfile = useCallback(async (currentUser: User): Promise<UserProfile> => {
    const inFlight = bootstrapPromisesRef.current.get(currentUser.uid);
    if (inFlight) return inFlight;

    const task = (async () => {
      const now = new Date().toISOString();
      const profileRef = doc(db, 'users', currentUser.uid);
      const privateRef = doc(db, 'users_private', currentUser.uid);

      const snap = await getDoc(profileRef);
      let profile: UserProfile;
      if (!snap.exists()) {
        const initialRole: UserProfile['role'] = isSiteMaintainer(currentUser) ? 'club_admin' : 'user';
        profile = {
          uid: currentUser.uid,
          displayName: (currentUser.displayName?.trim() || 'Spotsy Player').slice(0, 100),
          preferredCourse: 'loriella-park',
          experienceLevel: 'Intermediate',
          role: initialRole,
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(profileRef, profile);
      } else {
        profile = snap.data() as UserProfile;
      }

      if (currentUser.email && currentUser.emailVerified) {
        await setDoc(privateRef, {
          uid: currentUser.uid,
          email: currentUser.email,
          updatedAt: now,
        });
      }

      return profile;
    })();

    bootstrapPromisesRef.current.set(currentUser.uid, task);
    try {
      return await task;
    } finally {
      bootstrapPromisesRef.current.delete(currentUser.uid);
    }
  }, []);

  useEffect(() => {
    let profileUnsub: Unsubscribe | null = null;

    const authUnsub = onAuthStateChanged(auth, async (currentUser) => {
      profileUnsub?.();
      profileUnsub = null;
      setUser(currentUser);

      if (!currentUser) {
        setUserProfile(null);
        setLoading(false);
        return;
      }

      const profileRef = doc(db, 'users', currentUser.uid);

      try {
        const profile = await ensureUserProfile(currentUser);
        setUserProfile(profile);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
        } catch (wrapped) {
          console.error('Failed to bootstrap user profile:', wrapped);
        }
      }

      profileUnsub = onSnapshot(
        profileRef,
        (snap) => {
          if (snap.exists()) {
            setUserProfile(snap.data() as UserProfile);
          } else {
            setUserProfile(null);
          }
          setLoading(false);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, `users/${currentUser.uid}`);
          } catch (wrapped) {
            console.error('Profile listener failed:', wrapped);
          }
          setLoading(false);
        },
      );
    });

    return () => {
      profileUnsub?.();
      authUnsub();
    };
  }, [ensureUserProfile]);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthError(null);
    const currentUrl = new URL(window.location.href);
    if (currentUrl.hostname === '127.0.0.1') {
      currentUrl.hostname = 'localhost';
      window.location.replace(currentUrl.toString());
      return null;
    }

    if (window.self !== window.top) {
      setShowBrowserFallback(true);
    }

    try {
      const credential = await signInWithPopup(auth, googleProvider);
      setShowBrowserFallback(false);
      return credential.user;
    } catch (err: any) {
      const code = err?.code || '';
      if (POPUP_FALLBACK_CODES.has(code)) {
        setShowBrowserFallback(true);
        setAuthError(
          code === 'auth/unauthorized-domain'
            ? 'Sign-in is unavailable here. Open the club website or ask the organizer.'
            : 'Google Sign-In popup was blocked or closed. Open this page in a browser tab to sign in.',
        );
      } else {
        setAuthError('Couldn’t sign in. Please try again or check in at the table.');
      }
      return null;
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  };

  const updateProfileData = async (
    data: Partial<Pick<UserProfile, 'displayName' | 'preferredCourse' | 'experienceLevel'>>,
  ) => {
    if (!user || !userProfile) throw new Error('Sign in with Google first.');
    const path = `users/${user.uid}`;
    const trimmedName = (data.displayName ?? userProfile.displayName).trim().slice(0, 100);
    if (!trimmedName) throw new Error('Enter a display name.');
    const patch = {
      uid: userProfile.uid,
      displayName: trimmedName,
      preferredCourse: (data.preferredCourse ?? userProfile.preferredCourse).slice(0, 100),
      experienceLevel: data.experienceLevel ?? userProfile.experienceLevel,
      role: userProfile.role,
      createdAt: userProfile.createdAt,
      updatedAt: new Date().toISOString(),
    };
    try {
      await updateDoc(doc(db, 'users', user.uid), patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        isAdmin,
        isMaintainer,
        isPresident,
        loading,
        authError,
        showBrowserFallback,
        standaloneUrl,
        signInWithGoogle,
        ensureUserProfile,
        signOut,
        updateProfileData,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
