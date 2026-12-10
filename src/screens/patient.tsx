import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { db } from "../data/db";
import { Notifier } from "../components/Notifier";
import { currentDaypart, useAsync, useFmt, useLogDose, useToday, Time } from "../lib/hooks";
import { nameSeg, doseSeg, timeSeg, sentences, playSegments, TIMES_WORD, type Playback } from "../lib/voice";
import { brandLabel, getDoseHistory, searchDrugs } from "../lib/api";
import { drugNameCandidates, matchesAllergy } from "../lib/safety";
import { Avatar, Badge, Btn, BtnLink, Card, Empty, Icon, LangSwitch, EasyToggle, Logo, PageHead, ProgressRing, Skel, StatusBadge } from "../components/ui";
import { DoneArt, MoonArt, PackArt, SunArt } from "../components/art";
import { dosesOn, doseState } from "../lib/schedule";

export function PatientShell() {
  const { t, lang } = useLang();
  const { patientProfileId } = useAuth();
  useEffect(() => {
    const apply = () => {
      document.documentElement.dataset.daypart = currentDaypart();
    };
    apply();
    const id = setInterval(apply, 60000);
    return () => {
      clearInterval(id);
      delete document.documentElement.dataset.daypart;
    };
  }, []);
  const tabs: [string, string, string, boolean][] = [
    ["/patient", "home", "common.home", true],
    ["/patient/today", "calendar", "nav.today", false],
    ["/patient/meds", "pill", "nav.meds", false],
    ["/patient/settings", "user", "nav.me", false],
  ];
  const { pathname } = useLocation();
  const inMeds = pathname.startsWith("/patient/library") || pathname.startsWith("/patient/interactions");
  const activeTab = inMeds ? 2 : Math.max(0, tabs.findIndex(([to, , , end]) => (end ? pathname === to : pathname.startsWith(to))));
  return (
    <div className="p-shell">
      {patientProfileId && <Notifier patientIds={[patientProfileId]} mode="patient" />}
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); const m = document.getElementById("main"); if (m) { m.setAttribute("tabindex", "-1"); m.focus(); } }}>
        {t("common.skip")}
      </a>
      <header className="topbar">
        <Logo to="/patient" />
        <EasyToggle />
        <LangSwitch />
      </header>
      <main id="main" className={"container narrow patient-wide" + (pathname.startsWith("/patient/talk") ? "" : " has-fab")}>
        {!["/patient", "/patient/today", "/patient/meds", "/patient/settings", "/patient/memories", "/patient/talk", "/patient/dementia"].includes(pathname.replace(/\/$/, "")) && (
          <Link to={pathname.startsWith("/patient/library/") ? "/patient/library" : "/patient"} className="back-link">
            <Icon name="arrow" size={22} /> {t("common.back")}
          </Link>
        )}
        <Outlet />
      </main>
      {!pathname.startsWith("/patient/talk") && (
        <Link to="/patient/talk" className="talk-fab" aria-label={lang === "ar" ? "اتكلم مع رَفِيق" : "Talk to RAFIQ"}>
          <Icon name="mic" size={30} />
          <span>{lang === "ar" ? "اتكلم مع رَفِيق" : "Talk to RAFIQ"}</span>
        </Link>
      )}
      <nav className="tabbar" aria-label={t("nav.main")}>
        <span className="tab-glider" style={{ "--tab": activeTab } as any} aria-hidden="true" />
        {tabs.map(([to, icon, label, end], ti) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => "tab" + (!isActive && ti === activeTab ? " active" : "")}>
            <Icon name={icon} size={26} />
            <span>{t(label)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function PatientHome() {
  const { t } = useLang();
  const fmt = useFmt();
  const { profile, patientProfileId } = useAuth();
  const view = useToday(patientProfileId ?? undefined);
  const logger = useLogDose(view.reload);
  const hour = view.now.getHours();
  const forcedDaypart = localStorage.getItem("rafiq.daypart");
  const greeting = forcedDaypart === "morning" ? t("home.greetMorning")
    : currentDaypart(view.now) === "evening" ? t("home.greetEvening")
    : t(hour < 12 ? "home.greetMorning" : "home.greetAfternoon");
  const firstOverdue = view.overdue[0];
  const focus = firstOverdue ?? view.next;
  const { taken, total } = view.today;
  const msg = total === 0 ? "" : taken === total ? "home.msgDone" : taken > 0 ? "home.msgGood" : "home.msgStart";

  return (
    <>
      <Card tone="hero" className="greet rise">
        {currentDaypart(view.now) === "evening" ? <MoonArt /> : <SunArt />}
        <div>
          <h1>
            {greeting}
            {t("common.comma")} <bdi>{profile?.full_name}</bdi>
          </h1>
          <span className="date">
            <Icon name="calendar" size={18} />
            {fmt.date(view.now)}
          </span>
        </div>
      </Card>
      {view.loading || (!view.data && !view.error) ? (
        <>
          <Skel h={300} />
          <Skel h={130} />
        </>
      ) : view.error ? (
        <p className="error" role="alert">
          {t("today.error")}
        </p>
      ) : view.hasMeds ? (
        <>
          {focus ? (
            <Card className={`next rise${firstOverdue ? " is-overdue" : ""}`} style={{ "--i": 1 } as any}>
              <span className="next-label">
                <Icon name={firstOverdue ? "alert" : "clock"} size={20} />
                {t(firstOverdue ? "home.overdueTitle" : "home.nextDose")}
              </span>
              <div className="next-time">
                <Time d={focus.at} />
              </div>
              <h2 className="next-name">
                <bdi>{view.nameOf(focus.medId)}</bdi>
              </h2>
              <p className="next-dose">{firstOverdue ? t("home.overdueText") : view.doseOf(focus.medId)}</p>
              <Btn size="lg" disabled={!!logger.busy} onClick={() => logger.record(focus, "taken")}>
                <Icon name="check" size={26} />
                {t("home.tookIt")}
              </Btn>
              {logger.fail && (
                <p className="error" role="alert">
                  {t("common.error")}
                </p>
              )}
            </Card>
          ) : (
            <Card tone="soft" className="done-card rise" style={{ "--i": 1 } as any}>
              <DoneArt />
              <h2>{t("home.allDoneTitle")}</h2>
              <p className="muted">{t("home.allDoneText")}</p>
            </Card>
          )}
          <Card className="progress-card rise" style={{ "--i": 2 } as any}>
            <ProgressRing value={taken} max={total} size={112}>
              <span>
                {taken}/{total}
              </span>
            </ProgressRing>
            <div>
              <h2>{t("home.progressTitle")}</h2>
              <p className="muted">{t("home.progressOf", { n: taken, m: total })}</p>
              {msg && (
                <p>
                  <strong>{t(msg)}</strong>
                </p>
              )}
            </div>
          </Card>
        </>
      ) : (
        <Card className="rise">
          <Empty icon="pill" title={t("home.noMedsTitle")} text={t("home.noMedsText")}>
            <BtnLink to="/patient/meds" size="lg">
              <Icon name="pill" size={22} />
              {t("home.openMeds")}
            </BtnLink>
          </Empty>
        </Card>
      )}
      <div className="tiles">
        <Link to="/patient/meds" className="card tile-btn rise" style={{ "--i": 3 } as any}>
          <span className="iconwrap yellow lg">
            <Icon name="pill" size={36} />
          </span>
          <span className="label">{t("home.myMeds")}</span>
        </Link>
        <Link to="/patient/memories" className="card tile-btn rise" style={{ "--i": 4 } as any}>
          <span className="iconwrap yellow lg">
            <Icon name="heart" size={36} />
          </span>
          <span className="label">{t("memories.title")}</span>
        </Link>
      </div>
      <Link to="/patient/library" className="link-row">
        <Icon name="book" size={22} />
        {t("home.drugInfo")}
        <Icon name="chevron" size={20} />
      </Link>
    </>
  );
}

export function TodayView({ patientId, canLog }: { patientId: string; canLog: boolean }) {
  const { t } = useLang();
  const fmt = useFmt();
  const view = useToday(patientId);
  const logger = useLogDose(view.reload);

  if (view.error)
    return (
      <p className="error" role="alert">
        {t("today.error")}
      </p>
    );
  if (view.loading || !view.data)
    return (
      <>
        <Skel h={90} />
        <Skel h={150} />
        <Skel h={150} />
      </>
    );
  const { doses, states } = view.today;
  return (
    <>
      <PageHead title={t("today.title")} sub={fmt.date(view.now)} icon="calendar" />
      {view.next && (
        <p className="notice rise" role="status">
          <Icon name="clock" size={20} />
          <span>
            <strong>{t("today.next")}</strong> <Time d={view.next.at} /> · <bdi>{view.nameOf(view.next.medId)}</bdi>
          </span>
        </p>
      )}
      {!canLog && (
        <p className="notice" role="note">
          <Icon name="info" size={20} />
          {t("today.viewOnly")}
        </p>
      )}
      {logger.fail && (
        <p className="error" role="alert">
          {t("common.error")}
        </p>
      )}
      {doses.length === 0 && (
        <Card>
          <Empty icon="calendar" title={t("today.empty")} />
        </Card>
      )}
      <div className="stack">
        {doses.map((dose, i) => {
          const state = states[i];
          return (
            <Card key={dose.key} className={`dose dose-${state} rise${logger.done === dose.key ? " just-taken" : ""}`} style={{ "--i": i } as any}>
              <div className="dose-time">
                <Time d={dose.at} />
              </div>
              <div>
                <h2>
                  <bdi>{view.nameOf(dose.medId)}</bdi>
                </h2>
                <p>{view.doseOf(dose.medId)}</p>
                <StatusBadge state={state} />
              </div>
              {canLog && (
                <div className="actions">
                  {state !== "taken" && (
                    <Btn size="sm" disabled={!!logger.busy} onClick={() => logger.record(dose, "taken")}>
                      <Icon name="check" size={20} />
                      {t("today.markTaken")}
                    </Btn>
                  )}
                  {state !== "missed" && state !== "taken" && (
                    <Btn size="sm" variant="ghost" disabled={!!logger.busy} onClick={() => logger.record(dose, "missed")}>
                      {t("today.markMissed")}
                    </Btn>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <p className="muted">
        <Icon name="info" size={16} /> {t("today.noPush")}
      </p>
    </>
  );
}

export function DoseHistory({ patientId }: { patientId: string }) {
  const { t } = useLang();
  const fmt = useFmt();
  const [shown, setShown] = useState(10);
  const { data: logs, error } = useAsync(
    async () => {
      return getDoseHistory(patientId);
    },
    [patientId],
    60000,
  );
  return (
    <Card>
      <h2>
        <Icon name="activity" size={22} />
        {t("today.history")} <span className="muted">({t("today.last30")})</span>
      </h2>
      {error && (
        <p className="error" role="alert">
          {t("today.error")}
        </p>
      )}
      {logs?.length === 0 && <p className="muted">{t("today.none")}</p>}
      <ul className="list hist">
        {logs?.slice(0, shown).map((log: any) => {
          const at = new Date(log.scheduled_for);
          return (
            <li key={log.id}>
              <div>
                <strong>{fmt.short(at)}</strong> · <Time d={at} />
              </div>
              <StatusBadge state={log.status} />
              <div className="muted">
                <bdi>{log.patient_medications?.drugs?.generic_name}</bdi>
              </div>
            </li>
          );
        })}
      </ul>
      {logs && logs.length > shown && (
        <Btn variant="ghost" size="sm" onClick={() => setShown(shown + 15)}>
          {t("common.showMore")}
        </Btn>
      )}
    </Card>
  );
}

export function PatientToday() {
  const { t } = useLang();
  const { patientProfileId } = useAuth();
  if (!patientProfileId)
    return (
      <p className="error" role="alert">
        {t("common.error")}
      </p>
    );
  return (
    <>
      <TodayView patientId={patientProfileId} canLog />
      <div className="gap">
        <DoseHistory patientId={patientProfileId} />
      </div>
    </>
  );
}

export function PatientMeds() {
  const { t } = useLang();
  const { patientProfileId } = useAuth();
  if (!patientProfileId)
    return (
      <p className="error" role="alert">
        {t("common.error")}
      </p>
    );
  return (
    <>
      <MedsManager patientId={patientProfileId} canManage />
      <div className="actions gap">
        <Link className="btn btn-ghost" to="/patient/interactions">
          <Icon name="activity" size={20} />
          {t("nav.interactions")}
        </Link>
        <Link className="btn btn-ghost" to="/patient/library">
          <Icon name="book" size={20} />
          {t("nav.library")}
        </Link>
      </div>
    </>
  );
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const nar = (x: string) => x.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
const CUSTOM = "custom:";
const medLabel = (m: any) => (m.drugs?.generic_name as string) ?? (String(m.drug_id).startsWith(CUSTOM) ? String(m.drug_id).slice(CUSTOM.length) : m.drug_id);
const isCustom = (id: string) => String(id).startsWith(CUSTOM);

function MedForm({ patientId, med, onDone }: { patientId: string; med?: any; onDone: () => void }) {
  const { t } = useLang();
  const library = useAsync(() => searchDrugs(""), []);
  const [drugId, setDrugId] = useState(med?.drug_id ?? "");
  const [typed, setTyped] = useState<string>(med ? medLabel(med) : "");
  const [formulationId, setFormulationId] = useState(med?.formulation_id ?? "");
  const [forms, setForms] = useState<any[]>([]);
  const [dose, setDose] = useState(med?.prescribed_dose ?? "");
  const [instructions, setInstructions] = useState(med?.instructions ?? "");
  const [prescriber, setPrescriber] = useState(med?.prescriber ?? "");
  const [startDate, setStartDate] = useState(med?.start_date ?? "");
  const [endDate, setEndDate] = useState(med?.end_date ?? "");
  const [times, setTimes] = useState<string[]>(med ? (med.medication_schedules ?? []).map((s: any) => s.time_of_day.slice(0, 5)) : ["08:00"]);
  const [days, setDays] = useState<number[]>(med?.medication_schedules?.[0]?.days_of_week ?? ALL_DAYS);
  const [supply, setSupply] = useState<string>(med?.supply_count != null ? String(med.supply_count) : "");
  const [unitsPerDose, setUnitsPerDose] = useState<string>(String(med?.units_per_dose ?? 1));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPrev, setPhotoPrev] = useState<string | null>(med?.photo_url ?? null);
  const onPhoto = async (f?: File | null) => {
    if (!f) return;
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.7));
      if (!blob) throw new Error("x");
      setPhotoBlob(blob);
      setPhotoPrev(URL.createObjectURL(blob));
    } catch {
      setErr("meds.photoFail");
    }
  };
  const allergies = useAsync(async () => {
    const res = await db.from("patient_allergies").select("substance").eq("patient_profile_id", patientId);
    return (res.data ?? []) as any[];
  }, [patientId]);
  const allergyHit = (allergies.data ?? []).filter((al: any) =>
    matchesAllergy(al.substance, drugId ? drugNameCandidates(library.data, drugId) : typed.trim() ? [typed.trim()] : []),
  );

  useState(() => {
    if (drugId)
      db.from("drug_formulations").select("id, dosage_form, strength").eq("drug_id", drugId).then(({ data }: any) => setForms(data ?? []));
  });

  const matchLib = (txt: string) => {
    const q = txt.trim().toLowerCase();
    if (!q || !library.data) return null;
    const d = library.data.drugs.find(
      (x: any) =>
        x.generic_name.toLowerCase() === q ||
        (library.data.brands[x.id] ?? []).some((b: string) => b.toLowerCase() === q) ||
        (library.data.brandsAr?.[x.id] ?? []).some((b: string) => nar(b) === nar(txt.trim())),
    );
    return d ?? null;
  };
  const onType = (txt: string) => {
    setTyped(txt);
    const d = matchLib(txt);
    if (d) {
      if (d.id !== drugId) pickDrug(d.id);
    } else {
      setDrugId("");
      setFormulationId("");
      setForms([]);
    }
  };
  const pickDrug = (id: string) => {
    setDrugId(id);
    setFormulationId("");
    if (id) db.from("drug_formulations").select("id, dosage_form, strength").eq("drug_id", id).then(({ data }: any) => setForms(data ?? []));
    else setForms([]);
  };

  const submit = async (e: any) => {
    e.preventDefault();
    setErr("");
    const uniqueTimes = Array.from(new Set(times.filter(Boolean)));
    if ((!drugId && !typed.trim()) || !dose.trim()) return setErr("meds.needName");
    if (uniqueTimes.length === 0) return setErr("meds.needTime");
    setBusy(true);
    try {
      const payload = {
        formulation_id: formulationId || null,
        prescribed_dose: dose.trim(),
        instructions: instructions || null,
        prescriber: prescriber || null,
        start_date: startDate || null,
        end_date: endDate || null,
        units_per_dose: Math.max(1, Math.floor(Number(unitsPerDose) || 1)),
        ...(String(med?.supply_count ?? "") !== supply.trim()
          ? { supply_count: supply.trim() === "" ? null : Math.max(0, Math.floor(Number(supply) || 0)), supply_set_at: new Date().toISOString() }
          : {}),
      };
      let medId = med?.id;
      let photoPath: string | undefined;
      if (photoBlob) {
        photoPath = `${patientId}/${crypto.randomUUID()}.jpg`;
        const up = await db.storage.from("med-photos").upload(photoPath, photoBlob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        if (med?.photo_path) await db.storage.from("med-photos").remove([med.photo_path]);
      }
      (payload as any).photo_path = photoPath ?? med?.photo_path ?? null;
      if (med) {
        const res = await db.from("patient_medications").update(payload).eq("id", med.id);
        if (res.error) throw res.error;
      } else {
        const res = await db.from("patient_medications").insert({ ...payload, drug_id: drugId || CUSTOM + typed.trim().slice(0, 80), patient_profile_id: patientId }).select("id").single();
        if (res.error) throw res.error;
        medId = res.data.id;
      }
      const existing = med?.medication_schedules ?? [];
      for (const sched of existing) {
        if (!uniqueTimes.includes(sched.time_of_day.slice(0, 5))) {
          const res = await db.from("medication_schedules").delete().eq("id", sched.id);
          if (res.error) throw res.error;
        }
      }
      for (const time of uniqueTimes) {
        const found = existing.find((s: any) => s.time_of_day.slice(0, 5) === time);
        const res = found
          ? await db.from("medication_schedules").update({ days_of_week: days }).eq("id", found.id)
          : await db.from("medication_schedules").insert({ patient_medication_id: medId, time_of_day: time, days_of_week: days });
        if (res.error) throw res.error;
      }
      onDone();
    } catch {
      setErr("common.error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2>
        <Icon name={med ? "gear" : "plus"} size={24} />
        {t(med ? "meds.edit" : "meds.add")}
      </h2>
      <p className="notice">
        <Icon name="info" size={20} />
        {t("meds.note")}
      </p>
      <form onSubmit={submit} noValidate>
        <div className="field photo-field">
          <label htmlFor="photo" className="photo-btn">
            {photoPrev ? <img src={photoPrev} alt="" className="photo-prev" /> : <Icon name="plus" size={28} />}
            <span>{t(photoPrev ? "meds.photoRetake" : "meds.photoTake")}</span>
          </label>
          <input id="photo" type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
          <p className="hint" style={{ margin: "6px 0 0" }}>{t("meds.photoHint")}</p>
        </div>
        <div className="field">
          <label htmlFor="drug">
            {t("meds.nameLabel")} <span className="hint">({t("meds.nameHint")})</span>
          </label>
          <input id="drug" list="drug-list" value={typed} onChange={(e) => onType(e.target.value)} disabled={!!med} autoComplete="off" />
          <datalist id="drug-list">
            {library.data?.drugs.flatMap((d: any) => [d.generic_name, ...(library.data.brands[d.id] ?? []), ...(library.data.brandsAr?.[d.id] ?? [])]).map((n: string, i: number) => (
              <option key={i} value={n} />
            ))}
          </datalist>
          {typed.trim() && !med && (
            <p className="hint" style={{ margin: "6px 0 0" }}>
              {drugId ? t("meds.matched", { name: library.data?.drugs.find((x: any) => x.id === drugId)?.generic_name ?? "" }) : t("meds.custom")}
            </p>
          )}
          {allergyHit.length > 0 && (
            <p className="notice" role="alert" style={{ marginTop: 8 }}>
              <Icon name="alert" size={20} />
              {t("meds.allergyWarn", { s: allergyHit.map((x: any) => x.substance).join(", ") })}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="dose">
            {t("meds.prescribedDose")} <span className="hint">({t("meds.doseHint")})</span>
          </label>
          <input id="dose" value={dose} onChange={(e) => setDose(e.target.value)} />
        </div>
        <fieldset className="field">
          <legend>{t("meds.times")}</legend>
          {times.map((time, i) => (
            <div className="row" key={i}>
              <input type="time" aria-label={t("meds.times")} value={time} onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))} dir="ltr" />
              <Btn type="button" variant="ghost" size="sm" aria-label={t("meds.remove")} onClick={() => setTimes(times.filter((_, j) => j !== i))}>
                <Icon name="x" size={20} />
              </Btn>
            </div>
          ))}
          <Btn type="button" variant="ghost" size="sm" onClick={() => setTimes([...times, "08:00"])}>
            <Icon name="plus" size={20} /> {t("meds.addTime")}
          </Btn>
        </fieldset>
        <details className="more">
          <summary>{t("meds.more")}</summary>
        <div className="field">
          <label htmlFor="form">
            {t("meds.form")} <span className="hint">({t("common.optional")})</span>
          </label>
          <select id="form" value={formulationId} onChange={(e) => setFormulationId(e.target.value)} dir="ltr">
            <option value="">{t("meds.choose")}</option>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.dosage_form}
                {f.strength ? ` — ${f.strength}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="instr">
            {t("meds.instructions")} <span className="hint">({t("common.optional")})</span>
          </label>
          <input id="instr" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="presc">
            {t("meds.prescriber")} <span className="hint">({t("common.optional")})</span>
          </label>
          <input id="presc" value={prescriber} onChange={(e) => setPrescriber(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="sd">
            {t("meds.startDate")} <span className="hint">({t("common.optional")})</span>
          </label>
          <input id="sd" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} dir="ltr" />
        </div>
        <div className="field">
          <label htmlFor="ed">
            {t("meds.endDate")} <span className="hint">({t("common.optional")})</span>
          </label>
          <input id="ed" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} dir="ltr" />
        </div>
        <div className="field">
          <label htmlFor="supply">
            {t("meds.supplyCount")} <span className="hint">({t("meds.supplyHint")})</span>
          </label>
          <input id="supply" type="number" inputMode="numeric" min="0" value={supply} onChange={(e) => setSupply(e.target.value)} dir="ltr" />
        </div>
        <div className="field">
          <label htmlFor="upd">{t("meds.unitsPerDose")}</label>
          <input id="upd" type="number" inputMode="numeric" min="1" value={unitsPerDose} onChange={(e) => setUnitsPerDose(e.target.value)} dir="ltr" />
        </div>
        <fieldset className="field">
          <legend>{t("meds.days")}</legend>
          <div className="seg">
            {ALL_DAYS.map((d) => (
              <button key={d} type="button" className={`seg-btn ${days.includes(d) ? "on" : ""}`} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort())}>
                {t(`meds.d${d}`)}
              </button>
            ))}
          </div>
        </fieldset>
        </details>
        {err && (
          <p className="error" role="alert">
            {t(err)}
          </p>
        )}
        <div className="actions">
          <Btn type="submit" size="lg" disabled={busy || days.length === 0}>
            <Icon name="check" size={22} />
            {busy ? t("common.saving") : t("common.save")}
          </Btn>
          <Btn type="button" variant="ghost" onClick={onDone}>
            {t("meds.cancel")}
          </Btn>
        </div>
      </form>
    </Card>
  );
}

function SpacingCard({ meds }: { meds: any[] }) {
  const { t } = useLang();
  const WINDOW = 60;
  const items: { min: number; name: string }[] = [];
  meds.forEach((m) =>
    (m.medication_schedules ?? []).forEach((s: any) => {
      const [h, mi] = String(s.time_of_day).split(":").map(Number);
      items.push({ min: h * 60 + mi, name: m.drugs?.generic_name ?? m.drug_id });
    }),
  );
  items.sort((a, b) => a.min - b.min);
  const groups: { min: number; names: string[] }[] = [];
  let cur: typeof items = [];
  const flush = () => {
    const names = Array.from(new Set(cur.map((c) => c.name)));
    if (names.length > 1) groups.push({ min: cur[0].min, names });
    cur = [];
  };
  items.forEach((it) => {
    if (cur.length && it.min - cur[cur.length - 1].min > WINDOW) flush();
    cur.push(it);
  });
  if (cur.length) flush();
  return (
    <Card>
      <h2>
        <Icon name="clock" size={22} />
        {t("meds.spacingTitle")}
      </h2>
      <p className="notice" role="note">
        <Icon name="info" size={20} />
        {t("meds.spacingDraft")}
      </p>
      {groups.length === 0 ? (
        <p className="muted">{t("meds.spacingOk")}</p>
      ) : (
        <ul className="activity">
          {groups.map((g) => (
            <li key={g.min}>
              <span className="txt">
                {t("meds.spacingClose", { n: g.names.length, m: WINDOW, time: "" }).replace(/\s*$/, " ")}
                <Time d={new Date(2000, 0, 1, Math.floor(g.min / 60), g.min % 60)} />
                <small>
                  <bdi>{g.names.join(" · ")}</bdi>
                </small>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="muted" style={{ margin: 0, fontSize: ".9rem" }}>
        {t("meds.spacingUnassessed")}
      </p>
    </Card>
  );
}

function SpeakBtn({ med, name }: { med: any; name: string }) {
  const { t } = useLang();
  const [phase, setPhase] = useState<"idle" | "loading" | "playing">("idle");
  const pb = useRef<Playback | null>(null);
  const stop = () => {
    pb.current?.stop();
    pb.current = null;
    window.speechSynthesis?.cancel();
    setPhase("idle");
  };
  useEffect(() => () => { pb.current?.stop(); window.speechSynthesis?.cancel(); }, []);
  const local = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) { setPhase("idle"); return; }
    const ss = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ar-EG";
    const v = ss.getVoices().find((x) => x.lang.toLowerCase().startsWith("ar"));
    if (v) u.voice = v;
    u.rate = 0.85;
    u.onend = () => setPhase("idle");
    u.onerror = () => setPhase("idle");
    ss.cancel();
    setPhase("playing");
    ss.speak(u);
  };
  const go = () => {
    if (phase !== "idle") { stop(); return; }
    const times = (med.medication_schedules ?? []).map((x: any) => String(x.time_of_day).slice(0, 5)).sort();
    const segs = [
      nameSeg(name),
      med.prescribed_dose ? doseSeg(med.prescribed_dose) : "",
      ...(times.length ? [TIMES_WORD, ...times.map(timeSeg)] : []),
      ...sentences(med.instructions ?? ""),
    ].filter(Boolean);
    setPhase("loading");
    const p = playSegments(segs, "ar", () => setPhase("playing"));
    pb.current = p;
    p.done.then((ok) => {
      if (pb.current !== p) return;
      pb.current = null;
      if (!ok && !p.played()) local(segs.join(". "));
      else setPhase("idle");
    });
  };
  return (
    <Btn size="sm" variant="secondary" onClick={go} aria-busy={phase === "loading"}>
      <Icon name={phase === "playing" ? "check" : "clock"} size={18} />
      {t(phase === "loading" ? "meds.listenLoading" : phase === "playing" ? "meds.listenStop" : "meds.listen")}
    </Btn>
  );
}

export function MedsManager({ patientId, canManage }: { patientId: string; canManage: boolean }) {
  const { t, lang } = useLang();
  const { role } = useAuth();
  const { data: meds, error, loading, reload } = useAsync(async () => {
    const { getPatientMeds } = await import("../lib/api");
    return getPatientMeds(patientId);
  }, [patientId]);
  const [editing, setEditing] = useState<any>(null);
  const taken = useAsync(async () => {
    const res = await db.from("dose_logs").select("patient_medication_id, scheduled_for").eq("patient_profile_id", patientId).eq("status", "taken");
    return (res.data ?? []) as any[];
  }, [patientId, editing]);
  const todayLogs = useAsync(async () => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const res = await db.from("dose_logs").select("schedule_id, scheduled_for, status").eq("patient_profile_id", patientId).gte("scheduled_for", new Date(start.getTime() - 3600_000).toISOString());
    return (res.data ?? []) as any[];
  }, [patientId, editing]);
  const markOf = (med: any) => {
    if (!todayLogs.data) return null;
    const now = new Date();
    const evs = dosesOn([med], now);
    if (evs.length === 0) return null;
    const states = evs.map((e) => doseState(e, todayLogs.data!, now));
    const bySched: Record<string, boolean> = Object.fromEntries(evs.map((e, k) => [e.scheduleId, states[k] === "taken"]));
    return { all: states.every((x) => x === "taken"), bySched };
  };
  const supplyOf = (med: any) => {
    if (med.supply_count == null || !med.supply_set_at) return null;
    const used = (taken.data ?? []).filter((l) => l.patient_medication_id === med.id && l.scheduled_for >= med.supply_set_at).length;
    const perDay = (med.medication_schedules ?? []).reduce((a: number, s: any) => a + ((s.days_of_week ?? []).length / 7) * (med.units_per_dose ?? 1), 0);
    const left = med.supply_count - used * (med.units_per_dose ?? 1);
    if (left <= 0) return { out: true, days: 0 };
    if (perDay <= 0) return null;
    return { out: false, days: Math.floor(left / perDay) };
  };

  const stop = async (med: any) => {
    if (!window.confirm(t("meds.removeConfirm"))) return;
    const res = await db.from("patient_medications").update({ status: "stopped" }).eq("id", med.id);
    if (!res.error) reload();
  };

  return (
    <>
      <PageHead title={t("meds.title")} sub={meds ? t("meds.activeCount", { n: meds.length }) : undefined} icon="pill" />
      {!canManage && (
        <p className="notice" role="note">
          <Icon name="info" size={20} />
          {t("meds.viewOnly")}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {t("common.error")}
        </p>
      )}
      {loading && !meds && (
        <>
          <Skel h={150} />
          <Skel h={150} />
        </>
      )}
      {editing ? (
        <MedForm
          patientId={patientId}
          med={editing === "new" ? undefined : editing}
          onDone={() => {
            setEditing(null);
            reload();
          }}
        />
      ) : (
        <>
          {canManage && (
            <div className="actions" style={{ marginBottom: 16 }}>
              <Btn size="lg" onClick={() => setEditing("new")}>
                <Icon name="plus" size={24} />
                {t("meds.add")}
              </Btn>
            </div>
          )}
          {meds?.length === 0 && (
            <Card>
              <Empty icon="pill" title={t("meds.empty")} />
            </Card>
          )}
          {role === "caregiver" && meds && meds.length > 1 && <SpacingCard meds={meds} />}
          <div className="stack">
            {meds?.map((med: any, i: number) => (
              <Card key={med.id} className="med-card rise" style={{ "--i": i } as any}>
                <div className="top">
                  <span className="med-pic">
                    <PackArt color={med.drugs?.pack?.color} form={med.drugs?.pack?.form} photo={med.photo_url || med.drugs?.pack?.photo_url} size={96} />
                  </span>
                  <div>
                    <h2>
                      <bdi>{role === "patient" ? brandLabel(med.drugs?.brandRow, lang) || med.drugs?.brand || med.drugs?.generic_name : med.drugs?.generic_name}</bdi>
                    </h2>
                    {role !== "patient" && med.drugs?.brand && (
                      <p className="muted" style={{ margin: 0 }}>
                        <bdi>{brandLabel(med.drugs.brandRow, lang) || med.drugs.brand}</bdi>
                      </p>
                    )}
                    {(() => {
                      const mk = markOf(med);
                      if (!mk) return null;
                      return (
                        <span className={`med-mark ${mk.all ? "on" : "off"}`}>
                          <span className="dot" aria-hidden="true">
                            {mk.all && <Icon name="check" size={16} />}
                          </span>
                          {t(mk.all ? "meds.markTaken" : "meds.markPending")}
                        </span>
                      );
                    })()}
                    <p className="muted" style={{ margin: 0 }}>
                      {med.prescribed_dose}
                      {med.drug_formulations ? (
                        <>
                          {" "}
                          · <bdi>{med.drug_formulations.dosage_form}</bdi>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
                <div className="times" aria-label={t("meds.scheduled")}>
                  {(med.medication_schedules ?? [])
                    .map((s: any) => ({ time: s.time_of_day.slice(0, 5), id: s.id }))
                    .sort((a: any, b: any) => a.time.localeCompare(b.time))
                    .map(({ time, id }: any) => (
                      <span key={time} className="time-chip">
                        {markOf(med) && <span className={`tick ${markOf(med)!.bySched[id] ? "on" : "off"}`} aria-hidden="true" />}
                        <Icon name="clock" size={16} />
                        <Time d={new Date(2000, 0, 1, Number(time.slice(0, 2)), Number(time.slice(3, 5)))} />
                      </span>
                    ))}
                </div>
                {(() => {
                  const sp = supplyOf(med);
                  if (!sp) return null;
                  const low = sp.out || sp.days <= 7;
                  return (
                    <p className={low ? "notice" : "muted"} role="note" style={{ margin: 0 }}>
                      <Icon name={low ? "info" : "clock"} size={18} />
                      <span style={{ display: "block" }}>
                        {sp.out ? t("meds.supplyOut") : t(low ? "meds.supplyLow" : "meds.supplyLeft", { n: sp.days })}
                        <small style={{ display: "block" }}>{t("meds.supplyNote")}</small>
                      </span>
                    </p>
                  );
                })()}
                {med.instructions && <p style={{ margin: 0 }}>{med.instructions}</p>}
                <div className="actions"><SpeakBtn med={med} name={role === "patient" ? brandLabel(med.drugs?.brandRow, lang) || med.drugs?.brand || med.drugs?.generic_name : med.drugs?.generic_name} /></div>
                {!isCustom(med.drug_id) && (<Link className="inline-link" to={`/${role}/library/${med.drug_id}`}>
                  <Icon name="book" size={18} />
                  {t("meds.about")}
                  <Icon name="chevron" size={16} />
                </Link>)}
                {canManage && (
                  <div className="actions">
                    <Btn size="sm" variant="secondary" onClick={() => setEditing(med)}>
                      {t("meds.edit")}
                    </Btn>
                    <Btn size="sm" variant="ghost" onClick={() => stop(med)}>
                      {t("meds.remove")}
                    </Btn>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </>
      )}
    </>
  );
}

export function PatientInteractions() {
  const { patientProfileId } = useAuth();
  return <Interactions patientId={patientProfileId ?? undefined} />;
}

function pairsOf(ids: string[]) {
  const sorted = Array.from(new Set(ids)).sort();
  const pairs: [string, string][] = [];
  for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length; j++) pairs.push([sorted[i], sorted[j]]);
  return pairs;
}

export function Interactions({ patientId }: { patientId?: string }) {
  const { t, lang } = useLang();
  const { role } = useAuth();
  const library = useAsync(() => searchDrugs(""), []);
  const [selected, setSelected] = useState<string[]>([]);
  const [mine, setMine] = useState<string[]>([]);
  const [customCount, setCustomCount] = useState(0);
  const [ixq, setIxq] = useState("");
  const [result, setResult] = useState<{ pairs: any[]; sources: any[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [medsReady, setMedsReady] = useState(!patientId);
  const lastAutoCheck = useRef("");

  useEffect(() => {
    let active = true;
    if (patientId)
      import("../lib/api").then(({ getPatientMeds }) =>
        getPatientMeds(patientId)
          .then((meds) => {
            if (!active) return;
            const ids = Array.from(new Set(meds.map((m: any) => m.drug_id).filter((x: string) => !isCustom(x)))) as string[];
            setSelected(ids);
            setMine(ids);
            setCustomCount(meds.filter((m: any) => isCustom(m.drug_id)).length);
            setMedsReady(true);
          })
          .catch(() => { if (active) { setFailed(true); setMedsReady(true); } }),
      );
    else setMedsReady(true);
    return () => { active = false; };
  }, [patientId]);

  const check = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const [rows, sources] = await Promise.all([
        db.from("drug_interactions").select("*").in("drug_a_id", selected).in("drug_b_id", selected),
        db.from("interaction_sources").select("id, name, publisher, url, dataset_version"),
      ]);
      if (rows.error || sources.error) throw new Error("ix_failed");
      const pairs = pairsOf(selected).map(([a, b]) => {
        const found = (rows.data ?? []).filter(
          (r: any) => (r.drug_a_id === a && r.drug_b_id === b) || (r.drug_a_id === b && r.drug_b_id === a),
        );
        const hasInteraction = found.some((r: any) => r.severity !== "none");
        return {
          a,
          b,
          status: !found.length ? "unassessed" : hasInteraction ? "interaction" : "no_known_interaction",
          rows: found,
        };
      });
      setResult({ pairs, sources: sources.data ?? [] });
    } catch {
      setFailed(true);
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!patientId || !medsReady || selected.length < 2) return;
    const signature = [...selected].sort().join("|");
    if (lastAutoCheck.current === signature) return;
    lastAutoCheck.current = signature;
    void check();
  }, [patientId, medsReady, selected]);

  const nameOf = (id: string) => library.data?.drugs.find((d: any) => d.id === id)?.generic_name ?? id;
  const sourceOf = (id: string) => result?.sources.find((s: any) => s.id === id);

  return (
    <>
      <PageHead title={t("ix.title")} sub={t("ix.intro")} icon="activity" />
      <p className="notice">
        <Icon name="info" size={20} />
        {t("ix.draftBanner")}
      </p>
      {patientId && (
        <p className="notice">
          <Icon name="info" size={20} />
          {role === "patient" ? t("ix.patientMeds") : t("ix.patientMedsCaregiver")}
        </p>
      )}
      {patientId && role === "caregiver" && (() => {
        const chei = selected.filter((x) => ["donepezil", "rivastigmine", "galantamine"].includes(x));
        const anti = selected.filter((x) => ["oxybutynin"].includes(x));
        const items: string[] = [];
        if (chei.length >= 2) items.push(t("ix.flagDup"));
        if (anti.length && chei.length) items.push(t("ix.flagAnti"));
        return (
          <Card className="rise">
            <h2>{t("ix.flagsTitle")}</h2>
            <Badge tone="yellow" icon="clock">{t("ix.draftBadge")}</Badge>
            {items.length ? (
              <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>
            ) : (
              <p className="muted gap">{t("ix.flagsNone")}</p>
            )}
          </Card>
        );
      })()}
      {customCount > 0 && (
        <p className="notice">
          <Icon name="info" size={20} />
          {t("ix.customNote", { n: customCount })}
        </p>
      )}
      <Card>
        <fieldset className="field">
          <legend>
            {t("meds.drug")}{" "}
            <span className="hint">
              ({t("ix.selected", { n: selected.length })})
            </span>
          </legend>
          <div className="seg">
            {library.data?.drugs.filter((d: any) => (patientId ? mine.includes(d.id) : selected.includes(d.id))).map((d: any) => (
              <button
                key={d.id}
                type="button"
                className={`seg-btn check-chip ${selected.includes(d.id) ? "on" : ""}`}
                aria-pressed={selected.includes(d.id)}
                onClick={() => {
                  setResult(null);
                  setSelected(selected.includes(d.id) ? selected.filter((x) => x !== d.id) : [...selected, d.id]);
                }}
              >
                {selected.includes(d.id) && <Icon name="check" size={18} />}
                <bdi>{d.generic_name}</bdi>
              </button>
            ))}
          </div>
          {!patientId && (
            <div className="field">
              <label htmlFor="ixq">{t("ix.addByName")}</label>
              <input id="ixq" value={ixq} onChange={(e) => setIxq(e.target.value)} autoComplete="off" />
              {ixq.trim() && (
                <div className="seg" style={{ marginTop: 8 }}>
                  {(library.data?.drugs ?? [])
                    .filter((d: any) => !selected.includes(d.id))
                    .filter((d: any) => {
                      const q = ixq.trim().toLowerCase();
                      return (
                        d.generic_name.toLowerCase().includes(q) ||
                        (library.data?.brands[d.id] ?? []).some((b: string) => b.toLowerCase().includes(q)) ||
                        (library.data?.brandsAr?.[d.id] ?? []).some((b: string) => nar(b).includes(nar(ixq.trim())))
                      );
                    })
                    .slice(0, 8)
                    .map((d: any) => (
                      <button key={d.id} type="button" className="seg-btn check-chip" onClick={() => { setResult(null); setSelected([...selected, d.id]); setIxq(""); }}>
                        <Icon name="plus" size={18} />
                        <bdi>{d.generic_name}</bdi>
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}
          {patientId && (
            <details className="more">
              <summary>{t("ix.others")}</summary>
              <div className="seg">
            {library.data?.drugs.filter((d: any) => patientId && !mine.includes(d.id)).map((d: any) => (
              <button
                key={d.id}
                type="button"
                className={`seg-btn check-chip ${selected.includes(d.id) ? "on" : ""}`}
                aria-pressed={selected.includes(d.id)}
                onClick={() => {
                  setResult(null);
                  setSelected(selected.includes(d.id) ? selected.filter((x) => x !== d.id) : [...selected, d.id]);
                }}
              >
                {selected.includes(d.id) && <Icon name="check" size={18} />}
                <bdi>{d.generic_name}</bdi>
              </button>
            ))}
              </div>
            </details>
          )}
        </fieldset>
        {selected.length < 2 && <p className="muted">{t("ix.pickTwo")}</p>}
        <Btn size="lg" disabled={selected.length < 2 || busy} onClick={check}>
          <Icon name="search" size={22} />
          {t("ix.check")}
        </Btn>
      </Card>
      {failed && (
        <p className="error" role="alert">
          {t("ix.error")}
        </p>
      )}
      {result && result.sources.length === 0 && (
        <p className="notice" role="status">
          <Icon name="info" size={20} />
          {t("ix.noDb")}
        </p>
      )}
      <div className="stack gap">
        {result?.pairs.map((pair, i) => (
          <Card key={pair.a + pair.b} className={`rise ${pair.status === "interaction" ? "ix-verified" : "ix-unavailable"}`} style={{ "--i": i } as any}>
            <h2>
              <bdi>{nameOf(pair.a)}</bdi> <Icon name="plus" size={18} /> <bdi>{nameOf(pair.b)}</bdi>
            </h2>
            <Badge
              tone={pair.status === "interaction" ? "warn" : "info"}
              icon={pair.status === "interaction" ? "alert" : "info"}
            >
              {t(pair.status === "interaction" ? "ix.interactionFound" : pair.status === "no_known_interaction" ? "ix.noKnownInteraction" : "ix.unassessed")}
            </Badge>
            <p className="gap">
              <strong>
                {t(pair.status === "interaction" ? "ix.summaryFound" : pair.status === "no_known_interaction" ? "ix.summaryNoKnown" : "ix.summaryUnassessed", { a: nameOf(pair.a), b: nameOf(pair.b) })}
              </strong>
            </p>
            {pair.status === "unassessed" ? (
              <p className="muted gap">{t("ix.unassessedNote")}</p>
            ) : (
              pair.rows.map((row: any) => (
                <div className="gap" key={row.id ?? row.source_id}>
                  <p>
                    <strong>{t("ix.severity")}:</strong> {t(`ix.${row.severity}`)}{" "}
                    <Badge tone="yellow" icon="clock">
                      {t("ix.draftBadge")}
                    </Badge>
                  </p>
                  {lang === "ar" &&
                    (row.description_ar ? (
                      <p>
                        <bdi>{row.description_ar}</bdi>
                      </p>
                    ) : (
                      <p className="muted">{t("ix.descArabicMissing")}</p>
                    ))}
                  <p className={lang === "ar" ? "muted" : undefined}>
                    {lang === "ar" && <strong>{t("ix.originalText")}: </strong>}
                    <bdi>{row.description}</bdi>
                  </p>
                  {row.management &&
                    (role === "caregiver" ? (
                      <p>
                        <strong>{t("ix.management")}:</strong> <bdi>{row.management}</bdi>
                      </p>
                    ) : (
                      <p className="muted">
                        <Icon name="info" size={18} /> {t("ix.managementHidden")}
                      </p>
                    ))}
                  <p className="muted">
                    {t("ix.source")}: <bdi>{sourceOf(row.source_id)?.name ?? row.source_id}</bdi>
                    {sourceOf(row.source_id)?.dataset_version ? ` (${sourceOf(row.source_id)?.dataset_version})` : ""} · {t("ix.verifiedOn")}{" "}
                    {row.verified_on}
                  </p>
                </div>
              ))
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
