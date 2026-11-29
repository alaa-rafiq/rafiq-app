// RAFIQ data layer.
// M1: an in-browser mock that speaks the supabase-js interface (from/rpc/auth),
// so the swap to a real Supabase client in M2 touches this file only.
import seedBase from "./seed-base.json";
import drugLibrary from "./drug-library.json";

type Row = Record<string, any>;
const nar = (x: string) => x.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");

const DAY = 24 * 60 * 60 * 1000;
const iso = (d: Date) => d.toISOString();
let counter = 0;
const uid = (p: string) => `${p}-${++counter}-${Math.random().toString(36).slice(2, 6)}`;

const ALL_PERMS = [
  "view_profile",
  "manage_profile",
  "view_medications",
  "manage_medications",
  "log_doses",
  "invite_caregivers",
];

export interface Db {
  profiles: Row[];
  user_preferences: Row[];
  caregiver_profiles: Row[];
  patient_profiles: Row[];
  care_relationships: Row[];
  permissions: Row[];
  invitations: Row[];
  drugs: Row[];
  drug_sources: Row[];
  drug_brand_names: Row[];
  drug_formulations: Row[];
  drug_facts: Row[];
  drug_interactions: Row[];
  interaction_sources: Row[];
  patient_medications: Row[];
  medication_schedules: Row[];
  dose_logs: Row[];
  [table: string]: Row[];
}

function demoName(ar: string, en: string, lang: string) {
  return lang === "ar" ? `${ar} (تجريبي)` : `${en} (demo)`;
}

function buildDb(lang: string): Db {
  const ge = JSON.parse(JSON.stringify(seedBase)) as Db;

  const addRelationship = (caregiverId: string, patientProfileId: string, granted: string[]) => {
    const id = uid("rel");
    ge.care_relationships.push({ id, patient_profile_id: patientProfileId, caregiver_id: caregiverId, status: "active" });
    ALL_PERMS.forEach((p) => ge.permissions.push({ relationship_id: id, permission: p, granted: granted.includes(p) }));
    return id;
  };

  addRelationship("u-caregiver", "p-layla", ["view_profile", "view_medications", "manage_medications", "log_doses"]);
  addRelationship("u-caregiver", "p-hassan", ALL_PERMS);
  addRelationship("u-caregiver", "p-nadia", ["view_profile", "view_medications", "log_doses"]);

  const addMedication = (patientProfileId: string, drugId: string, times: string[], createdBy: string) => {
    const id = uid("m");
    ge.patient_medications.push({
      id,
      patient_profile_id: patientProfileId,
      drug_id: drugId,
      formulation_id: null,
      prescribed_dose: lang === "ar" ? "كما في الوصفة (مثال تجريبي)" : "As prescribed (demo example)",
      instructions: null,
      prescriber: null,
      start_date: null,
      end_date: null,
      status: "active",
      created_by: createdBy,
      created_at: iso(new Date(Date.now() - 30 * DAY)),
    });
    times.forEach((t) =>
      ge.medication_schedules.push({
        id: uid("s"),
        patient_medication_id: id,
        time_of_day: `${t}:00`,
        days_of_week: [0, 1, 2, 3, 4, 5, 6],
      }),
    );
  };

  addMedication("p-layla", "donepezil", ["08:00", "20:00"], "u-patient");
  addMedication("p-layla", "memantine", ["13:00"], "u-patient");
  addMedication("p-hassan", "rivastigmine", ["09:00", "21:00"], "u-caregiver");
  addMedication("p-nadia", "galantamine", ["08:30", "18:30"], "u-caregiver");

  // Deterministic demo dose history for the last 7 days.
  const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const now = new Date();
  for (const sched of ge.medication_schedules) {
    const med = ge.patient_medications.find((m) => m.id === sched.patient_medication_id)!;
    const [hh, mm] = sched.time_of_day.split(":").map(Number);
    for (let d = 0; d <= 7; d++) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, hh, mm);
      if (at.getTime() > now.getTime() - 45 * 60000) continue;
      if (d === 0 && med.patient_profile_id === "p-hassan") continue;
      const missed = hash(sched.id + d) % 9 === 0 && d > 0;
      ge.dose_logs.push({
        id: uid("l"),
        patient_medication_id: med.id,
        schedule_id: sched.id,
        patient_profile_id: med.patient_profile_id,
        scheduled_for: iso(at),
        status: missed ? "missed" : "taken",
        logged_by:
          d % 2 && med.patient_profile_id !== "p-layla"
            ? "u-caregiver"
            : med.patient_profile_id === "p-layla"
              ? "u-patient"
              : "u-caregiver",
        logged_at: iso(at),
      });
    }
  }
  return ge;
}

// Embedded-relation select support, mirroring supabase select strings such as
// "*, patient_profiles(full_name)" used by the screens.
const RELATIONS: Record<string, Record<string, [string, string, "one" | "many"]>> = {
  care_relationships: { patient_profiles: ["patient_profile_id", "id", "one"] },
  patient_medications: {
    drugs: ["drug_id", "id", "one"],
    drug_formulations: ["formulation_id", "id", "one"],
    medication_schedules: ["id", "patient_medication_id", "many"],
  },
  dose_logs: { patient_medications: ["patient_medication_id", "id", "one"] },
};

function parseEmbedded(sel: string) {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of sel) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts
    .filter((p) => p.includes("("))
    .map((p) => ({ name: p.slice(0, p.indexOf("(")), sub: p.slice(p.indexOf("(") + 1, -1) }));
}

export class MockClient {
  private ge: Db;
  private listeners = new Set<(event: string, session: any) => void>();
  private demoUser: string | null;
  private linkCode = "";
  readonly isMock = true;

  constructor() {
    const lang = localStorage.getItem("rafiq.lang") || "ar";
    this.ge = buildDb(lang);
    this.demoUser = localStorage.getItem("rafiq.demo.user");
  }

  private session() {
    return this.demoUser
      ? {
          user: {
            id: this.demoUser,
            email: this.demoUser === "u-caregiver" ? "caregiver@demo.invalid" : "patient@demo.invalid",
          },
        }
      : null;
  }

  private setUser(id: string | null) {
    this.demoUser = id;
    if (id) localStorage.setItem("rafiq.demo.user", id);
    else localStorage.removeItem("rafiq.demo.user");
    this.listeners.forEach((cb) => cb(id ? "SIGNED_IN" : "SIGNED_OUT", this.session()));
  }

  private expand(table: string, row: Row, sel: string): Row {
    const out: Row = { ...row };
    for (const emb of parseEmbedded(sel)) {
      const rel = RELATIONS[table]?.[emb.name];
      if (!rel) continue;
      const rows = (this.ge[emb.name] ?? [])
        .filter((r) => r[rel[1]] === row[rel[0]])
        .map((r) => this.expand(emb.name, r, emb.sub));
      out[emb.name] = rel[2] === "one" ? (rows[0] ?? null) : rows;
    }
    return out;
  }

  from(table: string) {
    const client = this;
    return new (class Query {
      private filters: ((r: Row) => boolean)[] = [];
      private ord: [string, boolean] | null = null;
      private lim = Infinity;
      private sel = "*";
      private mode: "select" | "insert" | "update" | "delete" = "select";
      private vals: any = null;
      private one = false;

      select(s = "*") { this.sel = s; return this; }
      eq(k: string, v: any) { this.filters.push((r) => r[k] === v); return this; }
      in(k: string, vs: any[]) { this.filters.push((r) => vs.includes(r[k])); return this; }
      gte(k: string, v: any) { this.filters.push((r) => r[k] >= v); return this; }
      lt(k: string, v: any) { this.filters.push((r) => r[k] < v); return this; }
      order(k: string, o?: { ascending?: boolean }) { this.ord = [k, o?.ascending !== false]; return this; }
      limit(n: number) { this.lim = n; return this; }
      update(v: any) { this.mode = "update"; this.vals = v; return this; }
      insert(v: any) { this.mode = "insert"; this.vals = v; return this; }
      delete() { this.mode = "delete"; return this; }
      maybeSingle() { this.one = true; return this; }
      single() { this.one = true; return this; }
      then(onOk?: any, onErr?: any) { return Promise.resolve(this.exec()).then(onOk, onErr); }

      private exec() {
        const ge = client["ge"] as Db;
        const rows = ge[table] ?? (ge[table] = []);
        if (this.mode === "insert") {
          const inserted = (Array.isArray(this.vals) ? this.vals : [this.vals]).map((r: Row) => ({
            id: uid("n"),
            created_at: iso(new Date()),
            status: "active",
            ...r,
          }));
          rows.push(...inserted);
          const out = inserted.map((r) => client.expand(table, r, this.sel));
          return { data: this.one ? out[0] : out, error: null };
        }
        const matched = rows.filter((r) => this.filters.every((f) => f(r)));
        if (this.mode === "update") {
          matched.forEach((r) => Object.assign(r, this.vals));
          return { data: matched, error: null };
        }
        if (this.mode === "delete") {
          ge[table] = rows.filter((r) => !matched.includes(r));
          return { data: null, error: null };
        }
        if (this.ord) {
          const [k, asc] = this.ord;
          matched.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (asc ? 1 : -1));
        }
        const out = matched.slice(0, this.lim).map((r) => client.expand(table, r, this.sel));
        return { data: this.one ? (out[0] ?? null) : out, error: null };
      }
    })();
  }

  async rpc(name: string, params: any = {}) {
    const ge = this.ge;
    const fns: Record<string, (p: any) => any> = {
      list_my_links: () => {
        const myPatient = ge.patient_profiles.find((p) => p.user_id === this.demoUser);
        const rels =
          this.demoUser === "u-caregiver"
            ? ge.care_relationships.filter((r) => r.caregiver_id === this.demoUser)
            : ge.care_relationships.filter((r) => r.patient_profile_id === myPatient?.id);
        return rels.map((r) => ({
          relationship_id: r.id,
          status: r.status,
          patient_profile_id: r.patient_profile_id,
          patient_name: ge.patient_profiles.find((p) => p.id === r.patient_profile_id)?.full_name ?? null,
          caregiver_id: r.caregiver_id,
          caregiver_name: ge.profiles.find((p) => p.id === r.caregiver_id)?.full_name ?? "",
          permissions: Object.fromEntries(
            ge.permissions.filter((p) => p.relationship_id === r.id).map((p) => [p.permission, p.granted]),
          ),
        }));
      },
      create_link_code: () => {
        this.linkCode = Array.from(
          { length: 16 },
          () => "23456789ABCDEFGHJKMNPQRSTUVWXYZ"[Math.floor(Math.random() * 31)],
        ).join("");
        return this.linkCode;
      },
      redeem_link_code: (p) =>
        p.p_code?.toUpperCase().replace(/[^A-Z0-9]/g, "") === this.linkCode && this.linkCode
          ? { ok: true, relationship_id: "demo" }
          : { ok: false, error: "invalid_or_expired_code" },
      revoke_link: (p) => {
        const rel = ge.care_relationships.find((r) => r.id === p.p_rel);
        if (rel) rel.status = "revoked";
        return null;
      },
      create_patient_for_caregiver: (p) => {
        const id = uid("p");
        ge.patient_profiles.push({
          id,
          user_id: null,
          created_by: this.demoUser,
          full_name: p.p_name,
          date_of_birth: p.p_dob,
        });
        ge.care_relationships.push({ id: uid("rel"), patient_profile_id: id, caregiver_id: this.demoUser, status: "active" });
        const relId = ge.care_relationships[ge.care_relationships.length - 1].id;
        ALL_PERMS.forEach((perm) =>
          ge.permissions.push({ relationship_id: relId, permission: perm, granted: true }),
        );
        return id;
      },
      log_dose: (p) => {
        const sched = ge.medication_schedules.find((s) => s.id === p.p_schedule)!;
        const med = ge.patient_medications.find((m) => m.id === sched.patient_medication_id)!;
        const existing = ge.dose_logs.find(
          (l) => l.schedule_id === p.p_schedule && l.scheduled_for === p.p_scheduled_for,
        );
        if (existing) existing.status = p.p_status;
        else
          ge.dose_logs.push({
            id: uid("l"),
            patient_medication_id: med.id,
            schedule_id: sched.id,
            patient_profile_id: med.patient_profile_id,
            scheduled_for: p.p_scheduled_for,
            status: p.p_status,
            logged_by: this.demoUser,
            logged_at: iso(new Date()),
          });
        return "ok";
      },
      search_drugs: (p) => {
        const q = nar(p.q ?? "");
        return ge.drugs.filter(
          (d) =>
            nar(d.generic_name).includes(q) ||
            nar(d.active_ingredient).includes(q) ||
            ge.drug_brand_names.some((b) => b.drug_id === d.id && (nar(b.brand_name).includes(q) || nar(b.brand_name_ar ?? "").includes(q))),
        );
      },
    };
    const fn = fns[name];
    return { data: fn ? fn(params) : null, error: fn ? null : { message: "unknown rpc" } };
  }

  auth = {
    getSession: async () => ({ data: { session: this.session() } }),
    onAuthStateChange: (cb: (event: string, session: any) => void) => {
      this.listeners.add(cb);
      return { data: { subscription: { unsubscribe: () => this.listeners.delete(cb) } } };
    },
    signInWithPassword: async (_creds: { email: string; password: string }, roleHint?: string) => {
      const role = roleHint ?? (/caregiver/.test(location.hash) ? "caregiver" : "patient");
      this.setUser(role === "caregiver" ? "u-caregiver" : "u-patient");
      return { data: { user: this.session()!.user }, error: null };
    },
    signUp: async (opts?: { options?: { data?: { role?: string } } }) => {
      this.setUser(opts?.options?.data?.role === "caregiver" ? "u-caregiver" : "u-patient");
      return { data: { session: this.session() }, error: null };
    },
    signOut: async () => {
      this.setUser(null);
      return { error: null };
    },
  };
}

// Real backend (Supabase). The drug library is a read-only static bundle and keeps using the in-memory
// tables above; everything that belongs to a person (accounts, patients, medicines, dose logs) is stored in Supabase.
import { createClient } from "@supabase/supabase-js";

const DRUG_TABLES = new Set([
  "drugs", "drug_sources", "drug_brand_names", "drug_formulations", "drug_facts", "drug_interactions", "interaction_sources",
]);

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_KEY as string;
export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
const library = new MockClient();

export const db = {
  from(table: string): any {
    return DRUG_TABLES.has(table) ? library.from(table) : supabase.from(table);
  },
  async rpc(name: string, params: any = {}): Promise<{ data: any; error: any }> {
    if (name === "search_drugs") return library.rpc(name, params);
    const res = await supabase.rpc(name, params);
    return { data: res.data, error: res.error };
  },
  auth: supabase.auth,
};
export const drugLibraryMeta = drugLibrary._note as string;
