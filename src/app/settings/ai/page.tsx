"use client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";

type ProviderName = "gemini" | "openai" | "anthropic" | "pollinations" | "hakim" | "manus";
type Provider = { name: ProviderName; configured: boolean; capability: string; model: string; envKey: string };
type Settings = { textProvider: "gemini" | "openai" | "anthropic"; textModel: string; imageProvider: "pollinations" | "gemini"; imageModel: string; audioProvider: "hakim" | "manus"; audioModel: string };
const labels: Record<ProviderName,string> = { gemini:"Google Gemini", openai:"OpenAI", anthropic:"Anthropic Claude", pollinations:"Pollinations AI", hakim:"Hakim AI", manus:"Manus AI" };
const defaults: Record<string,string> = { gemini:"gemini-2.5-flash", openai:"gpt-4.1-mini", anthropic:"claude-3-5-sonnet-latest", pollinations:"flux", hakim:"hakim-fast-v1", manus:"manus-agent-v2" };
const initial: Settings = { textProvider:"gemini", textModel:defaults.gemini, imageProvider:"pollinations", imageModel:defaults.pollinations, audioProvider:"hakim", audioModel:defaults.hakim };
export default function AISettingsPage() {
 const [providers,setProviders]=useState<Provider[]>([]);
 const [settings,setSettings]=useState<Settings>(initial);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [geminiKeys,setGeminiKeys]=useState({primary:false,secondary:false});
 const [geminiTesting,setGeminiTesting]=useState<"primary"|"secondary"|null>(null);
 const [geminiResults,setGeminiResults]=useState<Record<string,string>>({});
 const [manusConfigured,setManusConfigured]=useState(false);
 const [manusTesting,setManusTesting]=useState(false);
 const [manusResult,setManusResult]=useState("");
 const [manusAudioTesting,setManusAudioTesting]=useState(false);
 const [manusAudioResult,setManusAudioResult]=useState("");
 const configured=useMemo(()=>new Set(providers.filter(p=>p.configured).map(p=>p.name)),[providers]);
 async function load() {
  setLoading(true); setError("");
  try {
   const r=await fetch("/api/settings/ai",{cache:"no-store"});
   const d=await r.json();
   if(!r.ok) throw new Error(d.error||"تعذر تحميل الإعدادات");
   setProviders(d.providers||[]);
   setSettings(d.settings||initial);
   setGeminiKeys(d.geminiKeys||{primary:false,secondary:false});
   setManusConfigured(!!d.manusConfigured);
  } catch(e) { setError(e instanceof Error?e.message:"وقع خطأ أثناء التحميل"); }
  finally { setLoading(false); }
 }
 useEffect(()=>{void load();},[]);
 function change<K extends keyof Settings>(key:K,value:Settings[K]) { setSettings(old=>({...old,[key]:value})); }
 function selectText(provider:Settings["textProvider"]) { change("textProvider",provider); change("textModel",defaults[provider]); }
 function selectImage(provider:Settings["imageProvider"]) { change("imageProvider",provider); change("imageModel",defaults[provider]); }
 async function testGemini(slot:"primary"|"secondary") {
  setGeminiTesting(slot);
  setGeminiResults(old=>({...old,[slot]:"جاري اختبار الاتصال..."}));
  try {
   const r=await fetch("/api/settings/ai/test-gemini",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({slot})});
   const d=await r.json();
   if(!r.ok||!d.ok) throw new Error(d.error||"فشل الاختبار");
   setGeminiResults(old=>({...old,[slot]:`✓ ${d.message} الموديل: ${d.model} — الرد: ${d.reply}`}));
  } catch(e) {
   setGeminiResults(old=>({...old,[slot]:`✕ ${e instanceof Error?e.message:"وقع خطأ أثناء الاختبار"}`}));
  } finally { setGeminiTesting(null); }
 }
 async function testManus() {
  setManusTesting(true);
  setManusResult("جاري التحقق من المفتاح بطلب قراءة فقط...");
  try {
   const r=await fetch("/api/settings/ai/test-manus",{method:"POST"});
   const d=await r.json();
   if(!r.ok||!d.ok) throw new Error(d.error||"فشل اختبار الاتصال");
   setManusResult("✓ "+d.message);
  } catch(e) {
   setManusResult("✕ "+(e instanceof Error?e.message:"وقع خطأ أثناء الاختبار"));
  } finally { setManusTesting(false); }
 }
 async function testManusAudio() {
  setManusAudioTesting(true);
  setManusAudioResult("جاري إنشاء مهمة صوتية واحدة في Manus؛ قد تستهلك Credits...");
  try {
   const r=await fetch("/api/settings/ai/test-manus-audio",{method:"POST"});
   const d=await r.json();
   if(!r.ok||!d.ok) throw new Error(d.error||"تعذر إنشاء مهمة الاختبار");
   setManusAudioResult(d.message+" رقم المهمة: "+d.taskId);
   if(d.taskUrl) window.open(d.taskUrl,"_blank","noopener,noreferrer");
  } catch(e) {
   setManusAudioResult("✕ "+(e instanceof Error?e.message:"وقع خطأ أثناء إنشاء الاختبار"));
  } finally { setManusAudioTesting(false); }
 }
 async function save() {
  setSaving(true); setError(""); setNotice("");
  try {
   const r=await fetch("/api/settings/ai",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(settings)});
   const d=await r.json();
   if(!r.ok) throw new Error(d.error||"تعذر حفظ الإعدادات");
   setSettings(d.settings); setNotice("تحفظات الإعدادات بنجاح. التغييرات ولات هي المعتمدة فالطلبات الجديدة.");
  } catch(e) { setError(e instanceof Error?e.message:"وقع خطأ أثناء الحفظ"); }
  finally { setSaving(false); }
 }
 const field:CSSProperties={width:"100%",marginTop:8,background:"#0b1320",border:"1px solid #26364b",borderRadius:10,color:"#edf3fb",padding:"12px 13px",fontSize:14};
 const label:React.CSSProperties={display:"block",fontSize:13,color:"#b8c4d6",marginTop:14};
 const card:React.CSSProperties={background:"#101a29",border:"1px solid #26364b",borderRadius:16,padding:18,minWidth:0};
 const providerOption=(name:ProviderName,title:string)=><option value={name} disabled={!configured.has(name)}>{title}{configured.has(name)?"":" — المفتاح غير مهيأ"}</option>;
 return <main className="main" style={{maxWidth:1180}}>
  <div className="mobile-head"><Link href="/" className="brand" style={{textDecoration:"none"}}>Frame<span>Pilot</span></Link><span className="pill">AI CONTROL</span></div>
  <header className="top"><div><div className="eyebrow">FRAMEPILOT / SETTINGS</div><h1 className="h1">مركز الذكاء الاصطناعي</h1><p className="muted">اختار المزوّد لكل مهمة؛ التطبيق كيحدد الموديل المعتمد تلقائياً.</p></div><Link href="/" className="btn secondary" style={{textDecoration:"none"}}>العودة للرئيسية</Link></header>
  <section className="stats">
   <article className="card"><div className="muted">الخدمات المتاحة</div><div className="stat">{providers.length||"—"}</div></article>
   <article className="card"><div className="muted">مفاتيح مهيأة</div><div className="stat">{loading?"…":providers.filter(p=>p.configured).length}</div></article>
   <article className="card"><div className="muted">مهام قابلة للاختيار</div><div className="stat">3</div></article>
   <article className="card"><div className="muted">إعدادات محفوظة</div><div className="stat">{loading?"…":"DB"}</div></article>
  </section>
  {error&&<div className="card" style={{marginTop:16,borderColor:"#874c58",color:"#ffb7c0"}}>{error}</div>}
  {notice&&<div className="card" style={{marginTop:16,borderColor:"#28785d",color:"#8ce0bb"}}>{notice}</div>}
  <section style={{...card,marginTop:18}}>
   <div className="eyebrow">GEMINI / CONNECTION TEST</div>
   <h2 className="section-title">اختبار مفاتيح Gemini</h2>
   <p className="muted" style={{fontSize:12,lineHeight:1.8}}>كل زر كيدير طلب صغير للموديل باش نتأكدو من صلاحية المفتاح والاتصال. المفتاح ما كيبانش فالمتصفح، والاختبار ما كينشئ لا قصة لا صور.</p>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:12,marginTop:14}}>
    {([{slot:"primary" as const,title:"المفتاح الأول",env:"GEMINI_API_KEY",ready:geminiKeys.primary},{slot:"secondary" as const,title:"المفتاح الثاني",env:"GEMINI_API_KEY_2",ready:geminiKeys.secondary}]).map(item=><div key={item.slot} style={{background:"#0b1320",border:"1px solid #26364b",borderRadius:12,padding:14}}>
     <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><strong>{item.title}</strong><span style={{fontSize:11,color:item.ready?"#78dfb7":"#ffc17d"}}>{item.ready?"موجود فالسيرفر":"مازال ما مهيأش"}</span></div>
     <div className="muted" style={{fontSize:11,marginTop:8}}>{item.env}</div>
     <button className="btn secondary" style={{marginTop:12,width:"100%"}} onClick={()=>void testGemini(item.slot)} disabled={geminiTesting!==null}>{geminiTesting===item.slot?"جاري الاختبار…":"اختبار الاتصال"}</button>
     {geminiResults[item.slot]&&<p style={{fontSize:12,lineHeight:1.7,marginTop:10,overflowWrap:"anywhere",color:geminiResults[item.slot].startsWith("✓")?"#8ce0bb":"#ffb7c0"}}>{geminiResults[item.slot]}</p>}
    </div>)}
   </div>
  </section>
  <section style={{...card,marginTop:18,borderColor:"#66542f"}}>
   <div className="eyebrow">MANUS / DORMANT CONNECTION</div>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
    <div><h2 className="section-title">Manus API — اتصال تجريبي فقط</h2>
     <p className="muted" style={{fontSize:12,lineHeight:1.8}}>Manus متاح كمزوّد صوت اختياري بجانب Hakim. اختبار الاتصال هنا للقراءة فقط ولا يستهلك Credits؛ توليد الصوت الفعلي يتم فقط عند اختيار Manus واستعماله.</p>
    </div>
    <span style={{fontSize:12,color:manusConfigured?"#78dfb7":"#ffc17d"}}>{manusConfigured?"المفتاح موجود فالسيرفر":"MANUS_API_KEY غير مهيأ"}</span>
   </div>
   <div className="muted" style={{fontSize:11,marginTop:8}}>اسم متغير البيئة: MANUS_API_KEY — لا تلصق المفتاح داخل الصفحة أو المحادثة.</div>
   <button className="btn secondary" style={{marginTop:14}} onClick={()=>void testManus()} disabled={manusTesting||!manusConfigured}>{manusTesting?"جاري الاختبار…":"اختبار اتصال آمن (بدون Credits)"}</button>
   {manusResult&&<p style={{fontSize:12,lineHeight:1.8,marginTop:12,overflowWrap:"anywhere",color:manusResult.startsWith("✓")?"#8ce0bb":"#ffb7c0"}}>{manusResult}</p>}
   <div style={{borderTop:"1px solid #66542f",marginTop:18,paddingTop:16}}>
    <div style={{fontSize:13,fontWeight:700}}>تجربة مستقلة لمهمة صوتية قصيرة</div>
    <p className="muted" style={{fontSize:12,lineHeight:1.8}}>سينشئ هذا الزر مهمة واحدة قصيرة في Manus لطلب ملف MP3 أو WAV بالعربية. قد تستهلك المهمة Credits. لن يتم تغيير مزوّد Hakim أو تشغيلها على مشاريعك.</p>
    <button className="btn primary" style={{marginTop:10}} onClick={()=>void testManusAudio()} disabled={manusAudioTesting||!manusConfigured}>{manusAudioTesting?"جاري إنشاء المهمة…":"إنشاء تجربة صوتية واحدة عبر Manus"}</button>
    {manusAudioResult&&<p style={{fontSize:12,lineHeight:1.8,marginTop:12,overflowWrap:"anywhere",color:manusAudioResult.startsWith("✕")?"#ffb7c0":"#8ce0bb"}}>{manusAudioResult}</p>}
   </div>
  </section>
  <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,300px),1fr))",gap:14,marginTop:18}}>
   <article style={card}>
    <div className="eyebrow">01 / TEXT GENERATION</div><h2 className="section-title">الكتابة والقصص</h2><p className="muted" style={{fontSize:13,lineHeight:1.8}}>المزوّد المستخدم في Central Brain لإنشاء القصص والسكريبتات.</p>
    <label style={label}>المزوّد</label><select style={field} value={settings.textProvider} disabled={loading} onChange={e=>selectText(e.target.value as Settings["textProvider"])}>{providerOption("gemini","Google Gemini")}{providerOption("openai","OpenAI")}{providerOption("anthropic","Anthropic Claude")}</select>
    <label style={label}>الموديل المعتمد (ثابت)</label><div style={{...field,opacity:0.85,cursor:"not-allowed"}} aria-readonly="true">{settings.textModel}</div>
    <p className="muted" style={{fontSize:12,marginTop:12}}>المتاح: {(["gemini","openai","anthropic"] as ProviderName[]).filter(n=>configured.has(n)).map(n=>labels[n]).join("، ")||"لا يوجد مزوّد نصوص مهيأ"}.</p>
   </article>
   <article style={card}>
    <div className="eyebrow">02 / IMAGE GENERATION</div><h2 className="section-title">توليد الصور</h2><p className="muted" style={{fontSize:13,lineHeight:1.8}}>اختار الخدمة اللي غادي تولّد صور الشخصيات والمشاهد.</p>
    <label style={label}>المزوّد</label><select style={field} value={settings.imageProvider} disabled={loading} onChange={e=>selectImage(e.target.value as Settings["imageProvider"])}>{providerOption("pollinations","Pollinations AI")}{providerOption("gemini","Google Gemini Image")}</select>
    <label style={label}>الموديل المعتمد (ثابت)</label><div style={{...field,opacity:0.85,cursor:"not-allowed"}} aria-readonly="true">{settings.imageModel}</div>
    <p className="muted" style={{fontSize:12,marginTop:12}}>المفاتيح كتظل محفوظة فالسيرفر، والاختيار هنا كيتحفظ فقاعدة البيانات.</p>
   </article>
   <article style={card}>
    <div className="eyebrow">03 / VOICE GENERATION</div><h2 className="section-title">تحويل النص إلى صوت</h2><p className="muted" style={{fontSize:13,lineHeight:1.8}}>إعدادات الصوت المستعملة فالفقرات وتجربة الأصوات.</p>
    <label style={label}>المزوّد</label><select style={field} value={settings.audioProvider} disabled={loading} onChange={e=>change("audioProvider",e.target.value as Settings["audioProvider"])}>{providerOption("hakim","Hakim AI")}{providerOption("manus","Manus AI · صوت الراوي السينمائي")}</select>
    <label style={label}>الموديل المعتمد (ثابت)</label><div style={{...field,opacity:0.85,cursor:"not-allowed"}} aria-readonly="true">{settings.audioModel}</div>
    <p className="muted" style={{fontSize:12,marginTop:12}}>Hakim وManus متاحان للاختيار. Manus يستعمل تلقائياً برومبت الراوي السينمائي الموحد، ويتابع المهمة حتى استرجاع ملف الصوت وحفظه.</p>
   </article>
  </section>
  <section style={{...card,marginTop:16}}>
   <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><h2 className="section-title">حالة المزوّدات</h2><p className="muted" style={{fontSize:12}}>المفتاح المهيأ يعني أنه موجود فالسيرفر، وليس اختباراً حياً للـ API.</p></div><button className="btn secondary" onClick={()=>void load()} disabled={loading}>تحديث الحالة</button></div>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:10,marginTop:14}}>
    {providers.map(p=><div key={p.name} style={{background:"#0b1320",border:"1px solid #26364b",borderRadius:12,padding:13}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><strong style={{fontSize:13}}>{labels[p.name]}</strong><span style={{fontSize:11,color:p.configured?"#78dfb7":"#ffc17d"}}>{p.configured?"مهيأ":"غير مهيأ"}</span></div><div className="muted" style={{fontSize:11,marginTop:8}}>{p.envKey}</div><div style={{fontSize:12,marginTop:5}}>{p.model}</div></div>)}
   </div>
  </section>
  <div style={{display:"flex",justifyContent:"flex-start",marginTop:18}}><button className="btn primary" onClick={()=>void save()} disabled={loading||saving}>{saving?"جاري الحفظ…":"حفظ اختيارات المزوّدات"}</button></div>
  <p className="muted" style={{fontSize:12,lineHeight:1.8,marginTop:12}}>مهم: هاد الصفحة كتبدّل المزوّد والموديل بين الخدمات اللي مفاتيحها مهيأة مسبقاً. إضافة أو تغيير مفاتيح API نفسها ما زالت كتدار من إعدادات الخادم؛ المفاتيح ما كتتعرضش فالمتصفح.</p>
 </main>
}
