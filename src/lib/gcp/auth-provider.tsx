'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

export type User = AuthUser;

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  signUp: (email: string, password: string) => Promise<AuthUser>;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  googleSignIn: (idToken?: string) => Promise<AuthUser | null>;
  logOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  signUp: async () => {
    throw new Error('AuthProvider not mounted');
  },
  signIn: async () => {
    throw new Error('AuthProvider not mounted');
  },
  googleSignIn: async () => null,
  logOut: async () => {},
  refreshSession: async () => {},
});

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential: string }) => void;
          }) => void;
          prompt: () => void;
        };
      };
    };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const updateUser = useCallback((u: AuthUser | null) => {
    setCachedClientUser(u);
    setUser(u);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        updateUser(data.user || null);
      } else {
        updateUser(null);
      }
    } catch {
      updateUser(null);
    } finally {
      setLoading(false);
    }
  }, [updateUser]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const signUp = async (email: string, password: string): Promise<AuthUser> => {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to sign up');
    setUser(data.user);
    return data.user;
  };

  const signIn = async (email: string, password: string): Promise<AuthUser> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Invalid email or password');
    setUser(data.user);
    return data.user;
  };

  const googleSignIn = async (idToken?: string): Promise<AuthUser | null> => {
    if (idToken) {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google Sign-In failed');
      setUser(data.user);
      return data.user;
    }

    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId || typeof window === 'undefined' || !window.google?.accounts?.id) {
      throw new Error(
        'Google Sign-In is not initialized. Ensure NEXT_PUBLIC_GOOGLE_CLIENT_ID is set and Google Identity Services script is loaded.'
      );
    }

    return new Promise((resolve, reject) => {
      window.google!.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          try {
            const signedInUser = await googleSignIn(credential);
            resolve(signedInUser);
          } catch (err) {
            reject(err);
          }
        },
      });
      window.google!.accounts.id.prompt();
    });
  };

  const logOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, signUp, signIn, googleSignIn, logOut, refreshSession }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Keep alias exported while migrating remaining layout/UI references cleanly.
export const FirebaseProvider = AuthProvider;

export const useAuth = () => useContext(AuthContext);

const GCP_DB_SENTINEL = { mode: 'gcp-firestore-api' } as const;

export const useFirebase = () => {
  const { user, loading } = useContext(AuthContext);
  return {
    app: null,
    auth: { currentUser: user },
    // Non-null sentinel so legacy components checking `if (!user || !db) return;` proceed
    // to call firestore-client-adapter (/api/data/[collection]) cleanly.
    db: GCP_DB_SENTINEL,
    loading,
  };
};

// Lightweight client-side session cache (non-authoritative; server routes always verify HttpOnly cookie).
let cachedClientUser: AuthUser | null = null;
export function setCachedClientUser(user: AuthUser | null) {
  cachedClientUser = user;
}
export function getStoredUser(): AuthUser | null {
  return cachedClientUser;
}
