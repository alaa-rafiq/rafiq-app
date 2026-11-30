// Shared medication-safety helpers: allergy matching against library drug names.

const nar = (x: string) =>
  x
    .toLowerCase()
    .replace(/[ً-ٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();

const words = (x: string) => nar(x).split(/[^a-z0-9ء-ي]+/).filter((w) => w.length >= 3);

// All name candidates that could appear on a pack or a prescription for one drug.
export function drugNameCandidates(library: any, drugId: string): string[] {
  if (!drugId) return [];
  if (String(drugId).startsWith("custom:")) return [String(drugId).slice(7)];
  const d = library?.drugs?.find((x: any) => x.id === drugId);
  if (!d) return [drugId];
  return [
    d.generic_name,
    d.active_ingredient ?? "",
    ...(library?.brands?.[d.id] ?? []),
    ...(library?.brandsAr?.[d.id] ?? []),
  ].filter(Boolean);
}

// True when a recorded allergy plausibly refers to one of the candidate names.
// Exact whole-word equality only: substring matching would false-positive on
// short stems (e.g. "acid" inside "acetylcholine").
export function matchesAllergy(substance: string, candidates: string[]): boolean {
  const sub = nar(substance);
  if (!sub) return false;
  const subWords = words(substance);
  return candidates.some((c) => {
    const cand = nar(c);
    if (!cand) return false;
    if (cand === sub) return true;
    const cw = new Set(words(c));
    return subWords.length > 0 && subWords.every((w) => cw.has(w));
  });
}
