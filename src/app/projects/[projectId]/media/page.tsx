"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";

type Scene = { id: string; title: string };
type Character = { id: string; name: string };
type Paragraph = { id: string; text: string; order: number; audioUrl?: string | null };
type Script = { id: string; title: string; paragraphs: Paragraph[] };
type Asset = { id: string; kind: string; name: string; mimeType: string; sizeBytes: number; createdAt: string; dataUrl?: string };

export default function MediaStudioPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [kind, setKind] = useState<"image"|"audio"|"music">("image");
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [scripts, setScripts] = useState<Script[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [targetType, setTargetType] = useState<"scene"|"character">("scene");
  const [targetId, setTargetId] = useState("");
  const [scriptId, setScriptId] = useState("");
  const [paragraphId, setParagraphId] = useState("");
  const [file, setFile] = useState<File|null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [p, s, m] = await Promise.all([
      fetch("/api/projects/"+projectId,{cache:"no-store"}).then(r=>r.json()),
      fetch("/api/projects/"+projectId+"/scripts",{cache:"no-store"}).then(r=>r.json()),
      fetch("/api/projects/"+projectId+"/media",{cache:"no-store"}).then(r=>r.json()),
    ]);
    setScenes(p.project?.scenes||[]);
    setCharacters(p.project?.characters||[]);
    setScripts(s.scripts||[]);
    setAssets(m.assets||[]);
    if(!scriptId && s.scripts?.[0]) setScriptId(s.scripts[0].id);
  },[projectId,scriptId]);

  useEffect(()=>{void refresh().catch(e=>setError(e.message));},[refresh]);
  const paragraphs=scripts.find(s=>s.id===scriptId)?.paragraphs||[];

  async function upload() {
    if(!file) {setError("اختار الملف أولاً.");return;}
    setBusy(true);setError("");setMessage("كنرفعو الملف وكنحفظوه فالمشروع…");
    try {
      const form=new FormData();form.set("file",file);form.set("kind",kind);
      if(kind==="image"&&targetId){form.set("targetType",targetType);form.set("targetId",targetId);}
      if(kind==="audio"&&paragraphId&&scriptId){form.set("scriptId",scriptId);form.set("paragraphId",paragraphId);}
      const response=await fetch("/api/projects/"+projectId+"/media",{method:"POST",body:form});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"فشل رفع الملف.");
      setMessage("ترفع الملف وتحفظ بنجاح.");setFile(null);
      const input=document.getElementById("media-file") as HTMLInputElement|null;if(input)input.value="";
      await refresh();
    } catch(e) {setError(e instanceof Error?e.message:"وقع خطأ أثناء الرفع.");setMessage("");}
    finally {setBusy(false);}
  }

  const filtered=assets.filter(a=>a.kind===kind);
  return <main className="main" style={{maxWidth:1300,margin:"0 auto",minHeight:"100vh"}}>
    <div className="mobile-head"><div className="brand">Frame<span>Pilot</span></div><span className="pill">Media Studio</span></div>
    <header className="top"><div><div className="eyebrow">FRAMEPILOT / MEDIA LIBRARY</div><h1 className="h1">استوديو استيراد الوسائط</h1><p className="muted">رفع الصور والتسجيلات والموسيقى من الحاسوب وربطها بالمشروع.</p></div><Link className="btn secondary" href={"/projects/"+projectId+"/editor"}>الرجوع للمونتاج</Link></header>
    <section className="card" style={{marginBottom:16}}>
      <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16}}>
        {(["image","audio","music"] as const).map(k=><button key={k} className={kind===k?"btn":"btn secondary"} onClick={()=>{setKind(k);setFile(null);setError("");setMessage("");}}>{k==="image"?"رفع صورة":k==="audio"?"تسجيل الراوي":"موسيقى الخلفية"}</button>)}
      </div>
      <div style={{display:"grid",gap:12,maxWidth:720}}>
        <label className="muted" style={{fontSize:13}}>اختيار الملف<input id="media-file" className="field" style={{marginTop:6}} type="file" accept={kind==="image"?"image/jpeg,image/png,image/webp":"audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg,audio/webm"} onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
        <div className="muted" style={{fontSize:12}}>{kind==="image"?"JPG / PNG / WebP · الحد الأقصى 15MB": "MP3 / WAV / M4A / AAC / OGG · الحد الأقصى 30MB"}</div>
        {kind==="image"&&<><label className="muted" style={{fontSize:13}}>ربط الصورة بـ<select className="field" value={targetType} onChange={e=>{setTargetType(e.target.value as "scene"|"character");setTargetId("");}}><option value="scene">مشهد</option><option value="character">شخصية</option></select></label><select className="field" value={targetId} onChange={e=>setTargetId(e.target.value)}><option value="">خليها فالمكتبة بلا ربط</option>{(targetType==="scene"?scenes:characters).map(x=><option key={x.id} value={x.id}>{targetType==="scene"?(x as Scene).title:(x as Character).name}</option>)}</select></>}
        {kind==="audio"&&<><label className="muted" style={{fontSize:13}}>السكريبت<select className="field" value={scriptId} onChange={e=>{setScriptId(e.target.value);setParagraphId("");}}>{scripts.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label><label className="muted" style={{fontSize:13}}>ربط التسجيل بفقرة (اختياري)<select className="field" value={paragraphId} onChange={e=>setParagraphId(e.target.value)}><option value="">حفظ فالمكتبة فقط</option>{paragraphs.map(p=><option key={p.id} value={p.id}>{p.order+1}. {p.text.slice(0,100)}</option>)}</select></label></>}
        <button className="btn" disabled={busy||!file} onClick={()=>void upload()}>{busy?"جاري الرفع…":"رفع وحفظ الملف"}</button>
        {message&&<p role="status" style={{color:"#a8f0d3"}}>{message}</p>}
        {error&&<p role="alert" style={{color:"#ffaaaa"}}>{error}</p>}
      </div>
    </section>
    <section className="card"><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}><h2 className="section-title">الملفات المحفوظة</h2><span className="pill">{filtered.length} ملف</span></div>
      {!filtered.length?<p className="muted">مازال ما كاين حتى ملف من هاد النوع.</p>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:10}}>
        {filtered.map(a=><article className="card" key={a.id} style={{padding:12}}>
          <b style={{display:"block",overflowWrap:"anywhere"}}>{a.name}</b><div className="muted" style={{fontSize:12,marginTop:6}}>{a.mimeType} · {(a.sizeBytes/1024/1024).toFixed(1)} MB</div>{a.kind==="music"||a.kind==="audio"?<audio controls src={a.dataUrl} style={{width:"100%",marginTop:10}}/>:a.dataUrl?<img src={a.dataUrl} alt={a.name} style={{width:"100%",height:150,objectFit:"contain",marginTop:10,borderRadius:8}}/>:null}
          <div className="muted" style={{fontSize:11,marginTop:6}}>{new Date(a.createdAt).toLocaleString("ar-MA")}</div>
        </article>)}
      </div>}
    </section>
  </main>;
}
