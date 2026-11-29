import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { Badge, Btn, BtnLink, Card, Field, Icon, LangSwitch, Logo } from "../components/ui";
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
        <section className="hero hero-wow">
          <div className="rise">
            <span className="eyebrow">
              <Icon name="heart" size={16} /> {t("landing.title")}
            </span>
            <h1>
              {a ? <>أدويتك في <span className="hl">مواعيدها</span>،<br />ومرافقك على علم</> : <>Every dose on <span className="hl">time</span>.<br />Every caregiver in the loop.</>}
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
            <p className="hero-note"><span className="dot" />{a ? "نسخة تجريبية ببيانات خيالية" : "Demo version with fictional data"}</p>
          </div>
          <div className="hero-art rise" style={{ "--i": 2 } as any}>
            <div className="phones" aria-hidden="true">
              <div className="phone back"><img src="/previews/care.webp" width="390" height="775" alt="" /></div>
              <div className="phone front float"><img src="/previews/today.webp" width="390" height="775" alt="" /></div>
            </div>
          </div>
        </section>
        <section className="features hero-gap" aria-label={t("brand.name")}>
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
          <p className="preview-note">{a ? "دي نسخة تجريبية. الإشعارات حاليًا على نفس الجهاز والتطبيق مفتوح، ومعلومات الأدوية لسه بانتظار مراجعة الصيدلي. لا تستخدمها لاتخاذ قرار علاجي." : "Demo version. Notifications work on the same device while the app is open. Medicine information awaits pharmacist review and must not guide treatment decisions."}</p>
        </section>
        <section className="inside-section" aria-labelledby="inside-title">
          <h2 id="inside-title">{a ? "إيه اللي جوه رفيق" : "What is inside RAFIQ"}</h2>
          <div className="inside-grid">
            {([
              ["bell", a ? "تذكير بالجرعات" : "Dose reminders", a ? "إشعار على الجهاز بموعد الجرعة وتنبيه لو فاتت، طالما التطبيق مفتوح. بتحتاجي تسمحي بالإشعارات." : "Device notifications for a dose and a missed-dose alert while the app is open. You need to allow notifications."],
              ["check", a ? "سجل يومي" : "Daily log", a ? "تأكيد بسيط لكل جرعة، وملخص لليوم." : "A simple confirmation for each dose and a summary of the day."],
              ["users", a ? "متابعة مقدم الرعاية" : "Caregiver overview", a ? "صفحة لكل شخص فيها الجرعات والملاحظات والتنبيهات." : "A page per person with doses, notes and flags."],
              ["book", a ? "مكتبة أدوية مصرية" : "Egyptian drug library", a ? "أسماء تجارية متداولة في مصر وصور علب من مواقع الشركات. نسخة أولية." : "Brand names sold in Egypt with pack photos from manufacturer pages. Early draft."],
              ["alert", a ? "تنبيهات التداخل" : "Interaction flags", a ? "أزواج غير مغطاة تظهر \"غير مقيّمة\" ولا تظهر كآمنة." : "Pairs we do not cover show as \"unassessed\", never as safe."],
              ["globe", a ? "عربي وإنجليزي" : "Arabic and English", a ? "واجهة عربية أولًا، بخط واضح وأزرار كبيرة، وثيمات مريحة للعين." : "Arabic-first, clear type, large buttons and eye-friendly themes."]
            ] as [string, string, string][]).map(([ic, ti, de]) => (
              <article className="inside-card" key={ti}>
                <span className="iconwrap"><Icon name={ic} size={26} /></span>
                <h3>{ti}</h3>
                <p>{de}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="trust-section" aria-labelledby="trust-title">
          <span className="iconwrap lg"><Icon name="shield" size={34} /></span>
          <div>
            <h2 id="trust-title">{a ? "الأمان والخصوصية" : "Safety and privacy"}</h2>
            <ul className="ticks-dark">
              {[
                a ? "النسخة الحالية تجريبية وببيانات خيالية. لا تدخل بيانات مريض حقيقي." : "This is a demo with fictional data. Do not enter real patient data.",
                a ? "معلومات الأدوية والتداخلات مسودة بانتظار مراجعة صيدلي أو طبيب، ومش بديل عن رأيهم." : "Medicine and interaction information is a draft awaiting pharmacist or doctor review. It does not replace their advice.",
                a ? "أي حاجة مش مغطاة بتظهر \"غير مقيّمة\"، مش \"آمنة\"." : "Anything we do not cover is shown as \"unassessed\", never as safe.",
                a ? "أنت اللي تحدد مين يشوف بياناتك." : "You decide who can see your data."
              ].map((x) => <li key={x}><Icon name="check" size={18} />{x}</li>)}
            </ul>
          </div>
        </section>
        <section className="faq-section" aria-labelledby="faq-title">
          <h2 id="faq-title">{a ? "أسئلة شائعة" : "Common questions"}</h2>
          {[
            [a ? "هل رفيق بيدي نصايح علاجية؟" : "Does RAFIQ give medical advice?", a ? "لا. رفيق بينظم المواعيد ويعرض معلومات مسودة، والقرار العلاجي دايمًا للطبيب أو الصيدلي." : "No. RAFIQ organizes routines and shows draft information. Treatment decisions stay with the doctor or pharmacist."],
            [a ? "هل التذكير بيوصل لمقدم الرعاية؟" : "Are reminders sent to the caregiver?", a ? "لسه. الإشعارات بتظهر على نفس الجهاز طالما التطبيق مفتوح. الإرسال لهاتف مقدم الرعاية والتنبيه والتطبيق مقفول محتاجين خادم إشعارات مش موجود في النسخة التجريبية." : "Not yet. Notifications appear on the same device while the app is open. Sending to a caregiver's phone, or alerting when the app is closed, needs a push server the demo does not have."],
            [a ? "الأدوية دي مصرية؟" : "Are these medicines sold in Egypt?", a ? "المكتبة مبنية على أسماء تجارية متداولة في مصر، ولسه محتاجة مراجعة صيدلي." : "The library is built on brand names sold in Egypt and still needs pharmacist review."],
            [a ? "أقدر أستخدمه بدل ما أسجل؟" : "Can I try it without signing up?", a ? "أيوه. النسخة التجريبية بتفتح من غير تسجيل ببيانات خيالية." : "Yes. The demo opens without sign-up and uses fictional data."]
          ].map(([q, ans]) => (
            <details className="faq" key={q}><summary>{q}</summary><p>{ans}</p></details>
          ))}
        </section>
        <section className="cta-band">
          <h2>{a ? "ابدأ يوم أهدى النهاردة" : "Start a calmer day today"}</h2>
          <p>{a ? "جرّب النسخة التجريبية ببيانات خيالية، من غير تسجيل." : "Try the demo with fictional data. No sign-up."}</p>
          <BtnLink to="/role" size="lg">{t("landing.start")} <Icon name="arrow" size={22} /></BtnLink>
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
                <BtnLink to={`/login/${role}`}>{t("auth.enterDemo")}</BtnLink>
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
        <div className="art-wrap auth-phone" aria-hidden="true">
          <img src="/previews/today.webp" width="390" height="775" alt="" />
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
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (userId && role) nav(`/${role}`, { replace: true });
  }, [userId, role, nav]);

  if (!role) return <Navigate to="/role" replace />;

  const enter = async () => {
    setBusy(true);
    // Demo build: synthetic accounts only. No credentials are collected,
    // stored, or sent anywhere; signIn selects a fictional demo profile.
    await signIn("demo@rafiq.app", "demo", role);
    setBusy(false);
    nav(`/${role}`);
  };

  return (
    <AuthLayout role={role} title={t(role === "patient" ? "auth.loginPatient" : "auth.loginCaregiver")} sub={t("auth.loginSub")}>
      <p className="notice">
        <Icon name="info" size={20} />
        {t("auth.demoNotice")}
      </p>
      <Btn size="lg" block disabled={busy} onClick={enter}>
        <Icon name="arrow" size={22} />
        {t("auth.enterDemo")}
      </Btn>
      <div className="auth-links">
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
  const [busy, setBusy] = useState(false);

  if (!role) return <Navigate to="/role" replace />;

  const enter = async () => {
    setBusy(true);
    // Demo build: synthetic accounts only. No personal data is collected
    // or stored; signUp selects a fictional demo profile for the role.
    await signUp(role);
    setBusy(false);
    nav(`/${role}`);
  };

  return (
    <AuthLayout role={role} title={t(role === "patient" ? "auth.registerPatient" : "auth.registerCaregiver")} sub={t("auth.registerSub")}>
      <p className="notice">
        <Icon name="info" size={20} />
        {t("auth.demoNotice")}
      </p>
      <Btn size="lg" block disabled={busy} onClick={enter}>
        <Icon name="arrow" size={22} />
        {t("auth.enterDemo")}
      </Btn>
      <div className="auth-links">
        <Link to="/role">{t("auth.switchRole")}</Link>
      </div>
    </AuthLayout>
  );
}
