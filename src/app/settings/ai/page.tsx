"use client";
import {useEffect,useState} from "react";
import Link from "next/link";

type Provider={name:string;configured:boolean;capability:string;model:string;envKey:string};
const labels:Record<string,string>={gemini:"Google Gemini",openai:"OpenAI",anthropic:"Anthropic Claude",pollinations:"Pollinations AI",hakim:"Hakim AI"};
const descriptions:Record<string,string>={gemini:"المزوّد الحالي لإنشاء القصص والسكريبتات المنظمة.",openai:"خيار بديل لتوليد النصوص عند تفعيله.",anthropic:"خيار إضافي للتحليل والكتابة.",pollinations:"خدمة توليد الصور المعتمدة حالياً.",hakim:"خدمة تحويل النص إلى صوت عربي."};
export default function AISettingsPage(){
 const [providers,setProviders]=useState<Provider[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 useEffect(()=>{fetch("/api/providers",{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"تعذر تحميل حالة المزودات");setProviders(d.providers||[])}).catch(e=>setError(e instanceof Error?e.message:"وقع خطأ")).finally(()=>setLoading(false))},[]);
 const ready=providers.filter(p=>p.configured).length;
 return <main className="main" style={{maxWidth:1180}}>
  <div className="mobile-head"><Link href="/" className="brand" style={{textDecoration:"none"}}>Frame<span>Pilot</span></Link><span className="pill">AI CONTROL</span></div>
  <header className="top"><div><div className="eyebrow">FRAMEPILOT / SETTINGS</div><h1 className="h1">مركز الذكاء الاصطناعي</h1><p className="muted">نظرة موحدة على مزوّدات النصوص والصور والصوت.</p></div><Link href="/" className="btn secondary" style={{textDecoration:"none"}}>العودة للرئيسية</Link></header>
  <section className="stats">
   <article className="card"><div className="muted">الخدمات المعروفة</div><div className="stat">{providers.length||"—"}</div></article>
   <article className="card"><div className="muted">مفاتيح مهيأة</div><div className="stat">{loading?"…":ready}</div></article>
   <article className="card"><div className="muted">خدمات النصوص</div><div className="stat">3</div></article>
   <article className="card"><div className="muted">الصورة والصوت</div><div className="stat">2</div></article>
  </section>
  {error&&<div className="card" style={{borderColor:"#874c58",color:"#ffb7c0"}}>{error}</div>}
  <section className="card" style={{marginTop:18}}>
   <h2 className="section-title">المزوّدات وحالة الاتصال</h2>
   <p className="muted" style={{fontSize:13,lineHeight:1.8}}>الحالة هنا كتبيّن واش مفتاح الخدمة موجود فإعدادات الخادم. ما كنعرّضوش مفاتيح API داخل المتصفح، وما كنطلبوش منك تلصقها فواجهة عامة.</p>
   {loading?<p className="muted">جاري قراءة الإعدادات…</p>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(250px,1fr))",gap:13,marginTop:16}}>
    {providers.map(p=><article className="card" key={p.name} style={{background:"#0d1522",padding:17}}>
     <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><strong>{labels[p.name]||p.name}</strong><span className="pill" style={{background:p.configured?"rgba(64,190,145,.13)":"rgba(255,180,90,.1)",color:p.configured?"#78dfb7":"#ffc17d"}}>{p.configured?"مفتاح مهيأ":"غير مهيأ"}</span></div>
     <p className="muted" style={{fontSize:12,lineHeight:1.7,minHeight:42}}>{descriptions[p.name]||p.capability}</p>
     <div style={{fontSize:12,display:"grid",gap:7}}><div><span className="muted">المهمة: </span>{p.capability}</div><div><span className="muted">الموديل: </span><code>{p.model}</code></div><div><span className="muted">متغير الخادم: </span><code>{p.envKey}</code></div></div>
    </article>)}
   </div>}
  </section>
  <section className="card" style={{marginTop:16}}>
   <h2 className="section-title">طريقة تغيير المفاتيح حالياً</h2>
   <ol style={{color:"#b8c4d6",lineHeight:2.1,paddingRight:22,fontSize:13}}>
    <li>افتح إعدادات المشروع في Vercel ثم Environment Variables.</li>
    <li>أضف مفتاح المزوّد الجديد في متغيره المخصص، ولا تحذف المفتاح الحالي قبل التأكد من البديل.</li>
    <li>حدّث اختيار المزوّد والموديل حسب المتغيرات المدعومة، ثم أعد النشر.</li>
   </ol>
   <p className="muted" style={{fontSize:12,lineHeight:1.8}}>ملاحظة شفافة: هاد الصفحة دابا لوحة مراقبة آمنة لحالة المفاتيح. التبديل الكامل للمزوّد والموديل من داخل التطبيق، مع تخزين مشفر للمفاتيح واختبار الاتصال، خاصو يتنفذ كمرحلة مستقلة قبل ما نقولو إنه ولى خدام.</p>
  </section>
 </main>
}
