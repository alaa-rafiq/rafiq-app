import { useState } from "react";
import { useLang } from "../i18n";
import { db } from "../data/db";
import { useAsync } from "../lib/hooks";
import { getPatientMeds, searchDrugs } from "../lib/api";
import { drugNameCandidates, matchesAllergy } from "../lib/safety";
import { Badge, Btn, Card, Empty, Icon, PageHead, Skel } from "../components/ui";
import acb from "../data/acb.json";
import seedBase from "../data/seed-base.json";
import { analyzeDrugPairs } from "../lib/ixvoice";

type Allergy = { id: string; substance: string; note: string | null };

const ACB_SCORES = acb.scores as Record<string, number>;
const DEFINITE = 2; // the ACB scale calls scores of 2 or 3 "definite anticholinergics"

export function useAllergies(patientId: string) {
  return useAsync(async () => {
    const res = await db.from("patient_allergies").select("*").eq("patient_profile_id", patientId).order("created_at");
    if (res.error) throw res.error;
    return (res.data ?? []) as Allergy[];
  }, [patientId]);
}

const fmtDay = (a: boolean) => (d: string) =>
  new Intl.DateTimeFormat(a ? "ar-EG" : "en-GB", { dateStyle: "long" }).format(new Date(d + "T00:00:00"));

export function SafetyPanel({ patientId }: { patientId: string }) {
  const { lang } = useLang();
  const a = lang === "ar";
  const dateOf = fmtDay(a);
  const library = useAsync(() => searchDrugs(""), []);
  const meds = useAsync(async () => getPatientMeds(patientId), [patientId]);
  const allergies = useAllergies(patientId);
  const [substance, setSubstance] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  const medList = (meds.data ?? []) as any[];
  const interactionReport = analyzeDrugPairs(medList.map((m) => String(m.drug_id)));
  const interactionSourceById = new Map((seedBase as any).interaction_sources.map((source: any) => [source.id, source]));
  const nameOf = (drugId: string) => {
    if (String(drugId).startsWith("custom:")) return String(drugId).slice(7);
    return library.data?.drugs.find((d: any) => d.id === drugId)?.generic_name ?? drugId;
  };
  const libDrug = (drugId: string) => library.data?.drugs.find((d: any) => d.id === drugId);
  const classesOf = (drugId: string) =>
    String(libDrug(drugId)?.drug_class ?? "")
      .split("+")
      .map((c) => c.trim())
      .filter(Boolean);

  // Allergy conflicts: recorded allergy vs any active med's known names.
  const conflicts: { allergy: Allergy; drugId: string }[] = [];
  for (const al of allergies.data ?? [])
    for (const m of medList)
      if (matchesAllergy(al.substance, drugNameCandidates(library.data, m.drug_id))) conflicts.push({ allergy: al, drugId: m.drug_id });

  // Duplicate therapy: same active ingredient, or same drug class, among active library meds.
  const byIngredient = new Map<string, string[]>();
  const byClass = new Map<string, string[]>();
  for (const m of medList) {
    const d = libDrug(m.drug_id);
    if (!d) continue;
    const ing = String(d.active_ingredient ?? "").toLowerCase().trim();
    if (ing) byIngredient.set(ing, [...(byIngredient.get(ing) ?? []), m.drug_id]);
    for (const c of classesOf(m.drug_id)) byClass.set(c, [...(byClass.get(c) ?? []), m.drug_id]);
  }
  const dupIngredient = [...byIngredient.values()].filter((v) => v.length > 1);
  const dupClass = [...byClass.entries()].filter(([, v]) => v.length > 1);
  const chei = medList.some((m: any) => classesOf(m.drug_id).includes("Cholinesterase inhibitor"));
  const definiteAnti = medList.filter((m: any) => (ACB_SCORES[m.drug_id] ?? 0) >= DEFINITE);
  const customCount = medList.filter((m: any) => String(m.drug_id).startsWith("custom:")).length;

  // Anticholinergic burden from the published ACB scale.
  const scored = medList.filter((m: any) => ACB_SCORES[m.drug_id] != null);
  const unrated = medList.filter((m: any) => ACB_SCORES[m.drug_id] == null && !String(m.drug_id).startsWith("custom:"));
  const total = scored.reduce((n: number, m: any) => n + (ACB_SCORES[m.drug_id] ?? 0), 0);

  async function addAllergy(e: any) {
    e.preventDefault();
    if (!substance.trim()) return;
    setBusy(true);
    setErr(false);
    const res = await db
      .from("patient_allergies")
      .insert({ patient_profile_id: patientId, substance: substance.trim(), note: note.trim() || null });
    setBusy(false);
    if (res.error) return setErr(true);
    setSubstance("");
    setNote("");
    allergies.reload();
  }

  async function removeAllergy(id: string) {
    const res = await db.from("patient_allergies").delete().eq("id", id);
    if (!res.error) allergies.reload();
  }

  return (
    <>
      <PageHead
        title={a ? "سلامة الأدوية" : "Medication safety"}
        sub={a ? "تنبيهات مسودة من بيانات الأدوية المسجلة" : "Draft alerts from the recorded medication data"}
        icon="shield"
      />
      <p className="notice" role="note">
        <Icon name="info" size={20} />
        {a
          ? "معلومات إرشادية، اسأل الصيدلي أو الطبيب"
          : "For guidance only. Ask a pharmacist or doctor."}
      </p>

      <Card tone={interactionReport.flagged.length ? "bad" : undefined}>
        <h2>
          <Icon name="alert" size={22} />
          {a ? "مراجعة التداخلات بين أدويتك" : "Drug interaction review"}
        </h2>
        <Badge tone="yellow" icon="clock">
          {a ? "مراجعة أولية من قاعدة البيانات — يلزم اعتماد صيدلي" : "Preliminary database check — pharmacist review required"}
        </Badge>
        {meds.loading ? <Skel h={64} /> : medList.length < 2 ? (
          <p className="muted gap">{a ? "ضيف دوائين أو أكتر عشان نقدر نراجع التركيبات بينهم." : "Add at least two medicines to review combinations."}</p>
        ) : (
          <>
            {interactionReport.flagged.length > 0 ? (
              <ul className="stack gap">
                {interactionReport.flagged.map(({ a: aid, b: bid, row }: any) => {
                  const src: any = interactionSourceById.get(row.source_id);
                  const level = row.severity === "major" ? (a ? "تداخل مهم" : "Major interaction") : row.severity === "moderate" ? (a ? "تداخل متوسط" : "Moderate interaction") : row.severity === "minor" ? (a ? "تداخل بسيط" : "Minor interaction") : (a ? "تحذير بالنشرة" : "Label warning");
                  return (
                    <li key={row.id} className="stack gap">
                      <div className="row" style={{ justifyContent: "space-between" }}>
                        <strong><bdi>{nameOf(aid)}</bdi> + <bdi>{nameOf(bid)}</bdi></strong>
                        <Badge tone={row.severity === "major" ? "bad" : "warn"}>{level}</Badge>
                      </div>
                      <p>{a ? (row.description_ar ?? "التفاصيل العلمية للتداخل متاحة في المصدر باللغة الإنجليزية.") : row.description}</p>
                      {(a ? row.management_ar : row.management) && <p><strong>{a ? "التصرف المقترح:" : "Suggested action:"}</strong> {a ? row.management_ar : row.management}</p>}
                      {src?.url && <p className="muted">{a ? "المصدر:" : "Source:"} <a href={src.url} target="_blank" rel="noreferrer">{src.name}</a></p>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted gap">{a ? "مفيش تداخل إيجابي مسجل بين التركيبات اللي اتراجعت في قاعدة البيانات." : "No positive interaction record was found among the combinations assessed in this database."}</p>
            )}
            <p className="muted gap">
              {a
                ? `عدد التركيبات غير المُقيّمة: ${interactionReport.unassessed.length} من ${interactionReport.total}. وعدم وجود سجل لا يعني إن التركيبة آمنة.`
                : `Unassessed combinations: ${interactionReport.unassessed.length} of ${interactionReport.total}. No record does not mean a combination is safe.`}
            </p>
            {customCount > 0 && <p className="muted gap">{a ? `${customCount} دواء متسجل بالاسم فقط ومش داخل في فحص التداخلات.` : `${customCount} custom medicine(s) saved by name only are not included in the interaction check.`}</p>}
          </>
        )}
      </Card>

      <Card>
        <h2>
          <Icon name="alert" size={22} />
          {a ? "الحساسية المسجلة" : "Recorded allergies"}
        </h2>
        {allergies.loading && <Skel h={60} />}
        {!allergies.loading && (allergies.data ?? []).length === 0 && (
          <p className="muted">{a ? "لسه مفيش حساسية مسجلة." : "No allergies recorded yet."}</p>
        )}
        {(allergies.data ?? []).length > 0 && (
          <ul className="stack">
            {(allergies.data ?? []).map((al) => (
              <li key={al.id} className="row" style={{ justifyContent: "space-between" }}>
                <span>
                  <bdi>{al.substance}</bdi>
                  {al.note && <span className="muted"> · {al.note}</span>}
                </span>
                <Btn variant="ghost" size="sm" onClick={() => removeAllergy(al.id)} aria-label={a ? "حذف" : "Delete"}>
                  <Icon name="x" size={18} />
                </Btn>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addAllergy} className="stack gap">
          <div className="field">
            <label htmlFor="al-sub">{a ? "المادة أو الدواء اللي بيسبب حساسية" : "Substance or medicine that causes allergy"}</label>
            <input id="al-sub" value={substance} onChange={(e) => setSubstance(e.target.value)} autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="al-note">{a ? "ملاحظة (اختياري)" : "Note (optional)"}</label>
            <input id="al-note" value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" />
          </div>
          {err && (
            <p className="error" role="alert">
              {a ? "تعذّر الحفظ. حاول تاني." : "Could not save. Please try again."}
            </p>
          )}
          <Btn type="submit" disabled={busy || !substance.trim()}>
            <Icon name="plus" size={20} />
            {a ? "سجّل الحساسية" : "Record allergy"}
          </Btn>
        </form>
      </Card>

      <Card tone={conflicts.length ? "bad" : undefined}>
        <h2>
          <Icon name="alert" size={22} />
          {a ? "تنبيه الحساسية مع الأدوية الحالية" : "Allergy alerts for current medicines"}
        </h2>
        <Badge tone="yellow" icon="clock">
          {a ? "معلومات إرشادية، اسأل الصيدلي أو الطبيب" : "For guidance only. Ask a pharmacist or doctor."}
        </Badge>
        {conflicts.length > 0 ? (
          <ul className="gap">
            {conflicts.map((c, i) => (
              <li key={i}>
                {a
                  ? `«${c.allergy.substance}» بيطابق «${nameOf(c.drugId)}» في القائمة. اسأل الصيدلي أو الدكتور.`
                  : `"${c.allergy.substance}" matches "${nameOf(c.drugId)}" on the list. Ask a pharmacist or doctor.`}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted gap">
            {a
              ? "مفيش تطابق ظاهر بين الحساسية المسجلة والأدوية الحالية. ده مش معناه إن القائمة آمنة، والحساسية اللي مش مسجلة هنا مش بتتراجع."
              : "No visible match between recorded allergies and current medicines. This does not mean the list is safe, and allergies not recorded here are not checked."}
          </p>
        )}
      </Card>

      <Card>
        <h2>
          <Icon name="pill" size={22} />
          {a ? "تكرار العلاج" : "Duplicate therapy"}
        </h2>
        <Badge tone="yellow" icon="clock">
          {a ? "معلومات إرشادية، اسأل الصيدلي أو الطبيب" : "For guidance only. Ask a pharmacist or doctor."}
        </Badge>
        {dupIngredient.length === 0 && dupClass.length === 0 && !(chei && definiteAnti.length) ? (
          <p className="muted gap">
            {a
              ? "مفيش تكرار ظاهر في القائمة الحالية. ده مش معناه إن القائمة آمنة، اسأل الصيدلي."
              : "No visible duplication in the current list. This does not mean the list is safe, ask a pharmacist."}
          </p>
        ) : (
          <ul className="gap">
            {dupIngredient.map((ids) => (
              <li key={"ing" + ids.join()}>
                {a
                  ? `نفس المادة الفعالة في أكتر من دواء: ${ids.map(nameOf).join(" + ")}. اسأل الصيدلي أو الدكتور.`
                  : `The same active ingredient appears more than once: ${ids.map(nameOf).join(" + ")}. Ask a pharmacist or doctor.`}
              </li>
            ))}
            {dupClass.map(([cls, ids]) => (
              <li key={"cls" + cls}>
                {a ? (
                  <>
                    أكتر من دواء من نفس الفئة (<bdi>{cls}</bdi>): {ids.map(nameOf).join(" + ")}. اسأل الصيدلي أو الدكتور.
                  </>
                ) : (
                  <>
                    More than one medicine from the same class (<bdi>{cls}</bdi>): {ids.map(nameOf).join(" + ")}. Ask a pharmacist or
                    doctor.
                  </>
                )}
              </li>
            ))}
            {chei && definiteAnti.length > 0 && (
              <li>
                {a
                  ? `فيه دواء مضاد للكولين بدرجة مؤكدة في المقياس المنشور (${definiteAnti.map((m: any) => nameOf(m.drug_id)).join(" + ")}) مع دواء من مثبطات الكولينستراز. اسأل الصيدلي أو الدكتور.`
                  : `A definite anticholinergic on the published scale (${definiteAnti.map((m: any) => nameOf(m.drug_id)).join(" + ")}) is listed alongside a cholinesterase inhibitor. Ask a pharmacist or doctor.`}
              </li>
            )}
          </ul>
        )}
        {customCount > 0 && (
          <p className="muted gap">
            {a
              ? `فيه ${customCount} دواء مسجل بالاسم بس ومش داخل في الفحص ده.`
              : `${customCount} medicine(s) are saved by name only and are not part of this check.`}
          </p>
        )}
      </Card>

      <Card>
        <h2>
          <Icon name="chart" size={22} />
          {a ? "العبء المضاد للكولين (مقياس ACB)" : "Anticholinergic burden (ACB scale)"}
        </h2>
        <Badge tone="yellow" icon="clock">
          {a ? "معلومات إرشادية، اسأل الصيدلي أو الطبيب" : "For guidance only. Ask a pharmacist or doctor."}
        </Badge>
        {scored.length === 0 ? (
          <p className="muted gap">
            {a
              ? "مفيش دواء في القائمة له درجة في المقياس المنشور. ده مش معناه إن العبء صفر: المقياس بيغطي أدوية معينة بس."
              : "No medicine on the list has a score in the published scale. This does not mean a burden of zero: the scale only covers certain medicines."}
          </p>
        ) : (
          <>
            <ul className="gap">
              {scored.map((m: any) => (
                <li key={m.id} className="row" style={{ justifyContent: "space-between" }}>
                  <bdi>{nameOf(m.drug_id)}</bdi>
                  <Badge tone={(ACB_SCORES[m.drug_id] ?? 0) >= DEFINITE ? "warn" : "info"}>
                    {a ? `درجة ${ACB_SCORES[m.drug_id]}` : `Score ${ACB_SCORES[m.drug_id]}`}
                  </Badge>
                </li>
              ))}
            </ul>
            <p className="gap">
              <strong>{a ? `المجموع: ${total}` : `Total: ${total}`}</strong>
            </p>
            <p className="muted">
              {a
                ? "المقياس بيعتبر درجات 2 و 3 مضادات كولين مؤكدة. الرقم بيوصف بس، والدكتور أو الصيدلي هو اللي يقيّمه."
                : "The scale calls scores of 2 and 3 definite anticholinergics. The number only describes; a doctor or pharmacist is the one to judge it."}
            </p>
          </>
        )}
        {unrated.length > 0 && (
          <p className="muted gap">
            {a
              ? `${unrated.length} دواء في القائمة مش متقيّم في المقياس ده، وده مش بيتحسب صفر.`
              : `${unrated.length} medicine(s) on the list are not rated by this scale, and that does not count as zero.`}
          </p>
        )}
        <p className="muted gap">
          {a ? "المصدر: " : "Source: "}
          <bdi>{acb.source.name}</bdi> · <bdi>{acb.source.publisher}</bdi> · <bdi>{acb.source.dataset_version}</bdi> ·{" "}
          <a href={acb.source.url} target="_blank" rel="noreferrer">
            {a ? "الملف المنشور" : "Published document"}
          </a>
        </p>
      </Card>
    </>
  );
}

type DiaryRow = {
  id: string;
  drug_id: string | null;
  effect: string;
  severity: "mild" | "moderate" | "severe";
  occurred_on: string;
  note: string | null;
};

export function DiaryPanel({ patientId }: { patientId: string }) {
  const { lang } = useLang();
  const a = lang === "ar";
  const dateOf = fmtDay(a);
  const meds = useAsync(async () => getPatientMeds(patientId), [patientId]);
  const logs = useAsync(async () => {
    const res = await db
      .from("side_effect_logs")
      .select("*")
      .eq("patient_profile_id", patientId)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (res.error) throw res.error;
    return (res.data ?? []) as DiaryRow[];
  }, [patientId]);
  const library = useAsync(() => searchDrugs(""), []);
  const [effect, setEffect] = useState("");
  const [drugId, setDrugId] = useState("");
  const [severity, setSeverity] = useState<DiaryRow["severity"]>("mild");
  const [on, setOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  const nameOf = (id: string | null) => {
    if (!id) return a ? "بدون دواء معين" : "No specific medicine";
    if (id.startsWith("custom:")) return id.slice(7);
    return library.data?.drugs.find((d: any) => d.id === id)?.generic_name ?? id;
  };
  const sevLabel = (s: DiaryRow["severity"]) =>
    a ? (s === "mild" ? "خفيف" : s === "moderate" ? "متوسط" : "شديد") : s[0].toUpperCase() + s.slice(1);
  const sevTone = (s: DiaryRow["severity"]) => (s === "severe" ? "bad" : s === "moderate" ? "warn" : "info");
  const today = new Date().toISOString().slice(0, 10);

  async function save(e: any) {
    e.preventDefault();
    if (!effect.trim()) return;
    setBusy(true);
    setErr(false);
    const res = await db.from("side_effect_logs").insert({
      patient_profile_id: patientId,
      drug_id: drugId || null,
      effect: effect.trim(),
      severity,
      occurred_on: on,
      note: note.trim() || null,
    });
    setBusy(false);
    if (res.error) return setErr(true);
    setEffect("");
    setDrugId("");
    setSeverity("mild");
    setNote("");
    logs.reload();
  }

  async function remove(id: string) {
    const res = await db.from("side_effect_logs").delete().eq("id", id);
    if (!res.error) logs.reload();
  }

  return (
    <>
      <PageHead
        title={a ? "يوميات الأعراض" : "Side-effect diary"}
        sub={a ? "سجل ملاحظاتك اليومية وخدها معاك للدكتور" : "Log day-to-day observations and take them to the doctor"}
        icon="file"
      />
      <p className="notice" role="note">
        <Icon name="info" size={20} />
        {a
          ? "ده سجل ملاحظات بس، مش تقييم طبي. أي عرض شديد أو مفاجئ يستاهل التواصل مع الدكتور فورًا."
          : "This is an observation log only, not a medical assessment. Any severe or sudden symptom is a reason to contact the doctor right away."}
      </p>

      <Card>
        <h2>
          <Icon name="plus" size={22} />
          {a ? "سجّل ملاحظة" : "Log an observation"}
        </h2>
        <form onSubmit={save} className="stack gap">
          <div className="field">
            <label htmlFor="de-effect">{a ? "العرض أو الملاحظة" : "Symptom or observation"}</label>
            <input id="de-effect" value={effect} onChange={(e) => setEffect(e.target.value)} autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="de-drug">{a ? "مرتبط بدواء؟ (اختياري)" : "Related to a medicine? (optional)"}</label>
            <select id="de-drug" value={drugId} onChange={(e) => setDrugId(e.target.value)}>
              <option value="">{a ? "بدون دواء معين" : "No specific medicine"}</option>
              {(meds.data ?? []).map((m: any) => (
                <option key={m.id} value={m.drug_id}>
                  {nameOf(m.drug_id)}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="field">
            <legend>{a ? "الشدة" : "Severity"}</legend>
            <div className="seg" role="radiogroup" aria-label={a ? "الشدة" : "Severity"}>
              {(["mild", "moderate", "severe"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={severity === s}
                  className={`seg-btn check-chip ${severity === s ? "on" : ""}`}
                  onClick={() => setSeverity(s)}
                >
                  {severity === s && <Icon name="check" size={18} />}
                  {sevLabel(s)}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor="de-on">{a ? "اليوم" : "Day"}</label>
            <input id="de-on" type="date" value={on} max={today} onChange={(e) => setOn(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="de-note">{a ? "ملاحظة إضافية (اختياري)" : "Extra note (optional)"}</label>
            <input id="de-note" value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" />
          </div>
          {err && (
            <p className="error" role="alert">
              {a ? "تعذّر الحفظ. حاول تاني." : "Could not save. Please try again."}
            </p>
          )}
          <Btn type="submit" disabled={busy || !effect.trim()}>
            <Icon name="check" size={20} />
            {a ? "احفظ الملاحظة" : "Save observation"}
          </Btn>
        </form>
      </Card>

      <Card>
        <h2>
          <Icon name="file" size={22} />
          {a ? "الملاحظات السابقة" : "Past observations"}
        </h2>
        {logs.loading && <Skel h={80} />}
        {logs.error && (
          <p className="error" role="alert">
            {a ? "تعذّر التحميل. حاول تاني." : "Could not load. Please try again."}
          </p>
        )}
        {!logs.loading && !logs.error && (logs.data ?? []).length === 0 && (
          <Empty
            icon="file"
            title={a ? "لسه مفيش ملاحظات" : "No observations yet"}
            text={a ? "أول ملاحظة هتظهر هنا." : "The first observation will appear here."}
          />
        )}
        <ul className="stack gap">
          {(logs.data ?? []).map((r) => (
            <li key={r.id} className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <span>
                <strong>{dateOf(r.occurred_on)}</strong> · <bdi>{r.effect}</bdi>{" "}
                <Badge tone={sevTone(r.severity)}>{sevLabel(r.severity)}</Badge>
                <br />
                <span className="muted">
                  <bdi>{nameOf(r.drug_id)}</bdi>
                  {r.note ? ` · ${r.note}` : ""}
                </span>
              </span>
              <Btn variant="ghost" size="sm" onClick={() => remove(r.id)} aria-label={a ? "حذف" : "Delete"}>
                <Icon name="x" size={18} />
              </Btn>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
