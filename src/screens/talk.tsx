import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { useToday, useLogDose, useFmt } from "../lib/hooks";
import { detect, type Intent } from "../lib/talk";
import { answerInteraction, drugLabel, drugsIn, looksLikeInteractionQuestion } from "../lib/ixvoice";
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
  const [replySpeak, setReplySpeak] = useState("");
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState<any | null>(null);
  const [emergency, setEmergency] = useState(false);
  const [micErr, setMicErr] = useState("");
  const rec = useRef<any>(null);
  // Server voice (Whisper in, Gemini voice out) is switched on per build once the functions are deployed.
  const canCloud = import.meta.env.VITE_CLOUD_VOICE === "1";

  // Times are spoken, not read as clock glyphs: "8:00 م" comes out as gibberish in most
  // Arabic voices, "8 بالليل" comes out as a sentence.
  const spoken = (d: Date) => {
    if (!ar) return d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" });
    const h = d.getHours();
    const m = d.getMinutes();
    const part = h < 12 ? "الصبح" : h < 17 ? "بعد الضهر" : "بالليل";
    const h12 = h % 12 || 12;
    if (m === 0) return h12 + " " + part;
    if (m === 30) return h12 + " ونص " + part;
    if (m === 15) return h12 + " وربع " + part;
    if (m === 45) return (h12 === 12 ? 1 : h12 + 1) + " إلا ربع " + part;
    return h12 + " و" + m + " " + part;
  };

  const spokenMsa = (d: Date) => {
    const h = d.getHours();
    const m = d.getMinutes();
    const part = h < 12 ? "صباحا" : h < 17 ? "بعد الظهر" : "مساء";
    const h12 = h % 12 || 12;
    if (m === 0) return h12 + " " + part;
    if (m === 30) return h12 + " والنصف " + part;
    if (m === 15) return h12 + " والربع " + part;
    if (m === 45) return (h12 === 12 ? 1 : h12 + 1) + " إلا ربعا " + part;
    return h12 + " و" + m + " دقيقة " + part;
  };

  const audioEl = useRef<HTMLAudioElement | null>(null);
  const sayCloud = async (text: string) => {
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang: ar ? "ar" : "en" }),
      });
      if (!res.ok) return false;
      const url = URL.createObjectURL(await res.blob());
      audioEl.current?.pause();
      const a = new Audio(url);
      audioEl.current = a;
      a.onended = () => { URL.revokeObjectURL(url); setPhase("idle"); };
      a.onerror = () => setPhase("idle");
      setPhase("speaking");
      await a.play();
      return true;
    } catch {
      return false;
    }
  };

  // What is shown stays as designed; what is spoken is plain modern standard Arabic with no diacritics (see msa below).
  const say = (text: string, speak?: string) => {
    setReply(text);
    setReplySpeak(speak ?? text);
    if (ar && speak) text = speak;
    // The same server voice for every visitor; the phone's own voice is only the fallback if the server is unreachable.
    setPhase("thinking");
    sayCloud(text).then((ok) => { if (!ok) sayLocal(text); });
  };
  const sayLocal = (text: string) => {
    if (!("speechSynthesis" in window)) {
      setPhase("idle");
      return;
    }
    const ss = window.speechSynthesis;
    ss.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const want = ar ? "ar-eg" : "en-gb";
    u.lang = ar ? "ar-EG" : "en-GB";
    const voices = ss.getVoices();
    // An Egyptian voice first; any Arabic voice second; never a non-Arabic voice reading Arabic.
    const v =
      voices.find((x) => x.lang.replace("_", "-").toLowerCase() === want) ??
      voices.find((x) => x.lang.toLowerCase().startsWith(ar ? "ar" : "en"));
    if (v) u.voice = v;
    u.rate = 1;
    u.pitch = 1;
    u.onend = () => setPhase("idle");
    u.onerror = () => setPhase("idle");
    setPhase("speaking");
    ss.speak(u);
  };
  const stopSpeech = () => {
    audioEl.current?.pause();
    window.speechSynthesis?.cancel();
    setPhase("idle");
  };
  useEffect(() => () => { window.speechSynthesis?.cancel(); try { rec.current?.abort(); } catch { /* not started */ } }, []);

  const T = (a: string, e: string) => (ar ? a : e);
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
      say(T("لو ده طارئ، اتصل بالإسعاف على 123 دلوقتي، أو روح أقرب طوارئ. وكلّم الدكتور أو الصيدلي. أنا مش هقدر أساعد في الحالة دي.", "If this is an emergency, call the ambulance on 123 now, or go to the nearest emergency room. Then contact your doctor or pharmacist. I cannot help with this."), ar ? "إذا كانت الحالة طارئة، فاتصل بالإسعاف على الرقم 123 الآن، أو توجه إلى أقرب قسم طوارئ. ثم تحدث إلى الطبيب أو الصيدلي. لا أستطيع المساعدة في هذه الحالة." : undefined);
      return;
    }
    if (intent === "yes" || intent === "no") {
      if (!pending) {
        say(T("مفيش حاجة مستنية منك دلوقتي. تقدر تسألني عن أدويتك.", "Nothing is waiting for you right now. You can ask me about your medicines."), "لا يوجد شيء ينتظر منك الآن. يمكنك أن تسألني عن أدويتك.");
        return;
      }
      const p = pending;
      setPending(null);
      if (intent === "no") {
        say(T("ماشي، مسجلتش حاجة.", "Okay, I did not record anything."), "حسنا، لم أسجل شيئا.");
        return;
      }
      logger.record(p, "taken").then(() => say(T("سجلت إنك أخدت " + view.nameOf(p.medId) + ".", "I recorded that you took " + view.nameOf(p.medId) + "."), "سجلت أنك تناولت " + view.nameOf(p.medId) + "."));
      return;
    }
    if (looksLikeInteractionQuestion(text) && (intent === "help" || drugsIn(text).length > 0)) {
      setPending(null);
      { const ix = answerInteraction(text, drugLabel); say(ix.text, ix.speak); }
      return;
    }
    if (view.loading || !view.hasMeds) {
      say(view.hasMeds === false && !view.loading ? T("مفيش أدوية مسجلة عندك. ضيف أدويتك الأول.", "You have no medicines saved. Add your medicines first.") : T("ثانية واحدة، بجيب أدويتك.", "One second, getting your medicines."), view.hasMeds === false && !view.loading ? "لا توجد أدوية مسجلة لديك. أضف أدويتك أولا." : "لحظة واحدة، أحضر أدويتك.");
      return;
    }
    const focus = view.overdue[0] ?? view.next;
    if (intent === "log") {
      const target = view.overdue[0];
      if (!target) {
        say(T("مفيش جرعة مستنية تتسجل دلوقتي. لو أخدت دواء مش عندي، اسأل الصيدلي أو الدكتور.", "There is no dose waiting to be recorded now. If you took a medicine I do not have, ask your pharmacist or doctor."), "لا توجد جرعة تنتظر التسجيل الآن. إذا تناولت دواء ليس لدي، فاسأل الصيدلي أو الطبيب.");
        return;
      }
      setPending(target);
      say(T("تسجل إنك أخدت " + view.nameOf(target.medId) + " الساعة " + spoken(target.at) + "؟", "Record that you took " + view.nameOf(target.medId) + " at " + spoken(target.at) + "?"), "هل تريد تسجيل أنك تناولت " + view.nameOf(target.medId) + " في الساعة " + spokenMsa(target.at) + "؟");
      return;
    }
    if (intent === "now") {
      if (view.overdue[0]) {
        const o = view.overdue[0];
        say(T(view.nameOf(o.medId) + " كان ميعادها " + spoken(o.at) + "، ولسه مسجلتش. الجرعة المكتوبة عندك: " + (view.doseOf(o.medId) || "مش مسجلة") + ". لو مش متأكد إنك أخدتها، اسأل الصيدلي أو الدكتور.", view.nameOf(o.medId) + " was due at " + spoken(o.at) + " and is not recorded. Your written dose: " + (view.doseOf(o.medId) || "not saved") + ". If you are not sure you took it, ask your pharmacist or doctor."), "موعد " + view.nameOf(o.medId) + " كان في الساعة " + spokenMsa(o.at) + " ولم يسجل بعد. الجرعة المكتوبة لديك " + (view.doseOf(o.medId) || "غير مسجلة") + ". إذا لم تكن متأكدا من أنك تناولته، فاسأل الصيدلي أو الطبيب.");
      } else if (view.next) {
        const n = view.next;
        say(T("مفيش جرعة متأخرة. الجرعة الجاية " + view.nameOf(n.medId) + " الساعة " + spoken(n.at) + ". الجرعة المكتوبة: " + (view.doseOf(n.medId) || "مش مسجلة") + ".", "No dose is late. Your next is " + view.nameOf(n.medId) + " at " + spoken(n.at) + ". Your written dose: " + (view.doseOf(n.medId) || "not saved") + "."), "لا توجد جرعة متأخرة. الجرعة القادمة " + view.nameOf(n.medId) + " في الساعة " + spokenMsa(n.at) + ". الجرعة المكتوبة " + (view.doseOf(n.medId) || "غير مسجلة") + ".");
      } else say(T("مفيش جرعات كمان النهارده.", "No more doses today."), "لا توجد جرعات أخرى اليوم.");
      return;
    }
    if (intent === "remaining") {
      if (!focus || view.overdue[0]) {
        say(view.overdue[0] ? T("عندك جرعة متأخرة مش مسجلة. تقدر تسألني: آخد إيه دلوقتي؟", "You have a late dose not recorded. You can ask me: what do I take now?") : T("مفيش جرعات كمان النهارده.", "No more doses today."), view.overdue[0] ? "لديك جرعة متأخرة لم تسجل. يمكنك أن تسألني: ماذا آخذ الآن؟" : "لا توجد جرعات أخرى اليوم.");
        return;
      }
      const mins = Math.max(0, Math.round((focus.at.getTime() - Date.now()) / 60000));
      const h = Math.floor(mins / 60), m = mins % 60;
      const span = ar ? (h ? h + " ساعة و" : "") + m + " دقيقة" : (h ? h + " h " : "") + m + " min";
      const spanMsa = (h ? h + " ساعة و" : "") + m + " دقيقة";
      say(T("فاضل " + span + " على " + view.nameOf(focus.medId) + "، الساعة " + spoken(focus.at) + ".", span + " until " + view.nameOf(focus.medId) + ", at " + spoken(focus.at) + "."), "بقي " + spanMsa + " على " + view.nameOf(focus.medId) + "، في الساعة " + spokenMsa(focus.at) + ".");
      return;
    }
    if (intent === "today") {
      const rows = dosesNow();
      if (!rows.length) {
        say(T("مفيش جرعات النهارده.", "No doses today."), "لا توجد جرعات اليوم.");
        return;
      }
      const lab = (s: string) => (s === "taken" ? T("اتاخدت", "taken") : s === "overdue" ? T("متأخرة ولسه مسجلتش", "late, not recorded") : s === "missed" ? T("مسجلة إنها فاتت", "recorded as missed") : s === "skipped" ? T("مسجلة إنها اتخطت", "recorded as skipped") : T("لسه", "upcoming"));
      const labMsa = (s: string) => (s === "taken" ? "تم تناولها" : s === "overdue" ? "متأخرة ولم تسجل" : s === "missed" ? "سجلت على أنها فائتة" : s === "skipped" ? "سجلت على أنها متروكة" : "لم يحن موعدها");
      say(rows.map(({ d, s }) => view.nameOf(d.medId) + " " + spoken(d.at) + "، " + lab(s)).join(". ") + ".", rows.map(({ d, s }) => view.nameOf(d.medId) + " " + spokenMsa(d.at) + "، " + labMsa(s)).join(". ") + ".");
      return;
    }
    say(T("مش فاهم السؤال. تقدر تسألني: آخد إيه دلوقتي؟ أو: إيه أدويتي النهارده؟ أو: فاضل قد إيه على الدوا الجاي؟", "I did not understand the question. You can ask me: what do I take now? Or: what are my medicines today? Or: how long until the next dose?"), "لم أفهم السؤال. يمكنك أن تسأل: ماذا آخذ الآن؟ أو: ما أدويتي اليوم؟ أو: كم بقي على الجرعة القادمة؟");
  };

  const cloudStream = useRef<MediaStream | null>(null);
  const cloudRec = useRef<MediaRecorder | null>(null);
  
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
          // The model only reads the sentence (intent + spoken names). The answer itself is built from our own tables.
          let said: string = j.text;
          try {
            const u = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/understand`, {
              method: "POST",
              headers: { Authorization: `Bearer ${s.session?.access_token ?? ""}`, apikey: import.meta.env.VITE_SUPABASE_KEY as string, "Content-Type": "application/json" },
              body: JSON.stringify({ text: j.text }),
            });
            if (u.ok) {
              const o = await u.json();
              if (o.intent === "interaction" && Array.isArray(o.drugs)) said = j.text + " مع " + o.drugs.join(" ");
              else if (o.intent === "emergency") said = j.text + " طوارئ";
            }
          } catch { /* the plain transcript still works */ }
          answer(said);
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

  const typedRef = useRef<HTMLInputElement | null>(null);
  const micTimer = useRef<number | null>(null);
  const clearMicTimer = () => {
    if (micTimer.current) {
      clearTimeout(micTimer.current);
      micTimer.current = null;
    }
  };
  // Every dead end lands here: one plain line, then the typing box in front of her.
  const useTyped = (msg: string) => {
    clearMicTimer();
    setPhase("idle");
    setMicErr(msg);
    setTimeout(() => {
      typedRef.current?.focus();
      typedRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 80);
  };

  const listen = () => {
    setMicErr("");
    if (typeof window !== "undefined" && !window.isSecureContext) {
      useTyped(T("المتصفح بيمنع الميكروفون على الوصلة دي. اكتب سؤالك تحت.", "The browser blocks the microphone on this connection. Type your question below."));
      return;
    }
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (canCloud) {
      listenCloud();
      return;
    }
    if (!SR) {
      useTyped(T("الميكروفون مش شغال في المتصفح ده. اكتب سؤالك تحت، والكتابة بتشتغل عادي.", "Voice input does not work in this browser. Type your question below; typing works fine."));
      return;
    }
    try {
      stopSpeech();
      const r = new SR();
      r.lang = ar ? "ar-EG" : "en-GB";
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.continuous = false;
      let got = false;
      r.onresult = (e: any) => {
        got = true;
        clearMicTimer();
        const said = String(e?.results?.[0]?.[0]?.transcript ?? "").trim();
        if (!said) {
          useTyped(T("ماسمعتش كلام. اتكلم تاني، أو اكتب سؤالك تحت.", "I did not hear words. Try again, or type your question below."));
          return;
        }
        answer(said);
      };
      r.onerror = (e: any) => {
        clearMicTimer();
        const code = String(e?.error ?? "");
        if (code === "aborted") {
          setPhase("idle");
          return;
        }
        if (code === "not-allowed" || code === "service-not-allowed") {
          useTyped(T("محتاجين إذن الميكروفون. من إعدادات المتصفح اسمح بالميكروفون، أو اكتب سؤالك تحت.", "The microphone permission is needed. Allow it in the browser settings, or type your question below."));
          return;
        }
        if (code === "network") {
          useTyped(T("المتصفح مش قادر يستخدم خدمة الصوت دلوقتي. اكتب سؤالك تحت، والكتابة بتشتغل عادي.", "The browser cannot reach the speech service right now. Type your question below; typing works fine."));
          return;
        }
        if (code === "audio-capture") {
          useTyped(T("الميكروفون مش متاح. اتأكد إن مفيش تطبيق تاني شغال عليه، أو اكتب سؤالك تحت.", "The microphone is not available. Check that no other app is using it, or type your question below."));
          return;
        }
        useTyped(T("ماسمعتش كلام. اتكلم تاني، أو اكتب سؤالك تحت.", "I did not hear words. Try again, or type your question below."));
      };
      r.onend = () => {
        clearMicTimer();
        setPhase((p) => (p === "listening" ? "idle" : p));
        if (!got) {
          setMicErr((m) => m || T("مش سامع حاجة. اتكلم تاني، أو اكتب سؤالك تحت.", "I am not hearing anything. Try again, or type your question below."));
          setTimeout(() => typedRef.current?.focus(), 80);
        }
      };
      rec.current = r;
      setPhase("listening");
      r.start();
      micTimer.current = window.setTimeout(() => {
        try {
          r.stop();
        } catch {
          /* already stopped */
        }
        if (!got) useTyped(T("مش سامع حاجة. اكتب سؤالك تحت.", "I am not hearing anything. Type your question below."));
      }, 12000);
    } catch {
      useTyped(T("الميكروفون مش متاح. اكتب سؤالك تحت.", "The microphone is not available. Type your question below."));
    }
  };

  const label = phase === "listening" ? T("بسمعك", "Listening") : phase === "thinking" ? T("لحظة", "One moment") : phase === "speaking" ? T("بكلمك", "Speaking") : T("اضغط واتكلم", "Tap and speak");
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
        <p className="muted talk-hint">{T("لو الميكروفون مش سامعك، اكتب سؤالك تحت.", "If the microphone does not hear you, type your question below.")}</p>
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
            <Btn variant="secondary" onClick={() => say(reply, replySpeak)}>
              <Icon name="play" size={20} /> {T("كرر", "Repeat")}
            </Btn>
            <Btn variant="ghost" onClick={stopSpeech}>
              <Icon name="stop" size={20} /> {T("وقف", "Stop")}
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
            <input id="talk-typed" ref={typedRef} className="input talk-input" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={200} />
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
