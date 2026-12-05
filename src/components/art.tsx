export function SunArt() {
  return (
    <svg viewBox="0 0 200 200" className="sun-art" aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="98" fill="#FFFFFF" opacity=".06" />
      <circle cx="100" cy="100" r="70" fill="#FFFFFF" opacity=".09" />
      <circle cx="100" cy="100" r="42" fill="#FFC400" />
    </svg>
  );
}


export function MoonArt() {
  return (
    <svg viewBox="0 0 200 200" className="sun-art" aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="98" fill="#FFFFFF" opacity=".06" />
      <circle cx="100" cy="100" r="70" fill="#FFFFFF" opacity=".09" />
      <circle cx="100" cy="100" r="54" fill="#F3E7BF" opacity=".16" />
      <path d="M 100 58 A 42 42 0 1 0 100 142 A 48 48 0 1 1 100 58 Z" fill="#F3E7BF" />
      <path d="M 140 52 l 3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" fill="#FFFFFF" opacity=".85" />
      <path d="M 152 96 l 2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" fill="#FFFFFF" opacity=".6" />
    </svg>
  );
}

export function DoneArt() {
  return (
    <svg viewBox="0 0 160 160" className="done-art" aria-hidden="true" focusable="false">
      <circle cx="80" cy="80" r="70" fill="#E4F1EF" />
      <circle cx="80" cy="80" r="50" fill="#17666A" />
      <path d="M58 82l15 15 30-32" fill="none" stroke="#FFC400" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="132" cy="30" r="9" fill="#FFC400" />
      <circle cx="26" cy="124" r="6" fill="#FFC400" opacity=".7" />
      <circle cx="136" cy="130" r="5" fill="#17666A" opacity=".4" />
    </svg>
  );
}

// Original bundle illustration: an older adult and a companion, arm around shoulder.
// M1 keeps it for the auth panel; the landing hero is replaced by the new brand artwork.
export function CompanionArt() {
  return (
    <svg viewBox="0 0 520 440" className="art" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="skyg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E4F1EF" />
          <stop offset="1" stopColor="#F8F7F1" />
        </linearGradient>
      </defs>
      <rect width="520" height="440" rx="44" fill="url(#skyg)" />
      <circle cx="415" cy="96" r="104" fill="#FFC400" opacity=".10" />
      <circle cx="415" cy="96" r="76" fill="#FFC400" opacity=".18" />
      <circle cx="415" cy="96" r="48" fill="#FFC400" />
      <path d="M0 352c110-38 200-6 290-22s170-8 230-26v136H0z" fill="#17666A" opacity=".14" />
      <path d="M0 392c96-30 196 0 312-14 92-11 150 4 208-6v68H0z" fill="#17666A" opacity=".26" />
      <g fill="#17666A">
        <path d="M44 392c-8-44 4-80 30-104-4 46 6 74-6 104z" opacity=".85" />
        <path d="M72 392c4-34 20-58 48-72-10 32-12 50-24 72z" opacity=".6" />
      </g>
      <g fill="#17666A" opacity=".7">
        <path d="M470 400c-6-34 6-62 28-82-2 38 4 58-4 82z" />
      </g>
      <path d="M64 440v-60c0-52 44-78 104-78s104 26 104 78v60z" fill="#17666A" />
      <path d="M146 300h40v24c-12 12-28 12-40 0z" fill="#E9B98F" />
      <circle cx="166" cy="236" r="56" fill="#F1C9A5" />
      <path d="M110 232c-6-62 40-84 80-76 38 8 48 44 38 78-12-30-36-42-64-40-26 2-42 16-54 38z" fill="#F4F1EA" />
      <g fill="none" stroke="#1F2A2B" strokeWidth="4" strokeLinecap="round">
        <circle cx="144" cy="244" r="15" />
        <circle cx="188" cy="244" r="15" />
        <path d="M159 243h14" />
        <path d="M148 272c10 11 26 11 36 0" />
      </g>
      <circle cx="144" cy="244" r="3.5" fill="#1F2A2B" />
      <circle cx="188" cy="244" r="3.5" fill="#1F2A2B" />
      <path d="M236 440v-46c0-44 40-68 92-68s92 24 92 68v46z" fill="#FFC400" />
      <path d="M308 324h40v22c-12 11-28 11-40 0z" fill="#C98F5F" />
      <circle cx="328" cy="268" r="50" fill="#E7B400" />
      <path d="M278 262c-6-52 28-70 54-68 30 2 52 24 46 66-10-26-30-36-52-36-22 0-38 10-48 38z" fill="#2E2420" />
      <g fill="none" stroke="#1F2A2B" strokeWidth="4" strokeLinecap="round">
        <path d="M310 284c9 10 24 10 33 0" />
      </g>
      <circle cx="311" cy="262" r="3.5" fill="#1F2A2B" />
      <circle cx="346" cy="262" r="3.5" fill="#1F2A2B" />
      <path d="M254 372c-30 6-52 4-74-12" stroke="#E7B400" strokeWidth="24" strokeLinecap="round" fill="none" />
      <circle cx="246" cy="160" r="34" fill="#FFFFFF" opacity=".9" />
      <path
        d="M246 182s-22-13.5-22-28.5a12.4 12.4 0 0 1 22-7.3 12.4 12.4 0 0 1 22 7.3c0 15-22 28.5-22 28.5z"
        fill="#17666A"
      />
    </svg>
  );
}

// Drawn pack card for the drug library. Renders a real photo when one exists
// (caregiver-taken box photo), otherwise a calm drawn placeholder keyed by
// pack color + dosage form, so real photos drop in later with no rework.
export function PackArt({
  color = "#17666A",
  form = "tablet",
  photo,
  size = 64,
}: {
  color?: string;
  form?: string;
  photo?: string | null;
  size?: number;
}) {
  const h = Math.round(size * 0.75);
  if (photo) return <img className="pack-art" src={photo} alt="" width={size} height={h} loading="lazy" />;
  return (
    <svg className="pack-art" viewBox="0 0 64 48" width={size} height={h} aria-hidden="true">
      <rect x="2" y="4" width="60" height="40" rx="8" fill={color} />
      <rect x="2" y="4" width="60" height="13" rx="6.5" fill="#ffffff" opacity="0.16" />
      {form === "capsule" && (
        <g transform="rotate(-28 32 27)">
          <rect x="19" y="21" width="26" height="12" rx="6" fill="#F8F7F1" />
          <rect x="32" y="21" width="13" height="12" rx="6" fill="#FFC400" />
        </g>
      )}
      {form === "patch" && (
        <g>
          <rect x="20" y="15" width="24" height="24" rx="5" fill="#F8F7F1" />
          <rect x="24.5" y="19.5" width="15" height="15" rx="3" fill="none" stroke={color} strokeWidth="2" strokeDasharray="3 3" />
        </g>
      )}
      {form === "infusion" && (
        <g fill="#F8F7F1">
          <rect x="28" y="8" width="8" height="4" rx="2" />
          <rect x="24" y="13" width="16" height="20" rx="4" />
          <rect x="30" y="33" width="4" height="8" />
        </g>
      )}
      {form !== "capsule" && form !== "patch" && form !== "infusion" && (
        <g>
          <circle cx="32" cy="27" r="9" fill="#F8F7F1" />
          <rect x="23" y="26" width="18" height="2.4" fill={color} />
        </g>
      )}
    </svg>
  );
}
