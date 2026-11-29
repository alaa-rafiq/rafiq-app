import { db } from "../data/db";

// Data fetchers. These call the supabase-style client interface, so M2 keeps them unchanged.

export async function searchDrugs(q: string) {
  const res = q.trim()
    ? await db.rpc("search_drugs", { q: q.trim() })
    : await db.from("drugs").select("*").order("generic_name");
  if (res.error) throw res.error;
  const drugs = res.data ?? [];
  const brandRes = await db
    .from("drug_brand_names")
    .select("drug_id, brand_name, region")
    .in("drug_id", drugs.map((d: any) => d.id));
  if (brandRes.error) throw brandRes.error;
  const brands: Record<string, string[]> = {};
  const egFirst = (a: any, b: any) => (a.region === "EG" ? -1 : 0) - (b.region === "EG" ? -1 : 0);
  for (const b of (brandRes.data ?? []).sort(egFirst)) (brands[b.drug_id] ??= []).push(b.brand_name);
  return { drugs, brands };
}

export async function getDrug(id: string) {
  const [drug, brands, forms, facts] = await Promise.all([
    db.from("drugs").select("*").eq("id", id).maybeSingle(),
    db.from("drug_brand_names").select("*").eq("drug_id", id),
    db.from("drug_formulations").select("*").eq("drug_id", id),
    db.from("drug_facts").select("category, fact_text, sort_order, source_id").eq("drug_id", id).order("sort_order"),
  ]);
  if (drug.error || brands.error || forms.error || facts.error || !drug.data) throw new Error("load_failed");
  const sourceIds = Array.from(
    new Set([...(facts.data ?? []), ...(brands.data ?? []), ...(forms.data ?? [])].map((r: any) => r.source_id)),
  );
  const sources = await db.from("drug_sources").select("*").in("id", sourceIds);
  if (sources.error) throw sources.error;
  return { drug: drug.data, brands: brands.data, forms: forms.data, facts: facts.data, sources: sources.data };
}

export async function getPatientMeds(patientId: string, includeInactive = false) {
  let q = db
    .from("patient_medications")
    .select(
      "id, drug_id, formulation_id, prescribed_dose, instructions, prescriber, start_date, end_date, status, created_at, drugs(generic_name), drug_formulations(dosage_form, strength), medication_schedules(id, time_of_day, days_of_week)",
    )
    .eq("patient_profile_id", patientId)
    .order("created_at");
  if (!includeInactive) q = q.eq("status", "active");
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export async function getPatientData(patientId: string) {
  const since = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  const [meds, logs, patient] = await Promise.all([
    getPatientMeds(patientId),
    db
      .from("dose_logs")
      .select("id, schedule_id, scheduled_for, status, logged_by, patient_medications(drugs(generic_name))")
      .eq("patient_profile_id", patientId)
      .gte("scheduled_for", since)
      .order("scheduled_for", { ascending: false })
      .limit(300),
    db.from("patient_profiles").select("user_id").eq("id", patientId).maybeSingle(),
  ]);
  if (logs.error) throw logs.error;
  return { meds, logs: logs.data ?? [], patientUserId: patient.data?.user_id ?? null };
}

export async function logDose(scheduleId: string, scheduledFor: Date, status: string) {
  return db.rpc("log_dose", { p_schedule: scheduleId, p_scheduled_for: scheduledFor.toISOString(), p_status: status });
}
