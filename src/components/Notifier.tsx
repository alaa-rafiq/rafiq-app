import { useEffect, useRef } from "react";
import { useLang } from "../i18n";
import { getPatientData } from "../lib/api";
import { doseState, dosesOn } from "../lib/schedule";
import { markNotified, notifyEnabled, showNotice, wasNotified } from "../lib/notify";

const MISSED_AFTER_MIN = 60;

// Checks doses every 30 seconds while the app is open (or alive in a background tab) and shows device notifications.
export function Notifier({ patientIds, mode }: { patientIds: string[]; mode: "patient" | "caregiver" }) {
  const { lang } = useLang();
  const key = patientIds.join(",");
  const busy = useRef(false);
  useEffect(() => {
    const a = lang === "ar";
    const tick = async () => {
      if (busy.current || !notifyEnabled() || !patientIds.length) return;
      busy.current = true;
      try {
        for (const id of patientIds) {
          const d = await getPatientData(id);
          const now = new Date();
          for (const ev of dosesOn(d.meds as any, now)) {
            if (doseState(ev, d.logs, now) !== "overdue") continue;
            const mins = (now.getTime() - ev.at.getTime()) / 60000;
            const med = (d.meds as any[]).find((m) => m.id === ev.medId)?.drugs?.generic_name ?? "";
            if (mode === "patient" && mins < MISSED_AFTER_MIN && !wasNotified("due:" + ev.key)) {
              markNotified("due:" + ev.key);
              await showNotice(a ? "موعد دوائك" : "Time for your medicine", `${med} · ${ev.time}`, "due:" + ev.key, lang);
            }
            if (mins >= MISSED_AFTER_MIN && mins < 12 * 60 && !wasNotified("missed:" + mode + ev.key)) {
              markNotified("missed:" + mode + ev.key);
              await showNotice(
                a ? "جرعة فاتت" : "Missed dose",
                mode === "patient"
                  ? a ? `${med} · ${ev.time} لسه ما اتسجلتش` : `${med} · ${ev.time} is not logged yet`
                  : a ? `جرعة ${ev.time} لأحد المرضى لسه ما اتسجلتش` : `A ${ev.time} dose for one of your people is not logged yet`,
                "missed:" + mode + ev.key,
                lang,
              );
            }
          }
        }
      } catch {
        /* ignore, try again next tick */
      } finally {
        busy.current = false;
      }
    };
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, [key, mode, lang]);
  return null;
}
