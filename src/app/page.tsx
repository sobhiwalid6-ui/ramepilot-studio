"use client";
import Link from "next/link";

const characters = [
  { name: "أريان", role: "البطل الرئيسي", image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=420&q=85", tone: "violet" },
  { name: "ليلى", role: "حارسة الأسرار", image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=420&q=85", tone: "cyan" },
  { name: "زين", role: "المستشار الحكيم", image: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=420&q=85", tone: "blue" },
];
const scenes = [
  { name: "مملكة الظلال", type: "WORLD / ESTABLISHING", image: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=700&q=85" },
  { name: "بوابة النور", type: "CINEMATIC SCENE", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=700&q=85" },
  { name: "ليلة المواجهة", type: "ACTION / ATMOSPHERE", image: "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=700&q=85" },
];

export default function Home() {
  return <div className="fp-landing" dir="rtl">
    <header className="fp-landing-nav">
      <Link href="/" className="fp-brand"><span className="fp-brand-mark">F</span><span><strong>FramePilot</strong><small>AI STORY STUDIO</small></span></Link>
      <nav aria-label="التنقل الرئيسي">
        <Link href="/projects">مشاريعي <span>↗</span></Link>
        <Link href="/analytics">الإحصائيات <span>↗</span></Link>
        <Link href="/workflow">مراحل الإنتاج <span>↗</span></Link>
        <Link href="/settings/ai">الإعدادات <span>↗</span></Link>
      </nav>
      <Link className="fp-landing-start" href="/projects">ابدأ الإنتاج <span>←</span></Link>
    </header>

    <main>
      <section className="fp-landing-hero">
        <div className="fp-landing-copy">
          <div className="fp-landing-eyebrow"><i/> AUTONOMOUS STORY PRODUCTION · AI SYSTEM</div>
          <h1>من فكرة بسيطة<br/>إلى <em>عالم سينمائي.</em></h1>
          <p>FramePilot هو الاستوديو الذكي اللي كيجمع كتابة القصة، بناء الشخصيات، تصميم المشاهد، الصوت والمونتاج داخل تجربة إنتاج واحدة.</p>
          <div className="fp-landing-actions">
            <Link href="/projects" className="fp-landing-primary">ابدأ مشروعك <span>↗</span></Link>
            <Link href="/workflow" className="fp-landing-secondary">اكتشف مراحل الإنتاج <span>⌁</span></Link>
          </div>
          <div className="fp-landing-signals"><span><i/> AI-POWERED</span><span><i/> CHARACTER CONSISTENCY</span><span><i/> STORY TO VIDEO</span></div>
        </div>
        <div className="fp-orbit-stage" aria-label="أمثلة شخصيات خيالية داخل حلقة دائرية">
          <div className="fp-orbit orbit-outer"/><div className="fp-orbit orbit-inner"/><div className="fp-orbit orbit-core"/>
          <div className="fp-orbit-core"><b>FP</b><small>AI CORE</small><i/></div>
          <div className="fp-core-module fp-core-story"><span>01</span><b>STORY</b></div>
          <div className="fp-core-module fp-core-visual"><span>02</span><b>VISUAL</b></div>
          <div className="fp-core-module fp-core-audio"><span>03</span><b>AUDIO</b></div>
          <div className="fp-core-module fp-core-cinema"><span>04</span><b>CINEMA</b></div>
          <span className="fp-orbit-label label-top">NEURAL PRODUCTION ENGINE</span>
          <span className="fp-orbit-label label-bottom">IDEA → FILM</span>
        </div>
      </section>

      <section className="fp-landing-flow">
        <div className="fp-flow-heading"><span className="fp-live-dot"/> THE PRODUCTION LOOP <strong>رحلة الإنتاج الذكية</strong></div>
        <div className="fp-flow-track" aria-label="مراحل الإنتاج من الفكرة إلى الفيديو">
          {[
            { name: "الفكرة", detail: "وصف المشروع", icon: "✧" },
            { name: "العقل المركزي", detail: "سكريبت منظم", icon: "◇" },
            { name: "المشاهد والصور", detail: "عالم بصري", icon: "▧" },
            { name: "الصوت", detail: "راوي ومؤثرات", icon: "≋" },
            { name: "الفيديو", detail: "معاينة وتصدير", icon: "▶" },
          ].map((stage,i)=><div className={"fp-flow-node fp-flow-node-"+i} key={stage.name}>
            <span>{stage.icon}</span><b>{stage.name}</b><small>{stage.detail}</small>{i!==4&&<i aria-hidden="true"><em/></i>}
          </div>)}
        </div>
        <p>كل مرحلة كتجهّز مخرجات المرحلة اللي من بعدها، والضوء كيتبع مسار الإنتاج حتى كيوصل للفيديو النهائي — والقرار الأخير ديما عندك.</p>
      </section>

      <section className="fp-landing-examples">
        <div className="fp-examples-heading"><div><span>VISUAL WORLDS / SAMPLE GALLERY</span><h2>شخصيات ومشاهد من عالم واحد</h2><p>أمثلة توضيحية لكيفاش كتتنظم الهوية البصرية والمشاهد داخل المشروع.</p></div><Link href="/workflow">شوف طريقة العمل ←</Link></div>
        <div className="fp-example-layout">
          <div className="fp-example-characters">
            <div className="fp-example-label">CHARACTER IDENTITIES <i/></div>
            <div className="fp-character-row">{characters.map((c,i)=><article className="fp-character-example" key={c.name}>
              <div className={"fp-character-orb orb-"+i}><img src={c.image} alt={c.name}/></div><strong>{c.name}</strong><small>{c.role}</small>
            </article>)}</div>
            <div className="fp-identity-note"><span>✦</span> كل شخصية عندها هوية مرئية مستقلة يمكن الرجوع ليها للحفاظ على نفس الملامح عبر المشاهد.</div>
          </div>
          <div className="fp-example-scenes">
            <div className="fp-example-label">CINEMATIC SCENES <i/></div>
            <div className="fp-scene-row">{scenes.map((s,i)=><article className="fp-scene-example" key={s.name}>
              <div className="fp-scene-orb"><img src={s.image} alt={s.name}/><span>0{i+1}</span></div><strong>{s.name}</strong><small>{s.type}</small>
            </article>)}</div>
          </div>
        </div>
      </section>

      <footer className="fp-landing-footer"><span>FRAMEPILOT STUDIO</span><span>من الفكرة حتى آخر Frame.</span><Link href="/projects">دخول للاستوديو ↗</Link></footer>
    </main>
  </div>;
}
