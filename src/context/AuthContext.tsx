import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { PortalConfig, PortalNotification, PortalUser } from '../types/models';
import { DEFAULT_PORTAL_CONFIG } from '../config/portalDefaults';
import { getFirebaseServices, isDemoMode } from '../services/firebaseClient';
import { localStore } from '../services/localStore';
import { portalService } from '../services/portalService';
import { assertCollegeEmail, COLLEGE_EMAIL_ERROR } from '../utils/domainAuth';

interface AuthContextValue {
  user: PortalUser | null;
  config: PortalConfig;
  notifications: PortalNotification[];
  unreadCount: number;
  loading: boolean;
  demoMode: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  refreshUserAndNotifications: () => Promise<void>;
  signInDemo: (email: string, displayName?: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  sendEmailOtp: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetDemoData: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [config, setConfig] = useState<PortalConfig>(DEFAULT_PORTAL_CONFIG);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('mvgr_dark_mode') === 'true';
    } catch {
      return false;
    }
  });

  const demoMode = isDemoMode();

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('mvgr_dark_mode', String(darkMode));
    } catch {
      // Ignore
    }
  }, [darkMode]);

  const loadNotificationsAndConfig = useCallback(async (currentUser: PortalUser | null) => {
    const cfg = await portalService.getConfig();
    setConfig(cfg);
    if (currentUser) {
      const notifs = await portalService.listNotificationsForUser(currentUser.uid);
      setNotifications(notifs);
    } else {
      setNotifications([]);
    }
  }, []);

  const refreshUserAndNotifications = useCallback(async () => {
    if (demoMode) {
      localStore.runExpirySweep();
      const sessionUser = localStore.getCurrentSessionUser();
      setUser(sessionUser ? { ...sessionUser } : null);
      await loadNotificationsAndConfig(sessionUser);
    } else {
      await loadNotificationsAndConfig(user);
    }
  }, [demoMode, loadNotificationsAndConfig, user]);

  useEffect(() => {
    let active = true;

    async function init() {
      if (demoMode) {
        localStore.runExpirySweep();
        const sessionUser = localStore.getCurrentSessionUser();
        if (active) {
          setUser(sessionUser);
          await loadNotificationsAndConfig(sessionUser);
          setLoading(false);
        }
        return;
      }

      try {
        const otpUser = await portalService.completeEmailOtpLinkIfPresent();
        if (otpUser && active) {
          setUser(otpUser);
        }
      } catch (err) {
        console.error(err);
      }

      const { auth, db } = getFirebaseServices();
      const unsub = onAuthStateChanged(auth, async (fbUser) => {
        if (!active) return;
        if (!fbUser || !fbUser.email) {
          setUser(null);
          await loadNotificationsAndConfig(null);
          setLoading(false);
          return;
        }
        try {
          assertCollegeEmail(fbUser.email, DEFAULT_PORTAL_CONFIG.collegeDomain);
          const snap = await getDoc(doc(db, 'users', fbUser.uid));
          const profile = snap.exists() ? (snap.data() as PortalUser) : null;
          setUser(profile);
          await loadNotificationsAndConfig(profile);
        } catch {
          await portalService.signOut();
          setUser(null);
          console.warn(COLLEGE_EMAIL_ERROR);
        } finally {
          setLoading(false);
        }
      });
      return () => unsub();
    }

    init();
    return () => {
      active = false;
    };
  }, [demoMode, loadNotificationsAndConfig]);

  const signInDemo = async (email: string, displayName?: string) => {
    const loggedIn = await portalService.signInWithDemoEmail(email, displayName);
    setUser({ ...loggedIn });
    await loadNotificationsAndConfig(loggedIn);
  };

  const signInGoogle = async () => {
    const loggedIn = await portalService.signInWithGoogle();
    setUser(loggedIn);
    await loadNotificationsAndConfig(loggedIn);
  };

  const sendEmailOtp = async (email: string) => {
    await portalService.sendEmailOtpLink(email);
  };

  const signOut = async () => {
    await portalService.signOut();
    setUser(null);
    setNotifications([]);
  };

  const resetDemoData = () => {
    localStore.resetToSeed();
    setUser(null);
    setNotifications([]);
    setConfig(localStore.getConfig());
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        config,
        notifications,
        unreadCount,
        loading,
        demoMode,
        darkMode,
        toggleDarkMode: () => setDarkMode((d) => !d),
        refreshUserAndNotifications,
        signInDemo,
        signInGoogle,
        sendEmailOtp,
        signOut,
        resetDemoData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
