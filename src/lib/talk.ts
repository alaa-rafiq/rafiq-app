// Talk to RAFIQ: fixed-phrase understanding. It only answers from the patient's own schedule rows.
// It never suggests, changes or computes a dose and never logs anything without an explicit yes.

export type Intent = "emergency" | "now" | "today" | "remaining" | "log" | "yes" | "no" | "help";

export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[؟?!.,،]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const EMERGENCY = [
  "جرعه زياده", "جرعة زيادة", "اخدت زياده", "اخدت اكتر", "اخدت اتنين", "ضعف الجرعه", "overdose",
  "وجع في الصدر", "الم في الصدر", "الم بالصدر", "مش قادر اتنفس", "مش قادره اتنفس", "ضيق نفس", "ضيق تنفس", "اغماء", "اغمي عليا", "اغمي عليه",
  "تسمم", "نزيف", "تشنج", "طوارئ", "اسعاف", "هموت", "اتخنق", "chest pain", "can't breathe", "emergency",
].map(norm);

const has = (t: string, words: string[]) => words.some((w) => t.includes(norm(w)));

export function detect(text: string): Intent {
  const t = norm(text);
  if (!t) return "help";
  if (EMERGENCY.some((w) => t.includes(w))) return "emergency";
  if (/^(ايوه|ايوا|اه|ااه|تمام|اكيد|ماشي|اوكي|ok|yes|نعم|سجل|سجلي)( |$)/.test(t) && t.split(" ").length <= 4) return "yes";
  if (/^(لا|لأ|لاء|مش عايز|مش عايزه|no|cancel|الغي|الغاء)( |$)/.test(t) && t.split(" ").length <= 4) return "no";
  if (has(t, ["اخدت", "خدت", "سجل", "took", "i took", "log"]) && has(t, ["دواء", "الدواء", "جرعه", "الجرعه", "ادويتي", "dose", "medicine"])) return "log";
  if (has(t, ["فاضل", "كام دقيقه", "امتي", "الجاي", "الجايه", "next", "how long"])) return "remaining";
  if (has(t, ["النهارده", "انهارده", "اليوم", "ادويتي", "today", "my medicines"])) return "today";
  if (has(t, ["اخد ايه", "اخد اي", "ايه دلوقتي", "دلوقتي", "what do i take", "now"])) return "now";
  return "help";
}
