import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { Badge, Btn, BtnLink, Card, Field, Icon, LangSwitch, Logo } from "../components/ui";
import { CompanionArt } from "../components/art";
import heroImg from "../assets/hero.png";

function TopBar() {
  const { t } = useLang();
  return (
    <header className="topbar">
      <Logo />
      <div className="actions">
        <LangSwitch />
        <span className="desktop-only">
          <BtnLink to="/role" variant="ghost" size="sm">
            {t("landing.login")}
          </BtnLink>
        </span>
      </div>
    </header>
  );
}

function Footer() {
  const { t } = useLang();
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Logo light />
            <p>{t("landing.footerAbout")}</p>
            <p>
              <Icon name="shield" size={18} /> {t("landing.footerNote")}
            </p>
          </div>
          <div className="actions">
            <LangSwitch />
          </div>
        </div>
        <small>{t("landing.footerRights")}</small>
      </div>
    </footer>
  );
}

export function Landing() {
  const { t, lang } = useLang();
  const a = lang === "ar";
  const features: [string, string, string][] = [
    ["user", "f1", "yellow"],
    ["users", "f2", "teal"],
    ["lock", "f3", ""],
  ];
  return (
    <>
      <TopBar />
      <main className="container">
        <section className="hero">
          <div className="rise">
            <span className="eyebrow">
              <Icon name="heart" size={18} /> {t("brand.name")}
            </span>
            <h1>
              <span className="hl">{t("landing.title")}</span>
            </h1>
            <p className="lead">{t("landing.sub")}</p>
            <div className="actions">
              <BtnLink to="/role" size="lg">
                {t("landing.start")} <Icon name="arrow" size={22} />
              </BtnLink>
              <BtnLink to="/role" variant="ghost" size="lg">
                {t("landing.login")}
              </BtnLink>
            </div>
          </div>
          <div className="hero-art rise" style={{ "--i": 2 } as any}>
            <div className="float">
              <img className="art hero-img" src={heroImg} alt="" />
            </div>
          </div>
        </section>
        <section className="features" aria-label={t("brand.name")}>
          {features.map(([icon, key, tone], i) => (
            <Card className="feature rise" style={{ "--i": i + 3 } as any} key={key}>
              <span className={`iconwrap lg ${tone}`}>
                <Icon name={icon} size={36} />
              </span>
              <h2>{t(`landing.${key}t`)}</h2>
              <p>{t(`landing.${key}d`)}</p>
            </Card>
          ))}
        </section>
        <section className="how-section" aria-labelledby="how-title">
          <h2 id="how-title">{a ? "من أول خطوة، ليوم أهدى" : "A calmer day, one step at a time"}</h2>
          <div className="how-grid">
            {[
              [a ? "جهّز حسابك" : "Set up your account", a ? "اختار حساب لنفسك أو لمقدم الرعاية." : "Choose a personal or caregiver account."],
              [a ? "رتّب مواعيدك" : "Organize your routine", a ? "أضف الأدوية ومواعيدها حسب الوصفة." : "Add medicines and times exactly as prescribed."],
              [a ? "تابع يومك" : "Follow your day", a ? "شوف الجرعة الجاية وسجّل اللي أخدته، خطوة بخطوة." : "See what is next and record each dose you take."]
            ].map(([title,desc],i)=><article className="how-step" key={title}><span className="step-number">{i+1}</span><h3>{title}</h3><p>{desc}</p></article>)}
          </div>
        </section>
        <section className="preview-section" aria-labelledby="preview-title">
          <h2 id="preview-title">{a ? "جولة جوه رفيق" : "A look inside RAFIQ"}</h2>
          <p className="muted">{a ? "صور فعلية من النسخة التجريبية، ببيانات خيالية." : "Screens from the demo, using fictional data."}</p>
          <div className="preview-grid">
            <figure><div className="phone-preview"><img src="/previews/today.webp" width="390" height="775" loading="lazy" alt={a ? "الشاشة الرئيسية الشخصية في رفيق" : "RAFIQ personal home screen"}/></div><figcaption><h3>{a ? "يومك واضح قدامك" : "Your day at a glance"}</h3><p>{a ? "الجرعات والتقدم اليومي في مكان واحد." : "Doses and daily progress in one place."}</p></figcaption></figure>
            <figure><div className="phone-preview"><img src="/previews/care.webp" width="390" height="775" loading="lazy" alt={a ? "لوحة متابعة مقدم الرعاية" : "Caregiver overview"}/></div><figcaption><h3>{a ? "متابعة من غير لخبطة" : "A clearer overview"}</h3><p>{a ? "ملخص لكل شخص، وسجل للجرعات اللي اتسجلت." : "A separate overview and dose history for each person."}</p></figcaption></figure>
          </div>
          <p className="preview-note">{a ? "دي نسخة تجريبية. التذكير حاليًا داخل التطبيق، ومعلومات الأدوية لسه بانتظار مراجعة الصيدلي. لا تستخدمها لاتخاذ قرار علاجي." : "Demo version. Reminders currently work inside the app. Medicine information awaits pharmacist review and must not guide treatment decisions."}</p>
        </section>
      </main>
      <Footer />
    </>
  );
}

export function Role() {
  const { t } = useLang();
  const roles: [string, string, string][] = [
    ["patient", "user", "yellow"],
    ["caregiver", "users", "teal"],
  ];
  return (
    <>
      <TopBar />
      <main className="container narrow">
        <div className="center rise">
          <span className="eyebrow">
            <Icon name="heart" size={18} /> {t("brand.name")}
          </span>
          <h1 className="gap">{t("role.title")}</h1>
          <p className="lead muted">{t("role.sub")}</p>
        </div>
        <div className="role-grid">
          {roles.map(([role, icon, tone], i) => (
            <Card className="role-card rise" style={{ "--i": i + 1 } as any} key={role}>
              <span className={`iconwrap lg ${tone}`}>
                <Icon name={icon} size={38} />
              </span>
              <div>
                <h2>{t(`role.${role}`)}</h2>
                <p>{t(`role.${role}Desc`)}</p>
              </div>
              <div className="actions">
                <BtnLink to={`/login/${role}`}>{t("auth.submitLogin")}</BtnLink>
                <BtnLink to={`/register/${role}`} variant="ghost">
                  {t("auth.submitRegister")}
                </BtnLink>
              </div>
            </Card>
          ))}
        </div>
      </main>
    </>
  );
}

function AuthLayout({ role, title, sub, children }: { role: string; title: string; sub: string; children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="auth">
      <aside className="auth-panel">
        <Logo light />
        <h2>{t("landing.title")}</h2>
        <ul className="ticks">
          {["p1", "p2", "p3"].map((k) => (
            <li key={k}>
              <Icon name="check" size={20} />
              {t(`auth.${k}`)}
            </li>
          ))}
        </ul>
        <div className="art-wrap">
          <CompanionArt />
        </div>
      </aside>
      <div className="auth-main">
        <header className="topbar">
          <span className="mobile-logo">
            <Logo />
          </span>
          <LangSwitch />
        </header>
        <div className="auth-body">
          <Card className="auth-card rise">
            <Badge tone="yellow" icon={role === "patient" ? "user" : "users"}>
              {t(role === "patient" ? "auth.forPatient" : "auth.forCaregiver")}
            </Badge>
            <h1 className="gap">{title}</h1>
            <p className="muted">{sub}</p>
            {children}
          </Card>
        </div>
      </div>
    </div>
  );
}

function validRole(r: string | undefined): "patient" | "caregiver" | null {
  return r === "patient" || r === "caregiver" ? r : null;
}

export function Login() {
  const role = validRole(useParams().role);
  const { t } = useLang();
  const { signIn, userId } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (userId && role) nav(`/${role}`, { replace: true });
  }, [userId, role, nav]);

  if (!role) return <Navigate to="/role" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!email || !pw) return setErr("auth.errRequired");
    setBusy(true);
    await signIn(email.trim(), pw, role);
    setBusy(false);
    nav(`/${role}`);
  };

  return (
    <AuthLayout role={role} title={t(role === "patient" ? "auth.loginPatient" : "auth.loginCaregiver")} sub={t("auth.loginSub")}>
      <form onSubmit={submit} noValidate>
        <Field id="email" type="email" icon="mail" autoComplete="email" label={t("common.email")} value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
        <Field id="pw" type="password" icon="lock" autoComplete="current-password" label={t("common.password")} value={pw} onChange={(e) => setPw(e.target.value)} dir="ltr" />
        {err && (
          <p className="error" role="alert">
            {t(err)}
          </p>
        )}
        <Btn type="submit" size="lg" block disabled={busy}>
          {t("auth.submitLogin")}
        </Btn>
      </form>
      <div className="auth-links">
        <Link to={`/register/${role}`}>{t("auth.noAccount")}</Link>
        <Link to="/role">{t("auth.switchRole")}</Link>
      </div>
    </AuthLayout>
  );
}

export function Register() {
  const role = validRole(useParams().role);
  const { t } = useLang();
  const { signUp } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", pw: "", pw2: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (!role) return <Navigate to="/role" replace />;
  const set = (k: keyof typeof form) => (e: any) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!form.name.trim() || !form.email) return setErr("auth.errRequired");
    if (form.pw.length < 8) return setErr("auth.errPasswordShort");
    if (form.pw !== form.pw2) return setErr("auth.errMismatch");
    setBusy(true);
    await signUp(role);
    setBusy(false);
    nav(`/${role}`);
  };

  return (
    <AuthLayout role={role} title={t(role === "patient" ? "auth.registerPatient" : "auth.registerCaregiver")} sub={t("auth.registerSub")}>
      <form onSubmit={submit} noValidate>
        <Field id="name" icon="user" autoComplete="name" label={t("common.fullName")} value={form.name} onChange={set("name")} />
        <Field id="email" type="email" icon="mail" autoComplete="email" label={t("common.email")} value={form.email} onChange={set("email")} dir="ltr" />
        <Field id="pw" type="password" icon="lock" autoComplete="new-password" label={t("common.password")} hint={t("auth.passwordHint")} value={form.pw} onChange={set("pw")} dir="ltr" />
        <Field id="pw2" type="password" icon="lock" autoComplete="new-password" label={t("common.confirmPassword")} value={form.pw2} onChange={set("pw2")} dir="ltr" />
        {err && (
          <p className="error" role="alert">
            {t(err)}
          </p>
        )}
        <Btn type="submit" size="lg" block disabled={busy}>
          {t("auth.submitRegister")}
        </Btn>
      </form>
      <div className="auth-links">
        <Link to={`/login/${role}`}>{t("auth.hasAccount")}</Link>
        <Link to="/role">{t("auth.switchRole")}</Link>
      </div>
    </AuthLayout>
  );
}
