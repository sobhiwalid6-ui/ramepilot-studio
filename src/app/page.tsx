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
  _count?: { scenes: number; characters: number; imageAssets: number };
};

function StatIcon({ name }: { name: "projects" | "scenes" | "characters" | "images" }) {\n  const paths = {\n    projects: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,\n    scenes: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M7 8h10M7 12h6M7 16h4" /></>,\n    characters: <><circle cx="12" cy="8" r="3.2" /><path d="M5.5 20c.5-3.5 2.8-5.3 6.5-5.3s6 1.8 6.5 5.3" /></>,\n    images: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><circle cx="9" cy="9" r="1.5" /><path d="m5 17 4.5-4 3 2 2.5-2 4 4" /></>,\n  };\n  return <svg className="fp-stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;\n}\n\nconst workflow = [
  { number: "01", title: "بناء القصة", detail: "الفكرة والسكريبت والعقل المركزي", tab: "السكريبت" },
  { number: "02", title: "تجهيز المشاهد", detail: "تقسيم الأحداث وترتيب اللقطات", tab: "المشاهد" },
  { number: "03", title: "بناء الشخصيات", detail: "ملفات بصرية ثابتة للشخصيات", tab: "الشخصيات" },
  { number: "04", title: "الصوت والصورة", detail: "التعليق الصوتي والمواد المرئية", tab: "الصوت" },
  { number: "05", title: "المونتاج والتصدير", detail: "تركيب المشاهد وإنتاج الفيديو", tab: "المونتاج" },
];

export default function Home() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("قصة / Recap");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadProjects() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/projects", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تحميل المشاريع");
      setProjects(data.projects || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadProjects(); }, []);

  async function createProject() {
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
      setProjects(current => [data.project, ...current]);
      setTitle("");
      setShowCreate(false);
      setNotice("تخلق المشروع بنجاح. تقدر دابا تبدا تخدم عليه.");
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
      setNotice("تم حذف المشروع.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "وقع خطأ أثناء حذف المشروع");
    } finally {
      setDeleting(false);
    }
  }

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLocaleLowerCase();
    return projects.filter(p => !q || (p.title + " " + p.kind).toLocaleLowerCase().includes(q));
  }, [projects, search]);

  const totals = useMemo(() => ({
    scenes: projects.reduce((n, p) => n + (p._count?.scenes || 0), 0),
    characters: projects.reduce((n, p) => n + (p._count?.characters || 0), 0),\n    images: projects.reduce((n, p) => n + (p._count?.imageAssets || 0), 0),
  }), [projects]);

  const formatDate = (value?: string) => {
    if (!value) return "مشروع جديد";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("ar-MA", { day: "numeric", month: "short", year: "numeric" });
  };

  return (
    <div className="fp-shell">
      <aside className="fp-sidebar">
        <Link href="/" className="fp-brand" aria-label="FramePilot Studio الرئيسية">
          <span className="fp-brand-mark">F</span>
          <span><strong>FramePilot</strong><small>STORY PRODUCTION</small></span>
        </Link>
        <div className="fp-side-label">مساحة العمل</div>
        <nav className="fp-side-nav" aria-label="القائمة الرئيسية">
          <Link href="/" className="active"><span className="fp-nav-icon">⌂</span>لوحة التحكم</Link>
          <a href="#projects"><span className="fp-nav-icon">▤</span>المشاريع</a>
          <a href="#workflow"><span className="fp-nav-icon">◷</span>مراحل الإنتاج</a>
          <Link href="/settings/ai"><span className="fp-nav-icon">⚙</span>إعدادات الذكاء الاصطناعي</Link>
        </nav>
        <div className="fp-sidebar-bottom">
          <div className="fp-side-note"><span className="fp-live-dot" /> مساحة الإنتاج جاهزة للعمل</div>
          <div className="fp-version">FRAMEPILOT STUDIO <span>·</span> v1.3</div>
        </div>
      </aside>

      <main className="fp-main">
        <header className="fp-topbar">
          <div className="fp-breadcrumb">FramePilot <span>/</span> لوحة التحكم</div>
          <div className="fp-top-actions">
            <span className="fp-status"><i /> مساحة العمل</span>
            <Link href="/settings/ai" className="fp-icon-link" aria-label="إعدادات الذكاء الاصطناعي" title="إعدادات الذكاء الاصطناعي">⚙</Link>
          </div>
        </header>

        <section className="fp-hero">
          <div className="fp-hero-copy">
            <div className="fp-kicker"><span /> استوديو صناعة القصص والفيديو</div>
            <h1>من الفكرة إلى <em>المشهد الأخير.</em></h1>
            <p>نظّم السكريبت، الشخصيات، الصوت والصورة، ثم حوّل كل شيء إلى فيديو من مساحة عمل واحدة.</p>
            <div className="fp-hero-actions">
              <button className="fp-primary-btn" onClick={() => setShowCreate(true)}>＋ إنشاء مشروع جديد</button>
              <a className="fp-secondary-btn" href="#workflow">اكتشف مراحل الإنتاج <span>←</span></a>
            </div>
          </div>
          <div className="fp-hero-art" aria-hidden="true">
            <div className="fp-art-orbit orbit-one" /><div className="fp-art-orbit orbit-two" />
            <div className="fp-art-core"><span>F</span></div>
            <div className="fp-art-caption"><small>CREATIVE WORKFLOW</small><strong>01 — 05</strong></div>
          </div>
        </section>

        {(error || notice) && <div className={error ? "fp-alert error" : "fp-alert success"} role={error ? "alert" : "status"}>
          <span>{error || notice}</span>
          {error ? <button onClick={() => void loadProjects()}>إعادة المحاولة</button> : <button onClick={() => setNotice("")} aria-label="إغلاق">×</button>}
        </div>}

        <section className="fp-metrics" aria-label="ملخص المشاريع">
          <article className="fp-metric"><div className="fp-metric-top"><span>إجمالي المشاريع</span><i><StatIcon name="projects" /></i></div><strong>{loading ? "…" : projects.length}</strong><small>مشاريع محفوظة في مساحة العمل</small></article>
          <article className="fp-metric"><div className="fp-metric-top"><span>المشاهد</span><i><StatIcon name="scenes" /></i></div><strong>{loading ? "…" : totals.scenes}</strong><small>مشاهد مرتبطة بالمشاريع</small></article>
          <article className="fp-metric"><div className="fp-metric-top"><span>الشخصيات</span><i><StatIcon name="characters" /></i></div><strong>{loading ? "…" : totals.characters}</strong><small>ملفات شخصيات محفوظة</small></article>
          <article className="fp-metric fp-metric-note"><div className="fp-metric-top"><span>طريقة العمل</span><i>✦</i></div><strong>منظّمة</strong><small>كل مرحلة مرتبطة بالمشروع ديالها</small></article>
        </section>

        <section className="fp-section" id="projects">
          <div className="fp-section-heading">
            <div><div className="fp-kicker">LIBRARY</div><h2>مشاريعك</h2><p>كل القصص والأعمال اللي كتخدم عليهم، فبلاصة وحدة.</p></div>
            <button className="fp-outline-btn" onClick={() => setShowCreate(true)}>＋ مشروع جديد</button>
          </div>
          <div className="fp-library-toolbar">
            <div className="fp-search"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="قلب على مشروع بالاسم أو النوع..." aria-label="البحث في المشاريع" /></div>
            <span className="fp-results-count">{filteredProjects.length} من {projects.length} مشروع</span>
          </div>

          {loading ? <div className="fp-empty"><div className="fp-loader" /><strong>كنوجدو مساحة العمل ديالك…</strong><span>لحظات ويتم تحميل المشاريع.</span></div>
          : filteredProjects.length === 0 ? <div className="fp-empty">
            <div className="fp-empty-mark">＋</div>
            <strong>{search ? "ما لقيناش هاد المشروع" : "باقي ما عندك حتى مشروع"}</strong>
            <span>{search ? "جرّب كلمة أخرى أو مسح البحث." : "بدا بأول قصة، وغادي تلقى جميع مراحل الإنتاج منظمة هنا."}</span>
            {search ? <button className="fp-outline-btn" onClick={() => setSearch("")}>مسح البحث</button> : <button className="fp-primary-btn" onClick={() => setShowCreate(true)}>إنشاء أول مشروع</button>}
          </div> : <div className="fp-project-grid">
            {filteredProjects.map((project, index) => <article className="fp-project-card" key={project.id}>
              <div className="fp-project-card-head"><span className="fp-project-index">{String(index + 1).padStart(2, "0")}</span><span className="fp-project-kind">{project.kind || "قصة"}</span></div>
              <h3>{project.title}</h3>
              <p className="fp-project-date">آخر تحديث: {formatDate(project.updatedAt || project.createdAt)}</p>
              <div className="fp-project-stats"><span><StatIcon name="scenes" />{project._count?.scenes || 0}<small>مشاهد</small></span><span><StatIcon name="characters" />{project._count?.characters || 0}<small>شخصيات</small></span><span><StatIcon name="images" />{project._count?.imageAssets || 0}<small>صور</small></span></div>
              <div className="fp-project-progress"><div><span>تقدم الإنتاج</span><strong>{Math.max(0, Math.min(100, project.progress || 0))}%</strong></div><div className="fp-progress-track"><i style={{ width: Math.max(0, Math.min(100, project.progress || 0)) + "%" }} /></div></div>
              <Link href={"/projects/" + project.id} className="fp-open-project">فتح مساحة المشروع <span>←</span></Link>
              <div className="fp-project-danger-zone"><span>إدارة المشروع</span><button onClick={() => setDeleteTarget(project)} aria-label={"حذف " + project.title}>حذف المشروع</button></div>
            </article>)}
          </div>}
        </section>

        <section className="fp-section fp-workflow-section" id="workflow">
          <div className="fp-section-heading"><div><div className="fp-kicker">PRODUCTION PIPELINE</div><h2>مراحل الإنتاج</h2><p>خطة واضحة كترافق كل مشروع من الكتابة حتى التصدير.</p></div></div>
          <div className="fp-workflow-list fp-inverted-pyramid">{workflow.map((step, index) => <div className="fp-workflow-step" key={step.number} style={{ "--step-width": `${100 - index * 11}%` } as React.CSSProperties}>
            <span className="fp-workflow-number">{step.number}</span><div><strong>{step.title}</strong><small>{step.detail}</small></div>
            <span className="fp-workflow-arrow" aria-hidden="true">{index === workflow.length - 1 ? "◆" : "⌄"}</span>
          </div>)}</div>
          <p className="fp-workflow-footnote">اختار المشروع أولاً، ومن داخلو تقدر تنتقل بين الأدوات ديال كل مرحلة.</p>
        </section>

        <footer className="fp-footer"><span>FramePilot Studio</span><span>مساحة إبداعية منظمة لصناعة القصص المرئية.</span></footer>
      </main>

      {showCreate && <div className="fp-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !saving) setShowCreate(false); }}>
        <section className="fp-modal" role="dialog" aria-modal="true" aria-labelledby="create-project-title">
          <div className="fp-modal-kicker">NEW WORKSPACE</div><h2 id="create-project-title">مشروع جديد</h2><p>عطي للمشروع اسم وحدد النوع، ونوجدو ليك مساحة العمل.</p>
          <label htmlFor="project-title">اسم المشروع</label><input id="project-title" className="fp-form-field" autoFocus value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void createProject(); }} placeholder="مثلاً: حارس الظلال" />
          <label htmlFor="project-kind">نوع المحتوى</label><select id="project-kind" className="fp-form-field" value={kind} onChange={e => setKind(e.target.value)}><option>قصة / Recap</option><option>فانتازيا</option><option>أنمي</option><option>وثائقي</option></select>
          <div className="fp-modal-actions"><button className="fp-primary-btn" disabled={saving || !title.trim()} onClick={() => void createProject()}>{saving ? "كنحفظو..." : "إنشاء المشروع"}</button><button className="fp-secondary-btn" disabled={saving} onClick={() => setShowCreate(false)}>إلغاء</button></div>
        </section>
      </div>}

      {deleteTarget && <div className="fp-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !deleting) setDeleteTarget(null); }}>
        <section className="fp-modal fp-delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-project-title">
          <div className="fp-delete-symbol">!</div><div className="fp-modal-kicker">DESTRUCTIVE ACTION</div><h2 id="delete-project-title">حذف المشروع؟</h2>
          <p>واش متأكد بغيتي تحذف <strong>{deleteTarget.title}</strong>؟ غادي يتحذف معاه المحتوى المرتبط به، وما يمكنش التراجع على هاد العملية.</p>
          <div className="fp-modal-actions"><button className="fp-danger-btn" disabled={deleting} onClick={() => void deleteProject()}>{deleting ? "جاري الحذف…" : "نعم، حذف المشروع"}</button><button className="fp-secondary-btn" disabled={deleting} onClick={() => setDeleteTarget(null)}>خلي المشروع</button></div>
        </section>
      </div>}
    </div>
  );
}
