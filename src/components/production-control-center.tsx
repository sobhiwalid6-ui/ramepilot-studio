"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Summary = {
  mode: "manual" | "automatic";
  script: { scripts: number; paragraphs: number; scenes: number; characters: number; percent: number; complete: boolean };
  images: { expected: number; completed: number; failed: number; percent: number; complete: boolean };
  audio: { expected: number; completed: number; percent: number; complete: boolean };
};
type Props = { projectId: string };
async function api(url: string) {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "وقع خطأ");
  return data;
}
export default function ProductionControlCenter({ projectId }: Props) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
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
    const timer = window.setInterval(() => { void load(); }, 12000);
    return () => { active = false; window.clearInterval(timer); };
  }, [base]);
  const s = summary;
  const rows = s ? [
    { code: "01", title: "كتابة السكريبت", detail: s.script.scripts + " سكريبت · " + s.script.paragraphs + " فقرة", value: s.script.percent, state: s.script.complete ? "مكتملة" : s.script.paragraphs ? "قيد الإنجاز" : "في الانتظار" },
    { code: "02", title: "تقسيم القصة وبناء العالم", detail: s.script.scenes + " مشهد · " + s.script.characters + " شخصية", value: s.script.complete ? 100 : 0, state: s.script.complete ? "مكتملة" : "في الانتظار" },
    { code: "03", title: "توليد الصور", detail: s.images.completed + " / " + s.images.expected + " صورة محفوظة", value: s.images.percent, state: s.images.complete ? "مكتملة" : s.images.completed ? "متوقفة / غير مكتملة" : "في الانتظار" },
    { code: "04", title: "التسجيل الصوتي", detail: s.audio.completed + " / " + s.audio.expected + " مقطع صوتي", value: s.audio.percent, state: s.audio.complete ? "مكتملة" : s.audio.completed ? "متوقفة / غير مكتملة" : "في الانتظار" },
    { code: "05", title: "المونتاج وتجميع الفيديو", detail: "استوديو المونتاج متاح لترتيب المشاهد وربط الصور والتسجيلات وإنشاء المعاينة وتجميع الفيديو.", value: 0, state: "جاهزة للاستخدام — افتح الاستوديو لمعرفة حالة مونتاج هذا المشروع", href: "/projects/" + projectId + "/editor", action: "فتح استوديو المونتاج" },
    { code: "06", title: "تصدير الفيديو MP4", detail: "تحويل الفيديو المركّب إلى MP4 وتحميل النسخة النهائية من داخل استوديو المونتاج.", value: 0, state: "أداة التصدير متاحة — تظهر حالة التحويل والتقدم داخل الاستوديو", href: "/projects/" + projectId + "/editor", action: "فتح التصدير" },
  ] : [];
  const overall = s ? Math.round((s.script.percent + s.images.percent + s.audio.percent) / 3) : 0;
  return <section className="card">
    <div className="eyebrow">FRAMEPILOT / PRODUCTION STATUS</div>
    <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
      <div><h2 className="section-title" style={{marginBottom:5}}>مركز الإنتاج والإخراج</h2><p className="muted" style={{margin:0}}>لوحة تتبع فقط: كتبيّن فين وصلات كل مرحلة وفين مازال خاصها تكمل.</p></div>
      <button className="btn secondary" onClick={() => void refresh().catch(e => setError(e.message))}>↻ تحديث الحالة</button>
    </div>
    {loading ? <p className="muted">كنحمّلو تقدم المشروع…</p> : s && <>
      <div className="card" style={{marginTop:14,background:"#0d121a"}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:8}}><b>التقدم العام للإنتاج</b><b>{overall}%</b></div>
        <div className="progress"><i style={{width:overall+"%"}}/></div>
        <p className="muted" style={{fontSize:12,marginBottom:0}}>نمط المشروع الحالي: {s.mode === "automatic" ? "أوتوماتيكي" : "يدوي"}</p>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:10,marginTop:12}}>
        {rows.map(row=><article className="card" key={row.code} style={{margin:0}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><span className="eyebrow">STAGE {row.code}</span><b style={{fontSize:18}}>{row.value}%</b></div>
          <h3 className="section-title" style={{margin:"7px 0"}}>{row.title}</h3>
          <div className="progress"><i style={{width:row.value+"%"}}/></div>
          <p className="muted" style={{fontSize:12,marginBottom:5}}>{row.detail}</p>
          <b style={{fontSize:12,color:row.value===100?"#9de5c2":"#c7cde0"}}>{row.state}</b>
          {"href" in row && row.href && <Link className="btn secondary" href={row.href} style={{display:"inline-flex",justifyContent:"center",textDecoration:"none",marginTop:10,width:"100%"}}>{row.action}</Link>}
        </article>)}
      </div>
    </>}
    {error && <p role="alert" style={{color:"#ffaaaa",marginTop:12}}>{error}</p>}
    <p className="muted" style={{fontSize:11,marginTop:12}}>الحالة كتتحدّث تلقائياً كل 12 ثانية. هاد المركز ما فيه لا اختيار نمط التحكم لا أدوات تعديل المراحل.</p>
  </section>;
}
