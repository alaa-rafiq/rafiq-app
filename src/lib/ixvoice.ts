// Voice interaction questions: "can I take Controloc with Cidamex?"
// Names are matched against the shipped drug and brand tables; the answer is built from the shipped
// interaction table by code. Nothing here is written by a model, never says "safe", never gives a dose.
import seed from "../data/seed-base.json";
import { norm } from "./talk";

type Row = { id: string; drug_a_id: string; drug_b_id: string; severity: string; description: string };
const drugs = (seed as any).drugs as { id: string; generic_name: string }[];
const brands = (seed as any).drug_brand_names as { drug_id: string; brand_name: string; brand_name_ar?: string }[];
const pairs = (seed as any).drug_interactions as Row[];
import arData from "../data/drug-names-ar.json";
const arNames = ((arData as any).names ?? arData) as Record<string, { generic_ar?: string }>;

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

export const looksLikeInteractionQuestion = (text: string) => /(^| )(مع|تفاعل|together|interact|with)( |$)/.test(norm(text));

export const drugLabel = (id: string) => arNames[id]?.generic_ar ?? drugs.find((d) => d.id === id)?.generic_name ?? id;

export type IxAnswer = { kind: "need_two" | "recorded" | "not_assessed"; a?: string; b?: string; text: string; speak: string };

const PHARMA_MSA = "هذه معلومات إرشادية فقط. اسأل الصيدلي أو الطبيب قبل أن تتناولهما معا.";
const PHARMA_AR = "ده معلومات إرشادية بس. اسأل الصيدلي أو الدكتور قبل ما تاخدهم مع بعض.";

export function answerInteraction(text: string, nameOf: (id: string) => string): IxAnswer {
  const ids = drugsIn(text);
  if (ids.length < 2) return { kind: "need_two", text: ids.length === 1 ? `سمعت ${nameOf(ids[0])} بس. والتاني مش عندي في القايمة، فالتفاعل لم يُقيَّم. ${PHARMA_AR}` : `الأسماء دي مش عندي في القايمة، فالتفاعل لم يُقيَّم. ${PHARMA_AR}`, speak: ids.length === 1 ? `سمعت ${nameOf(ids[0])} فقط. والدواء الآخر ليس في قائمتي، لذلك لا يوجد تقييم للتفاعل. ${PHARMA_MSA}` : `هذه الأسماء ليست في قائمتي، لذلك لا يوجد تقييم للتفاعل. ${PHARMA_MSA}` };
  const [a, b] = ids;
  const hit = pairs.find((p) => (p.drug_a_id === a && p.drug_b_id === b) || (p.drug_a_id === b && p.drug_b_id === a));
  const na = nameOf(a), nb = nameOf(b);
  if (!hit)
    return { kind: "not_assessed", a, b, text: `${na} مع ${nb}: التفاعل بينهم لم يُقيَّم عندي. ${PHARMA_AR}`, speak: `${na} مع ${nb}: لا يوجد تقييم للتفاعل بينهما لدي. ${PHARMA_MSA}` };
  const sevMsa = hit.severity === "major" ? "يوجد تفاعل مسجل ومهم بينهما" : "توجد معلومة مسجلة عن التفاعل بينهما";
  const sev = hit.severity === "major" ? "فيه تفاعل مسجل ومهم" : "فيه معلومة مسجلة عن الاتنين";
  return { kind: "recorded", a, b, text: `${na} مع ${nb}: ${sev}. ${PHARMA_AR}`, speak: `${na} مع ${nb}: ${sevMsa}. ${PHARMA_MSA}` };
}
