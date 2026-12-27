"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type ShowcaseCharacter = {
  id: string;
  dataUrl: string;
  characterName: string;
  projectTitle: string;
  projectId: string;
};

type Project = {
  id: string;
  title: string;
  kind: string;
  updatedAt?: string;
  createdAt?: string;
  progress?: number;
  _count?: { scenes: number; characters: number; imageAssets: number };
};

function StatIcon({ name }: { name: "projects" | "scenes" | "characters" | "images" }) {
  const paths = {
    projects: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
    scenes: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M7 8h10M7 12h6M7 16h4" /></>,
    characters: <><circle cx="12" cy="8" r="3.2" /><path d="M5.5 20c.5-3.5 2.8-5.3 6.5-5.3s6 1.8 6.5 5.3" /></>,
    images: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><circle cx="9" cy="9" r="1.5" /><path d="m5 17 4.5-4 3 2 2.5-2 4 4" /></>,
  };
  return <svg className="fp-stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const workflow = [
  { number: "01", title: "بناء القصة", detail: "الفكرة والسكريبت والعقل المركزي", tab: "السكريبت" },
  { number: "02", title: "تجهيز المشاهد", detail: "تقسيم الأحداث وترتيب اللقطات", tab: "المشاهد" },
  { number: "03", title: "بناء الشخصيات", detail: "ملفات بصرية ثابتة للشخصيات", tab: "الشخصيات" },
  { number: "04", title: "الصوت والصورة", detail: "التعليق الصوتي والمواد المرئية", tab: "الصوت" },
  { number: "05", title: "المونتاج والتصدير", detail: "تركيب المشاهد وإنتاج الفيديو", tab: "المونتاج" },
];

export default function Home() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [showcaseCharacter, setShowcaseCharacter] = useState<ShowcaseCharacter | null>(null);
  const [showcaseCharacterLoaded, setShowcaseCharacterLoaded] = useState(false);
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

  useEffect(() => {
    let active = true;
    fetch("/api/showcase-character", { cache: "no-store" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("showcase unavailable")))
      .then(data => { if (active) setShowcaseCharacter(data.characterImage || null); })
      .catch(() => { if (active) setShowcaseCharacter(null); })
      .finally(() => { if (active) setShowcaseCharacterLoaded(true); });
    return () => { active = false; };
  }, []);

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
    characters: projects.reduce((n, p) => n + (p._count?.characters || 0), 0),
    images: projects.reduce((n, p) => n + (p._count?.imageAssets || 0), 0),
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
          <div className="fp-breadcrumb">FramePilot <span>/</span> AI STUDIO</div>
          <nav className="fp-top-nav" aria-label="التنقل السريع">
            <a href="#projects"><span>▤</span> مشاريعي</a>
            <a href="#overview"><span>◫</span> الإحصائيات</a>
            <a href="#workflow"><span>⌘</span> مراحل الإنتاج</a>
          </nav>
          <div className="fp-top-actions">
            <span className="fp-status"><i /> النظام جاهز</span>
            <Link href="/settings/ai" className="fp-icon-link" aria-label="إعدادات الذكاء الاصطناعي" title="إعدادات الذكاء الاصطناعي">⚙</Link>
          </div>
        </header>

        <section className="fp-hero fp-hero-future">
          <div className="fp-hero-copy">
            <div className="fp-kicker"><span /> AUTONOMOUS STORY PRODUCTION / AI SYSTEM</div>
            <h1>من فكرة بسيطة إلى <em>فيلم متكامل.</em></h1>
            <p>FramePilot هو مركز إنتاج ذكي كيربط الكتابة، بناء العالم، الصور، الصوت والمونتاج في مسار واحد. عطِيه الفكرة، ونظّم الإنتاج من البداية حتى تصدير الفيديو.</p>
            <div className="fp-hero-actions">
              <button className="fp-primary-btn" onClick={() => setShowCreate(true)}>＋ ابدأ مشروعك الأول</button>
              <a className="fp-secondary-btn" href="#workflow">شوف كيفاش كيخدم النظام <span>←</span></a>
            </div>
            <div className="fp-hero-proof"><span><i/> AI-POWERED WORKFLOW</span><span><i/> ONE CREATIVE SPACE</span><span><i/> SCENE TO VIDEO</span></div>
          </div>
          <div className="fp-hero-art fp-neural-art" aria-hidden="true">
            <div className="fp-neural-ring ring-a"/><div className="fp-neural-ring ring-b"/><div className="fp-neural-ring ring-c"/>
            <div className="fp-neural-node node-script"><b>01</b><span>STORY</span></div>
            <div className="fp-neural-node node-visual"><b>02</b><span>VISUAL</span></div>
            <div className="fp-neural-node node-audio"><b>03</b><span>AUDIO</span></div>
            <div className="fp-neural-node node-cinema"><b>04</b><span>CINEMA</span></div>
            <div className="fp-neural-core"><span className="fp-neural-core-glow"/><strong>FP</strong><small>AI CORE</small></div>
            <div className="fp-neural-caption"><small>NEURAL PRODUCTION ENGINE</small><strong>IDEA → FILM</strong></div>
          </div>
        </section>

        <section className="fp-automation-strip" aria-label="كيف يعمل FramePilot">
          <div className="fp-automation-heading"><span className="fp-live-dot"/> AUTOMATION SEQUENCE <strong>من الفكرة حتى الفيديو</strong></div>
          <div className="fp-automation-track">
            <div className="fp-auto-step"><span className="fp-auto-icon">✧</span><b>الفكرة</b><small>وصف المشروع</small></div>
            <i/><div className="fp-auto-step"><span className="fp-auto-icon">◈</span><b>العقل المركزي</b><small>سكريبت منظم</small></div>
            <i/><div className="fp-auto-step"><span className="fp-auto-icon">▧</span><b>المشاهد والصور</b><small>عالم بصري</small></div>
            <i/><div className="fp-auto-step"><span className="fp-auto-icon">≋</span><b>الصوت</b><small>راوي ومؤثرات</small></div>
            <i/><div className="fp-auto-step"><span className="fp-auto-icon">▶</span><b>الفيديو</b><small>معاينة وتصدير</small></div>
          </div>
          <p>كل مرحلة كتجهّز مخرجات المرحلة اللي من بعدها، مع بقاء التحكم والقرار النهائي عندك.</p>
        </section>

        {(error || notice) && <div className={error ? "fp-alert error" : "fp-alert success"} role={error ? "alert" : "status"}>
          <span>{error || notice}</span>
          {error ? <button onClick={() => void loadProjects()}>إعادة المحاولة</button> : <button onClick={() => setNotice("")} aria-label="إغلاق">×</button>}
        </div>}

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

        <section className="fp-section fp-workflow-section fp-workflow-future" id="workflow">
          <div className="fp-section-heading"><div><div className="fp-kicker">AUTOMATED PRODUCTION PIPELINE</div><h2>منظومة إنتاج مترابطة</h2><p>ماشي أدوات متفرقة؛ كل وحدة كتكمّل الخدمة ديال اللي قبل منها وكتحضّر اللي من بعدها.</p></div></div>
          <div className="fp-pipeline-visual">
            {workflow.map((step,index)=><div className="fp-pipeline-node" key={step.number}>
              <div className="fp-pipeline-node-top"><span>{step.number}</span><i>{index===0?"✧":index===1?"◈":index===2?"▧":index===3?"≋":"▶"}</i></div>
              <strong>{step.title}</strong><small>{step.detail}</small>
              <div className="fp-pipeline-node-state"><span/> {index===0?"توليد وتنظيم":index===1?"بناء وربط":index===2?"توليد بصري":index===3?"تسجيل ومزامنة":"تركيب وتصدير"}</div>
            </div>)}
          </div>
          <p className="fp-workflow-footnote">الأتمتة كتسرّع العمل وتربط المراحل، وأنت كتبقى المتحكم فكل قرار ومخرج قبل الانتقال للمرحلة التالية.</p>
        </section>

        <section className="fp-section fp-showcase-section" id="cinematic-showcase">
          <div className="fp-section-heading fp-showcase-heading">
            <div>
              <div className="fp-kicker">CINEMATIC OUTPUT / VISUAL PREVIEW</div>
              <h2>من السكريبت إلى لقطات سينمائية</h2>
              <p>هكذا يمكن أن تتحول لحظة مكتوبة إلى لغة بصرية: عالم، شخصية، حركة، ثم لقطة نهائية جاهزة للمونتاج.</p>
            </div>
            <span className="fp-showcase-live"><i/> VISUAL EXAMPLES</span>
          </div>
          <div className="fp-showcase-grid">
            <article className="fp-shot-card fp-shot-wide">
              <div className="fp-shot-image fp-shot-world">
                <img src="https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=85" alt="مشهد سينمائي واسع لجبال ضبابية وعالم خيالي" loading="lazy"/>
                <span className="fp-shot-frame">FRAME 001</span><span className="fp-shot-tag">ESTABLISHING SHOT</span>
              </div>
              <div className="fp-shot-info"><div><small>01 / WORLD BUILDING</small><h3>بناء العالم</h3><p>لقطة واسعة كتعرّف المشاهد بالمكان والأجواء قبل بداية الحدث.</p></div><span className="fp-shot-spec">WIDE · 24MM</span></div>
            </article>
            <article className="fp-shot-card">
              <div className="fp-shot-image fp-shot-character">
                {showcaseCharacter ? <img src={showcaseCharacter.dataUrl} alt={"الصورة المرجعية لشخصية " + showcaseCharacter.characterName} loading="lazy"/> : <div className="fp-character-empty">{showcaseCharacterLoaded ? <><span className="fp-character-empty-mark">✧</span><strong>هوية شخصية محفوظة</strong><small>منين تولّد Portrait لشخصية داخل المشروع، غادي تبان هنا وتبقى محفوظة فمكتبة الصور.</small><Link href={projects[0] ? "/projects/" + projects[0].id : "#projects"}>دخول لمساحة المشروع <span>←</span></Link></> : <><span className="fp-character-empty-mark">◌</span><strong>كنقلبو على آخر هوية محفوظة…</strong></>}</div>}
                <span className="fp-shot-frame">{showcaseCharacter ? "SAVED CHARACTER" : "CHARACTER PORTRAIT"}</span><span className="fp-shot-tag">IDENTITY REFERENCE</span>
              </div>
              <div className="fp-shot-info"><div><small>02 / CHARACTER IDENTITY</small><h3>{showcaseCharacter ? showcaseCharacter.characterName : "هوية الشخصية"}</h3><p>{showcaseCharacter ? "مرجع بصري محفوظ من مشروع: " + showcaseCharacter.projectTitle : "Portrait مستقل كيثبت ملامح الشخصية ولباسها قبل بناء المشاهد."}</p></div><span className="fp-shot-spec">PORTRAIT · 3:4</span></div>
            </article>
            <article className="fp-shot-card">
              <div className="fp-shot-image fp-shot-action">
                <img src="https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1000&q=85" alt="مشهد سماوي مليء بالنجوم والألوان الدرامية" loading="lazy"/>
                <span className="fp-shot-frame">FRAME 028</span><span className="fp-shot-tag">ATMOSPHERIC SHOT</span>
              </div>
              <div className="fp-shot-info"><div><small>03 / ACTION & ATMOSPHERE</small><h3>الحركة والأجواء</h3><p>لقطات كتزيد الإحساس بالإيقاع والتوتر داخل القصة.</p></div><span className="fp-shot-spec">DYNAMIC</span></div>
            </article>
            <article className="fp-shot-card fp-shot-wide">
              <div className="fp-shot-image fp-shot-final">
                <img src="https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1400&q=85" alt="منظر سينمائي واسع بإضاءة ذهبية عند الغروب" loading="lazy"/>
                <span className="fp-shot-frame">FRAME 042</span><span className="fp-shot-tag">FINAL CINEMATIC FRAME</span>
              </div>
              <div className="fp-shot-info"><div><small>04 / FINAL COMPOSITION</small><h3>اللقطة النهائية</h3><p>تكوين بصري متوازن كيمهّد للانتقال إلى الصوت والمونتاج.</p></div><span className="fp-shot-spec">CINEMATIC</span></div>
            </article>
          </div>
          <p className="fp-showcase-note"><span>✦</span> صورة هوية الشخصية كتتسحب من Image Assets المحفوظة فقاعدة البيانات، بلا إعادة توليد وبلا استهلاك رصيد. كتبقى محفوظة حتى تحذف الصورة أو الشخصية أو المشروع المرتبط بها.</p>
        </section>

        <section className="fp-metrics" id="overview" aria-label="ملخص المشاريع">
          <article className="fp-metric"><div className="fp-metric-top"><span>إجمالي المشاريع</span><i><StatIcon name="projects" /></i></div><strong>{loading ? "…" : projects.length}</strong><small>مشاريع محفوظة في مساحة العمل</small></article>
          <article className="fp-metric"><div className="fp-metric-top"><span>المشاهد</span><i><StatIcon name="scenes" /></i></div><strong>{loading ? "…" : totals.scenes}</strong><small>مشاهد مرتبطة بالمشاريع</small></article>
          <article className="fp-metric"><div className="fp-metric-top"><span>الشخصيات</span><i><StatIcon name="characters" /></i></div><strong>{loading ? "…" : totals.characters}</strong><small>ملفات شخصيات محفوظة</small></article>
          <article className="fp-metric"><div className="fp-metric-top"><span>الصور المنجزة</span><i><StatIcon name="images" /></i></div><strong>{loading ? "…" : totals.images}</strong><small>صور محفوظة في مكتبة الوسائط</small></article>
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
