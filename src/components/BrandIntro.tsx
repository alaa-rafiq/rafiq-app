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
    <svg viewBox="0 0 180 180" width="152" height="152">
      <g className="intro-sun" fill="#FFC400"><circle cx="90" cy="76" r="32"/>
        {[0,45,90,135,180].map(angle=><rect key={angle} x="86" y="15" width="8" height="17" rx="4" transform={`rotate(${angle-90} 90 76)`}/>)}</g>
      <path className="intro-embrace" d="M29 87 Q33 141 91 148 Q135 153 154 109 Q126 138 91 116 Q52 96 29 87Z" fill="#F8F7F1"/>
      <path className="intro-embrace" d="M106 107 Q136 84 153 86 Q155 117 132 124Z" fill="#F8F7F1"/>
    </svg><svg viewBox="0 0 260 92" width="216" height="76" aria-hidden="true">
      <text x="130" y="66" textAnchor="middle" className="intro-word">رفيق</text>
    </svg>
  </div>;
}
