import { useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { db } from "../data/db";
import { useAsync, useFmt, useLogDose, Time } from "../lib/hooks";
import { buildView } from "../lib/schedule";
import { getPatientData } from "../lib/api";
import { Avatar, Badge, Btn, Card, Empty, Field, LangSwitch, Logo, PageHead, ProgressRing, Skel, StatusBadge } from "../components/ui";
import { Icon } from "../components/Icon";
import { Notifier } from "../components/Notifier";
import { MemoryList } from "./memories";
import { ALL_PERMS, LinkByCode, LinkCodeCreator, LinksList, useLinks } from "./account";
import { CheckinPanel } from "./checkin";
import { DiaryPanel, SafetyPanel } from "./safety";
import { DoseHistory, Interactions, MedsManager, TodayView } from "./patient";

function CaregiverNotifier() {
  const links = useLinks();
  const ids = (links.data ?? []).filter((l: any) => l.status === "active" && l.permissions.view_medications).map((l: any) => l.patient_profile_id);
  return <Notifier patientIds={ids} mode="caregiver" />;
}

export function CaregiverShell() {
  const { t } = useLang();
  const { profile, signOut } = useAuth();
  const nav = useNavigate();
  const links: [string, string, string, boolean][] = [
    ["/caregiver", "home", "caregiver.overview", true],
    ["/caregiver/library", "book", "caregiver.library", false],
    ["/caregiver/interactions", "activity", "caregiver.ix", false],
    ["/caregiver/profile", "user", "common.profile", false],
    ["/caregiver/settings", "gear", "common.settings", false],
  ];
  return (
    <div className="c-shell">
      <CaregiverNotifier />
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); const m = document.getElementById("main"); if (m) { m.setAttribute("tabindex", "-1"); m.focus(); } }}>
        {t("common.skip")}
      </a>
      <aside className="sidebar">
        <div className="side-top">
          <Logo to="/caregiver" light />
          <span className="side-lang-m">
            <LangSwitch />
          </span>
        </div>
        <nav aria-label={t("nav.main")}>
          {links.map(([to, icon, label, end]) => (
            <NavLink key={to} to={to} end={end} className="side-link">
              <Icon name={icon} size={22} />
              <span>{t(label)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <LangSwitch />
          <div className="side-user">
            <Avatar name={profile?.full_name ?? "?"} size="sm" />
            <div>
              <bdi>{profile?.full_name}</bdi>
              <small>{t("profile.roleCaregiver")}</small>
            </div>
          </div>
          <button
            className="side-out"
            onClick={async () => {
              await signOut();
              nav("/");
            }}
          >
            <Icon name="logout" size={20} />
            {t("common.signOut")}
          </button>
        </div>
      </aside>
      <main id="main" className="c-main">
        <Outlet />
      </main>
    </div>
  );
}

function PermBadges({ permissions }: { permissions: Record<string, boolean> }) {
  const { t } = useLang();
  return (
    <div className="perm-list">
      {ALL_PERMS.map((p) => (
        <Badge key={p} tone={permissions[p] ? "ok" : "info"} icon={permissions[p] ? "check" : "x"}>
          {t(`care.${p}`)}
        </Badge>
      ))}
    </div>
  );
}

function useMultiView(patientIds: string[]) {
  const key = patientIds.join(",");
  const res = useAsync(
    async () => {
      const entries = await Promise.all(patientIds.map(async (id) => [id, await getPatientData(id)] as const));
      return Object.fromEntries(entries);
    },
    [key],
    30000,
  );
  const now = new Date();
  const views: Record<string, ReturnType<typeof buildView>> = {};
  for (const id of patientIds) views[id] = buildView(res.data?.[id], now);
  return { ...res, now, views };
}

function PatientCard({ link, view, selected, onSelect }: { link: any; view: any; selected: boolean; onSelect: () => void }) {
  const { t } = useLang();
  const fmt = useFmt();
  const canView = !!link.permissions.view_medications;
  const { taken, total } = view.today;
  const overdue = view.overdue.length;
  return (
    <button type="button" className="card pt-card" aria-pressed={selected} onClick={onSelect}>
      <div className="who">
        <Avatar name={link.patient_name ?? "?"} />
        <div>
          <strong>
            <bdi>{link.patient_name}</bdi>
          </strong>
          <span>
            {!canView
              ? t("caregiver.noPermsView")
              : !view.hasMeds
                ? t("caregiver.noMeds")
                : overdue > 0
                  ? t("caregiver.needsLog", { n: overdue })
                  : view.next
                    ? t("caregiver.nextAt", { time: fmt.time(view.next.at) })
                    : t("caregiver.allLogged")}
          </span>
        </div>
      </div>
      {canView && view.hasMeds && (
        <div className="foot">
          <ProgressRing value={taken} max={total} size={64}>
            <span style={{ fontSize: "1rem" }}>
              {taken}/{total}
            </span>
          </ProgressRing>
          {overdue > 0 ? (
            <Badge tone="warn" icon="alert">
              {t("caregiver.needsLog", { n: overdue })}
            </Badge>
          ) : (
            <Badge tone="ok" icon="check">
              {t("caregiver.allLogged")}
            </Badge>
          )}
        </div>
      )}
    </button>
  );
}

function PatientDetailPanel({ link, view, reload }: { link: any; view: any; reload: () => Promise<void> }) {
  const { t, lang } = useLang();
  const fmt = useFmt();
  const { userId } = useAuth();
  const logger = useLogDose(reload);
  const canLog = !!link.permissions.log_doses;
  const canManage = !!link.permissions.manage_medications;
  const canView = !!link.permissions.view_medications;
  const base = `/caregiver/patients/${link.patient_profile_id}`;
  const tasks = [...view.overdue, ...view.upcoming.slice(0, 3)];
  const authorOf = (id: string) =>
    id && id === userId ? t("caregiver.byYou") : id && id === view.patientUserId ? t("caregiver.byPatient") : t("caregiver.byOther");
  const week = view.week;
  const maxExpected = Math.max(1, ...week.days.map((d: any) => d.expected));
  const weekday = (dateStr: string) =>
    new Date(dateStr + "T12:00:00").toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { weekday: "narrow" });

  return (
    <div className="rise">
      <div className="section-title">
        <div className="detail-head">
          <Avatar name={link.patient_name ?? "?"} size="lg" />
          <h2>
            <bdi>{link.patient_name}</bdi>
          </h2>
        </div>
        <div className="actions">
          <Link className="btn btn-secondary btn-sm" to={`${base}/today`}>
            <Icon name="calendar" size={18} />
            {t("caregiver.openPatient")}
          </Link>
          {canManage && (
            <Link className="btn btn-ghost btn-sm" to={`${base}/meds`}>
              <Icon name="pill" size={18} />
              {t("caregiver.openMeds")}
            </Link>
          )}
        </div>
      </div>
      {canView ? (
        <div className="detail">
          <div>
            <Card>
              <h2>
                <Icon name="check" size={22} />
                {t("caregiver.todayTasks")}
              </h2>
              {logger.fail && (
                <p className="error" role="alert">
                  {t("common.error")}
                </p>
              )}
              {tasks.length === 0 ? (
                <p className="muted">{t("caregiver.noTasks")}</p>
              ) : (
                tasks.map((task: any) => {
                  const state = view.overdue.includes(task) ? "overdue" : "upcoming";
                  return (
                    <div className="task" key={task.key}>
                      <span className="t">
                        <Time d={task.at} />
                      </span>
                      <span className="n">
                        <bdi>{view.nameOf(task.medId)}</bdi>
                      </span>
                      <StatusBadge state={state} />
                      {canLog && (
                        <Btn size="sm" disabled={!!logger.busy} onClick={() => logger.record(task, "taken")}>
                          <Icon name="check" size={18} />
                          {t("today.markTaken")}
                        </Btn>
                      )}
                    </div>
                  );
                })
              )}
            </Card>
            <Card>
              <h2>
                <Icon name="activity" size={22} />
                {t("caregiver.recent")}
              </h2>
              {view.logs.length === 0 ? (
                <p className="muted">{t("caregiver.noActivity")}</p>
              ) : (
                <ul className="activity">
                  {view.logs.slice(0, 6).map((log: any) => (
                    <li key={log.id}>
                      <span className={`dot ${log.status === "taken" ? "b-ok" : "b-bad"}`}>
                        <Icon name={log.status === "taken" ? "check" : "x"} size={18} />
                      </span>
                      <span className="txt">
                        <bdi>{log.patient_medications?.drugs?.generic_name}</bdi> · {t(`today.${log.status}`)}
                        <small>
                          {fmt.short(new Date(log.scheduled_for))} · <Time d={new Date(log.scheduled_for)} /> · {authorOf(log.logged_by)}
                        </small>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <div>
            <Card>
              <h2>
                <Icon name="chart" size={22} />
                {t("caregiver.statAdherence")}
              </h2>
              {week.pct === null ? (
                <p className="muted">{t("caregiver.noData")}</p>
              ) : (
                <>
                  <div className="row between">
                    <span className="big-pct">{week.pct}%</span>
                    <span className="muted">{t("caregiver.last7")}</span>
                  </div>
                  <div className="bars" aria-hidden="true">
                    {week.days.map((d: any) => (
                      <div className="bar" key={d.date}>
                        <div className="track">
                          <div className={`fill${d.missed > 0 ? " bad" : ""}`} style={{ height: `${d.expected ? Math.max(8, (d.taken / maxExpected) * 100) : 0}%` }} />
                        </div>
                        <span className="d">{weekday(d.date)}</span>
                      </div>
                    ))}
                  </div>
                  <p className="muted" style={{ margin: 0, fontSize: ".9rem" }}>
                    {t("caregiver.adherenceNote")}
                  </p>
                </>
              )}
            </Card>
          </div>
        </div>
      ) : (
        <p className="notice">
          <Icon name="info" size={20} />
          {t("caregiver.noPermsView")}
        </p>
      )}
    </div>
  );
}

export function CaregiverHome() {
  const { t } = useLang();
  const { profile } = useAuth();
  const nav = useNavigate();
  const links = useLinks();
  const active = (links.data ?? []).filter((l: any) => l.status === "active");
  const viewable = active.filter((l: any) => l.permissions.view_medications);
  const multi = useMultiView(viewable.map((l: any) => l.patient_profile_id));
  const [selectedId, setSelectedId] = useState("");
  const selected = active.find((l: any) => l.patient_profile_id === selectedId) ?? active[0];

  const totals = viewable.reduce(
    (acc, l: any) => {
      const v = multi.views[l.patient_profile_id];
      if (!v) return acc;
      return {
        taken: acc.taken + v.today.taken,
        total: acc.total + v.today.total,
        overdue: acc.overdue + v.overdue.length,
        expected: acc.expected + v.week.expected,
        weekTaken: acc.weekTaken + v.week.taken,
      };
    },
    { taken: 0, total: 0, overdue: 0, expected: 0, weekTaken: 0 },
  );
  const pct = totals.expected > 0 ? Math.round((totals.weekTaken / totals.expected) * 100) : null;
  const nowAlerts = viewable.flatMap((l: any) => {
    const v = multi.views[l.patient_profile_id];
    return v ? v.overdue.map((ev: any) => ({ key: ev.key, name: l.patient_name, med: v.nameOf(ev.medId), at: ev.at })) : [];
  });
  const stats: [string, string, string, string][] = [
    ["users", String(active.length), "caregiver.statPatients", ""],
    ["pill", `${totals.taken}/${totals.total}`, "caregiver.statDoses", "yellow"],
    ["alert", String(totals.overdue), "caregiver.statNotLogged", ""],
    ["chart", pct === null ? "–" : `${pct}%`, "caregiver.statAdherence", "teal"],
  ];

  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const createPatient = async (e: FormEvent) => {
    e.preventDefault();
    setMsg("");
    if (!name.trim()) return;
    setBusy(true);
    const { error } = await db.rpc("create_patient_for_caregiver", { p_name: name.trim(), p_dob: dob || null });
    setBusy(false);
    if (error) return setMsg("common.error");
    setName("");
    setDob("");
    setMsg("caregiver.created");
    links.reload();
  };

  return (
    <>
      <div className="c-hello rise">
        <h1>
          {t("caregiver.hello")}
          {t("common.comma")} <bdi>{profile?.full_name}</bdi>
        </h1>
      </div>
      {nowAlerts.length > 0 && (
        <Card tone="bad" className="dose-alert rise" role="alert">
          <h2>
            <Icon name="alert" size={24} />
            {t("caregiver.alertMissedTitle", { n: nowAlerts.length })}
          </h2>
          <ul>
            {nowAlerts.slice(0, 3).map((a: any) => (
              <li key={a.key}>
                <bdi>{a.name}</bdi>
                {" — "}
                <bdi>{a.med}</bdi> · <Time d={a.at} />
              </li>
            ))}
          </ul>
          <small className="muted">{t("caregiver.alertMissedNote")}</small>
        </Card>
      )}
      {links.error && (
        <p className="error" role="alert">
          {t("caregiver.loadError")}
        </p>
      )}
      {links.loading && !links.data ? (
        <Skel h={220} />
      ) : active.length === 0 ? (
        <Card className="rise guide">
          <h2>
            <Icon name="users" size={24} />
            {t("caregiver.guideTitle")}
          </h2>
          <ol className="guide-steps">
            <li className="on">{t("caregiver.guideStep1")}</li>
            <li>{t("caregiver.guideStep2")}</li>
          </ol>
          <form onSubmit={createPatient}>
            <Field id="gname" icon="user" label={t("caregiver.patientName")} value={name} onChange={(e) => setName(e.target.value)} />
            {msg && (
              <p className={msg === "common.error" ? "error" : "notice"} role="status">
                {t(msg)}
              </p>
            )}
            <Btn type="submit" size="lg" block disabled={busy || !name.trim()}>
              <Icon name="plus" size={22} />
              {t("caregiver.guideAdd")}
            </Btn>
          </form>
          <p className="muted" style={{ margin: "16px 0 0" }}>{t("caregiver.orCode")}</p>
          <LinkByCode onLinked={() => links.reload()} />
        </Card>
      ) : (
        <>
          {totals.expected === 0 && totals.total === 0 && selected && (
            <Card className="rise guide">
              <h2>
                <Icon name="pill" size={24} />
                {t("caregiver.guideMedsTitle")}
              </h2>
              <p className="muted">{t("caregiver.guideMedsText")}</p>
              <Link className="btn btn-primary btn-lg btn-block" to={`/caregiver/patients/${selected.patient_profile_id}/meds`}>
                <Icon name="plus" size={22} />
                {t("caregiver.guideMedsBtn")}
              </Link>
            </Card>
          )}
          {(totals.expected > 0 || totals.total > 0) && (
          <div className="stats">
            {stats.map(([icon, num, label, tone], i) => (
              <Card className="stat rise" style={{ "--i": i } as any} key={label}>
                <span className={`iconwrap ${tone}`}>
                  <Icon name={icon} size={26} />
                </span>
                <div>
                  <div className="num">{num}</div>
                  <div className="lbl">{t(label)}</div>
                </div>
              </Card>
            ))}
          </div>
          )}
          {active.length > 1 && (
          <div className="section-title">
            <h2>{t("caregiver.selectPatient")}</h2>
          </div>
          )}
          <div className="pt-cards" style={active.length < 2 ? { display: "none" } : undefined}>
            {active.map((link: any) => (
              <PatientCard
                key={link.relationship_id}
                link={link}
                view={multi.views[link.patient_profile_id] ?? buildView(null, multi.now)}
                selected={selected?.relationship_id === link.relationship_id}
                onSelect={() => setSelectedId(link.patient_profile_id)}
              />
            ))}
          </div>
          {selected && multi.views[selected.patient_profile_id] && !(totals.expected === 0 && totals.total === 0) && (
            <div className="gap">
              <PatientDetailPanel key={selected.patient_profile_id} link={selected} view={multi.views[selected.patient_profile_id]} reload={multi.reload} />
            </div>
          )}
        </>
      )}
      {active.length > 0 && (
      <details className="more gap">
        <summary>{t("caregiver.addAnother")}</summary>
      <div className="detail">
        <Card className="rise">
          <h2>
            <Icon name="plus" size={22} />
            {t("caregiver.addT")}
          </h2>
          <p className="muted">{t("caregiver.addD")}</p>
          <form onSubmit={createPatient}>
            <Field id="pname" icon="user" label={t("caregiver.patientName")} value={name} onChange={(e) => setName(e.target.value)} />
            <Field id="pdob" type="date" icon="calendar" label={t("common.dob")} hint={t("common.optional")} value={dob} onChange={(e) => setDob(e.target.value)} dir="ltr" />
            {msg && (
              <p className={msg === "common.error" ? "error" : "notice"} role="status">
                {t(msg)}
              </p>
            )}
            <Btn type="submit" disabled={busy || !name.trim()}>
              <Icon name="plus" size={20} />
              {t("caregiver.create")}
            </Btn>
          </form>
        </Card>
        <LinkByCode onLinked={() => links.reload()} />
      </div>
      </details>
      )}
    </>
  );
}

interface DetailCtx {
  pid: string;
  canManage: boolean;
  canLog: boolean;
  name?: string;
}

export function CaregiverPatient() {
  const { pid = "" } = useParams();
  const { t } = useLang();
  const links = useLinks();
  const link = links.data?.find((l: any) => l.patient_profile_id === pid && l.status === "active");

  if (links.loading) return <Skel h={160} />;
  if (!link || !link.permissions.view_medications)
    return (
      <p className="notice" role="note">
        <Icon name="info" size={20} />
        {t("caregiver2.noAccess")}
      </p>
    );

  const ctx: DetailCtx = { pid, canManage: !!link.permissions.manage_medications, canLog: !!link.permissions.log_doses, name: link.patient_name ?? "" };
  const canInvite = !!link.permissions.invite_caregivers;
  const tabs: [string, string, string][] = [
    ["today", "caregiver2.tabToday", "calendar"],
    ["meds", "caregiver2.tabMeds", "pill"],
    ["interactions", "caregiver2.tabIx", "activity"],
    ["safety", "caregiver2.tabSafety", "shield"],
    ["diary", "caregiver2.tabDiary", "file"],
    ["checkin", "caregiver2.tabCheckin", "chart"],
    ...(link.permissions.view_memories ? [["memories", "caregiver2.tabMemories", "heart"] as [string, string, string]] : []),
    ...(canInvite ? [["team", "caregiver2.tabTeam", "users"] as [string, string, string]] : []),
  ];

  return (
    <>
      <p>
        <Link to="/caregiver" className="row">
          <Icon name="arrow" size={20} className="flip-both" />
          {t("nav.back")}
        </Link>
      </p>
      <div className="detail-head rise" style={{ marginBottom: 20 }}>
        <Avatar name={link.patient_name ?? "?"} size="lg" />
        <h1 style={{ margin: 0 }}>
          <bdi>{link.patient_name}</bdi>
        </h1>
      </div>
      <nav className="subtabs" aria-label={t("nav.patient")}>
        {tabs.map(([to, label, icon]) => (
          <NavLink key={to} to={`/caregiver/patients/${pid}/${to}`} className="seg-btn">
            <Icon name={icon} size={20} />
            {t(label)}
          </NavLink>
        ))}
      </nav>
      <Outlet context={ctx} />
    </>
  );
}

function useDetail() {
  return useOutletContext<DetailCtx>();
}

export function CarePatientToday() {
  const { pid, canLog } = useDetail();
  return (
    <>
      <TodayView patientId={pid} canLog={canLog} />
      <div className="gap">
        <DoseHistory patientId={pid} />
      </div>
    </>
  );
}

export function CarePatientMeds() {
  const { pid, canManage } = useDetail();
  return <MedsManager patientId={pid} canManage={canManage} />;
}

export function CarePatientInteractions() {
  const { pid } = useDetail();
  return <Interactions patientId={pid} />;
}

export function CarePatientTeam() {
  const { pid } = useDetail();
  const { t } = useLang();
  const links = useLinks();
  const link = links.data?.find((l: any) => l.patient_profile_id === pid && l.status === "active");
  return (
    <>
      <PageHead title={t("care.title")} icon="users" />
      {link?.owner && <LinkCodeCreator patientId={pid} allowed={ALL_PERMS.filter((p) => !!link?.permissions[p])} />}
      <LinksList patientId={pid} />
    </>
  );
}

export function CarePatientSafety() {
  const { pid } = useDetail();
  return <SafetyPanel patientId={pid} />;
}

export function CarePatientDiary() {
  const { pid } = useDetail();
  return <DiaryPanel patientId={pid} />;
}

export function CarePatientMemories() {
  const { pid, name } = useDetail();
  return <MemoryList pid={pid} who={name} />;
}

export function CarePatientCheckin() {
  const { pid } = useDetail();
  return <CheckinPanel patientId={pid} />;
}
