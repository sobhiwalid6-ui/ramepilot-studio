"use client";
import Link from "next/link";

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
            <a href="#production-flow" className="fp-landing-discover">اكتشف مراحل الإنتاج <span>↓</span></a>
          </div>
          <div className="fp-landing-signals"><span><i/> AI-POWERED</span><span><i/> CHARACTER CONSISTENCY</span><span><i/> STORY TO VIDEO</span></div>
        </div>
        <div className="fp-orbit-stage" aria-label="أمثلة شخصيات خيالية داخل حلقة دائرية">
          <div className="fp-orbit orbit-outer"/><div className="fp-orbit orbit-inner"/><div className="fp-orbit orbit-core"/>
          <div className="fp-electron electron-one"/><div className="fp-electron electron-two"/><div className="fp-electron electron-three"/>
          <div className="fp-orbit-core"><b>FP</b><small>FPai</small><i/></div>
          <div className="fp-core-module fp-core-story"><span>✦</span><b>SCRIPT</b></div>
          <div className="fp-core-module fp-core-visual"><span>▧</span><b>IMAGE</b></div>
          <div className="fp-core-module fp-core-audio"><span>≋</span><b>AUDIO</b></div>
          <div className="fp-core-module fp-core-cinema"><span>▶</span><b>VIDEO</b></div>
          <span className="fp-orbit-label label-top">NEURAL PRODUCTION ENGINE</span>
          <span className="fp-orbit-label label-bottom">IDEA → FILM</span>
        </div>
      </section>

      <section className="fp-landing-flow" id="production-flow">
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

      <footer className="fp-landing-footer"><span>FRAMEPILOT STUDIO</span><span>من الفكرة حتى آخر Frame.</span><Link href="/projects">دخول للاستوديو ↗</Link></footer>
    </main>
  </div>;
}
