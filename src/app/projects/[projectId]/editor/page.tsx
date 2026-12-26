"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";

type Scene = { id: string; title: string; narration: string; visualPrompt: string; order: number };
type ImageAsset = { id: string; dataUrl: string; prompt: string; model: string; scene?: { id: string; title: string } | null; character?: { id: string; name: string } | null };
type Paragraph = { id: string; text: string; order: number; sceneId?: string | null; audioUrl?: string | null };
type Script = { id: string; title: string; paragraphs: Paragraph[] };
type Project = { id: string; title: string; scenes: Scene[] };
type Clip = { sceneId: string; imageId: string; paragraphId: string; duration: number; showCaption: boolean };

async function readJson(url: string) {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "تعذر تحميل بيانات المشروع");
  return data;
}

function wait(ms: number) { return new Promise(resolve => window.setTimeout(resolve, ms)); }

export default function VideoEditorPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const [project, setProject] = useState<Project | null>(null);
  const [images, setImages] = useState<ImageAsset[]>([]);
  const [scripts, setScripts] = useState<Script[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [previewClip, setPreviewClip] = useState(0);
  const [format, setFormat] = useState<"landscape" | "portrait">("landscape");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const paragraphs = useMemo(() => scripts.flatMap(script => script.paragraphs || []), [scripts]);
  const totalDuration = useMemo(() => clips.reduce((sum, clip) => sum + clip.duration, 0), [clips]);
  const currentClip = clips[previewClip];
  const currentScene = project?.scenes.find(scene => scene.id === currentClip?.sceneId);
  const currentImage = images.find(image => image.id === currentClip?.imageId);
  const currentParagraph = paragraphs.find(paragraph => paragraph.id === currentClip?.paragraphId);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [projectData, imageData, scriptData] = await Promise.all([
        readJson("/api/projects/" + projectId),
        readJson("/api/projects/" + projectId + "/images"),
        readJson("/api/projects/" + projectId + "/scripts"),
      ]);
      const nextProject = projectData.project as Project;
      const nextImages = (imageData.images || []) as ImageAsset[];
      const nextScripts = (scriptData.scripts || []) as Script[];
      const nextParagraphs = nextScripts.flatMap(script => script.paragraphs || []);
      setProject(nextProject);
      setImages(nextImages);
      setScripts(nextScripts);
      setClips((nextProject.scenes || []).slice().sort((a, b) => a.order - b.order).map(scene => {
        const image = nextImages.find(asset => asset.scene?.id === scene.id) || nextImages.find(asset => !!asset.character);
        const paragraph = nextParagraphs.find(item => item.sceneId === scene.id) || nextParagraphs.find(item => !item.sceneId && item.text.trim());
        return { sceneId: scene.id, imageId: image?.id || "", paragraphId: paragraph?.id || "", duration: 6, showCaption: true };
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل المحرر");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  function updateClip(index: number, patch: Partial<Clip>) {
    setClips(current => current.map((clip, i) => i === index ? { ...clip, ...patch } : clip));
  }

  function moveClip(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= clips.length) return;
    setClips(current => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setPreviewClip(target);
  }

  function drawFrame(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null, width: number, height: number, title: string, caption: string) {
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#111827");
    gradient.addColorStop(1, "#05070c");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    if (image) {
      const scale = Math.max(width / image.width, height / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    }
    const bandHeight = Math.round(height * 0.23);
    const band = ctx.createLinearGradient(0, height - bandHeight, 0, height);
    band.addColorStop(0, "rgba(0,0,0,0)");
    band.addColorStop(0.28, "rgba(0,0,0,.72)");
    band.addColorStop(1, "rgba(0,0,0,.9)");
    ctx.fillStyle = band;
    ctx.fillRect(0, height - bandHeight, width, bandHeight);
    ctx.textAlign = "right";
    ctx.direction = "rtl";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold " + Math.round(height * 0.035) + "px Arial";
    ctx.fillText(title, width - width * 0.055, height - bandHeight * 0.62, width * 0.88);
    if (caption) {
      ctx.fillStyle = "#e7eaf2";
      ctx.font = Math.round(height * 0.025) + "px Arial";
      const words = caption.split(/\s+/);
      const lines: string[] = [];
      let line = "";
      for (const word of words) {
        const test = line ? line + " " + word : word;
        if (ctx.measureText(test).width > width * 0.86 && line) { lines.push(line); line = word; }
        else line = test;
        if (lines.length === 2) break;
      }
      if (line && lines.length < 2) lines.push(line);
      lines.forEach((text, i) => ctx.fillText(text, width - width * 0.055, height - height * 0.045 - (lines.length - 1 - i) * height * 0.034, width * 0.88));
    }
  }

  async function exportVideo() {
    if (rendering || !clips.length) return;
    if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
      setError("المتصفح ديالك ما كيدعمش تسجيل الفيديو من Canvas. جرّب Chrome حديث.");
      return;
    }
    const missingImages = clips.filter(clip => !clip.imageId || !images.some(image => image.id === clip.imageId));
    if (missingImages.length) {
      setError("اختار صورة لكل مشهد قبل التصدير.");
      return;
    }
    setRendering(true);
    setError("");
    setStatus("كنوجد الفيديو…");
    let audioContext: AudioContext | null = null;
    let recorder: MediaRecorder | null = null;
    let canvasStream: MediaStream | null = null;
    try {
      const width = format === "landscape" ? 1280 : 720;
      const height = format === "landscape" ? 720 : 1280;
      const canvas = canvasRef.current || document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("تعذر تجهيز مساحة الفيديو.");
      canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
      const clipsWithAudio = clips.map(clip => ({ clip, paragraph: paragraphs.find(item => item.id === clip.paragraphId) })).filter(item => !!item.paragraph?.audioUrl);
      if (clipsWithAudio.length) {
        audioContext = new AudioContext();
        const destination = audioContext.createMediaStreamDestination();
        tracks.push(...destination.stream.getAudioTracks());
        const mimeTypes = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
        const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type));
        const chunks: BlobPart[] = [];
        recorder = new MediaRecorder(new MediaStream(tracks), mimeType ? { mimeType } : undefined);
        recorderRef.current = recorder;
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        const stopped = new Promise<Blob>((resolve, reject) => {
          recorder!.onstop = () => resolve(new Blob(chunks, { type: recorder!.mimeType || "video/webm" }));
          recorder!.onerror = () => reject(new Error("وقع خطأ أثناء تسجيل الفيديو."));
        });
        recorder.start(250);
        for (let i = 0; i < clips.length; i++) {
          const clip = clips[i];
          const scene = project!.scenes.find(item => item.id === clip.sceneId);
          const imageAsset = images.find(item => item.id === clip.imageId);
          const paragraph = paragraphs.find(item => item.id === clip.paragraphId);
          const image = new Image();
          image.src = imageAsset!.dataUrl;
          await image.decode();
          let buffer: AudioBuffer | null = null;
          if (paragraph?.audioUrl) {
            const audioResponse = await fetch(paragraph.audioUrl);
            if (!audioResponse.ok) throw new Error("تعذر تحميل الصوت للمشهد: " + (scene?.title || (i + 1)));
            buffer = await audioContext.decodeAudioData(await audioResponse.arrayBuffer());
          }
          const source = buffer ? audioContext.createBufferSource() : null;
          if (source && buffer) { source.buffer = buffer; source.connect(destination); source.start(); }
          setStatus("كنركّب المشهد " + (i + 1) + " من " + clips.length + "…");
          const start = performance.now();
          await new Promise<void>(resolve => {
            const frame = () => {
              drawFrame(ctx, image, width, height, scene?.title || "مشهد", clip.showCaption ? paragraph?.text || scene?.narration || "" : "");
              if (performance.now() - start < Math.max(2, clip.duration) * 1000) requestAnimationFrame(frame);
              else resolve();
            };
            requestAnimationFrame(frame);
          });
          source?.stop();
        }
        recorder.stop();
        const blob = await stopped;
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = ((project?.title || "framepilot-video").replace(/[^a-zA-Z0-9_-]+/g, "-") || "framepilot-video") + ".webm";
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        setStatus("الفيديو واجد وتحمل بصيغة WebM. تقدر تشغلو مباشرة أو تحولو لـ MP4 بأداة مجانية.");
      } else {
        const mimeTypes = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
        const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type));
        const chunks: BlobPart[] = [];
        recorder = new MediaRecorder(canvasStream, mimeType ? { mimeType } : undefined);
        recorderRef.current = recorder;
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        const stopped = new Promise<Blob>((resolve, reject) => {
          recorder!.onstop = () => resolve(new Blob(chunks, { type: recorder!.mimeType || "video/webm" }));
          recorder!.onerror = () => reject(new Error("وقع خطأ أثناء تسجيل الفيديو."));
        });
        recorder.start(250);
        for (let i = 0; i < clips.length; i++) {
          const clip = clips[i];
          const scene = project!.scenes.find(item => item.id === clip.sceneId);
          const imageAsset = images.find(item => item.id === clip.imageId);
          const paragraph = paragraphs.find(item => item.id === clip.paragraphId);
          const image = new Image();
          image.src = imageAsset!.dataUrl;
          await image.decode();
          setStatus("كنركّب المشهد " + (i + 1) + " من " + clips.length + "…");
          const start = performance.now();
          await new Promise<void>(resolve => {
            const frame = () => {
              drawFrame(ctx, image, width, height, scene?.title || "مشهد", clip.showCaption ? paragraph?.text || scene?.narration || "" : "");
              if (performance.now() - start < Math.max(2, clip.duration) * 1000) requestAnimationFrame(frame);
              else resolve();
            };
            requestAnimationFrame(frame);
          });
        }
        recorder.stop();
        const blob = await stopped;
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = (project?.title || "framepilot-video").replace(/[^\p{L}\p{N}_-]+/gu, "-") + ".webm";
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        setStatus("الفيديو واجد وتحمل بصيغة WebM بلا صوت. تقدر تضيف الصوت للمشاهد ثم تعاود التصدير.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تصدير الفيديو");
      setStatus("");
    } finally {
      if (recorder && recorder.state !== "inactive") recorder.stop();
      recorderRef.current = null;
      canvasStream?.getTracks().forEach(track => track.stop());
      if (audioContext && audioContext.state !== "closed") await audioContext.close();
      setRendering(false);
    }
  }

  return <main className="main" style={{ maxWidth: 1500, margin: "0 auto", minHeight: "100vh" }}>
    <div className="mobile-head"><div className="brand">Frame<span>Pilot</span></div><span className="pill">Video Studio</span></div>
    <header className="top">
      <div><div className="eyebrow">FRAMEPILOT / VIDEO STUDIO</div><h1 className="h1">محرر الفيديو</h1><p className="muted">{project?.title || "ترتيب المشاهد والصوت والصور"}</p></div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn secondary" href={"/projects/"+projectId}>رجوع للمشروع</Link><button className="btn" disabled={rendering || loading || !clips.length} onClick={() => void exportVideo()}>{rendering ? "جاري التصدير…" : "تصدير فيديو مجاني"}</button></div>
    </header>
    {loading ? <section className="card">كنحمّلو المشروع والوسائط…</section> : error && !project ? <section className="card" role="alert" style={{color:"#ffaaaa"}}>{error}</section> : <>
      <section className="card" style={{marginBottom:16}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}><div><h2 className="section-title" style={{marginBottom:5}}>معاينة الفيديو</h2><p className="muted" style={{margin:0,fontSize:13}}>اختار المشهد، الصورة، التسجيل الصوتي والمدة.</p></div><select className="field" style={{width:"auto",margin:0}} value={format} onChange={e=>setFormat(e.target.value as "landscape"|"portrait")}><option value="landscape">أفقي 16:9 – YouTube</option><option value="portrait">عمودي 9:16 – Shorts</option></select></div>
        <div style={{marginTop:16,background:"#05070c",border:"1px solid #29364b",borderRadius:16,overflow:"hidden",aspectRatio:format==="landscape"?"16/9":"9/16",maxHeight:format==="landscape"?520:650,display:"grid",placeItems:"center"}}>
          {currentImage ? <img src={currentImage.dataUrl} alt={currentScene?.title || "مشهد"} style={{width:"100%",height:"100%",objectFit:"contain"}}/> : <div className="muted">اختار صورة للمشهد باش تبان المعاينة.</div>}
        </div>
        {currentScene && <div style={{marginTop:12}}><b>{currentScene.title}</b><p className="muted" style={{fontSize:13,lineHeight:1.7}}>{currentClip?.showCaption ? currentParagraph?.text || currentScene.narration : "الترجمة مخفية فهاد المشهد."}</p>{currentParagraph?.audioUrl && <audio controls src={currentParagraph.audioUrl} style={{width:"100%"}}/>}</div>}
      </section>
      <section className="card">
        <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap",alignItems:"center"}}><h2 className="section-title" style={{margin:0}}>Timeline – ترتيب المشاهد</h2><span className="pill">{clips.length} مشهد · {Math.floor(totalDuration/60)}:{String(totalDuration%60).padStart(2,"0")} دقيقة</span></div>
        {!clips.length ? <p className="muted" style={{marginTop:18}}>ما كايناش مشاهد فهاد المشروع. زيد المشاهد من مساحة المشروع أولاً.</p> : <div style={{display:"grid",gap:12,marginTop:16}}>
          {clips.map((clip,index) => {
            const scene=project?.scenes.find(item=>item.id===clip.sceneId);
            const image=images.find(item=>item.id===clip.imageId);
            const selectedParagraph=paragraphs.find(item=>item.id===clip.paragraphId);
            return <article key={clip.sceneId} className="card" style={{padding:14,borderColor:previewClip===index?"#8274ed":"#253248"}}>
              <div style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap"}}>
                <button className="btn secondary" onClick={()=>setPreviewClip(index)}>مشاهدة</button>
                <b style={{flex:1,minWidth:130}}>{String(index+1).padStart(2,"0")} · {scene?.title || "مشهد"}</b>
                <button className="btn secondary" disabled={index===0} onClick={()=>moveClip(index,-1)}>↑</button><button className="btn secondary" disabled={index===clips.length-1} onClick={()=>moveClip(index,1)}>↓</button>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12,marginTop:12}}>
                <label className="muted" style={{fontSize:12}}>صورة المشهد<select className="field" value={clip.imageId} onChange={e=>updateClip(index,{imageId:e.target.value})}><option value="">اختار صورة…</option>{images.map(asset=><option key={asset.id} value={asset.id}>{asset.scene?.title || asset.character?.name || "صورة محفوظة"} · {asset.model}</option>)}</select></label>
                <label className="muted" style={{fontSize:12}}>التسجيل الصوتي<select className="field" value={clip.paragraphId} onChange={e=>updateClip(index,{paragraphId:e.target.value})}><option value="">بلا صوت / نص المشهد</option>{paragraphs.map(item=><option key={item.id} value={item.id}>{item.text.slice(0,75)}{item.audioUrl?" ✓ صوت محفوظ":" · بلا صوت"}</option>)}</select></label>
                <label className="muted" style={{fontSize:12}}>مدة المشهد بالثواني<input className="field" type="number" min="2" max="120" value={clip.duration} onChange={e=>updateClip(index,{duration:Math.min(120,Math.max(2,Number(e.target.value)||2))})}/></label>
              </div>
              <label style={{display:"flex",alignItems:"center",gap:8,fontSize:13}}><input type="checkbox" checked={clip.showCaption} onChange={e=>updateClip(index,{showCaption:e.target.checked})}/> عرض النص فوق الفيديو</label>
              <div className="muted" style={{fontSize:11,marginTop:8}}>{image?"الصورة مربوطة":"خاصك تختار صورة"} · {selectedParagraph?.audioUrl?"الصوت محفوظ":"ما مربوطش تسجيل صوتي"}</div>
            </article>;
          })}
        </div>}
      </section>
      <div className="card" style={{marginTop:16}}>
        <b>التصدير المجاني</b><p className="muted" style={{fontSize:13,lineHeight:1.8}}>التصدير كيتم داخل المتصفح باستعمال Canvas وMediaRecorder، بلا API وبلا رصيد. الصيغة الحالية WebM، والصوت كيدخل إلا كان التسجيل الصوتي مربوط بالمشهد؛ MP4 مازال ما مدمجش فهاد النسخة.</p>
        {status&&<p role="status" style={{color:"#b8f4df"}}>{status}</p>}{error&&<p role="alert" style={{color:"#ffaaaa"}}>{error}</p>}
      </div>
    </>}
    <canvas ref={canvasRef} style={{display:"none"}}/>
  </main>;
}
