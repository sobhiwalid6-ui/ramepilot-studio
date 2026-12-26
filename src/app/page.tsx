"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Project = {
  id: string;
  title: string;
  kind: string;
  updatedAt?: string;
  createdAt?: string;
  progress?: number;
  _count?: { scenes: number; characters: number };
};

const nav = ["الرئيسية", "المشاريع", "السكريبت", "المشاهد", "الشخصيات", "الصوت", "التصدير"];

export default function Home() {
  const [tab, setTab] = useState("الرئيسية");
  const [projects, setProjects] = useState<Project[]>([]);
  const [show, setShow] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("قصة / Recap");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function loadProjects() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/projects", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تحميل المشاريع");
      setProjects(data.projects);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadProjects(); }, []);

  async function add() {
    if (!title.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), kind }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر إنشاء المشروع");
      setProjects((current) => [data.project, ...current]);
      setTitle("");
      setShow(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "وقع خطأ أثناء الحفظ");
    } finally {
      setSaving(false);
    }
  }

  async function deleteProject() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setError("");
    try {
      const response = await fetch("/api/projects/" + deleteTarget.id, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر حذف المشروع");
      setProjects(current => current.filter(project => project.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "وقع خطأ أثناء حذف المشروع");
    } finally {
      setDeleting(false);
    }
  }

  const total = useMemo(() => projects.length, [projects]);
  const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString("ar-MA") : "الآن";

  return <div className="app">
    <aside className="side">
      <div className="brand">Frame<span>Pilot</span> <small className="muted">Studio</small></div>
      <div className="muted" style={{fontSize:12}}>مساحة إنتاج القصص بالذكاء الاصطناعي</div>
      <div className="nav">{nav.map(n=><button key={n} className={tab===n?"active":""} onClick={()=>setTab(n)}>{n}</button>)}</div><Link href="/settings/ai" style={{display:"block",textDecoration:"none",padding:"12px 14px",borderRadius:12,border:"1px solid #2b3850",background:"rgba(139,124,255,.08)",color:"#c9c0ff",fontSize:13,fontWeight:700}}>⚙ إعدادات الذكاء الاصطناعي</Link>
      <div className="muted" style={{marginTop:"auto",fontSize:12}}>نسخة تطويرية · v1.3</div>
    </aside>
    <main className="main">
      <div className="mobile-head"><div className="brand">Frame<span>Pilot</span></div><span className="pill">استوديو</span></div>
      <header className="top">
        <div><div className="eyebrow">مساحة العمل / {tab}</div><h1 className="h1">{tab==="الرئيسية"?"صباح الإبداع":"إدارة "+tab}</h1><div className="muted">حوّل الفكرة إلى قصة مرئية، مشهد بمشهد.</div></div>
        <button className="btn" onClick={()=>setShow(true)}>＋ مشروع جديد</button>
      </header>
      {error && <div className="card" role="alert" style={{marginBottom:16,borderColor:"#a85b5b",color:"#ffb4b4"}}>{error}<button className="btn secondary" style={{marginRight:12}} onClick={()=>void loadProjects()}>إعادة المحاولة</button></div>}
      <section className="stats">
        <div className="card"><div className="muted">المشاريع</div><div className="stat">{loading?"…":total}</div></div>
        <div className="card"><div className="muted">المشاهد</div><div className="stat">{projects.reduce((n,p)=>n+(p._count?.scenes||0),0)}</div></div>
        <div className="card"><div className="muted">الشخصيات</div><div className="stat">{projects.reduce((n,p)=>n+(p._count?.characters||0),0)}</div></div>
        <div className="card"><div className="muted">مهام التوليد</div><div className="stat">0</div></div>
      </section>
      <div className="workspace">
        <section className="card">
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><h2 className="section-title">مشاريعك الأخيرة</h2><button className="muted" style={{background:"none",border:0}} onClick={()=>setTab("المشاريع")}>عرض الكل</button></div>
          {loading ? <div className="muted">جاري تحميل المشاريع…</div> : projects.length===0 ? <div className="muted">ما كاين حتى مشروع محفوظ. أنشئ أول مشروع ديالك.</div> : projects.map(p=><div className="project" key={p.id}><div style={{minWidth:0,flex:1}}><Link href={"/projects/"+p.id} style={{color:"#c5bdff",fontWeight:800,textDecoration:"none"}}>{p.title} ← فتح المشروع</Link><div className="muted" style={{fontSize:12,marginTop:5}}>{p.kind} · {formatDate(p.updatedAt||p.createdAt)}</div><div className="progress"><i style={{width:(p.progress||0)+"%"}}/></div></div><div style={{display:"flex",alignItems:"center",gap:8,flexShrink:0}}><span className="pill">{p.progress? p.progress+"%":"جديد"}</span><Link className="btn secondary" style={{padding:"7px 10px",fontSize:12,textDecoration:"none"}} href={"/projects/"+p.id+"/editor"}>المونتاج</Link><button className="btn secondary" style={{padding:"7px 10px",fontSize:12,borderColor:"#70404a",color:"#ffaaaa"}} onClick={()=>setDeleteTarget(p)} aria-label={"حذف "+p.title}>حذف</button></div></div>)}
        </section>
        <section className="card"><h2 className="section-title">مسار الإنتاج</h2><div className="quick">{["1. كتابة السكريبت","2. تقسيم المشاهد","3. بناء ملفات الشخصيات","4. إعداد الصوت","5. توليد الصور والفيديو","6. المونتاج والتصدير"].map((x,i)=><button key={x} onClick={()=>setTab(["السكريبت","المشاهد","الشخصيات","الصوت","المشاهد","التصدير"][i])}>{x} <span className="muted"> ←</span></button>)}</div></section>
      </div>
      <section className="card" style={{marginTop:16}}><h2 className="section-title">مركز الحالة</h2><div className="muted" style={{lineHeight:1.9,fontSize:13}}>المشاريع كتتحمل وكتتحفظ عبر API وقاعدة البيانات. خاص إعداد PostgreSQL في Vercel قبل ما يخدم الحفظ الدائم.</div></section>
    </main>
    <nav className="bottomnav">{["الرئيسية","المشاريع","المشاهد","الشخصيات","الصوت"].map(n=><button key={n} className={tab===n?"active":""} onClick={()=>setTab(n)}>{n}</button>)}</nav>
    {deleteTarget&&<div className="modal" role="presentation" onClick={()=>!deleting&&setDeleteTarget(null)}><div className="modalbox" role="dialog" aria-modal="true" aria-labelledby="delete-project-title" onClick={e=>e.stopPropagation()}>
      <h2 id="delete-project-title" className="section-title" style={{color:"#ffaaaa"}}>حذف المشروع نهائياً؟</h2>
      <p style={{lineHeight:1.8}}>واش متأكد بغيتي تحذف <b>{deleteTarget.title}</b>؟ غادي يتحذف المشروع ومعاه السكريبتات والفقرات والمشاهد والشخصيات والصور والتسجيلات المرتبطة به. هاد العملية ما يمكنش التراجع عليها.</p>
      {error&&<p role="alert" style={{color:"#ffaaaa"}}>{error}</p>}
      <div style={{display:"flex",gap:8,justifyContent:"flex-start",flexWrap:"wrap"}}><button className="btn" disabled={deleting} style={{background:"linear-gradient(135deg,#d94b62,#a72e48)"}} onClick={()=>void deleteProject()}>{deleting?"جاري الحذف…":"نعم، احذف المشروع"}</button><button className="btn secondary" disabled={deleting} onClick={()=>setDeleteTarget(null)}>إلغاء</button></div>
    </div></div>}
    {show&&<div className="modal" onClick={()=>!saving&&setShow(false)}><div className="modalbox" onClick={e=>e.stopPropagation()}>
      <h2 className="section-title">إنشاء مشروع جديد</h2><label>اسم المشروع</label><input className="field" value={title} onChange={e=>setTitle(e.target.value)} placeholder="مثلاً: حارس الظلال"/>
      <label>نوع المحتوى</label><select className="field" value={kind} onChange={e=>setKind(e.target.value)}><option>قصة / Recap</option><option>فانتازيا</option><option>أنمي</option><option>وثائقي</option></select>
      <div style={{display:"flex",gap:8,justifyContent:"flex-start"}}><button className="btn" disabled={saving} onClick={()=>void add()}>{saving?"جاري الحفظ…":"إنشاء المشروع"}</button><button className="btn secondary" disabled={saving} onClick={()=>setShow(false)}>إلغاء</button></div>
    </div></div>}
  </div>;
}