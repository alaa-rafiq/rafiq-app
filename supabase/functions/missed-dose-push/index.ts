// RAFIQ: sends a phone push to a caregiver when a dose for a person they created has not been logged 60 minutes after its time.
// Called every 5 minutes by pg_cron. Requires a private shared secret; never expose this endpoint publicly.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const MISSED_AFTER_MIN = 60;
const MAX_AGE_MIN = 12 * 60;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT")!, Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);

function parts(ms: number, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(ms))) if (p.type !== "literal") o[p.type] = Number(p.value);
  return o;
}
const offset = (ms: number, tz: string) => {
  const p = parts(ms, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
};
const localDate = (ms: number, tz: string) => {
  const p = parts(ms, tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
};
function zonedToUtc(day: string, hhmm: string, tz: string) {
  const [y, m, d] = day.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi, 0);
  const first = guess - offset(guess, tz);
  return guess - offset(first, tz);
}
const drugName = (id: string) =>
  id.startsWith("custom:") ? id.slice(7) : id.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" + ");

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const expected = Deno.env.get("MISSED_DOSE_CRON_SECRET") ?? "";
  const provided = req.headers.get("x-rafiq-cron-secret") ?? "";
  if (!expected || !safeEqual(provided, expected)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  const { data: subs, error: subErr } = await db.from("push_subscriptions").select("*");
  if (subErr) return Response.json({ error: subErr.message }, { status: 500 });
  if (!subs?.length) return Response.json({ subs: 0 });
  const userIds = [...new Set(subs.map((s: any) => s.user_id))];
  const { data: roles } = await db.from("profiles").select("id, role").in("id", userIds);
  const caregivers = new Set((roles ?? []).filter((r: any) => r.role === "caregiver").map((r: any) => r.id));
  const { data: patients } = await db
    .from("patient_profiles")
    .select("id, full_name, created_by, user_id, patient_medications(id, drug_id, status, start_date, end_date, created_at, medication_schedules(id, time_of_day, days_of_week))")
    .in("created_by", [...caregivers]);
  const own = (patients ?? []).filter((p: any) => !p.user_id);
  const pids = own.map((p: any) => p.id);
  const { data: logs } = pids.length
    ? await db.from("dose_logs").select("schedule_id, scheduled_for").in("patient_profile_id", pids).gte("scheduled_for", new Date(now - 48 * 3600e3).toISOString())
    : { data: [] as any[] };
  const logged = new Set((logs ?? []).map((l: any) => `${l.schedule_id}@${Date.parse(l.scheduled_for)}`));
  let sent = 0, errors = 0;

  for (const uid of caregivers) {
    const mySubs = subs.filter((s: any) => s.user_id === uid);
    if (!mySubs.length) continue;
    const tz = mySubs[0].tz || "Africa/Cairo";
    const lang = mySubs[0].lang || "ar";
    const days = [localDate(now, tz), localDate(now - 24 * 3600e3, tz)];
    for (const pat of own.filter((p: any) => p.created_by === uid)) {
      for (const med of pat.patient_medications ?? []) {
        if (med.status && med.status !== "active") continue;
        for (const sch of med.medication_schedules ?? []) {
          for (const day of days) {
            if ((med.start_date && med.start_date > day) || (med.end_date && med.end_date < day)) continue;
            if (med.created_at && day < localDate(Date.parse(med.created_at), tz)) continue;
            const [yy, mm, dd] = day.split("-").map(Number);
            if (!sch.days_of_week.includes(new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay())) continue;
            const hhmm = String(sch.time_of_day).slice(0, 5);
            const at = zonedToUtc(day, hhmm, tz);
            const mins = (now - at) / 60000;
            if (mins < MISSED_AFTER_MIN || mins > MAX_AGE_MIN) continue;
            if (logged.has(`${sch.id}@${at}`)) continue;
            const key = `${uid}:${sch.id}@${at}`;
            const { data: claimed } = await db.from("push_sent").upsert({ key }, { onConflict: "key", ignoreDuplicates: true }).select();
            if (!claimed?.length) continue;
            const ar = lang === "ar";
            const payload = JSON.stringify({
              title: ar ? "جرعة فاتت" : "Missed dose",
              body: ar ? `${pat.full_name || "المريض"}: ${drugName(med.drug_id)} · ${hhmm} لسه ما اتسجلتش` : `${pat.full_name || "Patient"}: ${drugName(med.drug_id)} · ${hhmm} is not logged yet`,
              tag: key,
              url: "/#/caregiver",
              lang,
            });
            let ok = 0;
            for (const s of mySubs) {
              try {
                await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: "high" });
                ok++;
              } catch (e: any) {
                errors++;
                if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
              }
            }
            if (ok) sent++;
            else await db.from("push_sent").delete().eq("key", key);
          }
        }
      }
    }
  }
  await db.from("push_sent").delete().lt("sent_at", new Date(now - 3 * 24 * 3600e3).toISOString());
  return Response.json({ subs: subs.length, sent, errors });
});
