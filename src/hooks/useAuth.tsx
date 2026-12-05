
'use client';

import React, { useState, useEffect, createContext, useContext, useCallback, useMemo } from 'react';
import { onIdTokenChanged, type User as FirebaseUser, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, signOut } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { doc, onSnapshot, updateDoc, serverTimestamp, setDoc } from 'firebase/firestore'; // Added setDoc
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { User, Director, UserAccount } from '@/types'; 
import { createSessionAction, deleteSessionAction } from '@/actions/createSessionAction';
import { sendWelcomeEmailAction } from '@/actions/sendWelcomeEmailAction';
import { extractUnboxingVoucherCode } from '@/lib/prelaunch-shared';
import localforage from 'localforage';

type CombinedUser = FirebaseUser & Partial<UserAccount & Director>;

interface AuthContextType {
  user: CombinedUser | null;
  loading: boolean;
  login: (email: string, password: string, redirectTo?: string) => Promise<void>;
  register: (name: string, email: string, password: string, redirectTo?: string) => Promise<void>;
  logout: (redirectPath?: string | false) => Promise<void>;
  updateUserProfileInFirestore: (data: Partial<User>) => Promise<void>;
  isAuthenticated: boolean;
  getIdToken: () => Promise<string | null>;
  syncStatus: 'synced' | 'local_cache' | 'error';
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<CombinedUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'local_cache' | 'error'>('synced');
  const router = useRouter();

  useEffect(() => {
    let profileUnsubscribe: (() => void) | null = null;

    const authUnsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      // Clean up previous profile listener if any
      if (profileUnsubscribe) {
        profileUnsubscribe();
        profileUnsubscribe = null;
      }

      if (firebaseUser) {
        const resolveActiveVoucherCode = (): string | null => {
          if (typeof window === 'undefined') return null;
          const params = new URLSearchParams(window.location.search);
          const redirectParam = params.get('redirect') || params.get('redirectTo');
          return (
            extractUnboxingVoucherCode(redirectParam) ||
            extractUnboxingVoucherCode(window.location.pathname)
          );
        };

        // ... (existing firebase logic)
        const syncSessionWithAction = async (token: string) => {
          try {
            if (typeof window !== 'undefined' && sessionStorage.getItem('dev_simulate_action_mismatch') === 'true') {
              throw new Error("UnrecognizedActionError: Simulated Next.js server action hash mismatch.");
            }

            const sessionRes = await createSessionAction(token, {
              voucherCode: resolveActiveVoucherCode(),
            });
            if (sessionRes && sessionRes.success === false && sessionRes.code === 'PRELAUNCH_RESTRICTED') {
              await signOut(auth);
              setUser(null);
              setLoading(false);
              setSyncStatus('error');
              return;
            }
            setSyncStatus('synced');

            const cachedToken = await localforage.getItem<string>('cached_session_sync_token');
            if (cachedToken) {
              console.log("[useAuth] Cached session token found. Clearing vault.");
              await localforage.removeItem('cached_session_sync_token');
            }
          } catch (err: any) {
            const errMsg = err.message || '';
            const isMismatch = errMsg.includes("UnrecognizedActionError") || errMsg.includes("failed to find server action");

            if (isMismatch) {
              console.warn("[useAuth] Stale server action hash detected. Diverting payload to IndexedDB vault.");
              setSyncStatus('local_cache');
              await localforage.setItem('cached_session_sync_token', token);
              toast.warning("Handshake Out of Sync", {
                description: "Local cache engaged. Secure background backup active."
              });
            } else {
              console.error("[useAuth] Background session sync failed:", err);
              setSyncStatus('error');
            }
          }
        };

        firebaseUser.getIdToken().then(idToken => {
          syncSessionWithAction(idToken);
        });

        const userProfileRef = doc(db, 'users', firebaseUser.uid);
        profileUnsubscribe = onSnapshot(userProfileRef, (doc) => {
          // INVARIANT (MW-467): Normalise legacy hostPassStatus -> directorPassStatus and preserve explicit uid/displayName.
          const userData: Partial<UserAccount> = doc.exists() ? (doc.data() as UserAccount) : { isPremium: false };
          const normalizedPassStatus = userData.directorPassStatus || userData.hostPassStatus;
          const fullUser = {
            ...firebaseUser,
            uid: firebaseUser.uid,
            email: firebaseUser.email ?? userData.email ?? "",
            displayName: userData.displayName || userData.name || firebaseUser.displayName || null,
            ...userData,
            ...(normalizedPassStatus ? { directorPassStatus: normalizedPassStatus } : {}),
          };
          setUser(fullUser as CombinedUser);
          setLoading(false);
        }, (error) => {
           setUser(firebaseUser as CombinedUser); 
           setLoading(false);
        });
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      authUnsubscribe();
      if (profileUnsubscribe) profileUnsubscribe();
    };
  }, []);

  const redeemUnboxingVoucherAfterAuth = useCallback(async (
    voucherCode: string
  ): Promise<{ redeemed: boolean; giverName?: string; tier?: string }> => {
    try {
      const res = await fetch('/api/gift/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: voucherCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return {
          redeemed: true,
          giverName: data?.giverName,
          tier: data?.tier,
        };
      }
      return { redeemed: false };
    } catch (err) {
      console.warn('[useAuth] Auto-redeem voucher request skipped:', err);
      return { redeemed: false };
    }
  }, []);

  const login = useCallback(async (email: string, password: string, redirectTo?: string) => {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);

      // Determine redirect destination from parameter, query string, or default
      let target = redirectTo;
      if (!target && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        target = params.get('redirect') || params.get('redirectTo') || undefined;
      }

      const voucherCode =
        extractUnboxingVoucherCode(target) ||
        (typeof window !== 'undefined' ? extractUnboxingVoucherCode(window.location.pathname) : null);

      // Surgical Refresh
      const idToken = await userCredential.user.getIdToken();
      const sessionRes = await createSessionAction(idToken, { voucherCode });
      if (sessionRes && sessionRes.success === false && sessionRes.code === 'PRELAUNCH_RESTRICTED') {
        await signOut(auth);
        throw new Error(sessionRes.message || 'Memory Weaver is currently in private pre-launch preview.');
      }

      // Decision 4/4: Zero-second-click auto-redeem upon sign-in when claiming an unboxing voucher
      if (voucherCode) {
        const redemption = await redeemUnboxingVoucherAfterAuth(voucherCode);
        router.refresh();
        if (redemption.redeemed) {
          router.push('/studio?claimed=heirloom');
          toast.success('Heirloom Vault Activated! 🎉', {
            description: redemption.giverName
              ? `Your gift from ${redemption.giverName} is now active on your Studio account.`
              : `Voucher ${voucherCode} activated! Welcome to your Studio.`,
            duration: 6000,
          });
          return;
        }
      }

      router.refresh();

      router.push(target || '/studio');
      toast.success('Login Successful', { description: "Welcome back!" });
    } catch (error: any) {
      toast.error('Login Failed', { description: error.message });
      throw error;
    }
  }, [router, redeemUnboxingVoucherAfterAuth]);

  const register = useCallback(async (name: string, email: string, password: string, redirectTo?: string) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      // Update Firebase Auth profile
      await updateProfile(firebaseUser, { displayName: name });

      // Create the Host profile in Firestore (seed free_host_pass_active so invited testers unlock Part I Act III recording on Desktop Soundstage)
      const userProfileRef = doc(db, 'users', firebaseUser.uid);
      const newUserProfile: Director & Partial<UserAccount> = {
        uid: firebaseUser.uid,
        email: firebaseUser.email!,
        displayName: name,
        role: 'Director',
        subscriptionStatus: 'trial',
        directorPassStatus: 'free_host_pass_active',
        freeDirectorPassActivatedDate: new Date().toISOString(),
        storageQuota: {
          used: 0,
          total: 5 * 1024 * 1024 * 1024, // 5 GB
        },
        // @ts-ignore
        createdAt: serverTimestamp(),
        // @ts-ignore
        updatedAt: serverTimestamp(),
      };

      // INVARIANT (MW-467): Merge profile write so concurrent server/Cloud Function fields are never clobbered.
      await setDoc(userProfileRef, newUserProfile, { merge: true });

      let target = redirectTo;
      let claimedMemoryId: string | undefined;
      if (!target && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        target = params.get('redirect') || params.get('redirectTo') || undefined;
        claimedMemoryId = params.get('id') || undefined;
      } else if (target && target.includes('?id=')) {
        try {
          const url = new URL(target, 'http://dummy.com');
          claimedMemoryId = url.searchParams.get('id') || undefined;
        } catch(e) {}
      }

      const voucherCode =
        extractUnboxingVoucherCode(target) ||
        (typeof window !== 'undefined' ? extractUnboxingVoucherCode(window.location.pathname) : null);

      // Surgical Refresh
      const idToken = await firebaseUser.getIdToken();
      const sessionRes = await createSessionAction(idToken, { voucherCode });
      if (sessionRes && sessionRes.success === false && sessionRes.code === 'PRELAUNCH_RESTRICTED') {
        await signOut(auth);
        throw new Error(sessionRes.message || 'Memory Weaver is currently in private pre-launch preview.');
      }
      router.refresh();

      // Option A: Non-blocking Welcome Email dispatch via Resend
      sendWelcomeEmailAction({
        email,
        name,
        claimedMemoryId
      }).catch(err => console.warn('[useAuth] Welcome email background dispatch failed:', err));

      // Decision 4/4: Zero-second-click auto-redeem upon registration when claiming an unboxing voucher
      if (voucherCode) {
        const redemption = await redeemUnboxingVoucherAfterAuth(voucherCode);
        router.refresh();
        if (redemption.redeemed) {
          router.push('/studio?claimed=heirloom');
          toast.success('Heirloom Vault Activated! 🎉', {
            description: redemption.giverName
              ? `Your gift from ${redemption.giverName} is now active on your Studio account.`
              : `Voucher ${voucherCode} activated! Welcome to Memory Weaver Studio.`,
            duration: 6000,
          });
          return;
        }
      }

      router.push(target || '/studio');
      toast.success('Registration Successful', { description: "Welcome to Memory Weaver Studio!" });
    } catch (error: any) {
      console.error('Registration failed:', error);
      toast.error('Registration Failed', { description: error.message });
      throw error;
    }
  }, [router, redeemUnboxingVoucherAfterAuth]);

  const logout = useCallback(async (redirectPath?: string | false) => {
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.clear();
        // Clear non-namespaced legacy keys to prevent crossover between logins
        localStorage.removeItem('mw_saved_stories');
      }
    } catch (e) {
      console.warn('[useAuth] Storage cleanup error during logout:', e);
    }
    await signOut(auth);
    await deleteSessionAction();
    setUser(null);
    router.refresh();
    if (redirectPath !== false) {
      router.push(redirectPath || '/');
    }
    toast.info('Logged Out', { description: 'You have been successfully logged out.' });
  }, [router]);

  const updateUserProfileInFirestore = useCallback(async (data: Partial<User>) => {
    if (!user?.uid) throw new Error("User not authenticated to update profile");
    const userProfileRef = doc(db, 'users', user.uid);
    await updateDoc(userProfileRef, { ...data, updatedAt: serverTimestamp() });
  }, [user?.uid]);
  
  const getIdToken = useCallback(async () => {
    if (!user) return null;
    return await user.getIdToken();
  }, [user]);

  const value = useMemo(() => ({
    user,
    loading,
    login,
    register,
    logout,
    updateUserProfileInFirestore,
    isAuthenticated: !!user,
    getIdToken,
    syncStatus,
  }), [user, loading, login, register, logout, updateUserProfileInFirestore, getIdToken, syncStatus]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    return {
      user: null,
      loading: false,
      login: async () => {},
      register: async () => {},
      logout: async () => {},
      updateUserProfileInFirestore: async () => {},
      isAuthenticated: false,
      getIdToken: async () => null,
      syncStatus: 'synced' as const,
    };
  }
  return context;
};
