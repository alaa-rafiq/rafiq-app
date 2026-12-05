import { useEffect, useState } from "react";

export function BrandIntro() {
  const [visible, setVisible] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !sessionStorage.getItem("rafiq.intro.seen"));
  useEffect(() => {
    if (!visible) return;
    sessionStorage.setItem("rafiq.intro.seen", "1");
    const timer = window.setTimeout(() => setVisible(false), 1750);
    return () => window.clearTimeout(timer);
  }, [visible]);
  if (!visible) return null;
  return <div className="brand-intro" aria-hidden="true">
    <div className="intro-mark">
      <span className="intro-halo" />
      <svg viewBox="0 0 40 40" width="116" height="116">
        <g className="intro-sun">
          <circle cx="20" cy="20" r="19" fill="#E4F1EF"/>
          <circle cx="20" cy="20" r="13" fill="#FFC400"/>
          <path d="M20 27.5s-7.5-4.6-7.5-9.7a4.2 4.2 0 0 1 7.5-2.5 4.2 4.2 0 0 1 7.5 2.5c0 5.1-7.5 9.7-7.5 9.7z" fill="#17666A"/>
        </g>
      </svg>
    </div>
    <div className="intro-name">رَفِيق</div>
    <div className="intro-tag">RAFIQ</div>
  </div>;
}
