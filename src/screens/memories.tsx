import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { db } from "../data/db";
import { Btn, Card, Empty, Field, Icon, PageHead, Skel } from "../components/ui";

const MAX_ITEMS = 60;
const MAX_SECONDS = 60;

async function toJpeg(f: File): Promise<Blob> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.72));
  if (!blob) throw new Error("image");
  return blob;
}

function Voice({ url, label }: { url: string; label: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  return (
    <>
      <audio ref={ref} src={url} preload="none" onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />
      <Btn variant="secondary" onClick={() => (playing ? ref.current?.pause() : ref.current?.play())} aria-pressed={playing}>
        <Icon name={playing ? "stop" : "play"} size={22} />
        {label}
      </Btn>
    </>
  );
}

export function MemoryLane() {
  const { patientProfileId } = useAuth();
  return <MemoryList pid={patientProfileId} editable />;
}

export function MemoryList({ pid: patientProfileId, editable, who }: { pid: string | null | undefined; editable?: boolean; who?: string }) {
  const { t } = useLang();
  const person = who || "";
  const [items, setItems] = useState<any[] | null>(null);
  const [urls, setUrls] = useState<Record<string, { photo?: string; audio?: string }>>({});
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState("");

  const load = async () => {
    if (!patientProfileId) return;
    const res = await db.from("patient_memories").select("*").eq("patient_profile_id", patientProfileId).order("created_at", { ascending: false });
    if (res.error) {
      setErr("memories.loadFail");
      setItems([]);
      return;
    }
    const rows: any[] = res.data ?? [];
    const next: Record<string, { photo?: string; audio?: string }> = {};
    await Promise.all(
      rows.map(async (m) => {
        next[m.id] = {};
        if (m.photo_path) next[m.id].photo = (await db.storage.from("memories").createSignedUrl(m.photo_path, 3600)).data?.signedUrl;
        if (m.audio_path) next[m.id].audio = (await db.storage.from("memories").createSignedUrl(m.audio_path, 3600)).data?.signedUrl;
      }),
    );
    setUrls(next);
    setItems(rows);
  };
  useEffect(() => {
    load();
  }, [patientProfileId]);

  const remove = async (m: any) => {
    if (!window.confirm(t("memories.confirmDelete"))) return;
    const paths = [m.photo_path, m.audio_path].filter(Boolean);
    if (paths.length) await db.storage.from("memories").remove(paths);
    await db.from("patient_memories").delete().eq("id", m.id);
    load();
  };

  return (
    <>
      {editable && (
        <Link to="/patient" className="back-link">
          <Icon name="arrow" size={22} /> {t("common.back")}
        </Link>
      )}
      <PageHead
        title={editable ? t("memories.title") : t("memories.viewerTitle", { n: person })}
        sub={editable ? t("memories.sub") : t("memories.viewerSub", { n: person })}
        icon="heart"
      />
      {editable && (
        <p className="muted">
          <Icon name="lock" size={18} /> {t("memories.private")}
        </p>
      )}
      {err && <p className="error" role="alert">{t(err)}</p>}
      {editable && !adding && (
        <Btn size="lg" block onClick={() => setAdding(true)} disabled={(items?.length ?? 0) >= MAX_ITEMS}>
          <Icon name="plus" size={22} /> {t("memories.add")}
        </Btn>
      )}
      {editable && adding && patientProfileId && (
        <AddMemory
          pid={patientProfileId}
          onDone={() => {
            setAdding(false);
            load();
          }}
          onCancel={() => setAdding(false)}
        />
      )}
      {items === null ? (
        <Skel h={160} />
      ) : items.length === 0 && !adding ? (
        <Card>
          <Empty icon="heart" title={editable ? t("memories.empty") : t("memories.viewerEmpty")}>
            <p className="muted">{editable ? t("memories.emptyHint") : t("memories.viewerEmptyHint", { n: person })}</p>
          </Empty>
        </Card>
      ) : (
        <div className="stack">
          {items.map((m) => (
            <Card key={m.id} className="memory-card">
              {urls[m.id]?.photo && <img className="memory-photo" src={urls[m.id].photo} alt={m.title} />}
              <h2>{m.title}</h2>
              {(m.person_name || m.relationship) && (
                <p className="memory-who">{[m.person_name, m.relationship].filter(Boolean).join(" · ")}</p>
              )}
              {m.story && <p className="memory-story">{m.story}</p>}
              <div className="memory-actions">
                {urls[m.id]?.audio && <Voice url={urls[m.id].audio!} label={t("memories.listen")} />}
                {editable && (
                  <Btn variant="ghost" onClick={() => remove(m)}>
                    <Icon name="trash" size={20} /> {t("memories.delete")}
                  </Btn>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function AddMemory({ pid, onDone, onCancel }: { pid: string; onDone: () => void; onCancel: () => void }) {
  const { t } = useLang();
  const [title, setTitle] = useState("");
  const [person, setPerson] = useState("");
  const [rel, setRel] = useState("");
  const [story, setStory] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoPrev, setPhotoPrev] = useState<string | null>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [audioPrev, setAudioPrev] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const [rec, setRec] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [detail, setDetail] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const canRecord = typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia;

  const onPhoto = async (f?: File | null) => {
    if (!f) return;
    try {
      const b = await toJpeg(f);
      setPhoto(b);
      setPhotoPrev(URL.createObjectURL(b));
    } catch {
      setErr("memories.photoFail");
    }
  };

  const start = async () => {
    setErr("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((x) => x.stop());
        const b = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
        setAudio(b);
        setAudioPrev(URL.createObjectURL(b));
        setRec(false);
        window.clearInterval(timer.current);
      };
      recorder.current = mr;
      mr.start();
      setRec(true);
      setSecs(0);
      const t0 = Date.now();
      timer.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - t0) / 1000);
        setSecs(s);
        if (s >= MAX_SECONDS && mr.state === "recording") mr.stop();
      }, 500);
    } catch {
      setErr("memories.micFail");
    }
  };
  const stop = () => recorder.current?.state === "recording" && recorder.current.stop();

  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      const id = crypto.randomUUID();
      let photo_path: string | null = null;
      let audio_path: string | null = null;
      if (photo) {
        photo_path = `${pid}/${id}.jpg`;
        const up = await db.storage.from("memories").upload(photo_path, photo, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
      }
      if (audio) {
        const type = (audio.type || "audio/webm").split(";")[0];
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("mpeg") ? "mp3" : "webm";
        audio_path = `${pid}/${id}.${ext}`;
        const up = await db.storage.from("memories").upload(audio_path, audio, { contentType: type });
        if (up.error) throw up.error;
      }
      const ins = await db.from("patient_memories").insert({
        id,
        patient_profile_id: pid,
        title: title.trim(),
        person_name: person.trim() || null,
        relationship: rel.trim() || null,
        story: story.trim() || null,
        photo_path,
        audio_path,
        audio_seconds: audio ? Math.max(1, Math.min(MAX_SECONDS, secs || 1)) : null,
      });
      if (ins.error) throw ins.error;
      onDone();
    } catch (e: any) {
      console.error("memory save", e);
      setDetail(String(e?.message ?? e).slice(0, 160));
      setErr("memories.saveFail");
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2>{t("memories.add")}</h2>
      <div className="stack">
        <Field id="mtitle" icon="heart" label={t("memories.fTitle")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        <Field id="mperson" icon="user" label={t("memories.fPerson")} hint={t("common.optional")} value={person} onChange={(e) => setPerson(e.target.value)} maxLength={80} />
        <Field id="mrel" icon="users" label={t("memories.fRel")} hint={t("common.optional")} value={rel} onChange={(e) => setRel(e.target.value)} maxLength={60} />
        <label className="field-label" htmlFor="mstory">{t("memories.fStory")}</label>
        <textarea id="mstory" className="input" rows={4} maxLength={1500} value={story} onChange={(e) => setStory(e.target.value)} />
        <label className="btn btn-ghost">
          <Icon name="camera" size={22} /> {t(photo ? "memories.changePhoto" : "memories.addPhoto")}
          <input type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>
        {photoPrev && <img className="memory-photo" src={photoPrev} alt="" />}
        {canRecord ? (
          <div className="memory-actions">
            {!rec ? (
              <Btn variant="ghost" onClick={start}>
                <Icon name="mic" size={22} /> {t(audio ? "memories.reRecord" : "memories.record")}
              </Btn>
            ) : (
              <Btn variant="secondary" onClick={stop}>
                <Icon name="stop" size={22} /> {t("memories.stopRec", { n: secs })}
              </Btn>
            )}
          </div>
        ) : (
          <p className="muted">{t("memories.noRecord")}</p>
        )}
        {audioPrev && !rec && <audio controls src={audioPrev} />}
        {err && <p className="error" role="alert">{t(err)}{detail && <small dir="ltr" style={{ display: "block", opacity: 0.7 }}>{detail}</small>}</p>}
        <div className="memory-actions">
          <Btn size="lg" onClick={save} disabled={busy || rec || !title.trim()}>
            <Icon name="check" size={22} /> {t("memories.save")}
          </Btn>
          <Btn variant="ghost" onClick={onCancel} disabled={busy}>{t("memories.cancel")}</Btn>
        </div>
      </div>
    </Card>
  );
}
