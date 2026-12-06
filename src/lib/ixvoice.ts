// Voice interaction questions: "can I take Controloc with Cidamex?"
// Names are matched against the shipped drug and brand tables; the answer is built from the shipped
// interaction table by code. Nothing here is written by a model, never says "safe", never gives a dose.
import seed from "../data/seed-base.json";
import { norm } from "./talk";

type Row = { id: string; drug_a_id: string; drug_b_id: string; severity: string; description: string; management?: string; description_ar?: string; management_ar?: string; source_id?: string };
const drugs = (seed as any).drugs as { id: string; generic_name: string }[];
const brands = (seed as any).drug_brand_names as { drug_id: string; brand_name: string; brand_name_ar?: string }[];
const pairs = (seed as any).drug_interactions as Row[];
import arData from "../data/drug-names-ar.json";
import aliasData from "../data/voice-drug-aliases.json";
const arNames = ((arData as any).names ?? arData) as Record<string, { generic_ar?: string }>;
const voiceAliases = ((aliasData as any).aliases ?? []) as { alias: string; alias_ar?: string; drug_id: string }[];
const interactionSources = ((seed as any).interaction_sources ?? []) as { id: string; name: string; publisher?: string; url?: string }[];

const stripParen = (s: string) => s.replace(/\(.*?\)/g, " ");
const keys: { key: string; id: string }[] = [];
const add = (name: string | undefined, id: string) => {
  const k = norm(stripParen(name ?? ""));
  if (k.length >= 4) keys.push({ key: k, id });
};
for (const d of drugs) {
  add(d.generic_name, d.id);
  add(arNames[d.id]?.generic_ar, d.id);
}
for (const b of brands) {
  add(b.brand_name, b.drug_id);
  add(b.brand_name_ar, b.drug_id);
}
for (const alias of voiceAliases) {
  add(alias.alias, alias.drug_id);
  add(alias.alias_ar, alias.drug_id);
}
// longest names first so "donepezil memantine" wins over "donepezil"
keys.sort((a, b) => b.key.length - a.key.length);

/** Drug ids named in the sentence, in the order they appear, without repeats. */
export function drugsIn(text: string): string[] {
  let t = " " + norm(text) + " ";
  const found: { id: string; at: number }[] = [];
  for (const { key, id } of keys) {
    const at = t.indexOf(key);
    if (at < 0) continue;
    if (!found.some((f) => f.id === id)) found.push({ id, at });
    t = t.slice(0, at) + " ".repeat(key.length) + t.slice(at + key.length);
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.id);
}

export const looksLikeInteractionQuestion = (text: string) => /(^| )(مع|تفاعل|تداخل|ينفع|ينفعش|مع بعض|سوا|مشكله|مشاكل|together|interact|interaction|with|can i take)( |$)/.test(norm(text));

export const drugLabel = (id: string, lang: "ar" | "en" = "ar") => lang === "ar" ? (arNames[id]?.generic_ar ?? drugs.find((d) => d.id === id)?.generic_name ?? id) : (drugs.find((d) => d.id === id)?.generic_name ?? id);

export type IxAnswer = { kind: "need_two" | "recorded" | "not_assessed"; a?: string; b?: string; text: string; speak: string };

const PHARMA_MSA = "هذه معلومات إرشادية فقط. اسأل الصيدلي أو الطبيب قبل أن تتناولهما معا.";
const PHARMA_AR = "ده معلومات إرشادية بس. اسأل الصيدلي أو الدكتور قبل ما تاخدهم مع بعض.";
const PHARMA_EN = "This is guidance only. Do not stop or change any medicine yourself. Ask your doctor or pharmacist before changing treatment.";

const pairRow = (a: string, b: string) => pairs.find((p) =>
  (p.drug_a_id === a && p.drug_b_id === b) || (p.drug_a_id === b && p.drug_b_id === a),
);

export function analyzeDrugPairs(ids: string[]) {
  const unique = [...new Set(ids.filter((id) => id && !id.startsWith("custom:")))];
  const rows: { a: string; b: string; row?: Row }[] = [];
  for (let i = 0; i < unique.length; i++) for (let j = i + 1; j < unique.length; j++) {
    rows.push({ a: unique[i], b: unique[j], row: pairRow(unique[i], unique[j]) });
  }
  return {
    flagged: rows.filter((p): p is { a: string; b: string; row: Row } => !!p.row && p.row.severity !== "none"),
    unassessed: rows.filter((p) => !p.row),
    noRecorded: rows.filter((p) => p.row?.severity === "none"),
    total: rows.length,
  };
}

const levelAr = (severity?: string) => severity === "major" ? "تداخل مهم مسجل" : severity === "moderate" ? "تداخل متوسط مسجل" : severity === "minor" ? "تداخل بسيط مسجل" : severity === "label" ? "تحذير وارد في النشرة الدوائية" : "تنبيه مسجل";
const levelMsa = (severity?: string) => severity === "major" ? "تداخل مهم مسجل" : severity === "moderate" ? "تداخل متوسط مسجل" : severity === "minor" ? "تداخل بسيط مسجل" : severity === "label" ? "تحذير وارد في النشرة الدوائية" : "تنبيه مسجل";
const sourceFor = (id?: string) => interactionSources.find((s) => s.id === id);

export function answerInteraction(text: string, nameOf: (id: string) => string, lang: "ar" | "en" = "ar"): IxAnswer {
  const ids = drugsIn(text);
  if (ids.length < 2) return {
    kind: "need_two",
    text: lang === "ar"
      ? (ids.length === 1 ? `سمعت ${nameOf(ids[0])} بس. محتاج اسم الدواء التاني عشان أراجع التداخل. ${PHARMA_AR}` : `مقدرتش أحدد اسمَي الدواءين من كلامك. قول اسمَي الدواءين بوضوح أو اكتبهم. ${PHARMA_AR}`)
      : (ids.length === 1 ? `I recognized ${nameOf(ids[0])}, but need the second medicine to check the pair. ${PHARMA_EN}` : `I could not identify both medicines. Please say or type both names. ${PHARMA_EN}`),
    speak: lang === "ar"
      ? (ids.length === 1 ? `سمعت اسم دواء واحد فقط، ${nameOf(ids[0])}. أحتاج اسم الدواء الآخر لمراجعة التداخل. ${PHARMA_MSA}` : `لم أتمكن من تحديد اسمي الدواءين. اذكر اسمَي الدواءين بوضوح أو اكتبهما. ${PHARMA_MSA}`)
      : (ids.length === 1 ? `I recognized ${nameOf(ids[0])}. Please tell me the other medicine. ${PHARMA_EN}` : `I could not identify both medicine names. Please say or type both names. ${PHARMA_EN}`),
  };

  const report = analyzeDrugPairs(ids);
  if (report.flagged.length) {
    const details = report.flagged.map(({ a, b, row }) => {
      const source = sourceFor(row?.source_id);
      const explanationText = lang === "ar" ? (row?.description_ar ?? "التفاصيل العلمية للتداخل متاحة في المصدر باللغة الإنجليزية.") : row?.description;
      const actionText = lang === "ar" ? (row?.management_ar ?? "راجع الطبيب أو الصيدلي قبل أي تعديل في العلاج.") : row?.management;
      const explanation = explanationText ? (lang === "ar" ? ` السبب: ${explanationText}` : ` Reason: ${explanationText}`) : "";
      const action = actionText ? (lang === "ar" ? ` التصرف المقترح: ${actionText}` : ` Suggested action: ${actionText}`) : (lang === "ar" ? " راجع الطبيب أو الصيدلي." : " Ask your doctor or pharmacist.");
      const citation = source?.name ? (lang === "ar" ? ` المصدر: ${source.name}.` : ` Source: ${source.name}.`) : "";
      const level = lang === "ar" ? levelAr(row?.severity) : (row?.severity === "major" ? "Major interaction" : row?.severity === "moderate" ? "Moderate interaction" : row?.severity === "minor" ? "Minor interaction" : row?.severity === "label" ? "Label warning" : "Recorded warning");
      return lang === "ar" ? `${nameOf(a)} مع ${nameOf(b)}: ${level}.${explanation}${action}${citation}` : `${nameOf(a)} with ${nameOf(b)}: ${level}.${explanation}${action}${citation}`;
    });
    const more = report.unassessed.length ? ` وفيه ${report.unassessed.length} مقارنة أخرى لم تُقيَّم في قاعدة البيانات.` : "";
    const speakDetails = report.flagged.map(({ a, b, row }) => {
      const explanationText = lang === "ar" ? (row?.description_ar ?? "التفاصيل العلمية للتداخل متاحة في المصدر باللغة الإنجليزية.") : row?.description;
      const actionText = lang === "ar" ? (row?.management_ar ?? "راجع الطبيب أو الصيدلي قبل أي تعديل في العلاج.") : row?.management;
      const explanation = explanationText ? (lang === "ar" ? ` السبب: ${explanationText}` : ` Reason: ${explanationText}`) : "";
      const action = actionText ? (lang === "ar" ? ` التصرف المقترح: ${actionText}` : ` Suggested action: ${actionText}`) : (lang === "ar" ? " راجع الطبيب أو الصيدلي." : " Ask your doctor or pharmacist.");
      const level = lang === "ar" ? levelMsa(row?.severity) : (row?.severity === "major" ? "Major interaction" : row?.severity === "moderate" ? "Moderate interaction" : row?.severity === "minor" ? "Minor interaction" : row?.severity === "label" ? "Label warning" : "Recorded warning");
      return lang === "ar" ? `${nameOf(a)} مع ${nameOf(b)}: ${level}.${explanation}${action}` : `${nameOf(a)} with ${nameOf(b)}: ${level}.${explanation}${action}`;
    });
    const speakMore = report.unassessed.length ? ` وهناك ${report.unassessed.length} مقارنة أخرى لم يتم تقييمها في قاعدة البيانات.` : "";
    return { kind: "recorded", a: report.flagged[0].a, b: report.flagged[0].b,
      text: lang === "ar" ? `${details.join(". ")}.${more} ${PHARMA_AR}` : `${details.join(". ")}.${report.unassessed.length ? ` ${report.unassessed.length} other pair(s) have not been assessed.` : ""} ${PHARMA_EN}`,
      speak: lang === "ar" ? `${speakDetails.join(". ")}.${speakMore} ${PHARMA_MSA}` : `${speakDetails.join(". ")}.${report.unassessed.length ? ` ${report.unassessed.length} other pair(s) have not been assessed.` : ""} ${PHARMA_EN}` };
  }

  if (report.unassessed.length) {
    const examples = report.unassessed.slice(0, 2).map(({ a, b }) => `${nameOf(a)} مع ${nameOf(b)}`).join("، ");
    const more = report.unassessed.length > 2 ? ` وهناك ${report.unassessed.length - 2} مقارنات أخرى` : "";
    return { kind: "not_assessed", a: report.unassessed[0].a, b: report.unassessed[0].b,
      text: lang === "ar" ? `لم أجد تقييمًا موثقًا لبعض التركيبات، ومنها ${examples}${more}. عدم وجود نتيجة لا يعني أن الجمع آمن. ${PHARMA_AR}` : `Some combinations have no documented assessment in my database, including ${report.unassessed.slice(0, 2).map(({ a, b }) => `${nameOf(a)} with ${nameOf(b)}`).join(", ")}${report.unassessed.length > 2 ? ` and ${report.unassessed.length - 2} more` : ""}. No record does not mean the combination is safe. ${PHARMA_EN}`,
      speak: lang === "ar" ? `لم أجد تقييما موثقا لبعض التركيبات، ومنها ${examples}${more}. عدم وجود نتيجة لا يعني أن الجمع آمن. ${PHARMA_MSA}` : `Some combinations have no documented assessment in my database. No record does not mean the combination is safe. ${PHARMA_EN}` };
  }

  return { kind: "recorded", a: ids[0], b: ids[1],
    text: lang === "ar" ? `لم أجد تداخلًا معروفًا مسجلًا في قاعدة بياناتي بين التركيبات الـ${report.noRecorded.length}. لكن ده لا يثبت إن كل الأدوية مناسبة مع بعض، ولازم الصيدلي يراجع القائمة كاملة. ${PHARMA_AR}` : `I found no recorded interaction for the ${report.noRecorded.length} assessed pair(s). This does not prove that all medicines are suitable together; ask a pharmacist to review the full list. ${PHARMA_EN}`,
    speak: lang === "ar" ? `لم أجد تداخلا معروفا مسجلا في قاعدة بياناتي بين التركيبات وعددها ${report.noRecorded.length}. لكن ذلك لا يثبت أن جميع الأدوية مناسبة معا، ويجب أن يراجع الصيدلي القائمة كاملة. ${PHARMA_MSA}` : `I found no recorded interaction for the assessed pairs. This does not prove that all medicines are suitable together. Ask a pharmacist to review the full list. ${PHARMA_EN}` };
}
