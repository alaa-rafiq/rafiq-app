import { useCallback, useEffect, useState } from "react";
import { getPatientData, logDose } from "./api";
import { buildView } from "./schedule";
import { useLang } from "../i18n";

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], pollMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    try {
      setData(await fn());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    reload();
    if (!pollMs) return;
    const id = setInterval(reload, pollMs);
    return () => clearInterval(id);
  }, [reload, pollMs]);
  return { data, error, loading, reload };
}

export function useToday(patientId: string | undefined) {
  const res = useAsync(async () => (patientId ? getPatientData(patientId) : null), [patientId], 30000);
  const now = new Date();
  return { ...res, now, ...buildView(res.data, now) };
}

export function useLogDose(reload: () => Promise<void>) {
  const [busy, setBusy] = useState("");
  const [fail, setFail] = useState(false);
  const [done, setDone] = useState("");
  return {
    busy,
    fail,
    done,
    record: async (ev: { key: string; scheduleId: string; at: Date }, status: string) => {
      setBusy(ev.key + status);
      setFail(false);
      const res = await logDose(ev.scheduleId, ev.at, status);
      setBusy("");
      if (res.error) setFail(true);
      else {
        if (status === "taken") {
          setDone(ev.key);
          window.setTimeout(() => setDone(""), 1400);
        }
        await reload();
      }
    },
  };
}


// Calm time-of-day theme: "morning" (default) or "evening" (17:00-05:00).
// localStorage "rafiq.daypart" can force a value (testing / future settings toggle).
export function currentDaypart(now = new Date()): "morning" | "evening" {
  const forced = localStorage.getItem("rafiq.daypart");
  if (forced === "morning" || forced === "evening") return forced;
  const h = now.getHours();
  return h >= 17 || h < 5 ? "evening" : "morning";
}

const LRI = "⁦";
const PDI = "⁩";

export function useFmt() {
  const { lang } = useLang();
  const locale = lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const parts = (d: Date) => {
    const p = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d);
    const get = (type: string) => p.find((x) => x.type === type)?.value ?? "";
    return { clock: `${get("hour")}:${get("minute")}`, period: get("dayPeriod") };
  };
  return {
    parts,
    time: (d: Date) => {
      const p = parts(d);
      return `${LRI}${p.clock} ${p.period}${PDI}`;
    },
    date: (d: Date) => d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }),
    short: (d: Date) => d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" }),
    dateTime: (d: Date) => d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }),
  };
}

export function Time({ d, className = "" }: { d: Date; className?: string }) {
  const { parts } = useFmt();
  const p = parts(d);
  return (
    <span className={`tm ${className}`} dir="ltr">
      <span className="clock">{p.clock}</span>
      <span className="per">{p.period}</span>
    </span>
  );
}
