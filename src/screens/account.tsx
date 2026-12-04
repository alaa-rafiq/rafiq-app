import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { db } from "../data/db";
import { useAsync } from "../lib/hooks";
import { disablePush, enablePush, isIos, isStandalone, pushActive, pushSupported } from "../lib/push";
import { notifyPermission, requestNotify, setNotifyEnabled, notifyEnabled, showNotice } from "../lib/notify";
import { Avatar, Badge, Btn, Card, Empty, Field, Icon, PageHead, EasyToggle } from "../components/ui";

export const ALL_PERMS = ["view_profile", "view_medications", "manage_medications", "log_doses", "manage_profile", "view_memories", "invite_caregivers"];
const DEFAULT_CODE_PERMS = ["view_profile", "view_medications", "manage_medications", "log_doses"];

export function useLinks() {
  return useAsync(async () => {
    const res = await db.rpc("list_my_links");
    if (res.error) throw res.error;
    return res.data ?? [];
  }, []);
}

export function LinkCodeCreator({ patientId, allowed }: { patientId?: string; allowed?: string[] }) {
  const { t } = useLang();
  const options = ALL_PERMS.filter((p) => !allowed || allowed.includes(p));
  const [selected, setSelected] = useState<string[]>(DEFAULT_CODE_PERMS.filter((p) => options.includes(p)));
  const [code, setCode] = useState("");
  const [failed, setFailed] = useState(false);

  const create = async () => {
    setFailed(false);
    setCode("");
    const res = await db.rpc("create_link_code", { p_patient: patientId ?? null, p_permissions: selected });
    if (res.error) setFailed(true);
    else setCode(res.data);
  };

  return (
    <Card>
      <h2>
        <Icon name="link" size={22} />
        {t("care.createCode")}
      </h2>
      <p className="notice">
        <Icon name="info" size={20} />
        {t("care.codeNote")}
      </p>
      <fieldset className="field">
        <legend>{t("care.permsForCode")}</legend>
        <div className="seg">
          {options.map((p) => (
            <button
              key={p}
              type="button"
              className={`seg-btn ${selected.includes(p) ? "on" : ""}`}
              aria-pressed={selected.includes(p)}
              onClick={() => setSelected(selected.includes(p) ? selected.filter((x) => x !== p) : [...selected, p])}
            >
              {t(`care.${p}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <Btn onClick={create} disabled={selected.length === 0}>
        <Icon name="sparkle" size={20} />
        {t("care.createCode")}
      </Btn>
      {failed && (
        <p className="error" role="alert">
          {t("care.error")}
        </p>
      )}
      {code && (
        <p className="code" dir="ltr" aria-label={t("care.code")}>
          {code.replace(/(.{4})(?=.)/g, "$1-")}
        </p>
      )}
    </Card>
  );
}

export function LinksList({ patientId }: { patientId?: string }) {
  const { t } = useLang();
  const { userId } = useAuth();
  const links = useLinks();
  const [failed, setFailed] = useState(false);
  const active = (links.data ?? []).filter((l: any) => l.status === "active" && (!patientId || l.patient_profile_id === patientId));

  const run = async (op: () => Promise<any>) => {
    setFailed(false);
    const res = await op();
    if (res.error) setFailed(true);
    links.reload();
  };

  return (
    <>
      {(failed || links.error) && (
        <p className="error" role="alert">
          {t("care.error")}
        </p>
      )}
      {!links.loading && active.length === 0 && (
        <Card>
          <Empty icon="users" title={t("care.none")} />
        </Card>
      )}
      <div className="stack">
        {active.map((link: any) => {
          const isMe = link.caregiver_id === userId;
          return (
            <Card key={link.relationship_id}>
              <div className="row" style={{ marginBottom: 12 }}>
                <Avatar name={link.caregiver_name} />
                <h2 style={{ margin: 0 }}>{link.caregiver_name}</h2>
                <Badge tone="ok" icon="check">
                  {t("care.active")}
                </Badge>
              </div>
              <fieldset className="field">
                <legend>{t("care.perms")}</legend>
                <div className="seg">
                  {ALL_PERMS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={isMe}
                      className={`seg-btn ${link.permissions[p] ? "on" : ""}`}
                      aria-pressed={!!link.permissions[p]}
                      onClick={() =>
                        run(() =>
                          db.from("caregiver_permissions").update({ granted: !link.permissions[p] }).eq("link_id", link.relationship_id).eq("permission", p),
                        )
                      }
                    >
                      {t(`care.${p}`)}
                    </button>
                  ))}
                </div>
              </fieldset>
              {!isMe && (
                <Btn variant="ghost" size="sm" onClick={() => run(() => db.rpc("revoke_link", { p_rel: link.relationship_id }))}>
                  {t("care.revoke")}
                </Btn>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}

export function PatientCare() {
  const { t } = useLang();
  return (
    <>
      <PageHead title={t("care.title")} icon="users" />
      <LinkCodeCreator />
      <LinksList />
    </>
  );
}

export function LinkByCode({ onLinked }: { onLinked: () => void }) {
  const { t } = useLang();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: any) => {
    e.preventDefault();
    setMsg("");
    if (!code.trim()) return;
    setBusy(true);
    const res = await db.rpc("redeem_link_code", { p_code: code });
    setBusy(false);
    const data = res.data;
    if (res.error || !data) setMsg("care.error");
    else if (data.ok) {
      setMsg("care.linkDone");
      setCode("");
      onLinked();
    } else
      setMsg(data.error === "too_many_attempts" ? "care.tooMany" : data.error === "already_linked" ? "care.alreadyLinked" : "care.linkErr");
  };

  return (
    <Card>
      <h2>
        <Icon name="link" size={22} />
        {t("care.linkTitle")}
      </h2>
      <form onSubmit={submit} noValidate>
        <Field id="lc" label={t("care.enterCode")} value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        {msg && (
          <p className={msg === "care.linkDone" ? "notice" : "error"} role="status">
            {t(msg)}
          </p>
        )}
        <Btn type="submit" disabled={busy || !code.trim()}>
          <Icon name="link" size={20} />
          {t("care.link")}
        </Btn>
      </form>
    </Card>
  );
}

export function Profile() {
  const { t } = useLang();
  const { userId, email, role, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? "");
  const [extra, setExtra] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!userId || !role) return;
    (role === "caregiver"
      ? db.from("caregiver_profiles").select("phone").eq("user_id", userId).maybeSingle()
      : db.from("patient_profiles").select("date_of_birth").eq("user_id", userId).maybeSingle()
    ).then(({ data }: any) => setExtra(data?.phone ?? data?.date_of_birth ?? ""));
  }, [userId, role]);

  const submit = async (e: any) => {
    e.preventDefault();
    setMsg("");
    if (!userId || !role) return;
    const p1 = await db.from("profiles").update({ full_name: name.trim() }).eq("id", userId);
    const p2 =
      role === "caregiver"
        ? await db.from("caregiver_profiles").update({ phone: extra || null }).eq("user_id", userId)
        : await db.from("patient_profiles").update({ date_of_birth: extra || null, full_name: name.trim() }).eq("user_id", userId);
    if (p1.error || p2.error) return setMsg("common.error");
    await refreshProfile();
    setMsg("common.saved");
  };

  return (
    <>
      <PageHead title={t("profile.title")} icon="user" />
      <Card tone="soft" className="rise" style={{ display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
        <Avatar name={name || email || "?"} size="lg" />
        <div>
          <h2 style={{ marginBottom: 6 }}>
            <bdi>{profile?.full_name}</bdi>
          </h2>
          <Badge tone="yellow" icon={role === "patient" ? "user" : "users"}>
            {t(role === "patient" ? "profile.rolePatient" : "profile.roleCaregiver")}
          </Badge>
          <p className="muted" dir="ltr" style={{ margin: "8px 0 0" }}>
            {email}
          </p>
        </div>
      </Card>
      <Card className="rise" style={{ "--i": 1 } as any}>
        <form onSubmit={submit}>
          <Field id="n" icon="user" label={t("common.fullName")} value={name} onChange={(e) => setName(e.target.value)} />
          {role === "caregiver" ? (
            <Field id="ph" type="tel" icon="phone" label={t("common.phone")} hint={t("common.optional")} value={extra} onChange={(e) => setExtra(e.target.value)} dir="ltr" />
          ) : (
            <Field id="d" type="date" icon="calendar" label={t("common.dob")} hint={t("common.optional")} value={extra} onChange={(e) => setExtra(e.target.value)} dir="ltr" />
          )}
          {msg && (
            <p className={msg === "common.error" ? "error" : "notice"} role="status">
              {t(msg)}
            </p>
          )}
          <Btn type="submit" size="lg" disabled={!name.trim()}>
            <Icon name="check" size={22} />
            {t("common.save")}
          </Btn>
        </form>
      </Card>
    </>
  );
}

function NotifyCard() {
  const { lang } = useLang();
  const { profile } = useAuth();
  const a = lang === "ar";
  const [perm, setPerm] = useState(notifyPermission());
  const [on, setOn] = useState(notifyEnabled());
  const [sent, setSent] = useState(false);
  const isCare = profile?.role === "caregiver";
  const [phone, setPhone] = useState<boolean | null>(null);
  const [phoneMsg, setPhoneMsg] = useState("");
  const [phoneBusy, setPhoneBusy] = useState(false);
  useEffect(() => { if (isCare) pushActive().then(setPhone).catch(() => setPhone(false)); }, [isCare]);
  const needsHome = isIos() && !isStandalone();
  const status =
    perm === "unsupported" ? (a ? "المتصفح ده مش بيدعم الإشعارات." : "This browser does not support notifications.")
    : perm === "denied" ? (a ? "الإشعارات محظورة من إعدادات المتصفح. اسمح بها من إعدادات الموقع." : "Notifications are blocked in the browser. Allow them in the site settings.")
    : perm === "granted" ? (on ? (a ? "الإشعارات شغالة على الجهاز ده." : "Notifications are on for this device.") : (a ? "الإشعارات متوقفة." : "Notifications are off."))
    : (a ? "لسه ما اتفعّلتش. هيطلب المتصفح إذنك." : "Not enabled yet. Your browser will ask for permission.");
  return (
    <Card className="rise" style={{ "--i": 1 } as any}>
      <h2><Icon name="bell" size={22} />{a ? "الإشعارات" : "Notifications"}</h2>
      <p className="muted" style={{ marginBottom: 10 }}>{status}</p>
      <div className="actions">
        {perm !== "granted" && perm !== "unsupported" && perm !== "denied" && (
          <Btn onClick={async () => { setPerm(await requestNotify()); setOn(notifyEnabled()); }}>{a ? "فعّل الإشعارات" : "Turn on notifications"}</Btn>
        )}
        {perm === "granted" && (
          <>
            <Btn variant="ghost" onClick={() => { setNotifyEnabled(!on); setOn(!on); }}>{on ? (a ? "إيقاف" : "Turn off") : (a ? "تشغيل" : "Turn on")}</Btn>
            <Btn variant="ghost" onClick={async () => { setSent(await showNotice(a ? "تجربة إشعار" : "Test notification", a ? "الإشعارات شغالة على الجهاز ده." : "Notifications work on this device.", "test", lang)); }}>{a ? "جرّب إشعار" : "Send a test"}</Btn>
          </>
        )}
      </div>
      {sent && <p className="muted gap"><Icon name="check" size={16} /> {a ? "اتبعت إشعار اختبار." : "Test notification sent."}</p>}
      {isCare && (
        <div style={{ marginTop: 14 }}>
          <h3 style={{ margin: "0 0 6px" }}>{a ? "تنبيه على موبايلك" : "Alerts on your phone"}</h3>
          <p className="muted" style={{ marginBottom: 10 }}>
            {phone ? (a ? "شغّال. هيوصلك إشعار على الموبايل ده لما جرعة تعدّي ساعة من غير ما تتسجل، حتى لو التطبيق مقفول." : "On. This phone gets an alert when a dose is an hour late and not logged, even when the app is closed.")
              : (a ? "ابعتلك إشعار على الموبايل لما جرعة تعدّي ساعة من غير ما تتسجل، حتى لو التطبيق مقفول." : "Get an alert on this phone when a dose is an hour late and not logged, even when the app is closed.")}
          </p>
          {needsHome && !phone && <p className="muted" style={{ marginBottom: 10 }}><Icon name="info" size={16} /> {a ? "على الآيفون: افتح الموقع في Safari، دوس على زر المشاركة، واختار «إضافة إلى الشاشة الرئيسية». بعدها افتح رَفِيق من الأيقونة وفعّل التنبيه من هنا." : "On iPhone: open the site in Safari, tap Share, choose Add to Home Screen, then open RAFIQ from the icon and turn this on."}</p>}
          <div className="actions">
            {!phone && pushSupported() && !needsHome && (
              <Btn disabled={phoneBusy} onClick={async () => {
                setPhoneBusy(true);
                const r = await enablePush(lang);
                setPhone(r === "ok"); setPhoneBusy(false); setPerm(notifyPermission()); setOn(notifyEnabled());
                setPhoneMsg(r === "ok" ? "" : r === "denied" ? (a ? "الإشعارات محظورة. فعّلها من إعدادات الموقع." : "Notifications are blocked. Allow them in site settings.") : r === "unsupported" ? (a ? "الجهاز ده مش بيدعم التنبيه على الموبايل." : "This device does not support phone alerts.") : (a ? "ما قدرناش نفعّل التنبيه. جرّب تاني." : "Could not turn it on. Try again."));
              }}>{phoneBusy ? (a ? "جارٍ التفعيل…" : "Turning on…") : (a ? "فعّل التنبيه على الموبايل" : "Turn on phone alerts")}</Btn>
            )}
            {phone && <Btn variant="ghost" disabled={phoneBusy} onClick={async () => { setPhoneBusy(true); await disablePush(); setPhone(false); setPhoneBusy(false); }}>{a ? "إيقاف التنبيه على الموبايل" : "Turn off phone alerts"}</Btn>}
          </div>
          {phoneMsg && <p className="error" role="alert">{phoneMsg}</p>}
        </div>
      )}
      <p className="muted gap" style={{ fontSize: ".9rem" }}>
        <Icon name="info" size={16} />{" "}
        {isCare
          ? a ? "الإشعارات العادية بتظهر على الجهاز ده والتطبيق مفتوح. عشان توصلك والتطبيق مقفول، فعّل التنبيه على الموبايل. بيوصلك على الموبايل اللي فعّلته عليه بس."
            : "Regular notifications show on this device while the app is open. To get them when the app is closed, turn on phone alerts. They go only to the phone you turn them on from."
          : a ? "التذكير بيظهر على الجهاز ده طالما التطبيق مفتوح (أو في الخلفية). مبيوصلش لمقدم الرعاية، ومش هيوصل والتطبيق مقفول. على الآيفون لازم تضيفي التطبيق للشاشة الرئيسية."
            : "Reminders appear on this device while the app is open or in the background. They are not sent to a caregiver and do not arrive when the app is closed. On iPhone, add the app to the home screen first."}
      </p>
    </Card>
  );
}

export function Settings() {
  const { t, lang, setLang } = useLang();
  const { prefs, updatePrefs, signOut, profile, deleteAccount } = useAuth();
  const nav = useNavigate();
  const [askDelete, setAskDelete] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delErr, setDelErr] = useState(false);
  const seg = (on: boolean) => `seg-btn ${on ? "on" : ""}`;

  return (
    <>
      <PageHead title={t("settings.title")} icon="gear" />
      <Link to={`/${profile?.role ?? "patient"}/profile`} className="card druglink rise">
        <span className="iconwrap">
          <Icon name="user" size={26} />
        </span>
        <div>
          <h2>{t("settings.profileLink")}</h2>
          <p className="muted">{profile?.full_name}</p>
        </div>
        <Icon name="chevron" size={24} className="chev" />
      </Link>
      {profile?.role === "patient" && (
        <Link to="/patient/care" className="card druglink rise">
          <span className="iconwrap">
            <Icon name="link" size={26} />
          </span>
          <div>
            <h2>{t("settings.careLink")}</h2>
            <p className="muted">{t("settings.careLinkHint")}</p>
          </div>
          <Icon name="chevron" size={24} className="chev" />
        </Link>
      )}
      <Card className="rise" style={{ "--i": 1 } as any}>
        <h2>
          <Icon name="globe" size={22} />
          {t("common.language")}
        </h2>
        <div className="seg" role="group" aria-label={t("common.language")}>
          <button className={seg(lang === "ar")} aria-pressed={lang === "ar"} onClick={() => { updatePrefs({ language: "ar" }); setLang("ar"); }}>
            العربية
          </button>
          <button className={seg(lang === "en")} aria-pressed={lang === "en"} onClick={() => { updatePrefs({ language: "en" }); setLang("en"); }}>
            English
          </button>
        </div>
      </Card>
      <NotifyCard />
      <Card className="rise" style={{ "--i": 2 } as any}>
        <h2>
          <Icon name="sun" size={22} />
          {t("settings.appearance")}
        </h2>
        <p className="muted" style={{ marginBottom: 8 }}>
          {t("settings.textSize")}
        </p>
        <div className="seg" role="group" aria-label={t("settings.textSize")}>
          <button className={seg(prefs.text_size === "large")} aria-pressed={prefs.text_size === "large"} onClick={() => updatePrefs({ text_size: "large" })}>
            {t("settings.textLarge")}
          </button>
          <button className={seg(prefs.text_size === "xl")} aria-pressed={prefs.text_size === "xl"} onClick={() => updatePrefs({ text_size: "xl" })}>
            {t("settings.textXL")}
          </button>
        </div>
        <p className="muted gap" style={{ marginBottom: 8 }}>
          {t("easy.label")} · {t("easy.hint")}
        </p>
        <EasyToggle />
        <p className="muted gap" style={{ marginBottom: 8 }}>
          {t("settings.contrast")} · {t("settings.contrastHint")}
        </p>
        <button className={seg(prefs.high_contrast)} aria-pressed={prefs.high_contrast} onClick={() => updatePrefs({ high_contrast: !prefs.high_contrast })}>
          {prefs.high_contrast && <Icon name="check" size={18} />}
          {prefs.high_contrast ? t("settings.on") : t("settings.off")}
        </button>
      </Card>
      <p className="muted">
        <Icon name="info" size={16} /> {t("settings.privacy")}
      </p>
      <Btn
        variant="ghost"
        size="lg"
        onClick={async () => {
          await signOut();
          nav("/");
        }}
      >
        <Icon name="logout" size={22} />
        {t("common.signOut")}
      </Btn>
      <Card className="rise" style={{ marginTop: 20 }}>
        <h2>{t("auth.deleteTitle")}</h2>
        <p className="muted">{t("auth.deleteDesc")}</p>
        {delErr && <p className="error" role="alert">{t("common.error")}</p>}
        {!askDelete ? (
          <Btn variant="ghost" onClick={() => setAskDelete(true)}>{t("auth.deleteBtn")}</Btn>
        ) : (
          <>
            <p><strong>{t("auth.deleteConfirm")}</strong></p>
            <div className="seg">
              <Btn variant="danger" disabled={delBusy} onClick={async () => {
                setDelBusy(true);
                const r = await deleteAccount();
                setDelBusy(false);
                if (r.error) setDelErr(true);
                else nav("/");
              }}>{t("auth.deleteYes")}</Btn>
              <Btn variant="ghost" onClick={() => setAskDelete(false)}>{t("auth.deleteNo")}</Btn>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
