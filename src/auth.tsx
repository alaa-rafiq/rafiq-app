import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { db } from "./data/db";

type Role = "patient" | "caregiver";

interface Prefs {
  text_size: "large" | "xl";
  high_contrast: boolean;
  language: "ar" | "en";
}

interface AuthCtx {
  userId: string | null;
  email: string | null;
  role: Role | null;
  profile: any | null;
  patientProfileId: string | null;
  prefs: Prefs;
  ready: boolean;
  signIn: (email: string, password: string, role: Role) => Promise<void>;
  signUp: (role: Role) => Promise<void>;
  signOut: () => Promise<void>;
  updatePrefs: (p: Partial<Prefs>) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const DEFAULT_PREFS: Prefs = { text_size: "large", high_contrast: false, language: "ar" };
const ROLE_OF: Record<string, Role> = { "u-patient": "patient", "u-caregiver": "caregiver" };

const Ctx = createContext<AuthCtx>(null as any);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [patientProfileId, setPatientProfileId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);

  const loadProfile = async (uid: string | null) => {
    if (!uid) {
      setProfile(null);
      setPatientProfileId(null);
      setPrefs(DEFAULT_PREFS);
      return;
    }
    const [p, pp, pr] = await Promise.all([
      db.from("profiles").select("*").eq("id", uid).maybeSingle(),
      db.from("patient_profiles").select("id").eq("user_id", uid).maybeSingle(),
      db.from("user_preferences").select("*").eq("user_id", uid).maybeSingle(),
    ]);
    setProfile(p.data ?? null);
    setPatientProfileId(pp.data?.id ?? null);
    if (pr.data) setPrefs({ text_size: pr.data.text_size ?? "large", high_contrast: !!pr.data.high_contrast, language: pr.data.language ?? "ar" });
  };

  useEffect(() => {
    db.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id ?? null;
      setUserId(uid);
      setEmail(data.session?.user.email ?? null);
      await loadProfile(uid);
      setReady(true);
    });
    const { data } = db.auth.onAuthStateChange(async (_e, session) => {
      const uid = session?.user.id ?? null;
      setUserId(uid);
      setEmail(session?.user.email ?? null);
      await loadProfile(uid);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.text = prefs.text_size === "xl" ? "xl" : "";
    if (prefs.high_contrast) document.documentElement.dataset.contrast = "high";
    else delete document.documentElement.dataset.contrast;
  }, [prefs]);

  const value = useMemo<AuthCtx>(
    () => ({
      userId,
      email,
      role: userId ? (ROLE_OF[userId] ?? null) : null,
      profile,
      patientProfileId,
      prefs,
      ready,
      signIn: async (email, password, role) => {
        await db.auth.signInWithPassword({ email, password }, role);
      },
      signUp: async (role) => {
        await db.auth.signUp({ options: { data: { role } } });
      },
      signOut: async () => {
        await db.auth.signOut();
      },
      updatePrefs: async (p) => {
        const next = { ...prefs, ...p };
        setPrefs(next);
        if (userId) await db.from("user_preferences").update(p).eq("user_id", userId);
      },
      refreshProfile: async () => loadProfile(userId),
    }),
    [userId, email, profile, patientProfileId, prefs, ready],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx);
}

export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { userId, role: actual, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return null;
  if (!userId) return <Navigate to={`/login/${role}`} replace state={{ from: loc.pathname }} />;
  if (actual !== role) return <Navigate to={`/${actual}`} replace />;
  return <>{children}</>;
}
