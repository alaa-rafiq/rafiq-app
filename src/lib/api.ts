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

type LibraryData = { drugs: any[]; brands: Record<string, string[]>; brandsAr: Record<string, string[]> };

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
    for (const b of (brandRes.data ?? []).sort(egFirst)) {
      (brands[b.drug_id] ??= []).push(b.brand_name);
      if (b.brand_name_ar) (brandsAr[b.drug_id] ??= []).push(b.brand_name_ar);
    }
    return { drugs, brands, brandsAr };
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
  return { drugs, brands: lib.brands, brandsAr: lib.brandsAr };
}

export async function getDrug(id: string) {
  const [drug, brands, forms, facts] = await Promise.all([
    db.from("drugs").select("*").eq("id", id).maybeSingle(),
    db.from("drug_brand_names").select("*").eq("drug_id", id),
    db.from("drug_formulations").select("*").eq("drug_id", id),
    db.from("drug_facts").select("category, fact_text, sort_order, source_id").eq("drug_id", id).order("sort_order"),
  ]);
  if (drug.error || brands.error || forms.error || facts.error || !drug.data) throw new Error("load_failed");
  const drugRow = { ...drug.data, name_ar: arabicName(id, (drug.data as any).name_ar) };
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
  const brandRes = rows.length ? await db.from("drug_brand_names").select("drug_id, brand_name, brand_name_ar, region").in("drug_id", Array.from(new Set(rows.map((m) => m.drug_id)))) : { data: [] as any[] };
  const brandOf: Record<string, string> = {};
  for (const b of ((brandRes as any).data ?? []).filter((b: any) => b.region === "EG")) brandOf[b.drug_id] ??= b.brand_name_ar || b.brand_name;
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
    drugs: { generic_name: names[m.drug_id] ?? plainName(m.drug_id), pack: packs[m.drug_id] ?? null, brand: brandOf[m.drug_id] ?? null },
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
