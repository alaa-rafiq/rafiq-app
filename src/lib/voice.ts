// Spoken replies are cut into short phrases. A phrase that was recorded ahead of time (public/voice) plays at once;
// any other phrase comes from the live server voice. Same voice either way, so the join is not noticeable.
let manifest: Promise<Record<string, string>> | null = null;
const loadManifest = () => (manifest ??= fetch("/voice/manifest.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

/** Whole sentences, each keeping its closing mark. */
export const sentences = (text: string) => (text.match(/[^.؟?]+[.؟?]?/g) ?? []).map((s) => s.trim()).filter((s) => /\S/.test(s));

/** A medicine name as the voice should read it: a Latin "(Aricept)" would be spelled letter by letter. */
export const nameSeg = (name: string) => String(name ?? "").replace(/\s*\([A-Za-z0-9 .\-]+\)/g, "").trim() || String(name ?? "");
export const DOSE_WORD = "الجرعة المكتوبة";
export const TIMES_WORD = "المواعيد";
export const doseSeg = (dose: string) => `${DOSE_WORD}: ${dose}`;
export function timeSeg(tm: string) {
  const h = Number(tm.slice(0, 2)), m = Number(tm.slice(3, 5));
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `الساعة ${h12}${m ? " و" + m + " دقيقة" : ""} ${h < 12 ? "صباحا" : h < 17 ? "بعد الظهر" : "مساء"}`;
}

export type Playback = { stop: () => void; done: Promise<boolean>; played: () => boolean };

/** Plays the phrases in order. Every phrase is requested at once, so a slow live phrase does not wait for the one before it.
 *  `onPlaying` fires when sound starts. `done` is false if a phrase failed (the caller may then use the phone's own voice). */
export function playSegments(segs: string[], lang: "ar" | "en", onPlaying?: () => void): Playback {
  let stopped = false;
  let started = false;
  let cur: HTMLAudioElement | null = null;
  let release: (() => void) | null = null;
  const ctl = new AbortController();
  const urls: string[] = [];
  const done = (async () => {
    const man = lang === "ar" ? await loadManifest() : {};
    const jobs = segs.map(async (s) => {
      const file = man[s];
      const r = file
        ? await fetch("/voice/" + file, { signal: ctl.signal })
        : await fetch("/api/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: s, lang }), signal: ctl.signal });
      if (!r.ok) throw new Error("voice");
      const u = URL.createObjectURL(await r.blob());
      urls.push(u);
      return u;
    });
    jobs.forEach((j) => j.catch(() => undefined));
    for (const j of jobs) {
      const u = await j;
      if (stopped) return true;
      await new Promise<void>((res, rej) => {
        release = res;
        const a = new Audio(u);
        cur = a;
        a.onended = () => res();
        a.onerror = () => rej(new Error("audio"));
        a.play().then(() => { started = true; onPlaying?.(); }).catch(rej);
      });
      if (stopped) return true;
    }
    return true;
  })()
    .catch(() => stopped)
    .finally(() => urls.forEach((u) => URL.revokeObjectURL(u)));
  return {
    done,
    played: () => started,
    stop: () => { stopped = true; ctl.abort(); cur?.pause(); release?.(); },
  };
}
