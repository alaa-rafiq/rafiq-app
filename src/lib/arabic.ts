/**
 * Arabic-aware text matching for the medicine library.
 *
 * The same word is written many ways in Arabic: hamza forms of alef, taa marbuta
 * or haa at the end, yaa or alef maqsura, diacritics, tatweel, and an optional
 * leading "ال". A patient typing "دوني" must find "دونيبيزيل", and typing
 * "الأدوية" must behave like "ادويه". Both sides of every comparison are
 * normalised with the same function, so matching never depends on how the text
 * was typed or how it was stored.
 */

const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;

export function normalizeText(input: unknown): string {
  if (input == null) return "";
  let s = String(input).toLowerCase().trim();
  if (!s) return "";
  // Arabic-Indic and extended Arabic-Indic digits to ASCII
  s = s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  s = s.replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  s = s.replace(DIACRITICS, "");
  s = s.replace(/\u0640/g, ""); // tatweel
  s = s.replace(/[\u0623\u0625\u0622\u0671\u0672\u0673]/g, "\u0627"); // أ إ آ ٱ -> ا
  s = s.replace(/\u0649/g, "\u064A"); // ى -> ي
  s = s.replace(/\u0626/g, "\u064A"); // ئ -> ي
  s = s.replace(/\u0624/g, "\u0648"); // ؤ -> و
  s = s.replace(/\u0629/g, "\u0647"); // ة -> ه
  // drop a leading definite article on each word: "الادويه" -> "ادويه"
  s = s
    .split(/\s+/)
    .map((w) => (w.length > 3 && w.startsWith("\u0627\u0644") ? w.slice(2) : w))
    .join(" ");
  // keep letters, digits and spaces only, so punctuation never blocks a match
  s = s.replace(/[^\p{L}\p{N}\s]+/gu, " ");
  return s.replace(/\s+/g, " ").trim();
}

/** Long vowels removed: "دونيبيزيل" and "دونيبزيل" both become "دنبزل". */
function skeleton(s: string): string {
  return s.replace(/[\u0627\u0648\u064A\u0649]/g, "");
}

/** True when every whitespace-separated token of `query` appears in `haystack`. */
export function matchesNormalized(query: string, haystack: string[]): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const hay = haystack.map(normalizeText).filter(Boolean).join(" ");
  if (!hay) return false;
  const haySkeleton = skeleton(hay);
  const tokens = q.split(" ").filter(Boolean);
  return tokens.every((tok) => {
    if (hay.includes(tok)) return true;
    // Loose spelling: people drop long vowels when typing Arabic names by ear.
    const sk = skeleton(tok);
    return sk.length >= 3 && haySkeleton.includes(sk);
  });
}
