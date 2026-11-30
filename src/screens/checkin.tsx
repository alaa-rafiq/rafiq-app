import { useState } from "react";
import { useLang } from "../i18n";
import { db } from "../data/db";
import { useAsync } from "../lib/hooks";
import { Badge, Btn, Card, Icon, Skel } from "../components/ui";

// Monthly caregiver check-in. Original wording, answered by the caregiver from daily observation.
// It is a monitoring record, not a test, not an MMSE, and not a diagnosis. Draft until a doctor reviews it.

type Q = { id: string; ar: string; en: string };
type Section = { id: string; ar: string; en: string; qs: Q[] };

export const SECTIONS: Section[] = [
  {
    id: "daily",
    ar: "الحياة اليومية",
    en: "Daily living",
    qs: [
      { id: "wash", ar: "الاستحمام والنظافة الشخصية", en: "Washing and personal care" },
      { id: "dress", ar: "لبس الهدوم", en: "Getting dressed" },
      { id: "toilet", ar: "استخدام الحمام", en: "Using the toilet" },
      { id: "move", ar: "التنقل جوه البيت", en: "Moving around the home" },
      { id: "eat", ar: "الأكل لوحده", en: "Eating without help" },
      { id: "meds", ar: "تذكّر مواعيد الأدوية", en: "Remembering medicine times" },
    ],
  },
  {
    id: "memory",
    ar: "الذاكرة والانتباه",
    en: "Memory and attention",
    qs: [
      { id: "date", ar: "بيلخبط في اليوم أو التاريخ", en: "Mixes up the day or date" },
      { id: "place", ar: "بيتلخبط في المكان اللي هو فيه", en: "Gets confused about where they are" },
      { id: "faces", ar: "بينسى أسماء أو وشوش المقربين", en: "Forgets names or faces of close people" },
      { id: "recent", ar: "بينسى حاجات حصلت النهارده أو إمبارح", en: "Forgets things from today or yesterday" },
      { id: "repeat", ar: "بيكرر نفس السؤال", en: "Repeats the same question" },
    ],
  },
  {
    id: "mood",
    ar: "المزاج والسلوك",
    en: "Mood and behaviour",
    qs: [
      { id: "sleep", ar: "اضطراب النوم", en: "Disturbed sleep" },
      { id: "restless", ar: "قلق أو عصبية", en: "Restlessness or irritability" },
      { id: "low", ar: "حزن أو انسحاب من الناس", en: "Low mood or withdrawing from people" },
      { id: "wander", ar: "بيتمشى أو بيخرج من غير هدف", en: "Wanders without a purpose" },
      { id: "appetite", ar: "تغيّر في الشهية", en: "Change in appetite" },
    ],
  },
];

const CHOICES: { v: number; ar: string; en: string }[] = [
  { v: 0, ar: "مفيش مشكلة", en: "No problem" },
  { v: 1, ar: "أحيانًا", en: "Sometimes" },
  { v: 2, ar: "كتير أو بمساعدة", en: "Often or needs help" },
];

export const sectionMax = (s: Section) => s.qs.length * 2;
export const sectionScore = (s: Section, answers: Record<string, number>) => s.qs.reduce((n, q) => n + (answers[q.id] ?? 0), 0);

async function loadCheckins(pid: string) {
  const r = await db.from("checkins").select("id, checkin_date, answers, notes").eq("patient_profile_id", pid).order("checkin_date", { ascending: true });
  if (r.error) throw r.error;
  return (r.data ?? []) as { id: string; checkin_date: string; answers: Record<string, number>; notes: string | null }[];
}

function Chart({ rows, a }: { rows: { checkin_date: string; answers: Record<string, number> }[]; a: boolean }) {
  const last = rows.slice(-8);
  const W = 560;
  const H = 200;
  const pad = { l: 40, r: 36, t: 14, b: 30 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const colors = ["#17666a", "#d9a400", "#81796b"];
  const x = (i: number) => pad.l + (last.length === 1 ? iw / 2 : (iw * i) / (last.length - 1));
  const fmt = (d: string) => new Intl.DateTimeFormat(a ? "ar-EG" : "en-GB", { month: "short", day: "numeric" }).format(new Date(d));
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={a ? "رسم يوضح نتيجة كل قسم عبر الشهور" : "Chart of each section's total over the months"} style={{ width: "100%", height: "auto", direction: "ltr" }}>
        {[0, 50, 100].map((p) => {
          const y = pad.t + ih - (ih * p) / 100;
          return (
            <g key={p}>
              <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="#e6e0d3" />
              <text x={pad.l - 6} y={y + 4} fontSize="11" textAnchor="end" fill="#645e52">
                {p}%
              </text>
            </g>
          );
        })}
        {SECTIONS.map((s, si) => {
          const pts = last.map((r, i) => [x(i), pad.t + ih - (ih * sectionScore(s, r.answers)) / sectionMax(s)] as const);
          return (
            <g key={s.id}>
              <polyline fill="none" stroke={colors[si]} strokeWidth="3" strokeLinejoin="round" points={pts.map((p) => p.join(",")).join(" ")} />
              {pts.map((p, i) => (
                <circle key={i} cx={p[0]} cy={p[1]} r="4.5" fill={colors[si]} />
              ))}
            </g>
          );
        })}
        {last.map((r, i) => (
          <text key={r.checkin_date + i} x={x(i)} y={H - 8} fontSize="11" textAnchor="middle" fill="#645e52">
            {fmt(r.checkin_date)}
          </text>
        ))}
      </svg>
      <ul className="legend" style={{ display: "flex", gap: 16, flexWrap: "wrap", listStyle: "none", padding: 0, margin: "8px 0 0" }}>
        {SECTIONS.map((s, si) => (
          <li key={s.id} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 14, height: 14, borderRadius: 7, background: colors[si], display: "inline-block" }} />
            {a ? s.ar : s.en}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CheckinPanel({ patientId }: { patientId: string }) {
  const { lang } = useLang();
  const a = lang === "ar";
  const { data, loading, error, reload } = useAsync(() => loadCheckins(patientId), [patientId]);
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const total = SECTIONS.reduce((n, s) => n + s.qs.length, 0);
  const done = Object.keys(answers).length;
  const rows = data ?? [];
  const fmtLong = (d: string) => new Intl.DateTimeFormat(a ? "ar-EG" : "en-GB", { dateStyle: "long" }).format(new Date(d));
  const latest = rows[rows.length - 1];
  const now = new Date();
  const thisMonth = latest && new Date(latest.checkin_date).getMonth() === now.getMonth() && new Date(latest.checkin_date).getFullYear() === now.getFullYear();

  async function save() {
    setBusy(true);
    setErr(false);
    const res = await db.from("checkins").insert({ patient_profile_id: patientId, answers, notes: notes.trim() || null });
    setBusy(false);
    if (res.error) return setErr(true);
    setOpen(false);
    setAnswers({});
    setNotes("");
    reload();
  }

  return (
    <>
      <p className="notice" role="note">
        <Icon name="info" size={20} />
        {a
          ? "للمتابعة بس، مش تشخيص ومش اختبار طبي. دي أسئلة بتجاوب عليها من ملاحظتك اليومية، والنتيجة مسودة لم يراجعها طبيب. خدها معاك للدكتور وهو اللي يقيّمها."
          : "For monitoring only. This is not a diagnosis or a medical test. You answer from what you see day to day. The result is a draft that no doctor has reviewed. Take it to the doctor, who decides what it means."}
      </p>
      <Card>
        <h2>
          <Icon name="chart" size={22} />
          {a ? "المتابعة الشهرية" : "Monthly check-in"}
        </h2>
        {loading && <Skel h={80} />}
        {error && (
          <p className="error" role="alert">
            {a ? "تعذّر التحميل. حاول تاني." : "Could not load. Please try again."}
          </p>
        )}
        {!loading && !error && (
          <p className="muted">
            {latest
              ? a
                ? `آخر متابعة: ${fmtLong(latest.checkin_date)}. ${thisMonth ? "اتعملت متابعة الشهر ده." : "لسه ما اتعملتش متابعة الشهر ده."}`
                : `Last check-in: ${fmtLong(latest.checkin_date)}. ${thisMonth ? "Done for this month." : "Not done yet this month."}`
              : a
                ? "لسه ما اتعملتش أي متابعة. ابدأ أول واحدة، وهتاخد دقيقتين تقريبًا."
                : "No check-ins yet. Start the first one. It takes about two minutes."}
          </p>
        )}
        {!open && (
          <Btn onClick={() => setOpen(true)}>
            <Icon name="plus" size={20} />
            {a ? "ابدأ متابعة جديدة" : "Start a new check-in"}
          </Btn>
        )}
      </Card>

      {open && (
        <Card className="gap">
          <Badge tone="yellow" icon="info">
            {a ? "مسودة بانتظار مراجعة الطبيب" : "Draft, pending doctor review"}
          </Badge>
          <p className="muted">{a ? "اختار الأقرب لحال الشهر اللي فات." : "Choose what fits the past month best."}</p>
          {SECTIONS.map((s) => (
            <fieldset className="field" key={s.id} style={{ marginTop: 20 }}>
              <legend>
                <h3 style={{ margin: 0 }}>{a ? s.ar : s.en}</h3>
              </legend>
              {s.qs.map((q) => (
                <div key={q.id} role="radiogroup" aria-label={a ? q.ar : q.en} style={{ marginBottom: 18 }}>
                  <p style={{ margin: "0 0 8px", fontWeight: 700 }}>{a ? q.ar : q.en}</p>
                  <div className="seg">
                    {CHOICES.map((c) => (
                      <button
                        type="button"
                        key={c.v}
                        role="radio"
                        aria-checked={answers[q.id] === c.v}
                        className={`seg-btn${answers[q.id] === c.v ? " on" : ""}`}
                        onClick={() => setAnswers((p) => ({ ...p, [q.id]: c.v }))}
                      >
                        {a ? c.ar : c.en}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </fieldset>
          ))}
          <div className="field">
            <label htmlFor="ck-notes">{a ? "ملاحظاتك (اختياري)" : "Your notes (optional)"}</label>
            <textarea
              id="ck-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              maxLength={1000}
              style={{ width: "100%", font: "inherit", padding: 14, border: "2px solid var(--taupe)", borderRadius: 18 }}
            />
          </div>
          {err && (
            <p className="error" role="alert">
              {a ? "ما اتحفظش. حاول تاني." : "Could not save. Please try again."}
            </p>
          )}
          <p className="muted">{a ? `جاوبت على ${done} من ${total}` : `Answered ${done} of ${total}`}</p>
          <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
            <Btn disabled={busy || done < total} onClick={save}>
              {busy ? (a ? "جارٍ الحفظ…" : "Saving…") : a ? "احفظ المتابعة" : "Save check-in"}
            </Btn>
            <Btn variant="ghost" onClick={() => setOpen(false)}>
              {a ? "إلغاء" : "Cancel"}
            </Btn>
          </div>
        </Card>
      )}

      {rows.length > 0 && (
        <Card className="gap">
          <h2>
            <Icon name="activity" size={22} />
            {a ? "على مدار الشهور" : "Over the months"}
          </h2>
          <p className="muted">
            {a
              ? "الخط الأعلى معناه صعوبات أكتر في القسم ده في الشهر ده. الأرقام بتوصف اللي لاحظته بس، وما بتقولش حاجة عن التشخيص."
              : "A higher point means more difficulty in that section that month. The numbers only describe what you observed. They say nothing about a diagnosis."}
          </p>
          {rows.length > 1 ? <Chart rows={rows} a={a} /> : <p className="muted">{a ? "الرسم هيظهر بعد ثاني متابعة." : "The chart appears after the second check-in."}</p>}
        </Card>
      )}

      {rows.length > 0 && (
        <Card className="gap">
          <h2>{a ? "المتابعات السابقة" : "Past check-ins"}</h2>
          <ul className="list">
            {[...rows].reverse().map((r) => (
              <li key={r.id} style={{ display: "block" }}>
                <button type="button" className="seg-btn" aria-expanded={openId === r.id} onClick={() => setOpenId(openId === r.id ? null : r.id)}>
                  <Icon name="calendar" size={18} />
                  {fmtLong(r.checkin_date)}
                </button>
                {openId === r.id && (
                  <div style={{ marginTop: 12 }}>
                    <ul className="list">
                      {SECTIONS.map((s) => (
                        <li key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                          <strong>{a ? s.ar : s.en}</strong>
                          <span>
                            {sectionScore(s, r.answers)} {a ? "من" : "of"} {sectionMax(s)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {r.notes && <p style={{ whiteSpace: "pre-wrap" }}>{r.notes}</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
