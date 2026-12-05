import { db } from "../data/db";
import { matchesNormalized } from "./arabic";
import namesAr from "../data/drug-names-ar.json";

// Data fetchers. These call the supabase-style client interface, so M2 keeps them unchanged.

type ArabicName = { generic_ar?: string; ingredient_ar?: string };
const NAMES_AR: Record<string, ArabicName> = ((namesAr as unknown as { names?: Record<string, ArabicName> }).names) ?? {};

/** Arabic transliteration of the verified generic name, when we have one. */
export function arabicName(drugId: string, fallback?: string | null): string | undefined {
  const ar = NAMES_AR[drugId]?.generic_ar;
  return ar || fallback || undefined;
}

/** Arabic transliteration of the verified active ingredient, when we have one. */
export function arabicIngredient(drugId: string): string | undefined {
  return NAMES_AR[drugId]?.ingredient_ar;
}

export type BrandRow = { drug_id?: string; brand_name: string; brand_name_ar?: string | null; region?: string | null };

/** The trade name each record leads with. Every entry below is a real brand row already
 *  stored for that product (Egyptian listing where one exists), never a name we made up. */
const PRIMARY_BRAND: Record<string, string> = {
  donepezil: "Aricept",
  rivastigmine: "Exelon",
  galantamine: "Reminyl",
  memantine: "Ebixa",
  lecanemab: "Leqembi",
  donanemab: "Kisunla",
};

const nameTokens = (s: string): string[] => {
  const inner = (s.match(/\(([^)]*)\)/g) ?? []).map((x) => x.slice(1, -1));
  return [s.replace(/\(.*?\)/g, " "), ...inner]
    .map((x) => x.toLowerCase().replace(/[^a-z0-9]+/g, ""))
    .filter(Boolean);
};

/** The brand whose pack we show. The heading follows the photographed box, so the name a
 *  patient reads matches the box in their hand. Both are real Egyptian listings. */
const PHOTO_BRAND: Record<string, string> = {
  donepezil: "Donhimer",
  galantamine: "Famalzyl",
  rivastigmine: "Rivamash",
  memantine: "Mantine",
  diclofenac: "Actifast",
  donepezil_memantine: "Donazepine",
  rifampin: "Rifactine",
  phenytoin: "Epanutin",
  atenolol: "Atelol",
  bisoprolol: "Bisobeta",
  oxybutynin: "Detronin",
  metoclopramide: "Primperan",
  dexamethasone: "Dexazone",
  phenobarbital: "Sominal",
  ibuprofen: "Alphafen",
  acetazolamide: "Cidamex",
  haloperidol: "Halonace",
  aripiprazole: "Abilify",
  clonazepam: "Rivotril",
  diazepam: "Valpam",
  alprazolam: "Alprax",
  trazodone: "Trittico",
  escitalopram: "Cipralex",
  sertraline: "Lustral",
  carbamazepine: "Carbapex",
};

/** The brand row to lead with: the photographed brand when we show its pack, otherwise the
 *  pinned trade name, otherwise an Egyptian listing, otherwise any verified brand. */
export function primaryBrandRow(rows: BrandRow[] | undefined, drugId: string): BrandRow | undefined {
  if (!rows?.length) return undefined;
  const eg = rows.filter((r) => r.region === "EG");
  const byName = (name: string) =>
    [...eg, ...rows].find((r) => nameTokens(r.brand_name).includes(nameTokens(name)[0]));
  const photo = PHOTO_BRAND[drugId];
  if (photo) {
    const hit = byName(photo);
    if (hit) return hit;
  }
  const pinned = PRIMARY_BRAND[drugId];
  if (pinned) {
    const hit = byName(pinned);
    if (hit) return hit;
  }
  const intl = new Set(rows.filter((r) => r.region !== "EG").flatMap((r) => nameTokens(r.brand_name)));
  const anchored = eg.find((r) => nameTokens(r.brand_name).some((t) => intl.has(t)));
  return anchored ?? eg[0] ?? rows[0];
}

const paren = (s: string) => (s.match(/\(([^)]*)\)/) ?? [])[1];
const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);
const stripParen = (s: string) => s.replace(/\s*\([^)]*\)\s*/g, " ").trim();

/** How that brand is written in the current language. Records often store the Egyptian
 *  brand as "أريسبت (Aricept)"; each language shows its own half, never a mangled mix. */
export function brandLabel(row: BrandRow | undefined, lang: string): string | undefined {
  if (!row) return undefined;
  const name = row.brand_name;
  if (lang === "ar") {
    return row.brand_name_ar || (hasArabic(name) ? stripParen(name) : stripParen(name) || name) || name;
  }
  return hasArabic(name) ? (paren(name) ?? stripParen(name) ?? name) : name;
}

const latinTokens = (s: string) => nameTokens(s).filter((t) => /^[a-z0-9]+$/.test(t));

/** Letters and digits only, with the Arabic letters unified, so the same trade name
 *  written two ways (فامالزيل / Famalzyl / فامالزيل (Famalzyl)) compares equal. */
const brandKey = (s: string) =>
  String(s || "")
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "");

const keysOf = (row: BrandRow) =>
  Array.from(new Set([brandKey(row.brand_name), brandKey(row.brand_name_ar || ""), ...latinTokens(row.brand_name)].filter(Boolean)));

/** True when two rows are the same trade name, or one is a variant of it. */
export function sameBrand(a: BrandRow, b: BrandRow): boolean {
  const ta = keysOf(a);
  const tb = keysOf(b);
  return ta.some((x) => tb.some((y) => x === y || x.startsWith(y) || y.startsWith(x)));
}

type LibraryData = {
  drugs: any[];
  brands: Record<string, string[]>;
  brandsAr: Record<string, string[]>;
  brandRows: Record<string, BrandRow[]>;
};

// The whole library is small, so it is fetched once and filtered in the browser.
// That keeps Arabic matching under our control instead of depending on how the
// database compares text.
let libraryPromise: Promise<LibraryData> | null = null;

async function loadLibrary(): Promise<LibraryData> {
  if (libraryPromise) return libraryPromise;
  libraryPromise = (async () => {
    const res = await db.from("drugs").select("*").order("generic_name");
    if (res.error) throw res.error;
    const drugs = (res.data ?? []).map((d: any) => ({
      ...d,
      name_ar: arabicName(d.id, d.name_ar),
      ingredient_ar: arabicIngredient(d.id),
    }));
    const brandRes = await db
      .from("drug_brand_names")
      .select("drug_id, brand_name, brand_name_ar, region")
      .in("drug_id", drugs.map((d: any) => d.id));
    if (brandRes.error) throw brandRes.error;
    const brands: Record<string, string[]> = {};
    const egFirst = (a: any, b: any) => (a.region === "EG" ? -1 : 0) - (b.region === "EG" ? -1 : 0);
    const brandsAr: Record<string, string[]> = {};
    const brandRows: Record<string, BrandRow[]> = {};
    for (const b of (brandRes.data ?? []).sort(egFirst)) {
      (brands[b.drug_id] ??= []).push(b.brand_name);
      (brandRows[b.drug_id] ??= []).push(b);
      if (b.brand_name_ar) (brandsAr[b.drug_id] ??= []).push(b.brand_name_ar);
    }
    return { drugs, brands, brandsAr, brandRows };
  })();
  try {
    return await libraryPromise;
  } catch (e) {
    libraryPromise = null;
    throw e;
  }
}

export async function searchDrugs(q: string): Promise<LibraryData> {
  const lib = await loadLibrary();
  const query = q.trim();
  if (!query) return lib;
  const drugs = lib.drugs.filter((d: any) =>
    matchesNormalized(query, [
      d.name_ar,
      d.generic_name,
      d.ingredient_ar,
      d.active_ingredient,
      d.drug_class,
      ...(lib.brands[d.id] ?? []),
      ...(lib.brandsAr[d.id] ?? []),
    ]),
  );
  return { drugs, brands: lib.brands, brandsAr: lib.brandsAr, brandRows: lib.brandRows };
}

export async function getDrug(id: string) {
  const [drug, brands, forms, facts] = await Promise.all([
    db.from("drugs").select("*").eq("id", id).maybeSingle(),
    db.from("drug_brand_names").select("*").eq("drug_id", id),
    db.from("drug_formulations").select("*").eq("drug_id", id),
    db.from("drug_facts").select("category, fact_text, sort_order, source_id").eq("drug_id", id).order("sort_order"),
  ]);
  if (drug.error || brands.error || forms.error || facts.error || !drug.data) throw new Error("load_failed");
  const drugRow = { ...drug.data, name_ar: arabicName(id, (drug.data as any).name_ar), ingredient_ar: arabicIngredient(id) };
  const sourceIds = Array.from(
    new Set([...(facts.data ?? []), ...(brands.data ?? []), ...(forms.data ?? [])].map((r: any) => r.source_id)),
  );
  const sources = await db.from("drug_sources").select("*").in("id", sourceIds);
  if (sources.error) throw sources.error;
  return { drug: drugRow, brands: brands.data, forms: forms.data, facts: facts.data, sources: sources.data };
}

const plainName = (id: string) => (String(id).startsWith("custom:") ? String(id).slice(7) : id);

async function drugNames(ids: string[]) {
  const uniq = Array.from(new Set(ids.filter(Boolean)));
  if (!uniq.length) return {} as Record<string, string>;
  const r = await db.from("drugs").select("id, generic_name").in("id", uniq);
  return Object.fromEntries((r.data ?? []).map((d: any) => [d.id, d.generic_name])) as Record<string, string>;
}

export async function getPatientMeds(patientId: string, includeInactive = false) {
  let q = db
    .from("patient_medications")
    .select(
      "id, drug_id, formulation_id, prescribed_dose, instructions, prescriber, start_date, end_date, status, created_at, supply_count, supply_set_at, units_per_dose, photo_path, medication_schedules(id, time_of_day, days_of_week)",
    )
    .eq("patient_profile_id", patientId)
    .order("created_at");
  if (!includeInactive) q = q.eq("status", "active");
  const { data, error } = await q;
  if (error) throw error;
  const rows: any[] = data ?? [];
  const names = await drugNames(rows.map((m) => m.drug_id));
  const fIds = Array.from(new Set(rows.map((m) => m.formulation_id).filter(Boolean)));
  const forms = fIds.length ? (await db.from("drug_formulations").select("id, dosage_form, strength").in("id", fIds)).data ?? [] : [];
  const packRes = rows.length ? await db.from("drugs").select("id, pack").in("id", Array.from(new Set(rows.map((m) => m.drug_id)))) : { data: [] as any[] };
  const packs: Record<string, any> = Object.fromEntries(((packRes as any).data ?? []).map((d: any) => [d.id, d.pack]));
  const brandRes = rows.length ? await db.from("drug_brand_names").select("drug_id, brand_name, brand_name_ar, region, source_id").in("drug_id", Array.from(new Set(rows.map((m) => m.drug_id)))) : { data: [] as any[] };
  // The brand a card names must be the brand whose pack photo it shows: same pick as the drug library
  // (primaryBrandRow follows the photographed box), never just the first Egyptian row stored.
  const brandRows: Record<string, any[]> = {};
  for (const b of ((brandRes as any).data ?? []).filter((b: any) => b.source_id)) (brandRows[b.drug_id] ??= []).push(b);
  const brandOf: Record<string, any> = {};
  for (const id of Object.keys(brandRows)) brandOf[id] = primaryBrandRow(brandRows[id], id);
  const photoUrl: Record<string, string> = {};
  await Promise.all(rows.filter((m) => m.photo_path).map(async (m) => {
    try {
      const r = await db.storage.from("med-photos").createSignedUrl(m.photo_path, 3600);
      if (r.data?.signedUrl) photoUrl[m.id] = r.data.signedUrl;
    } catch {}
  }));
  return rows.map((m) => ({
    ...m,
    photo_url: photoUrl[m.id] ?? null,
    drugs: { generic_name: names[m.drug_id] ?? plainName(m.drug_id), pack: packs[m.drug_id] ?? null, brand: brandLabel(brandOf[m.drug_id], "ar") ?? null, brandRow: brandOf[m.drug_id] ?? null },
    drug_formulations: forms.find((f: any) => f.id === m.formulation_id) ?? null,
    medication_schedules: [...(m.medication_schedules ?? [])].sort((x: any, y: any) => String(x.time_of_day).localeCompare(String(y.time_of_day))),
  }));
}

export async function getPatientData(patientId: string) {
  const since = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  const [meds, logs, patient] = await Promise.all([
    getPatientMeds(patientId),
    db
      .from("dose_logs")
      .select("id, schedule_id, patient_medication_id, scheduled_for, status, logged_by")
      .eq("patient_profile_id", patientId)
      .gte("scheduled_for", since)
      .order("scheduled_for", { ascending: false })
      .limit(300),
    db.from("patient_profiles").select("user_id").eq("id", patientId).maybeSingle(),
  ]);
  if (logs.error) throw logs.error;
  return { meds, logs: await withDrugNames(logs.data ?? []), patientUserId: patient.data?.user_id ?? null };
}

async function withDrugNames(rows: any[]) {
  const medIds = Array.from(new Set(rows.map((l) => l.patient_medication_id)));
  const medRows = medIds.length ? (await db.from("patient_medications").select("id, drug_id").in("id", medIds)).data ?? [] : [];
  const names = await drugNames(medRows.map((m: any) => m.drug_id));
  const nameOfMed: Record<string, string> = Object.fromEntries(medRows.map((m: any) => [m.id, names[m.drug_id] ?? plainName(m.drug_id)]));
  return rows.map((l) => ({ ...l, patient_medications: { drugs: { generic_name: nameOfMed[l.patient_medication_id] ?? "" } } }));
}

export async function getDoseHistory(patientId: string) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const res = await db
    .from("dose_logs")
    .select("id, patient_medication_id, scheduled_for, status")
    .eq("patient_profile_id", patientId)
    .gte("scheduled_for", since)
    .order("scheduled_for", { ascending: false })
    .limit(200);
  if (res.error) throw res.error;
  return withDrugNames(res.data ?? []);
}

export async function logDose(scheduleId: string, scheduledFor: Date, status: string) {
  return db.rpc("log_dose", { p_schedule: scheduleId, p_scheduled_for: scheduledFor.toISOString(), p_status: status });
}
