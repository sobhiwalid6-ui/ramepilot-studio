"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Checkpoint = { status: string; progress: number; error: string | null; updatedAt: string };
type Summary = {
  mode: "manual" | "automatic";
  checkpoints: Record<string, Checkpoint>;
  script: { scripts: number; paragraphs: number; scenes: number; characters: number; percent: number; complete: boolean };
  images: { expected: number; completed: number; failed: number; percent: number; complete: boolean };
  audio: { expected: number; completed: number; percent: number; complete: boolean };
};
type StageKey = "script" | "world" | "images" | "audio" | "montage" | "export";
type Props = { projectId: string; onNavigate: (tab: string) => void };
async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "وقع خطأ");
  return data;
}
export default function ProductionControlCenter({ projectId, onNavigate }: Props) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyStage, setBusyStage] = useState("");
  const [error, setError] = useState("");
  const base = "/api/projects/" + projectId + "/production";
  const refresh = useCallback(async () => {
    const data = await api(base);
    setSummary(data.summary);
  }, [base]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try { const data = await api(base); if (active) setSummary(data.summary); }
      catch (e) { if (active) setError(e instanceof Error ? e.message : "تعذر تحميل التقدم"); }
      finally { if (active) setLoading(false); }
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [base]);
  const s = summary;
  const rows = useMemo(() => {
    if (!s) return [];
    const values: { key: StageKey; code: string; title: string; detail: string; value: number; complete: boolean; destination: string; href?: string }[] = [
      { key: "script", code: "01", title: "كتابة السكريبت", detail: s.script.scripts + " سكريبت · " + s.script.paragraphs + " فقرة", value: s.script.percent, complete: s.script.complete, destination: "السكريبت" },
      { key: "world", code: "02", title: "تقسيم القصة وبناء العالم", detail: s.script.scenes + " مشهد · " + s.script.characters + " شخصية", value: s.script.complete ? 100 : 0, complete: s.script.complete, destination: "المشاهد" },
      { key: "images", code: "03", title: "توليد الصور", detail: s.images.completed + " / " + s.images.expected + " صورة محفوظة", value: s.images.percent, complete: s.images.complete, destination: "استوديو الصور" },
      { key: "audio", code: "04", title: "التسجيل الصوتي", detail: s.audio.completed + " / " + s.audio.expected + " مقطع صوتي", value: s.audio.percent, complete: s.audio.complete, destination: "استوديو الصوت" },
      { key: "montage", code: "05", title: "المونتاج وتجميع الفيديو", detail: "ترتيب المشاهد وربط الصور والتسجيلات وإنشاء المعاينة الكاملة.", value: s.checkpoints.montage?.progress || 0, complete: s.checkpoints.montage?.status === "completed", destination: "استوديو المونتاج", href: "/projects/" + projectId + "/editor" },
      { key: "export", code: "06", title: "تصدير الفيديو MP4", detail: "تحويل الفيديو المركّب إلى MP4 مع عرض نسبة التحويل.", value: s.checkpoints.export?.progress || 0, complete: s.checkpoints.export?.status === "completed", destination: "استوديو المونتاج", href: "/projects/" + projectId + "/editor" },
    ];
    return values.map(row => {
      const checkpoint = s.checkpoints[row.key];
      const status = row.complete ? "completed" : checkpoint?.status || "queued";
      const label = row.complete ? "مكتملة" : status === "failed" ? "متوقفة بسبب خطأ" : status === "running" ? "جارية" : "في الانتظار";
      return { ...row, status, label, error: checkpoint?.error || "" };
    });
  }, [s, projectId]);
  const overall = rows.length ? Math.round(rows.reduce((total, row) => total + row.value, 0) / rows.length) : 0;
  async function launch(row: typeof rows[number]) {
    const action = row.status === "failed" ? "resume" : row.status === "running" ? "resume" : "start";
    setBusyStage(row.key); setError("");
    try {
      await api(base, { method: "POST", body: JSON.stringify({ stage: row.key, action }) });
      await refresh();
      if (row.href) window.location.assign(row.href);
      else onNavigate(row.destination);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر بدء المرحلة أو استكمالها"); }
    finally { setBusyStage(""); }
  }
  async function continueAutomatic() {
    const next = rows.find(row => !row.complete);
    if (!next) { setError("جميع المراحل المسجلة مكتملة."); return; }
    await launch(next);
  }
  return <section className="card">
    <div className="eyebrow">FRAMEPILOT / PRODUCTION STATUS</div>
    <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
      <div><h2 className="section-title" style={{marginBottom:5}}>مركز الإنتاج والإخراج</h2><p className="muted" style={{margin:0}}>تتبّع المراحل، ابدأ أي مرحلة يدوياً أو استكمل المرحلة اللي توقفات.</p></div>
      <button className="btn secondary" onClick={() => void refresh().catch(e => setError(e.message))}>↻ تحديث الحالة</button>
    </div>
    {loading ? <p className="muted">كنحمّلو تقدم المشروع…</p> : s && <>
      <div className="card" style={{marginTop:14,background:"#0d121a"}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",flexWrap:"wrap"}}><b>التقدم العام للإنتاج</b><b>{overall}%</b></div>
        <div className="progress"><i style={{width:overall+"%"}}/></div>
        <p className="muted" style={{fontSize:12,marginBottom:10}}>نمط المشروع: {s.mode === "automatic" ? "أوتوماتيكي" : "يدوي"}</p>
        {s.mode === "automatic" && <button className="btn" disabled={!!busyStage || rows.every(row=>row.complete)} onClick={()=>void continueAutomatic()}>{busyStage?"كنحضرو المرحلة…":"✦ تشغيل / استكمال المسار الأوتوماتيكي"}</button>}
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:10,marginTop:12}}>
        {rows.map(row=><article className="card" key={row.code} style={{margin:0}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><span className="eyebrow">STAGE {row.code}</span><b style={{fontSize:18}}>{row.value}%</b></div>
          <h3 className="section-title" style={{margin:"7px 0"}}>{row.title}</h3>
          <div className="progress"><i style={{width:row.value+"%"}}/></div>
          <p className="muted" style={{fontSize:12,marginBottom:5}}>{row.detail}</p>
          <b style={{fontSize:12,color:row.complete?"#9de5c2":row.status==="failed"?"#ffaaaa":row.status==="running"?"#c7b4ff":"#c7cde0"}}>{row.label}</b>
          {row.error && <p role="alert" style={{fontSize:12,color:"#ffaaaa",margin:"7px 0"}}>سبب التوقف: {row.error}</p>}
          {!row.complete && <button className="btn secondary" disabled={!!busyStage} onClick={()=>void launch(row)} style={{width:"100%",marginTop:10}}>{busyStage===row.key?"كنحضرو…":row.status==="failed"?"↻ استكمال المرحلة":row.status==="running"?"متابعة المرحلة":"▶ ابدأ المرحلة"}</button>}
          {row.href && <Link className="btn secondary" href={row.href} style={{display:"inline-flex",justifyContent:"center",textDecoration:"none",marginTop:8,width:"100%"}}>{row.complete?"فتح استوديو المونتاج": "فتح أدوات المرحلة"}</Link>}
        </article>)}
      </div>
    </>}
    {error && <p role="alert" style={{color:"#ffaaaa",marginTop:12}}>{error}</p>}
    <p className="muted" style={{fontSize:11,marginTop:12}}>نقطة التوقف كتتحفظ فقاعدة البيانات؛ استكمال المرحلة ما كيمسحش النتائج اللي تسجلات قبل.</p>
  </section>;
}
