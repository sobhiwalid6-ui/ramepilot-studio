"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Checkpoint = { status: string; progress: number; error: string | null; updatedAt: string };
type Summary = {
  mode: "manual" | "automatic"; checkpoints: Record<string, Checkpoint>;
  script: { scripts: number; paragraphs: number; scenes: number; characters: number; percent: number; complete: boolean };
  images: { expected: number; completed: number; failed: number; percent: number; complete: boolean };
  audio: { expected: number; completed: number; percent: number; complete: boolean };
};
type StageKey = "script" | "world" | "images" | "audio" | "montage" | "export";
type Props = { projectId: string; onNavigate: (tab: string) => void };
const LOCAL_MONTAGE_PREFIX = "framepilot:montage-progress:";
function readLocalMontage(projectId: string): Checkpoint | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_MONTAGE_PREFIX + projectId);
    if (!raw) return null;
    const value = JSON.parse(raw) as Checkpoint;
    if (!["running", "completed", "failed"].includes(value.status)) return null;
    return { status: value.status, progress: Math.max(0, Math.min(100, Number(value.progress) || 0)), error: value.error || null, updatedAt: value.updatedAt || new Date().toISOString() };
  } catch { return null; }
}
function saveLocalMontage(projectId: string, checkpoint: Checkpoint) {
  try { window.localStorage.setItem(LOCAL_MONTAGE_PREFIX + projectId, JSON.stringify(checkpoint)); } catch {}
}
function mergeLocalMontage(projectId: string, summary: Summary): Summary {
  const local = readLocalMontage(projectId);
  if (!local) return summary;
  const server = summary.checkpoints.montage;
  if (server?.status === "completed" && server.progress >= 100 && local.status !== "completed") return summary;
  if (local.status === "completed" || !server || local.updatedAt >= server.updatedAt || (local.status === "running" && server.status !== "completed")) {
    return { ...summary, checkpoints: { ...summary.checkpoints, montage: local } };
  }
  return summary;
}
async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "وقع خطأ");
  return data;
}

async function generateAndWaitForParagraphAudio(projectId: string, scriptId: string, paragraphId: string) {
  const base = "/api/projects/" + projectId + "/scripts/" + scriptId + "/paragraphs/" + paragraphId + "/audio";
  const started = await api(base, { method: "POST" });
  if (started.audioUrl) return started;
  if (!started.pending || !started.taskId) throw new Error(started.error || "لم يتم إنشاء مهمة صوت في Manus.");

  const statusUrl = base + "/status?taskId=" + encodeURIComponent(started.taskId);
  for (let attempt = 0; attempt < 150; attempt++) {
    await new Promise(resolve => window.setTimeout(resolve, 4000));
    const result = await api(statusUrl);
    if (result.status === "completed" && result.audioUrl) return result;
    if (result.status === "waiting") {
      throw new Error((result.message || "مهمة Manus كتسنى تدخل منك.") + (result.taskUrl ? " افتح المهمة هنا: " + result.taskUrl : ""));
    }
  }
  throw new Error("مهمة Manus مازال ما سالاتش بعد 10 دقايق. المهمة باقية محفوظة؛ استعمل استكمال باش نكملو نفس المهمة بلا ما ننشئو وحدة جديدة.");
}
export default function ProductionControlCenter({ projectId, onNavigate }: Props) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState<"images" | "audio" | "">("");
  const [autoPipeline, setAutoPipeline] = useState(false);
  const [montageRunnerActive, setMontageRunnerActive] = useState(false);
  const [montageRunnerStarted, setMontageRunnerStarted] = useState(false);
  const [montageRunnerKey, setMontageRunnerKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [audioProgress, setAudioProgress] = useState<{ total: number; done: number; failed: number; current: number | null } | null>(null);
  const pauseRef = useRef(false);
  const stopRef = useRef(false);
  const base = "/api/projects/" + projectId + "/production";
  const refresh = useCallback(async () => {
    const data = await api(base);
    const merged = mergeLocalMontage(projectId, data.summary as Summary);
    setSummary(merged);
    return merged;
  }, [base]);
  async function checkpoint(stage: StageKey, action: "start" | "resume" | "progress" | "fail" | "complete", message?: string, progress?: number) {
    await api(base, { method: "POST", body: JSON.stringify({ stage, action, error: message, progress }) });
    await refresh();
  }
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await api(base);
        if (active) setSummary(current => {
          const incoming = mergeLocalMontage(projectId, data.summary as Summary);
          if (!current) return incoming;
          const live = current.checkpoints.montage;
          const persisted = incoming.checkpoints.montage;
          // Do not let polling overwrite fresher in-memory iframe progress when
          // the database checkpoint table is unavailable or temporarily stale.
          if (live?.status === "running" && (!persisted || persisted.status !== "running" || persisted.progress < live.progress)) {
            return { ...incoming, checkpoints: { ...incoming.checkpoints, montage: live } };
          }
          return incoming;
        });
      }
      catch (e) { if (active) setError(e instanceof Error ? e.message : "تعذر تحميل التقدم"); }
      finally { if (active) setLoading(false); }
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, montageRunnerActive ? 1200 : 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [base, montageRunnerActive]);

  async function runImages() {
    if (running) return;
    setRunning("images"); setPaused(false); pauseRef.current = false; stopRef.current = false; setError("");
    await checkpoint("images", summary?.checkpoints.images?.status === "failed" ? "resume" : "start").catch(()=>{});
    let done = 0, failed = 0;
    try {
      const [projectData, imageData] = await Promise.all([api("/api/projects/" + projectId), api("/api/projects/" + projectId + "/images")]);
      const characters = projectData.project.characters || [];
      const scenes = projectData.project.scenes || [];
      const assets = imageData.images || [];
      const hasCharacter = new Set(assets.map((x: { character?: { id: string } | null; characterId?: string | null }) => x.character?.id || x.characterId).filter(Boolean));
      const hasScene = new Set(assets.map((x: { scene?: { id: string } | null; sceneId?: string | null }) => x.scene?.id || x.sceneId).filter(Boolean));
      const jobs = [
        ...characters.filter((x: { id: string }) => !hasCharacter.has(x.id)).map((x: { id: string }) => ({ targetType: "character", targetId: x.id })),
        ...scenes.filter((x: { id: string }) => !hasScene.has(x.id)).map((x: { id: string }) => ({ targetType: "scene", targetId: x.id }))
      ];
      if (!jobs.length) { setStatus("جميع الصور المطلوبة موجودة ومحفوظة."); await checkpoint("images", "complete"); return; }
      for (let i=0;i<jobs.length;i++) {
        while (pauseRef.current && !stopRef.current) await new Promise(resolve=>window.setTimeout(resolve,300));
        if (stopRef.current) break;
        setStatus("توليد الصورة " + (i+1) + " من " + jobs.length + "…");
        try { await api("/api/projects/" + projectId + "/images", { method:"POST", body:JSON.stringify(jobs[i]) }); done++; }
        catch(e) { failed++; const msg=e instanceof Error?e.message:"تعذر توليد صورة"; setError(msg); await checkpoint("images","fail",msg,Math.round(done/jobs.length*100)).catch(()=>{}); }
        await refresh();
      }
      const latest=await refresh();
      if (latest.images.complete) await checkpoint("images","complete");
      else if (stopRef.current) { await checkpoint("images","fail","توقف الطابور بطلبك؛ الصور الناجحة محفوظة ويمكن استكمال الباقي.",Math.round((latest.images.completed/Math.max(latest.images.expected,1))*100)); setStatus("توقف الطابور. الصور الناجحة محفوظة؛ اضغط استكمال للمتبقي."); }
      else if (failed) setStatus("انتهى توليد الصور: "+done+" ناجحة، "+failed+" فاشلة. يمكن استكمال الصور الناقصة.");
      else setStatus("انتهى توليد الصور.");
    } catch(e) { const msg=e instanceof Error?e.message:"تعذر بدء توليد الصور"; setError(msg); await checkpoint("images","fail",msg).catch(()=>{}); }
    finally { setRunning(""); setPaused(false); pauseRef.current=false; }
  }

  async function runAudio() {
    if (running) return;
    setRunning("audio"); setPaused(false); pauseRef.current=false; stopRef.current=false; setError("");
    await checkpoint("audio", summary?.checkpoints.audio?.status === "failed" ? "resume" : "start").catch(()=>{});
    let done=0, failed=0;
    try {
      const data=await api("/api/projects/"+projectId+"/scripts");
      const pending=(data.scripts||[]).flatMap((script:{id:string;paragraphs?:{id:string;text:string;audioUrl?:string|null}[]})=>(script.paragraphs||[]).filter(p=>p.text?.trim()&&!p.audioUrl).map(p=>({scriptId:script.id,paragraph:p})));
      if(!pending.length) { setStatus("جميع الفقرات عندها تسجيلات صوتية محفوظة."); await checkpoint("audio","complete"); return; }
      setAudioProgress({total:pending.length,done:0,failed:0,current:null});
      for(let i=0;i<pending.length;i++) {
        while(pauseRef.current&&!stopRef.current) await new Promise(resolve=>window.setTimeout(resolve,300));
        if(stopRef.current) break;
        const item=pending[i]; setAudioProgress(prev=>prev?{...prev,current:i+1}:prev);
        setStatus("توليد الصوت للفقرة "+(i+1)+" من "+pending.length+"…");
        try { await generateAndWaitForParagraphAudio(projectId, item.scriptId, item.paragraph.id); done++; }
        catch(e) { failed++; const msg=e instanceof Error?e.message:"تعذر توليد فقرة صوتية"; setError(msg); setAudioProgress(prev=>prev?{...prev,failed}:prev); await checkpoint("audio","fail",msg).catch(()=>{}); }
        setAudioProgress(prev=>prev?{...prev,done,current:null}:prev);
        await refresh();
      }
      const latest=await refresh();
      if(latest.audio.complete) await checkpoint("audio","complete");
      else if(stopRef.current) { await checkpoint("audio","fail","توقف الطابور بطلبك؛ التسجيلات الناجحة محفوظة ويمكن استكمال الباقي.",Math.round(latest.audio.percent)); setStatus("توقف توليد الصوت. التسجيلات الناجحة محفوظة؛ استكمل المتبقي."); }
      else if(failed) setStatus("انتهى توليد الصوت: "+done+" ناجحة، "+failed+" فاشلة. يمكن استكمال الفقرات الناقصة.");
      else setStatus("انتهى توليد الصوت.");
    } catch(e) { const msg=e instanceof Error?e.message:"تعذر بدء توليد الصوت"; setError(msg); await checkpoint("audio","fail",msg).catch(()=>{}); }
    finally { setRunning(""); setPaused(false); pauseRef.current=false; setAudioProgress(prev=>prev?{...prev,current:null}:null); }
  }

  async function runAllAvailable() {
    if(running || autoPipeline || montageRunnerActive) return;
    if (!summary?.script.complete) { setError("خاصك تكمل كتابة السكريبت وبناء المشاهد والشخصيات أولاً، ومن بعد نكملو الصور والصوت أوتوماتيكياً."); onNavigate("السكريبت"); return; }
    setAutoPipeline(true); setError(""); stopRef.current=false; pauseRef.current=false;
    try {
      await runImages();
      if(stopRef.current) return;
      const fresh=await refresh();
      if(!fresh.images.complete) { setStatus("باقي صور ما تكملوش؛ استكمل الصور قبل التسجيل الصوتي."); return; }
      await runAudio();
      if(stopRef.current) return;
      const after=await refresh();
      if(after.images.complete&&after.audio.complete) {
        if(after.checkpoints.montage?.status === "completed") {
          setStatus("المعاينة الكاملة واجدة ومحفوظة بالفعل. تقدر تفتح استوديو المونتاج إلا بغيتي تشوفها.");
          return;
        }
        setStatus("اكتملت الصور والتسجيلات. كنبدأو دابا تجميع المعاينة؛ بقى فهاد الصفحة وغادي تشوف التقدم حتى 100%.");
        saveLocalMontage(projectId, { status: "running", progress: 0, error: null, updatedAt: new Date().toISOString() });
        // Checkpoint storage is best-effort: a missing RenderJob table must not block
        // the browser renderer. Live progress is also streamed from the iframe.
        try { await checkpoint("montage", "start", undefined, 0); }
        catch (e) {
          setStatus("بدأنا تركيب المعاينة. ملاحظة: تعذر حفظ سجل التقدم في قاعدة البيانات، لكن التقدم الحي سيبقى ظاهراً هنا.");
        }
        setMontageRunnerStarted(false);
        setMontageRunnerActive(true);
        setMontageRunnerKey(value=>value+1);
      }
    } finally { setAutoPipeline(false); }
  }

  useEffect(() => {
    if (!montageRunnerActive) return;
    const checkpoint = summary?.checkpoints.montage;
    if (checkpoint?.status === "running") {
      setMontageRunnerStarted(true);
      return;
    }
    if (!montageRunnerStarted) return;
    if (checkpoint?.status === "completed") {
      setMontageRunnerActive(false);
      setStatus("اكتمل تجميع الفيديو للمعاينة وتحفظ بنجاح. التقدم العام وصل 100%.");
      setError("");
    } else if (checkpoint?.status === "failed") {
      setMontageRunnerActive(false);
      setError(checkpoint.error || "توقف تجميع فيديو المعاينة بسبب خطأ.");
      setStatus("توقف تجميع المعاينة؛ تقدر تستكمل المرحلة من نفس لوحة الإنتاج.");
    }
  }, [montageRunnerActive, montageRunnerStarted, summary?.checkpoints.montage?.status, summary?.checkpoints.montage?.progress, summary?.checkpoints.montage?.error]);
  useEffect(() => {
    function handleMontageMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; projectId?: string; status?: string; progress?: number; error?: string };
      if (data?.type !== "framepilot:montage-progress" || data.projectId !== projectId) return;
      const progress = Math.max(0, Math.min(100, Math.round(Number(data.progress) || 0)));
      const localCheckpoint: Checkpoint = {
        status: data.status === "completed" ? "completed" : data.status === "failed" ? "failed" : "running",
        progress, error: data.error || null, updatedAt: new Date().toISOString()
      };
      saveLocalMontage(projectId, localCheckpoint);
      setSummary(current => {
        if (!current) return current;
        return { ...current, checkpoints: { ...current.checkpoints, montage: localCheckpoint } };
      });
      if (data.status === "completed") {
        setMontageRunnerActive(false);
        setStatus("اكتمل تجميع الفيديو للمعاينة وتحفظ بنجاح. التقدم العام وصل 100%.");
        setError("");
      } else if (data.status === "failed") {
        setMontageRunnerActive(false);
        setError(data.error || "توقف تجميع فيديو المعاينة بسبب خطأ.");
        setStatus("توقف تجميع المعاينة؛ تقدر تعاود المحاولة.");
      }
    }
    window.addEventListener("message", handleMontageMessage);
    return () => window.removeEventListener("message", handleMontageMessage);
  }, [projectId]);

  function togglePause() { const next=!pauseRef.current; pauseRef.current=next; setPaused(next); setStatus(next?"توقف مؤقتاً بعد المهمة الحالية…":"استكمال الطابور…"); }
  function stopQueue() { stopRef.current=true; pauseRef.current=false; setPaused(false); setStatus("كنوقفو الطابور بعد المهمة الحالية…"); }

  const s=summary;
  const rows=useMemo(()=>{
    if(!s)return [];
    const values:{key:StageKey;code:string;title:string;detail:string;value:number;complete:boolean;destination:string;href?:string;runner?: "images"|"audio"}[]=[
      {key:"script",code:"01",title:"كتابة السكريبت",detail:s.script.scripts+" سكريبت · "+s.script.paragraphs+" فقرة",value:s.script.percent,complete:s.script.complete,destination:"السكريبت"},
      {key:"world",code:"02",title:"تقسيم القصة وبناء العالم",detail:s.script.scenes+" مشهد · "+s.script.characters+" شخصية",value:s.script.complete?100:0,complete:s.script.complete,destination:"المشاهد"},
      {key:"images",code:"03",title:"توليد الصور",detail:s.images.completed+" / "+s.images.expected+" صورة محفوظة",value:s.images.percent,complete:s.images.complete,destination:"استوديو الصور",runner:"images"},
      {key:"audio",code:"04",title:"التسجيل الصوتي",detail:s.audio.completed+" / "+s.audio.expected+" مقطع صوتي",value:s.audio.percent,complete:s.audio.complete,destination:"استوديو الصوت",runner:"audio"},
      {key:"montage",code:"05",title:"المونتاج وتجميع الفيديو",detail:"ترتيب المشاهد وربط الصور والتسجيلات وإنشاء المعاينة الكاملة.",value:s.checkpoints.montage?.progress||0,complete:s.checkpoints.montage?.status==="completed",destination:"استوديو المونتاج",href:"/projects/"+projectId+"/editor"},
      {key:"export",code:"06",title:"تصدير الفيديو MP4",detail:"تحويل الفيديو المركّب إلى MP4 مع عرض نسبة التحويل.",value:s.checkpoints.export?.progress||0,complete:s.checkpoints.export?.status==="completed",destination:"استوديو المونتاج",href:"/projects/"+projectId+"/editor"},
    ];
    return values.map(row=>{const cp=s.checkpoints[row.key];const state=row.complete?"completed":cp?.status||"queued";return {...row,status:state,label:row.complete?"مكتملة":state==="failed"?"متوقفة بسبب خطأ":state==="running"?"جارية":"في الانتظار",error:cp?.error||""};});
  },[s,projectId]);
  async function launch(row:typeof rows[number]) {
    if(row.runner==="images"){await runImages();return;}
    if(row.runner==="audio"){await runAudio();return;}
    const action=row.status==="failed"||row.status==="running"?"resume":"start";
    try { await checkpoint(row.key,action); if(row.href)window.location.assign(row.href); else onNavigate(row.destination); }
    catch(e){setError(e instanceof Error?e.message:"تعذر بدء المرحلة أو استكمالها");}
  }
  const productionRows=rows.filter(row=>row.key!=="export");
  const calculatedOverall=productionRows.length?Math.round(productionRows.reduce((n,row)=>n+row.value,0)/productionRows.length):0;
  const overall=productionRows.every(row=>row.complete)?100:Math.min(99,calculatedOverall);
  return <section className="card">
    <div className="eyebrow">FRAMEPILOT / PRODUCTION STATUS</div>
    <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
      <div><h2 className="section-title" style={{marginBottom:5}}>مركز الإنتاج والإخراج</h2><p className="muted" style={{margin:0}}>تتبّع تقدم كل مرحلة، ابدأها يدوياً أو استكملها من نقطة التوقف.</p></div>
      <button className="btn secondary" onClick={()=>void refresh().catch(e=>setError(e.message))}>↻ تحديث الحالة</button>
    </div>
    {loading?<p className="muted">كنحمّلو تقدم المشروع…</p>:s&&<>
      <div className="card" style={{marginTop:14,background:"#0d121a"}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",flexWrap:"wrap"}}><b>التقدم العام للإنتاج</b><b>{overall}%</b></div>
        <div className="progress"><i style={{width:overall+"%"}}/></div>
        <p className="muted" style={{fontSize:12,marginBottom:10}}>نمط المشروع: {s.mode==="automatic"?"أوتوماتيكي":"يدوي"} · التقدم حتى جاهزية المعاينة؛ تصدير MP4 مرحلة مستقلة.</p>
        {s.mode==="automatic"&&<button className="btn" disabled={!!running||autoPipeline||montageRunnerActive||productionRows.every(row=>row.complete)} onClick={()=>void runAllAvailable()}>{montageRunnerActive?"جاري تجميع المعاينة…":autoPipeline?"جاري تنفيذ المراحل…":"✦ تشغيل / استكمال الإنتاج الأوتوماتيكي"}</button>}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:10,marginTop:12}}>
        {rows.map(row=><article className="card" key={row.code} style={{margin:0}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><span className="eyebrow">STAGE {row.code}</span><b style={{fontSize:18}}>{row.value}%</b></div>
          <h3 className="section-title" style={{margin:"7px 0"}}>{row.title}</h3>
          <div className="progress"><i style={{width:row.value+"%"}}/></div>
          <p className="muted" style={{fontSize:12,marginBottom:5}}>{row.detail}</p>
          <b style={{fontSize:12,color:row.complete?"#9de5c2":row.status==="failed"?"#ffaaaa":row.status==="running"?"#c7b4ff":"#c7cde0"}}>{row.label}</b>
          {row.error&&<p role="alert" style={{fontSize:12,color:"#ffaaaa",margin:"7px 0"}}>سبب التوقف: {row.error}</p>}
          {!row.complete&&(s.mode==="manual"||row.status==="failed"||(row.status==="running"&&!(row.key==="montage"&&montageRunnerActive)))&&<button className="btn secondary" disabled={!!running||autoPipeline} onClick={()=>void launch(row)} style={{width:"100%",marginTop:10}}>{row.status==="failed"?"↻ استكمال المرحلة":row.status==="running"?"متابعة المرحلة":"▶ ابدأ المرحلة"}</button>}
          {row.href&&<Link className="btn secondary" href={row.href} style={{display:"inline-flex",justifyContent:"center",textDecoration:"none",marginTop:8,width:"100%"}}>فتح استوديو المونتاج</Link>}
        </article>)}
      </div>
      {!!running&&<div className="card" style={{marginTop:12}}><p className="muted" role="status">{status}</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="btn secondary" onClick={togglePause}>{paused?"استكمال الطابور":"إيقاف مؤقت"}</button><button className="btn secondary" onClick={stopQueue}>إيقاف بعد المهمة الحالية</button></div></div>}
      {audioProgress&&<p className="muted" style={{fontSize:12}}>الصوت: {audioProgress.done} / {audioProgress.total} · فشل: {audioProgress.failed}{audioProgress.current?" · الفقرة الحالية "+audioProgress.current:""}</p>}
    </>}
    {status&&!running&&<p className="muted" role="status" style={{marginTop:12}}>{status}</p>}
    {error&&<div className="card" role="alert" style={{marginTop:10,color:"#ffaaaa"}}>{error}</div>}
    <p className="muted" style={{fontSize:11,marginTop:12}}>نقطة التوقف كتتحفظ فقاعدة البيانات. الصور والتسجيلات الناجحة كتظل محفوظة؛ الاستكمال كيعالج غير العناصر الناقصة.</p>
    {montageRunnerActive&&<iframe key={montageRunnerKey} title="FramePilot montage background renderer" src={"/projects/"+projectId+"/editor?autostart=1&embedded=1"} aria-hidden="true" tabIndex={-1} onError={()=>{setMontageRunnerActive(false);setError("تعذر تشغيل محرك تركيب الفيديو. افتح استوديو المونتاج وحاول استكمال المرحلة.");void checkpoint("montage","fail","تعذر تشغيل محرك تركيب الفيديو.").catch(()=>{});}} style={{position:"fixed",left:0,top:0,width:1,height:1,opacity:0,pointerEvents:"none",border:0,zIndex:-1}} />}
  </section>;
}
