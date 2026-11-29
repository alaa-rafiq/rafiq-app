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
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (role: Role, email: string, password: string, name: string) => Promise<{ error: string | null; needsCode: boolean }>;
  verifyCode: (email: string, code: string) => Promise<{ error: string | null }>;
  resendCode: (email: string) => Promise<{ error: string | null }>;
  sendReset: (email: string) => Promise<{ error: string | null }>;
  resetPassword: (email: string, code: string, password: string) => Promise<{ error: string | null }>;
  deleteAccount: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  updatePrefs: (p: Partial<Prefs>) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const DEFAULT_PREFS: Prefs = { text_size: "large", high_contrast: false, language: "ar" };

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
      role: userId ? ((profile?.role as Role) ?? null) : null,
      profile,
      patientProfileId,
      prefs,
      ready,
      signIn: async (email, password) => {
        const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
        return { error: error ? error.message : null };
      },
      signUp: async (role, email, password, name) => {
        const { data, error } = await db.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { role, full_name: name.trim() } },
        });
        if (error) return { error: error.message, needsCode: false };
        // An address that is already registered comes back with no identities and no session.
        if (data.user && data.user.identities && data.user.identities.length === 0) return { error: "already_registered", needsCode: false };
        return { error: null, needsCode: !data.session };
      },
      verifyCode: async (email, code) => {
        const { error } = await db.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "signup" });
        return { error: error ? error.message : null };
      },
      resendCode: async (email) => {
        const { error } = await db.auth.resend({ type: "signup", email: email.trim() });
        return { error: error ? error.message : null };
      },
      sendReset: async (email) => {
        const { error } = await db.auth.resetPasswordForEmail(email.trim());
        return { error: error ? error.message : null };
      },
      resetPassword: async (email, code, password) => {
        const v = await db.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "recovery" });
        if (v.error) return { error: v.error.message };
        const u = await db.auth.updateUser({ password });
        return { error: u.error ? u.error.message : null };
      },
      deleteAccount: async () => {
        const { error } = await db.rpc("delete_my_account");
        if (error) return { error: error.message };
        await db.auth.signOut();
        return { error: null };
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
