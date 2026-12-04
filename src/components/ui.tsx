import { useEasy } from "../lib/easy";
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";
export { Icon } from "./Icon";
import { useLang } from "../i18n";

export const btnClass = (variant = "primary", size = "md", block?: boolean, extra = "") =>
  `btn btn-${variant}${size !== "md" ? ` btn-${size}` : ""}${block ? " btn-block" : ""} ${extra}`.trim();

export function Btn({
  variant = "primary",
  size = "md",
  block,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; size?: string; block?: boolean }) {
  return <button className={btnClass(variant, size, block, className)} {...rest} />;
}

export function BtnLink({
  to,
  variant = "primary",
  size = "md",
  block,
  children,
}: {
  to: string;
  variant?: string;
  size?: string;
  block?: boolean;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={btnClass(variant, size, block)}>
      {children}
    </Link>
  );
}

export function Card({
  children,
  className = "",
  tone = "default",
  ...rest
}: { children: ReactNode; className?: string; tone?: string } & Record<string, unknown>) {
  return (
    <section className={`card card-${tone} ${className}`.trim()} {...(rest as any)}>
      {children}
    </section>
  );
}

export function Badge({ tone = "yellow", icon, children }: { tone?: string; icon?: string; children: ReactNode }) {
  return (
    <span className={`badge b-${tone}`}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  id,
  icon,
  type,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; icon?: string }) {
  const { t } = useLang();
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {hint && <span className="hint"> ({hint})</span>}
      </label>
      <div className={`input-wrap${icon ? " has-icon" : ""}${isPassword ? " has-toggle" : ""}`}>
        {icon && <Icon name={icon} size={22} className="input-icon" />}
        <input id={id} type={isPassword && show ? "text" : type} {...rest} />
        {isPassword && (
          <button type="button" className="input-toggle" onClick={() => setShow(!show)} aria-pressed={show}>
            <Icon name={show ? "eyeOff" : "eye"} size={20} />
            <span>{t(show ? "auth.hide" : "auth.show")}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function Logo({ to = "/", light = false, brain = true }: { to?: string; light?: boolean; brain?: boolean }) {
  const { t } = useLang();
  return (
    <Link to={to} className={`logo${light ? " logo-light" : ""}`} aria-label={t("brand.name")}>
      {brain ? (
        <img className="logo-brain" src={light ? "/logo-brain-light.svg?v=3" : "/logo-brain.svg?v=3"} width="44" height="46" alt="" />
      ) : (
        <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="19" fill="var(--mint)" />
          <circle cx="20" cy="20" r="13" fill="var(--yellow)" />
          <path
            d="M20 27.5s-7.5-4.6-7.5-9.7a4.2 4.2 0 0 1 7.5-2.5 4.2 4.2 0 0 1 7.5 2.5c0 5.1-7.5 9.7-7.5 9.7z"
            fill="var(--teal)"
          />
        </svg>
      )}
      <span>{t("brand.name")}</span>
    </Link>
  );
}

export function LangSwitch() {
  const { lang, t, setLang } = useLang();
  return (
    <div className="lang" role="group" aria-label={t("common.language")}>
      <button className={lang === "ar" ? "on" : ""} aria-pressed={lang === "ar"} onClick={() => setLang("ar")} lang="ar">
        العربية
      </button>
      <button className={lang === "en" ? "on" : ""} aria-pressed={lang === "en"} onClick={() => setLang("en")} lang="en">
        English
      </button>
    </div>
  );
}

export function EasyToggle() {
  const { t } = useLang();
  const [on, set] = useEasy();
  return (
    <button type="button" className={"easy-toggle" + (on ? " on" : "")} aria-pressed={on} onClick={() => set(!on)}>
      <Icon name="sun" size={22} />
      <span>{t("easy.label")}</span>
      <span className="easy-state">{on ? t("settings.on") : t("settings.off")}</span>
    </button>
  );
}

export function ProgressRing({
  value,
  max,
  size = 120,
  children,
}: {
  value: number;
  max: number;
  size?: number;
  children?: ReactNode;
}) {
  const c = 2 * Math.PI * 42;
  const r = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${value}/${max}`}>
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <circle className="ring-track" cx="50" cy="50" r={42} />
        <circle
          className="ring-fill"
          cx="50"
          cy="50"
          r={42}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - r)}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const letter = (name || "?").trim().replace(/[(（].*$/, "").trim().charAt(0).toUpperCase();
  return (
    <span className={`avatar avatar-${size}`} aria-hidden="true">
      {letter}
    </span>
  );
}

export function Empty({ icon, title, text, children }: { icon: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={34} />
      </span>
      <h2>{title}</h2>
      {text && <p className="muted">{text}</p>}
      {children}
    </div>
  );
}

export function PageHead({ title, sub, icon }: { title: string; sub?: string; icon?: string }) {
  return (
    <header className="page-head rise">
      {icon && (
        <span className="iconwrap">
          <Icon name={icon} size={28} />
        </span>
      )}
      <div>
        <h1>{title}</h1>
        {sub && <p className="lead muted">{sub}</p>}
      </div>
    </header>
  );
}

export function Spinner() {
  const { t } = useLang();
  return (
    <div className="center-msg" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{t("common.loading")}</span>
    </div>
  );
}

export function Skel({ h = 120 }: { h?: number }) {
  return <div className="skel" style={{ height: h }} aria-hidden="true" />;
}

const STATUS_STYLE: Record<string, [string, string]> = {
  taken: ["ok", "check"],
  missed: ["bad", "x"],
  skipped: ["info", "arrow"],
  upcoming: ["info", "clock"],
  overdue: ["warn", "alert"],
};

export function StatusBadge({ state }: { state: string }) {
  const { t } = useLang();
  const [tone, icon] = STATUS_STYLE[state] ?? ["info", "clock"];
  return (
    <Badge tone={tone} icon={icon}>
      {t(`today.${state}`)}
    </Badge>
  );
}
