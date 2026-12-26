"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Summary = {
  mode: "manual" | "automatic";
  script: { scripts: number; paragraphs: number; scenes: number; characters: number; percent: number; complete: boolean };
  images: { expected: number; completed: number; failed: number; percent: number; complete: boolean };
  audio: { expected: number; completed: number; percent: number; complete: boolean };
};
type Props = { projectId: string; onNavigate: (tab: string) => void };
async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "وقع خطأ");
  return data;
}
const percent = (done: number, total: number) => total ? Math.min(100, Math.round(done / total * 100)) : 0;

export default function ProductionControlCenter({ projectId, onNavigate }: Props) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState<"images" | "audio" | "all" | "">("");
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const pauseRef = useRef(false);
  const stopRef = useRef(false);
  const base = "/api/projects/" + projectId + "/production";

  const refresh = useCallback(async () => {
    const data = await api(base);
    setSummary(data.summary);
    return data.summary as Summary;
  }, [base]);

  useEffect(() => { void refresh().catch(e => setError(e.message)).finally(() => setLoading(false)); }, [refresh]);

  async function setMode(mode: "manual" | "automatic") {
    setError("");
    try {
      await api(base, { method: "PATCH", body: JSON.stringify({ mode }) });
      await refresh();
      setStatus(mode === "manual" ? "تم تفعيل التحكم اليدوي." : "تم تفعيل التشغيل الأوتوماتيكي. غادي ينفذ المراحل المتاحة بالتتابع.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ نمط التشغيل"); }
  }

  async function runImages() {
    if (!summary || running) return;
    setRunning("images"); setPaused(false); pauseRef.current = false; stopRef.current = false; setError("");
    let completedNow = 0; let failedNow = 0;
    try {
      const [projectData, imageData] = await Promise.all([
        api("/api/projects/" + projectId),
        api("/api/projects/" + projectId + "/images")
      ]);
      const characters = projectData.project.characters || [];
      const scenes = projectData.project.scenes || [];
      const assets = imageData.images || [];
      const hasCharacter = new Set(assets.map((x: { character?: { id: string } | null }) => x.character?.id).filter(Boolean));
      const hasScene = new Set(assets.map((x: { scene?: { id: string } | null }) => x.scene?.id).filter(Boolean));
      const jobs = [
        ...characters.filter((x: { id: string }) => !hasCharacter.has(x.id)).map((x: { id: string }) => ({ targetType: "character", targetId: x.id })),
        ...scenes.filter((x: { id: string }) => !hasScene.has(x.id)).map((x: { id: string }) => ({ targetType: "scene", targetId: x.id }))
      ];
      if (!jobs.length) { setStatus("جميع الصور المطلوبة موجودة ومحفوظة بالفعل."); await refresh(); return; }
      for (let i = 0; i < jobs.length; i++) {
        while (pauseRef.current && !stopRef.current) await new Promise(resolve => setTimeout(resolve, 350));
        if (stopRef.current) break;
        const job = jobs[i];
        setStatus("توليد الصورة " + (i + 1) + " من " + jobs.length + "…");
        try {
          await api("/api/projects/" + projectId + "/images", { method: "POST", body: JSON.stringify(job) });
          completedNow++;
        } catch (e) {
          failedNow++;
          setError(e instanceof Error ? e.message : "تعذر توليد صورة");
        }
        await refresh();
      }
      setStatus(stopRef.current ? "توقف الطابور. الصور الناجحة محفوظة؛ اضغط استكمال للمتبقي." : "انتهى توليد الصور: " + completedNow + " ناجحة، " + failedNow + " فاشلة.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر بدء توليد الصور"); }
    finally { setRunning(""); setPaused(false); pauseRef.current = false; }
  }

  async function runAudio() {
    if (!summary || running) return;
    setRunning("audio"); setPaused(false); pauseRef.current = false; stopRef.current = false; setError("");
    let completedNow = 0; let failedNow = 0;
    try {
      const data = await api("/api/projects/" + projectId + "/scripts");
      const paragraphs = (data.scripts || []).flatMap((s: { id: string; paragraphs?: { id: string; text: string; audioUrl?: string | null }[] }) =>
        (s.paragraphs || []).filter(p => p.text?.trim() && !p.audioUrl).map(p => ({ scriptId: s.id, paragraph: p }))
      );
      if (!paragraphs.length) { setStatus("جميع الفقرات عندها صوت محفوظ، أو ما كايناش فقرات جاهزة."); await refresh(); return; }
      for (let i = 0; i < paragraphs.length; i++) {
        while (pauseRef.current && !stopRef.current) await new Promise(resolve => setTimeout(resolve, 350));
        if (stopRef.current) break;
        const item = paragraphs[i];
        setStatus("توليد الصوت للفقرة " + (i + 1) + " من " + paragraphs.length + "…");
        try {
          await api("/api/projects/" + projectId + "/scripts/" + item.scriptId + "/paragraphs/" + item.paragraph.id + "/audio", { method: "POST" });
          completedNow++;
        } catch (e) {
          failedNow++;
          setError(e instanceof Error ? e.message : "تعذر توليد فقرة صوتية");
        }
        await refresh();
      }
      setStatus(stopRef.current ? "توقف توليد الصوت. المقاطع الناجحة محفوظة؛ اضغط استكمال للمتبقي." : "انتهى توليد الصوت: " + completedNow + " ناجحة، " + failedNow + " فاشلة.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر بدء توليد الصوت"); }
    finally { setRunning(""); setPaused(false); pauseRef.current = false; }
  }

  async function runAllAvailable() {
    if (running) return;
    setError("");
    try {
      await runImages();
      const fresh = await refresh();
      if (stopRef.current) return;
      if (fresh.images.complete) await runAudio();
      setStatus("سالات المراحل المتاحة حالياً. المونتاج والرندر غادي يتفعّلو ملي نكملو بناء Video Studio.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تشغيل المراحل"); }
  }

  function togglePause() {
    const next = !pauseRef.current;
    pauseRef.current = next;
    setPaused(next);
    setStatus(next ? "توقف مؤقتاً. المهمة الحالية غادي تكمل، ومن بعدها يتوقف الطابور." : "استكمال الطابور…");
  }
  function stopQueue() { stopRef.current = true; pauseRef.current = false; setPaused(false); setStatus("كنوقف الطابور بعد المهمة الحالية…"); }

  const s = summary;
  const overall = s ? Math.round((s.script.percent + s.images.percent + s.audio.percent) / 3) : 0;
  const stageCard = (number: string, title: string, description: string, value: number, detail: string, action: string, onAction: () => void, disabled = false) => (
    <section className="card" style={{ marginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <div><div className="eyebrow">STAGE {number}</div><h3 className="section-title" style={{ margin: "5px 0" }}>{title}</h3></div>
        <b style={{ fontSize: 22 }}>{value}%</b>
      </div>
      <div className="progress"><i style={{ width: value + "%" }} /></div>
      <p className="muted" style={{ marginBottom: 12 }}>{description}</p>
      <p style={{ fontSize: 13, margin: "8px 0 14px" }}>{detail}</p>
      <button className="btn secondary" disabled={disabled} onClick={onAction}>{action}</button>
    </section>
  );

  return <section className="card">
    <div className="eyebrow">FRAMEPILOT / PRODUCTION CONTROL</div>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <div><h2 className="section-title" style={{ marginBottom: 5 }}>مركز التحكم في الإنتاج</h2><p className="muted" style={{ margin: 0 }}>تحكم فكل مرحلة بوحدها، أو شغّل المراحل المتاحة بالتتابع.</p></div>
      <button className="btn secondary" onClick={() => void refresh().catch(e => setError(e.message))}>↻ تحديث الإحصائيات</button>
    </div>
    {loading ? <p className="muted">كنحمّلو تقدم المشروع…</p> : s && <>
      <div className="card" style={{ marginTop: 16, background: "#0d121a" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}><b>التقدم العام للمراحل المتاحة</b><b>{overall}%</b></div>
        <div className="progress"><i style={{ width: overall + "%" }} /></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          <button className={s.mode === "manual" ? "btn" : "btn secondary"} onClick={() => void setMode("manual")}>تحكم يدوي</button>
          <button className={s.mode === "automatic" ? "btn" : "btn secondary"} onClick={() => void setMode("automatic")}>تشغيل أوتوماتيكي</button>
        </div>
        <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>{s.mode === "manual" ? "كل مرحلة كتبدأ غير بأمرك." : "النظام كيشغل توليد الصور ثم الصوت. المونتاج والرندر مازال قيد التطوير."}</p>
      </div>
      {stageCard("01", "السيناريو والتقسيم", "السكريبت، الفقرات، المشاهد والشخصيات المحفوظة.", s.script.percent, s.script.paragraphs + " فقرة · " + s.script.scenes + " مشهد · " + s.script.characters + " شخصية · " + s.script.scripts + " سكريبت", "فتح العقل المركزي", () => onNavigate("العقل المركزي"))}
      {stageCard("02", "توليد الصور", "صور مرجعية للشخصيات ثم صور المشاهد. الصورة الناجحة كتتحفظ وما كتعاودش تتولد عند الاستكمال.", s.images.percent, s.images.completed + " صورة موجودة من أصل " + s.images.expected + " هدف", running === "images" ? (paused ? "استكمال" : "إيقاف مؤقت") : "ابدأ / استكمل توليد الصور", () => running === "images" ? togglePause() : void runImages(), running === "audio" || running === "all")}
      {stageCard("03", "توليد الصوت", "نفس صوت الراوي لجميع الفقرات. الفقرات اللي عندها صوت محفوظ كتتجاوز.", s.audio.percent, s.audio.completed + " مقطع صوتي من أصل " + s.audio.expected + " فقرة", running === "audio" ? (paused ? "استكمال" : "إيقاف مؤقت") : "ابدأ / استكمل توليد الصوت", () => running === "audio" ? togglePause() : void runAudio(), running === "images" || running === "all")}
      {stageCard("04", "المونتاج وتجميع الفيديو", "ربط الصور بالصوت، ترتيب المشاهد، الانتقالات والموسيقى.", 0, "قيد التطوير — ما كاين حتى فيديو كيتصدّر حالياً.", "قريباً: Video Studio", () => onNavigate("مكتبة الوسائط"), true)}
      {stageCard("05", "تصدير الفيديو", "إخراج MP4 بالجودة والقياس المختارين.", 0, "كيجي من بعد اكتمال المونتاج والرندر.", "قريباً: Export Center", () => {}, true)}
      <div className="card" style={{ marginTop: 12 }}>
        <b>تشغيل جميع المراحل المتاحة</b>
        <p className="muted">فعّل نمط التشغيل الأوتوماتيكي، ثم اضغط الزر. كيكمّل الصور الناقصة ثم يولّد الأصوات الناقصة، وكيحافظ على النتائج الناجحة. المونتاج والتصدير غادي نربطوهم فمرحلتهم.</p>
        <button className="btn" disabled={!!running || !s.script.paragraphs || s.mode !== "automatic"} onClick={() => void runAllAvailable()}>▶ تشغيل الصور والصوت بالتتابع</button>
        {running && <button className="btn secondary" style={{ marginInlineStart: 8 }} onClick={stopQueue}>إيقاف بعد المهمة الحالية</button>}
      </div>
    </>}
    {status && <p className="muted" role="status" style={{ marginTop: 14 }}>{status}</p>}
    {error && <div className="card" style={{ marginTop: 10, color: "#ffaaaa" }}>{error}</div>}
    <p className="muted" style={{ fontSize: 11, marginTop: 12 }}>ملاحظة: حفظ الصور والأصوات كيدار فقاعدة البيانات. التحكم فالتوقف المؤقت كيبقى مربوط بالمتصفح؛ إذا تسدّ، رجع للمركز واضغط استكمال، والنتائج الناجحة غادي تتجاوز.</p>
  </section>;
}
