import React, { createContext, useContext, useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  type User,
} from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { Platform } from "react-native";

export type UserRole = "user" | "driver" | "admin";

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  phone?: string;
  role: UserRole;
  avatarUrl?: string;
  createdAt: any;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, phone: string, role?: UserRole) => Promise<void>;
  loginWithGoogle: (role?: UserRole) => Promise<void>;
  logout: () => Promise<void>;
  googleAvailable: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

// Google disponible: en web siempre (usa popup), en nativo solo si hay client ID configurado
const isGoogleAvailable =
  Platform.OS === "web" ||
  (!!GOOGLE_WEB_CLIENT_ID && GOOGLE_WEB_CLIENT_ID.trim() !== "");

// ── Native Google Auth (solo si hay client ID) ─────────────────────────────
let GoogleHook: any = null;
let WebBrowser: any = null;

if (Platform.OS !== "web" && GOOGLE_WEB_CLIENT_ID && GOOGLE_WEB_CLIENT_ID.trim() !== "") {
  try {
    GoogleHook = require("expo-auth-session/providers/google");
    WebBrowser = require("expo-web-browser");
    WebBrowser.maybeCompleteAuthSession();
  } catch {
    // expo-auth-session no disponible, Google nativo deshabilitado
    GoogleHook = null;
    WebBrowser = null;
  }
}

function useNativeGoogleAuth() {
  if (GoogleHook) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return GoogleHook.useAuthRequest({
      clientId: GOOGLE_WEB_CLIENT_ID,
      androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || undefined,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined,
      scopes: ["profile", "email"],
    });
  }
  return [null, null, async () => ({ type: "dismiss" })] as const;
}

/** Build a fallback profile from Firebase user when Firestore is unreachable */
function profileFromFirebaseUser(firebaseUser: User, role: UserRole = "user"): UserProfile {
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email ?? "",
    name: firebaseUser.displayName ?? firebaseUser.email?.split("@")[0] ?? "Usuario",
    avatarUrl: firebaseUser.photoURL ?? undefined,
    role,
    createdAt: null,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingGoogleRole, setPendingGoogleRole] = useState<UserRole>("user");

  const [, , googlePromptAsync] = useNativeGoogleAuth();

  // ── Auth state listener ──────────────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const ref = doc(db, "users", firebaseUser.uid);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          } else {
            // No Firestore doc yet — use Firebase Auth data as fallback
            const fallback = profileFromFirebaseUser(firebaseUser, pendingGoogleRole);
            setProfile(fallback);
          }
        } catch {
          // Firestore unreachable — use Firebase Auth data
          setProfile(profileFromFirebaseUser(firebaseUser, pendingGoogleRole));
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  // ── Upsert Google profile in Firestore ──────────────────────────────────
  async function upsertGoogleProfile(firebaseUser: User, role: UserRole) {
    try {
      const ref = doc(db, "users", firebaseUser.uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const newProfile: UserProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email ?? "",
          name: firebaseUser.displayName ?? firebaseUser.email?.split("@")[0] ?? "Usuario",
          avatarUrl: firebaseUser.photoURL ?? undefined,
          role,
          createdAt: serverTimestamp(),
        };
        await setDoc(ref, newProfile);

        // Create driver_profiles doc if driver
        if (role === "driver") {
          await setDoc(doc(db, "driver_profiles", firebaseUser.uid), {
            uid: firebaseUser.uid,
            name: newProfile.name,
            email: newProfile.email,
            avatarUrl: newProfile.avatarUrl ?? null,
            isOnline: false,
            currentRoute: null,
            rating: 0,
            ratingTotal: 0,
            ratingCount: 0,
            createdAt: serverTimestamp(),
          });
        }
        setProfile(newProfile);
      } else {
        setProfile(snap.data() as UserProfile);
      }
    } catch (e) {
      // Firestore write failed — still set profile from Firebase user
      console.warn("[upsertGoogleProfile]", e);
      setProfile(profileFromFirebaseUser(firebaseUser, role));
    }
  }

  // ── Login ────────────────────────────────────────────────────────────────
  const login = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    try {
      const snap = await getDoc(doc(db, "users", cred.user.uid));
      if (snap.exists()) setProfile(snap.data() as UserProfile);
      else setProfile(profileFromFirebaseUser(cred.user));
    } catch {
      setProfile(profileFromFirebaseUser(cred.user));
    }
  };

  // ── Register ─────────────────────────────────────────────────────────────
  const register = async (
    email: string,
    password: string,
    name: string,
    phone: string,
    role: UserRole = "user"
  ) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const newProfile: UserProfile = {
      uid: cred.user.uid,
      email,
      name,
      phone,
      role,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", cred.user.uid), newProfile);

    if (role === "driver") {
      await setDoc(doc(db, "driver_profiles", cred.user.uid), {
        uid: cred.user.uid,
        name,
        phone,
        email,
        isOnline: false,
        currentRoute: null,
        rating: 0,
        ratingTotal: 0,
        ratingCount: 0,
        createdAt: serverTimestamp(),
      });
    }
    setProfile(newProfile);
  };

  // ── Google Sign-In ────────────────────────────────────────────────────────
  const loginWithGoogle = async (role: UserRole = "user") => {
    setPendingGoogleRole(role);

    if (Platform.OS === "web") {
      // Web: use Firebase popup (works without extra config)
      try {
        const provider = new GoogleAuthProvider();
        provider.addScope("profile");
        provider.addScope("email");
        const result = await signInWithPopup(auth, provider);
        await upsertGoogleProfile(result.user, role);
      } catch (err: any) {
        // popup-blocked or cancelled — rethrow with friendly message
        if (err?.code === "auth/popup-blocked") {
          throw new Error("El navegador bloqueó el popup. Permite popups para este sitio e intenta de nuevo.");
        }
        if (err?.code === "auth/popup-closed-by-user") {
          throw new Error("Inicio de sesión cancelado.");
        }
        throw err;
      }
      return;
    }

    // Native (Expo): needs GOOGLE_WEB_CLIENT_ID configured
    if (!GOOGLE_WEB_CLIENT_ID || GOOGLE_WEB_CLIENT_ID.trim() === "") {
      throw new Error(
        "Google Sign-In no está configurado para esta plataforma. " +
        "Configura EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID en el archivo .env"
      );
    }

    try {
      const result: any = await googlePromptAsync();
      if (result?.type === "success") {
        const { id_token } = result.params;
        if (!id_token) throw new Error("No se recibió token de Google");
        const credential = GoogleAuthProvider.credential(id_token);
        const cr = await signInWithCredential(auth, credential);
        await upsertGoogleProfile(cr.user, role);
      } else if (result?.type === "cancel" || result?.type === "dismiss") {
        throw new Error("Inicio de sesión cancelado.");
      } else {
        throw new Error("Google Sign-In falló. Intenta con correo y contraseña.");
      }
    } catch (e: any) {
      throw e;
    }
  };

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = async () => {
    setUser(null);
    setProfile(null);
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user, profile, loading,
        login, register, loginWithGoogle, logout,
        googleAvailable: isGoogleAvailable,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
