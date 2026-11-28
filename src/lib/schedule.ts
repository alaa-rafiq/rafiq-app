// Dose scheduling and adherence logic, ported from the original bundle.

export interface Sched {
  id: string;
  time_of_day: string;
  days_of_week: number[];
}

export interface Med {
  id: string;
  status?: string;
  start_date?: string | null;
  end_date?: string | null;
  created_at?: string;
  medication_schedules?: Sched[];
  schedules?: Sched[];
  drugs?: { generic_name?: string } | null;
  prescribed_dose?: string | null;
}

export interface DoseEvent {
  key: string;
  scheduleId: string;
  medId: string;
  time: string;
  at: Date;
}

const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function atTime(day: Date, hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);
}

function activeOn(med: Med, day: Date) {
  if (med.status && med.status !== "active") return false;
  const k = dayKey(day);
  return (!med.start_date || med.start_date <= k) && (!med.end_date || med.end_date >= k);
}

export function dosesOn(meds: Med[], day: Date): DoseEvent[] {
  const out: DoseEvent[] = [];
  for (const med of meds) {
    if (!activeOn(med, day)) continue;
    if (med.created_at && dayKey(day) < dayKey(new Date(med.created_at))) continue;
    for (const sched of med.schedules ?? med.medication_schedules ?? []) {
      if (!sched.days_of_week.includes(day.getDay())) continue;
      const at = atTime(day, sched.time_of_day.slice(0, 5));
      out.push({
        key: `${sched.id}@${at.getTime()}`,
        scheduleId: sched.id,
        medId: med.id,
        time: sched.time_of_day.slice(0, 5),
        at,
      });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime() || a.medId.localeCompare(b.medId));
}

export function doseState(ev: DoseEvent, logs: any[], now: Date): string {
  const log = logs.find((l) => l.schedule_id === ev.scheduleId && Date.parse(l.scheduled_for) === ev.at.getTime());
  return log ? log.status : ev.at.getTime() < now.getTime() ? "overdue" : "upcoming";
}

export function nextDose(doses: DoseEvent[], logs: any[], now: Date) {
  return doses.find((d) => doseState(d, logs, now) === "upcoming");
}

export function adherence(meds: Med[], logs: any[], now: Date, days = 7) {
  const out = [];
  let expected = 0,
    taken = 0,
    missed = 0,
    notLogged = 0;
  for (let d = days - 1; d >= 0; d--) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d);
    const due = dosesOn(meds, day).filter((ev) => ev.at.getTime() <= now.getTime());
    let t = 0,
      m = 0;
    for (const ev of due) {
      const s = doseState(ev, logs, now);
      if (s === "taken") t++;
      else if (s === "missed") m++;
      else if (s === "overdue") notLogged++;
    }
    expected += due.length;
    taken += t;
    missed += m;
    out.push({ date: dayKey(day), expected: due.length, taken: t, missed: m });
  }
  return { days: out, expected, taken, missed, notLogged, pct: expected > 0 ? Math.round((taken / expected) * 100) : null };
}

export function todaySummary(meds: Med[], logs: any[], now: Date) {
  const doses = dosesOn(meds, now);
  const states = doses.map((d) => doseState(d, logs, now));
  return {
    doses,
    states,
    total: doses.length,
    taken: states.filter((s) => s === "taken").length,
    overdue: states.filter((s) => s === "overdue").length,
  };
}

const withSchedules = (m: Med) => ({ ...m, schedules: m.medication_schedules ?? [] });

export function buildView(data: { meds?: Med[]; logs?: any[]; patientUserId?: string | null } | null, now: Date) {
  const raw = data?.meds ?? [];
  const meds = raw.map(withSchedules);
  const logs = data?.logs ?? [];
  const today = todaySummary(meds, logs, now);
  const next = nextDose(today.doses, logs, now);
  return {
    meds,
    logs,
    today,
    next,
    overdue: today.doses.filter((d, i) => today.states[i] === "overdue"),
    upcoming: today.doses.filter((d, i) => today.states[i] === "upcoming"),
    week: adherence(meds, logs, now, 7),
    patientUserId: data?.patientUserId ?? null,
    nameOf: (id: string) => raw.find((m) => m.id === id)?.drugs?.generic_name ?? "",
    doseOf: (id: string) => raw.find((m) => m.id === id)?.prescribed_dose ?? "",
    hasMeds: meds.some((m) => (m.schedules ?? []).length > 0),
  };
}
