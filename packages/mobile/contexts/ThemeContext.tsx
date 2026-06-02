/**
 * ThemeContext — carga y aplica el tema visual desde Firestore app_settings/theme
 * Admin puede editar colores, tipografía, logo desde web o móvil
 */
import React, { createContext, useContext, useEffect, useState } from "react";
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../lib/firebase";

export interface AppTheme {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgColor: string;
  bgCardColor: string;
  textColor: string;
  textMutedColor: string;
  borderColor: string;
  dangerColor: string;
  successColor: string;
  fontFamily: string;
  borderRadius: number;
  logoUrl: string | null;
  appName: string;
}

export const DEFAULT_THEME: AppTheme = {
  primaryColor: "#F97316",
  secondaryColor: "#F59E0B",
  accentColor: "#3B82F6",
  bgColor: "#0A0A0A",
  bgCardColor: "#141414",
  textColor: "#FFFFFF",
  textMutedColor: "#666666",
  borderColor: "#222222",
  dangerColor: "#EF4444",
  successColor: "#10B981",
  fontFamily: "System",
  borderRadius: 14,
  logoUrl: null,
  appName: "UbiFlex",
};

interface ThemeContextType {
  theme: AppTheme;
  loading: boolean;
  saveTheme: (t: Partial<AppTheme>) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: DEFAULT_THEME,
  loading: true,
  saveTheme: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<AppTheme>(DEFAULT_THEME);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "app_settings", "theme"),
      snap => {
        if (snap.exists()) {
          setTheme({ ...DEFAULT_THEME, ...snap.data() } as AppTheme);
        }
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, []);

  const saveTheme = async (updates: Partial<AppTheme>) => {
    const next = { ...theme, ...updates };
    setTheme(next); // optimistic
    await setDoc(doc(db, "app_settings", "theme"), { ...next, updatedAt: serverTimestamp() }, { merge: true });
  };

  return (
    <ThemeContext.Provider value={{ theme, loading, saveTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
