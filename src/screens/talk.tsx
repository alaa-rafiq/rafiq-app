import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { useToday, useLogDose, useFmt } from "../lib/hooks";
import { detect, type Intent } from "../lib/talk";
import { db } from "../data/db";
import { Btn, Card, Icon, PageHead } from "../components/ui";

type Phase = "idle" | "listening" | "thinking" | "speaking";
const SR: any = typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;

export function Talk() {
  const { lang } = useLang();
  const ar = lang === "ar";
  const nav = useNavigate();
  const { patientProfileId } = useAuth();
  const view = useToday(patientProfileId ?? undefined);
  const logger = useLogDose(view.reload);
  const fmt = useFmt();
  const [phase, setPhase] = useState<Phase>("idle");
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState<any | null>(null);
  const [emergency, setEmergency] = useState(false);
  const [micErr, setMicErr] = useState("");
  const rec = useRef<any>(null);

  const say = (text: string) => {
    setReply(text);
    if (!("speechSynthesis" in window)) {
      setPhase("idle");
      return;
    }
    const ss = window.speechSynthesis;
    ss.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = ar ? "ar-EG" : "en-GB";
    const v = ss.getVoices().find((x) => x.lang.toLowerCase().startsWith(ar ? "ar" : "en"));
    if (v) u.voice = v;
    u.rate = 0.9;
    u.onend = () => setPhase("idle");
    u.onerror = () => setPhase("idle");
    setPhase("speaking");
    ss.speak(u);
  };
  const stopSpeech = () => {
    window.speechSynthesis?.cancel();
    setPhase("idle");
  };
  useEffect(() => () => { window.speechSynthesis?.cancel(); try { rec.current?.abort(); } catch { /* not started */ } }, []);

  const T = (a: string, e: string) => (ar ? a : e);
  const time = (d: Date) => fmt.time(d);
  const dosesNow = () => {
    const { doses, states } = view.today;
    return doses.map((d: any, i: number) => ({ d, s: states[i] as string }));
  };

  const answer = (text: string) => {
    setHeard(text);
    setPhase("thinking");
    const intent: Intent = detect(text);
    setEmergency(false);
    if (intent === "emergency") {
      setPending(null);
      setEmergency(true);
      say(T("ده ممكن يكون طارئ. اتصل بالإسعاف على 123 دلوقتي أو روح أقرب طوارئ. وكلم الطبيب أو الصيدلي. أنا مش أقدر أساعد في ده.", "This may be an emergency. Call the ambulance on 123 now or go to the nearest emergency room, and contact your doctor or pharmacist. I cannot help with this."));
      return;
    }
    if (intent === "yes" || intent === "no") {
      if (!pending) {
        say(T("مفيش حاجة مستنية موافقتك. ممكن تسأل عن أدويتك.", "Nothing is waiting for your answer. You can ask about your medicines."));
        return;
      }
      const p = pending;
      setPending(null);
      if (intent === "no") {
        say(T("تمام، ماسجلتش حاجة.", "Okay, I did not record anything."));
        return;
      }
      logger.record(p, "taken").then(() => say(T("تم. سجلت إنك أخدت " + view.nameOf(p.medId) + ".", "Done. I recorded that you took " + view.nameOf(p.medId) + ".")));
      return;
    }
    if (view.loading || !view.hasMeds) {
      say(view.hasMeds === false && !view.loading ? T("مفيش أدوية مسجلة عندك لسه. ضيف أدويتك الأول.", "You have no medicines saved yet. Add your medicines first.") : T("لحظة، بجهز أدويتك.", "One moment, loading your medicines."));
      return;
    }
    const focus = view.overdue[0] ?? view.next;
    if (intent === "log") {
      const target = view.overdue[0];
      if (!target) {
        say(T("مفيش جرعة محتاجة تسجيل دلوقتي. لو أخدت دواء مش قدامي، اسأل الصيدلي أو الطبيب.", "There is no dose waiting to be recorded right now. If you took a medicine I cannot see, ask your pharmacist or doctor."));
        return;
      }
      setPending(target);
      say(T("تسجل إنك أخدت " + view.nameOf(target.medId) + " اللي ميعاده " + time(target.at) + "؟ قول أيوه أو اضغط تسجيل.", "Record that you took " + view.nameOf(target.medId) + " scheduled for " + time(target.at) + "? Say yes or tap Record."));
      return;
    }
    if (intent === "now") {
      if (view.overdue[0]) {
        const o = view.overdue[0];
        say(T("عندك " + view.nameOf(o.medId) + " كان ميعاده " + time(o.at) + " وماتسجلش. جرعتك المكتوبة: " + (view.doseOf(o.medId) || "مش مسجلة") + ". لو مش متأكد إذا كنت أخدته، اسأل الصيدلي أو الطبيب.", "You have " + view.nameOf(o.medId) + " scheduled at " + time(o.at) + " that is not recorded. Your written dose: " + (view.doseOf(o.medId) || "not saved") + ". If you are not sure whether you took it, ask your pharmacist or doctor."));
      } else if (view.next) {
        const n = view.next;
        say(T("مفيش جرعة متأخرة. جرعتك الجاية " + view.nameOf(n.medId) + " الساعة " + time(n.at) + ". جرعتك المكتوبة: " + (view.doseOf(n.medId) || "مش مسجلة") + ".", "No dose is late. Your next is " + view.nameOf(n.medId) + " at " + time(n.at) + ". Your written dose: " + (view.doseOf(n.medId) || "not saved") + "."));
      } else say(T("مفيش جرعات تانية النهارده.", "No more doses today."));
      return;
    }
    if (intent === "remaining") {
      if (!focus || view.overdue[0]) {
        say(view.overdue[0] ? T("عندك جرعة متأخرة ماتسجلتش. اسأل عن \"آخد إيه دلوقتي\".", "You have a late dose not recorded. Ask what to take now.") : T("مفيش جرعات تانية النهارده.", "No more doses today."));
        return;
      }
      const mins = Math.max(0, Math.round((focus.at.getTime() - Date.now()) / 60000));
      const h = Math.floor(mins / 60), m = mins % 60;
      const span = ar ? (h ? h + " ساعة و " : "") + m + " دقيقة" : (h ? h + " h " : "") + m + " min";
      say(T("فاضل حوالي " + span + " على " + view.nameOf(focus.medId) + " الساعة " + time(focus.at) + ".", "About " + span + " until " + view.nameOf(focus.medId) + " at " + time(focus.at) + "."));
      return;
    }
    if (intent === "today") {
      const rows = dosesNow();
      if (!rows.length) {
        say(T("مفيش جرعات النهارده.", "No doses today."));
        return;
      }
      const lab = (s: string) => (s === "taken" ? T("اتاخدت", "taken") : s === "overdue" ? T("متأخرة وماتسجلتش", "late, not recorded") : s === "missed" ? T("اتسجلت إنها فاتت", "recorded as missed") : s === "skipped" ? T("اتسجلت إنها اتخطت", "recorded as skipped") : T("لسه", "upcoming"));
      say(rows.map(({ d, s }) => view.nameOf(d.medId) + " " + time(d.at) + " " + lab(s)).join(". ") + ".");
      return;
    }
    say(T("مقدرتش أفهم. جرب: آخد إيه دلوقتي؟ أو إيه أدويتي النهارده؟ أو فاضل قد إيه على الدواء الجاي؟ أو أنا أخدت الدواء.", "I did not understand. Try: what do I take now? What are my medicines today? How long until the next dose? Or: I took my medicine."));
  };

  const cloudStream = useRef<MediaStream | null>(null);
  const cloudRec = useRef<MediaRecorder | null>(null);
  const canCloud = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

  const listenCloud = async () => {
    try {
      stopSpeech();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      cloudStream.current = stream;
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((m) => MediaRecorder.isTypeSupported(m));
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : undefined);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
        if (blob.size < 2000) {
          setPhase("idle");
          setMicErr(T("ماسمعتش كويس. جرب تاني أو اكتب سؤالك.", "I did not catch that. Try again or type your question."));
          return;
        }
        setPhase("thinking");
        try {
          const { data: s } = await db.auth.getSession();
          const fd = new FormData();
          fd.append("file", blob, blob.type.includes("mp4") ? "clip.mp4" : "clip.webm");
          fd.append("lang", ar ? "ar" : "en");
          const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/transcribe`, {
            method: "POST",
            headers: { Authorization: `Bearer ${s.session?.access_token ?? ""}`, apikey: import.meta.env.VITE_SUPABASE_KEY as string },
            body: fd,
          });
          const j = await res.json().catch(() => ({}));
          if (!res.ok || !j.text) throw new Error(j.error || "fail");
          answer(j.text);
        } catch {
          setPhase("idle");
          setMicErr(T("مقدرتش أفهم الصوت دلوقتي. اكتب سؤالك تحت.", "I could not process the voice right now. Type your question below."));
        }
      };
      cloudRec.current = mr;
      setPhase("listening");
      mr.start();
      setTimeout(() => mr.state === "recording" && mr.stop(), 8000);
    } catch {
      setPhase("idle");
      setMicErr(T("محتاجين إذن الميكروفون. اسمح بيه من إعدادات المتصفح، أو اكتب سؤالك.", "Microphone permission is needed. Allow it in browser settings, or type your question."));
    }
  };

  const listen = () => {
    setMicErr("");
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if ((!SR || ios) && canCloud) {
      listenCloud();
      return;
    }
    if (!SR) {
      setMicErr(T("الميكروفون مش شغال في المتصفح ده. اكتب سؤالك تحت.", "Voice input is not available in this browser. Type your question below."));
      return;
    }
    try {
      stopSpeech();
      const r = new SR();
      r.lang = ar ? "ar-EG" : "en-GB";
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onresult = (e: any) => answer(e.results[0][0].transcript);
      r.onerror = (e: any) => {
        setPhase("idle");
        setMicErr(e.error === "not-allowed" || e.error === "service-not-allowed" ? T("محتاجين إذن الميكروفون. اسمح بيه من إعدادات المتصفح، أو اكتب سؤالك.", "Microphone permission is needed. Allow it in browser settings, or type your question.") : T("ماسمعتش كويس. جرب تاني أو اكتب سؤالك.", "I did not catch that. Try again or type your question."));
      };
      r.onend = () => setPhase((p) => (p === "listening" ? "idle" : p));
      rec.current = r;
      setPhase("listening");
      r.start();
    } catch {
      setPhase("idle");
      setMicErr(T("الميكروفون مش متاح. اكتب سؤالك تحت.", "Microphone unavailable. Type your question below."));
    }
  };

  const label = phase === "listening" ? T("بسمعك...", "Listening...") : phase === "thinking" ? T("بفكر...", "Thinking...") : phase === "speaking" ? T("بتكلم...", "Speaking...") : T("اضغط واتكلم", "Tap and speak");
  return (
    <>
      <Link to="/patient" className="back-link">
        <Icon name="arrow" size={22} /> {T("رجوع", "Back")}
      </Link>
      <PageHead title={T("اتكلم مع رَفِيق", "Talk to RAFIQ")} sub={T("اسأل عن أدويتك بصوتك أو اكتب", "Ask about your medicines by voice or typing")} icon="mic" />
      <div className="talk-stage">
        <button type="button" className={"talk-mic " + phase} onClick={phase === "listening" ? () => (cloudRec.current?.state === "recording" ? cloudRec.current.stop() : rec.current?.stop()) : listen} aria-label={label}>
          <Icon name="mic" size={56} />
        </button>
        <p className="talk-state" role="status">{label}</p>
      </div>
      {micErr && <p className="error" role="alert">{micErr}</p>}
      {heard && (
        <Card>
          <p className="muted">{T("سمعتك تقول", "You said")}</p>
          <p className="talk-big">{heard}</p>
        </Card>
      )}
      {reply && (
        <Card className={emergency ? "talk-urgent" : ""}>
          <p className="talk-big" aria-live="polite">{reply}</p>
          {emergency && (
            <a className="btn btn-primary btn-lg btn-block" href="tel:123">
              <Icon name="phone" size={24} /> {T("اتصل بالإسعاف 123", "Call ambulance 123")}
            </a>
          )}
          {pending && !emergency && (
            <div className="memory-actions">
              <Btn size="lg" onClick={() => answer(T("أيوه", "yes"))} disabled={!!logger.busy}>
                <Icon name="check" size={24} /> {T("أيوه، سجّل", "Yes, record")}
              </Btn>
              <Btn size="lg" variant="ghost" onClick={() => answer(T("لا", "no"))}>
                {T("لا", "No")}
              </Btn>
            </div>
          )}
          <div className="memory-actions">
            <Btn variant="secondary" onClick={() => say(reply)}>
              <Icon name="play" size={20} /> {T("أعد", "Repeat")}
            </Btn>
            <Btn variant="ghost" onClick={stopSpeech}>
              <Icon name="stop" size={20} /> {T("اسكت", "Stop")}
            </Btn>
            <Btn variant="ghost" onClick={() => { stopSpeech(); nav("/patient"); }}>
              <Icon name="x" size={20} /> {T("إنهاء", "End")}
            </Btn>
          </div>
        </Card>
      )}
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim()) {
              answer(typed.trim());
              setTyped("");
            }
          }}
        >
          <label className="field-label" htmlFor="talk-typed">{T("أو اكتب سؤالك", "Or type your question")}</label>
          <div className="memory-actions">
            <input id="talk-typed" className="input talk-input" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={200} />
            <Btn type="submit" disabled={!typed.trim()}>
              <Icon name="arrow" size={20} /> {T("أرسل", "Send")}
            </Btn>
          </div>
        </form>
      </Card>
      <p className="muted"><Icon name="info" size={18} /> {T("معلومات إرشادية، اسأل الصيدلي أو الطبيب. مبنسجلش صوتك.", "Guidance only, ask your pharmacist or doctor. Your voice is not saved.")}</p>
    </>
  );
}
