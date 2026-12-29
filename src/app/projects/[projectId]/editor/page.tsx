"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";

type Scene = { id: string; title: string; narration: string; visualPrompt: string; order: number; motionMode?: "cinematic" | "ai_full" | "smart"; durationMode?: "match_audio" | "manual"; durationSeconds?: number };
type ImageAsset = { id: string; dataUrl: string; prompt: string; model: string; scene?: { id: string; title: string } | null; character?: { id: string; name: string } | null };
type Paragraph = { id: string; text: string; order: number; sceneId?: string | null; audioUrl?: string | null };
type Script = { id: string; title: string; paragraphs: Paragraph[]; fullAudioUrl?: string | null; fullAudioMimeType?: string | null; fullAudioSource?: string | null };
type Project = { id: string; title: string; scenes: Scene[] };
type Clip = { sceneId: string; imageId: string; paragraphIds: string[]; duration: number; showCaption: boolean };
type DecodedAudio = { paragraphId: string; buffer: AudioBuffer };
type FFmpegInstance = import("@ffmpeg/ffmpeg").FFmpeg;

function notifyMontageParent(projectId: string, status: "running" | "completed" | "failed", progress: number, error?: string) {
  if (typeof window === "undefined" || window.parent === window) return;
  try { window.parent.postMessage({ type: "framepilot:montage-progress", projectId, status, progress, error }, window.location.origin); } catch {}
}

async function reportProductionStage(projectId: string, stage: "montage" | "export", action: "start" | "progress" | "fail" | "complete", error?: string, progress?: number) {
  if (stage === "montage") notifyMontageParent(projectId, action === "complete" ? "completed" : action === "fail" ? "failed" : "running", progress ?? (action === "complete" ? 100 : 0), error);
  try {
    const response = await fetch("/api/projects/" + projectId + "/production", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stage, action, error, progress }) });
    if (!response.ok) console.warn("Production checkpoint could not be persisted; live browser progress remains active.");
  } catch { console.warn("Production checkpoint request failed; live browser progress remains active."); }
}

async function readJson(url: string) {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "تعذر تحميل بيانات المشروع");
  return data;
}

function safeName(value: string) {
  return value.normalize("NFKD").replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "framepilot-video";
}

const PREVIEW_DB = "framepilot-local-previews";
const PREVIEW_STORE = "previews";
function openPreviewDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("التخزين المحلي غير متاح."));
    const request = indexedDB.open(PREVIEW_DB, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(PREVIEW_STORE)) request.result.createObjectStore(PREVIEW_STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("تعذر فتح التخزين المحلي."));
  });
}
async function saveLocalPreview(projectId: string, blob: Blob) {
  const db = await openPreviewDb();
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction(PREVIEW_STORE, "readwrite"); tx.objectStore(PREVIEW_STORE).put({ blob, size: blob.size, savedAt: Date.now() }, projectId); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); } finally { db.close(); }
}
async function loadLocalPreview(projectId: string): Promise<Blob | null> {
  const db = await openPreviewDb();
  try { return await new Promise((resolve, reject) => { const tx = db.transaction(PREVIEW_STORE, "readonly"); const req = tx.objectStore(PREVIEW_STORE).get(projectId); req.onsuccess = () => resolve(req.result?.blob instanceof Blob ? req.result.blob : null); req.onerror = () => reject(req.error); }); } finally { db.close(); }
}
async function deleteLocalPreview(projectId: string) {
  const db = await openPreviewDb();
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction(PREVIEW_STORE, "readwrite"); tx.objectStore(PREVIEW_STORE).delete(projectId); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); } finally { db.close(); }
}

function estimateNarrationDuration(text: string) {
  return Math.max(4, Math.min(30, Math.ceil(text.trim().split(/\s+/).filter(Boolean).length / 2.35)));
}

export default function VideoEditorPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const [project, setProject] = useState<Project | null>(null);
  const [images, setImages] = useState<ImageAsset[]>([]);
  const [scripts, setScripts] = useState<Script[]>([]);
  const [masterAudioScriptId, setMasterAudioScriptId] = useState("");
  const [clips, setClips] = useState<Clip[]>([]);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [autoBuilding, setAutoBuilding] = useState(false);
  const [status, setStatus] = useState("");
  const [conversionProgress, setConversionProgress] = useState(0);
  const [renderProgress, setRenderProgress] = useState(0);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState("");
  const [previewClip, setPreviewClip] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewCancelRef = useRef(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState("");
  const [previewVideoReady, setPreviewVideoReady] = useState(false);
  const [previewDownloadPending, setPreviewDownloadPending] = useState(false);
  const previewVideoBlobRef = useRef<Blob | null>(null);
  const [format, setFormat] = useState<"landscape" | "portrait">("landscape");
  const [quality, setQuality] = useState<"720" | "1080">("720");
  const [fps, setFps] = useState<24 | 30>(30);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cancelRef = useRef(false);
  const autoStartedRef = useRef(false);
  const ffmpegRef = useRef<FFmpegInstance | null>(null);
  const embeddedRunRef = useRef(false);
  const progressReportQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lastProgressReportRef = useRef({ value: 0, at: 0 });

  function updateRenderProgress(value: number) {
    setRenderProgress(value);
    notifyMontageParent(projectId, "running", value);
    const now = Date.now();
    const last = lastProgressReportRef.current;
    if (value === 100 || value - last.value >= 3 || now - last.at >= 1500) {
      lastProgressReportRef.current = { value, at: now };
      progressReportQueueRef.current = progressReportQueueRef.current.then(() =>
        reportProductionStage(projectId, "montage", "progress", undefined, value)
      );
    }
  }

  const paragraphs = useMemo(() => scripts.flatMap(script => script.paragraphs || []).sort((a,b)=>a.order-b.order), [scripts]);
  const totalDuration = useMemo(() => clips.reduce((sum, clip) => sum + clip.duration, 0), [clips]);
  const currentClip = clips[previewClip];
  const currentScene = project?.scenes.find(scene => scene.id === currentClip?.sceneId);
  const currentImage = images.find(image => image.id === currentClip?.imageId);
  const currentParagraphs = paragraphs.filter(item => currentClip?.paragraphIds.includes(item.id));
  const masterAudioScript = masterAudioScriptId === "none" ? null : scripts.find(script => script.id === masterAudioScriptId && !!script.fullAudioUrl) || (!masterAudioScriptId ? scripts.find(script => !!script.fullAudioUrl) : null) || null;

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
      const nextParagraphs = nextScripts.flatMap((script: Script) => script.paragraphs || []).sort((a: Paragraph,b: Paragraph)=>a.order-b.order);
      setProject(nextProject);
      setImages(nextImages);
      setScripts(nextScripts);
      setMasterAudioScriptId((current) => nextScripts.some((script: Script) => script.id === current && !!script.fullAudioUrl) ? current : nextScripts.find((script: Script) => !!script.fullAudioUrl)?.id || "");
      const initial = (nextProject.scenes || []).slice().sort((a: Scene,b: Scene)=>a.order-b.order).map((scene: Scene) => {
        const image = nextImages.find((asset: ImageAsset) => asset.scene?.id === scene.id) || nextImages.find((asset: ImageAsset) => !!asset.character);
        const assigned = nextParagraphs.filter((item: Paragraph) => item.sceneId === scene.id);
        return { sceneId: scene.id, imageId: image?.id || "", paragraphIds: assigned.map((item: Paragraph)=>item.id), duration: estimateNarrationDuration(assigned.map((item: Paragraph)=>item.text).join(" ") || scene.narration), showCaption: true };
      });
      setClips(initial);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل المحرر");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let active = true;
    void loadLocalPreview(projectId).then(blob => {
      if (!active || !blob) return;
      previewVideoBlobRef.current = blob;
      setPreviewVideoUrl(URL.createObjectURL(blob));
      setPreviewVideoReady(true);
      setStatus("استرجعنا المعاينة المحفوظة من هاد الجهاز؛ ما محتاجش تعاود التركيب.");
    }).catch(() => {});
    return () => { active = false; };
  }, [projectId]);

  useEffect(() => {
    if (!loading && project && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("autostart") === "1" && !autoStartedRef.current) {
      autoStartedRef.current = true;
      embeddedRunRef.current = new URLSearchParams(window.location.search).get("embedded") === "1";
      window.history.replaceState({}, "", window.location.pathname);
      void runAutomaticProduction();
    }
  }, [loading, project]);

  const autoAssemble = useCallback(async () => {
    if (!project) return null;
    setAutoBuilding(true);
    setError("");
    setStatus("كنرتبو المشاهد ونربطو الصور والتسجيلات تلقائياً…");
    try {
      const next = await Promise.all(project.scenes.slice().sort((a,b)=>a.order-b.order).map(async (scene) => {
        const image = images.find(asset => asset.scene?.id === scene.id)
          || images.find(asset => asset.character && paragraphs.some(p => p.sceneId === scene.id && p.text.toLowerCase().includes(asset.character!.name.toLowerCase())))
          || images.find(asset => !!asset.character)
          || images[0];
        const assigned = paragraphs.filter(p => p.sceneId === scene.id);
        const chosen = assigned.length ? assigned : [];
        let audioSeconds = 0;
        for (const paragraph of chosen) {
          if (!paragraph.audioUrl) continue;
          try {
            const audio = new Audio(paragraph.audioUrl);
            audio.preload = "metadata";
            await new Promise<void>((resolve) => {
              const done = () => resolve();
              audio.onloadedmetadata = done;
              audio.onerror = done;
              window.setTimeout(done, 3500);
            });
            if (Number.isFinite(audio.duration)) audioSeconds += audio.duration;
          } catch {}
        }
        const narration = chosen.map(p=>p.text).join(" ") || scene.narration;
        return {
          sceneId: scene.id,
          imageId: image?.id || "",
          paragraphIds: chosen.map(p=>p.id),
          duration: scene.durationMode === "manual" ? Math.max(1, Math.min(120, scene.durationSeconds ?? 6)) : Math.max(4, Math.ceil(audioSeconds || estimateNarrationDuration(narration))),
          showCaption: true,
        } satisfies Clip;
      }));
      setClips(next);
      setPreviewClip(0);
      const missing = next.filter(clip=>!clip.imageId).length;
      const noAudio = masterAudioScript ? 0 : next.reduce((sum,clip)=>sum+clip.paragraphIds.filter(id=>!paragraphs.find(p=>p.id===id)?.audioUrl).length,0);
      setStatus("وجدنا ترتيب تلقائي لـ "+next.length+" مشهد. "+(missing ? missing+" مشهد خاصو صورة. " : "الصور مربوطة. ")+(noAudio ? noAudio+" فقرة مازال ما عندهاش تسجيل صوتي." : "التسجيلات المتوفرة مربوطة."));
      return next;
    } catch (e) {
      void reportProductionStage(projectId, "montage", "fail", e instanceof Error ? e.message : "تعذر تجهيز المونتاج التلقائي");
      setError(e instanceof Error ? e.message : "تعذر تجهيز المونتاج التلقائي");
      return null;
    } finally {
      setAutoBuilding(false);
    }
  }, [project, images, paragraphs, masterAudioScript]);

  async function playFullPreview() {
    if (previewPlaying) {
      previewCancelRef.current = true;
      previewAudioRef.current?.pause();
      setPreviewPlaying(false);
      return;
    }
    if (!clips.length) return;
    previewCancelRef.current = false;
    setPreviewPlaying(true);
    setError("");
    try {
      for (let index = 0; index < clips.length; index++) {
        if (previewCancelRef.current) break;
        const clip = clips[index];
        setPreviewClip(index);
        const sceneParagraphs = clip.paragraphIds
          .map(id => paragraphs.find(paragraph => paragraph.id === id))
          .filter((paragraph): paragraph is Paragraph => !!paragraph);
        const audioParagraphs = sceneParagraphs.filter(paragraph => !!paragraph.audioUrl);
        if (audioParagraphs.length) {
          for (const paragraph of audioParagraphs) {
            if (previewCancelRef.current) break;
            const audio = new Audio(paragraph.audioUrl!);
            previewAudioRef.current = audio;
            await new Promise<void>(resolve => {
              let settled = false;
              const finish = () => { if (settled) return; settled = true; audio.onended = null; audio.onerror = null; audio.onpause = null; resolve(); };
              audio.onended = finish;
              audio.onerror = finish;
              audio.onpause = finish;
              void audio.play().catch(finish);
            });
          }
        } else {
          const waitMs = Math.max(2, clip.duration) * 1000;
          await new Promise<void>(resolve => {
            const started = Date.now();
            const timer = window.setInterval(() => {
              if (previewCancelRef.current || Date.now() - started >= waitMs) {
                window.clearInterval(timer);
                resolve();
              }
            }, 100);
          });
        }
      }
      if (!previewCancelRef.current) setStatus("سالات معاينة القصة كاملة: " + clips.length + " مشهد.");
    } finally {
      previewAudioRef.current?.pause();
      previewAudioRef.current = null;
      previewCancelRef.current = false;
      setPreviewPlaying(false);
    }
  }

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

  function drawFrame(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null, width: number, height: number, title: string, caption: string, progress: number, fade: number, motionMode: Scene["motionMode"], sceneId: string) {
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, width, height);
    if (image) {
      const baseScale = Math.max(width / image.width, height / image.height);
      const seed = [...sceneId].reduce((sum, char) => sum + char.charCodeAt(0), 0);
      const path = motionMode === "smart" ? seed % 4 : 0;
      const eased = progress * progress * (3 - 2 * progress);
      const zoom = path === 1 ? 1.075 - eased * 0.045 : path === 3 ? 1.045 + eased * 0.025 : 1.025 + eased * 0.05;
      const w = image.width * baseScale * zoom;
      const h = image.height * baseScale * zoom;
      const horizontal = path === 1 ? (0.5 - eased) * width * 0.035 : path === 2 ? (eased - 0.5) * width * 0.018 : (eased - 0.5) * width * 0.03;
      const vertical = path === 2 ? (0.5 - eased) * height * 0.018 : path === 3 ? (eased - 0.5) * height * 0.012 : 0;
      ctx.drawImage(image, (width - w) / 2 + horizontal, (height - h) / 2 + vertical, w, h);
    }
    const bandHeight = Math.round(height * 0.25);
    const band = ctx.createLinearGradient(0, height - bandHeight, 0, height);
    band.addColorStop(0, "rgba(0,0,0,0)");
    band.addColorStop(0.25, "rgba(0,0,0,.68)");
    band.addColorStop(1, "rgba(0,0,0,.92)");
    ctx.fillStyle = band;
    ctx.fillRect(0, height - bandHeight, width, bandHeight);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    ctx.textAlign = "right";
    ctx.direction = "rtl";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold " + Math.round(height * 0.038) + "px Arial";
    ctx.shadowColor = "rgba(0,0,0,.8)";
    ctx.shadowBlur = 12;
    ctx.fillText(title, width - width * 0.055, height - bandHeight * 0.60, width * 0.88);
    if (caption) {
      ctx.shadowBlur = 5;
      ctx.fillStyle = "#f1f3f8";
      ctx.font = Math.round(height * 0.026) + "px Arial";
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
      lines.forEach((text, i) => ctx.fillText(text, width - width * 0.055, height - height * 0.045 - (lines.length - 1 - i) * height * 0.036, width * 0.88));
    }
    ctx.restore();
    if (fade < 1) {
      ctx.fillStyle = "rgba(0,0,0," + (1 - fade) + ")";
      ctx.fillRect(0,0,width,height);
    }
  }

  async function convertAndDownloadMp4(webmBlob: Blob, fileName: string) {
    setConverting(true);
    setConversionProgress(0);
    setStatus("كنحمّلو محرك التحويل ونوجدو MP4…");
    const { FFmpeg } = await import("@ffmpeg/ffmpeg");
    const { fetchFile, toBlobURL } = await import("@ffmpeg/util");
    let ffmpeg = ffmpegRef.current;
    if (!ffmpeg?.loaded) {
      ffmpeg = new FFmpeg();
      ffmpeg.on("log", () => {});
      ffmpeg.on("progress", ({ progress }) => {
        setConversionProgress(Math.round(Math.max(0, Math.min(1, progress)) * 100));
      });
      const base = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd";
      const coreURL = await toBlobURL(base + "/ffmpeg-core.js", "text/javascript");
      const wasmURL = await toBlobURL(base + "/ffmpeg-core.wasm", "application/wasm");
      await ffmpeg.load({ coreURL, wasmURL });
      ffmpegRef.current = ffmpeg;
    }
    const inputName = "framepilot-render-input.webm";
    const outputName = "framepilot-final-output.mp4";
    try {
      await ffmpeg.writeFile(inputName, await fetchFile(webmBlob));
      setStatus("FFmpeg كيوحّد الترميز وكيحوّل الفيديو إلى MP4...");
      await ffmpeg.exec([
        "-i", inputName,
        "-map", "0:v:0", "-map", "0:a?",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "23",
        "-c:a", "aac", "-b:a", "160k",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        outputName
      ]);
      const output = await ffmpeg.readFile(outputName);
      const mp4Blob = new Blob([output as Uint8Array<ArrayBuffer>], { type: "video/mp4" });
      const url = URL.createObjectURL(mp4Blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 120000);
      setConversionProgress(100);
      setStatus("اكتمل الإنتاج: MP4 جاهز للتحميل.");
    } finally {
      setConverting(false);
      try { await ffmpeg.deleteFile(inputName); } catch {}
      try { await ffmpeg.deleteFile(outputName); } catch {}
    }
  }

  async function renderFullPreview(clipsToExport: Clip[] = clips, stageAlreadyStarted = false) {
    const renderClips = clipsToExport;
    if (rendering || !renderClips.length || !project) return;
    if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
      const message = "المتصفح ما كيدعمش تسجيل الفيديو. استعمل Chrome أو Edge حديث على الحاسوب.";
      setError(message);
      await reportProductionStage(projectId, "montage", "fail", message, 0);
      return;
    }
    const missingImages = renderClips.filter(clip => !clip.imageId || !images.some(image => image.id === clip.imageId));
    if (missingImages.length) {
      const message = "المونتاج التلقائي لقى مشاهد بلا صور. ولد أو اختار صورة لكل مشهد.";
      setError(message);
      await reportProductionStage(projectId, "montage", "fail", message, 0);
      return;
    }
    progressReportQueueRef.current = Promise.resolve();
    lastProgressReportRef.current = { value: 0, at: Date.now() };
    if (!stageAlreadyStarted) await reportProductionStage(projectId, "montage", "start", undefined, 0);
    setRendering(true);
    cancelRef.current = false;
    setError("");
    setRenderProgress(0);
    setConversionProgress(0);
    setStatus("كنحضرو ملفات الفيديو والصوت…");
    let audioContext: AudioContext | null = null;
    let recorder: MediaRecorder | null = null;
    let canvasStream: MediaStream | null = null;
    const imageCache = new Map<string, HTMLImageElement>();
    try {
      const width = format === "landscape" ? (quality === "1080" ? 1920 : 1280) : (quality === "1080" ? 1080 : 720);
      const height = format === "landscape" ? (quality === "1080" ? 1080 : 720) : (quality === "1080" ? 1920 : 1280);
      const canvas = canvasRef.current || document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("تعذر تجهيز مساحة الفيديو.");
      setStatus("كنحمّلو صور المشاهد…");
      for (let imageIndex = 0; imageIndex < renderClips.length; imageIndex++) {
        if (cancelRef.current) throw new Error("توقف التصدير بطلبك.");
        const clip = renderClips[imageIndex];
        updateRenderProgress(Math.round((imageIndex / Math.max(renderClips.length, 1)) * 8));
        const asset = images.find(image=>image.id===clip.imageId)!;
        const image = new Image();
        image.src = asset.dataUrl;
        await image.decode();
        imageCache.set(clip.sceneId,image);
      }
      const audioBuffers = new Map<string, AudioBuffer>();
      let masterAudioBuffer: AudioBuffer | null = null;
      const audioParagraphs = masterAudioScript ? [] : renderClips.flatMap(clip=>clip.paragraphIds.map(id=>paragraphs.find(p=>p.id===id)).filter((p): p is Paragraph=>!!p?.audioUrl));
      if (masterAudioScript?.fullAudioUrl || audioParagraphs.length) {
        audioContext = new AudioContext();
        if (masterAudioScript?.fullAudioUrl) {
          setStatus("كنحمّلو الصوت الكامل ديال السكريبت…");
          const response = await fetch(masterAudioScript.fullAudioUrl);
          if (!response.ok) throw new Error("تعذر تحميل الصوت الكامل المرتبط بالسكريبت.");
          masterAudioBuffer = await audioContext.decodeAudioData(await response.arrayBuffer());
          updateRenderProgress(18);
        }
        for (let i=0;i<audioParagraphs.length;i++) {
          if (cancelRef.current) throw new Error("توقف التصدير بطلبك.");
          const paragraph=audioParagraphs[i];
          if (audioBuffers.has(paragraph.id)) continue;
          setStatus("كنحمّلو الصوت "+(i+1)+" من "+audioParagraphs.length+"…");
          const response=await fetch(paragraph.audioUrl!);
          if(!response.ok) throw new Error("تعذر تحميل تسجيل صوتي. تأكد أن رابط الصوت مازال صالحاً.");
          audioBuffers.set(paragraph.id,await audioContext.decodeAudioData(await response.arrayBuffer()));
          updateRenderProgress(8 + Math.round(((i + 1) / audioParagraphs.length) * 12));
        }
      }
      const durationByScene = new Map<string,number>();
      const baseClipDuration = renderClips.reduce((sum,clip)=>sum+clip.duration,0) || renderClips.length;
      for(const clip of renderClips) {
        const audioDuration=clip.paragraphIds.reduce((sum,id)=>sum+(audioBuffers.get(id)?.duration||0),0);
        const scene = project.scenes.find(item => item.id === clip.sceneId);
        const sceneDuration = !masterAudioBuffer && scene?.durationMode === "manual" ? Math.max(1, Math.min(120, scene.durationSeconds ?? clip.duration)) : (masterAudioBuffer ? masterAudioBuffer.duration * (clip.duration / baseClipDuration) : Math.max(clip.duration,audioDuration||clip.duration));
        durationByScene.set(clip.sceneId,sceneDuration);
      }
      const totalSeconds=masterAudioBuffer?.duration || renderClips.reduce((sum,clip)=>sum+(durationByScene.get(clip.sceneId)||clip.duration),0);
      canvasStream=canvas.captureStream(fps);
      const tracks:MediaStreamTrack[]=[...canvasStream.getVideoTracks()];
      if(audioContext) {
        const destination=audioContext.createMediaStreamDestination();
        tracks.push(...destination.stream.getAudioTracks());
        const mimeTypes=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"];
        const mimeType=mimeTypes.find(type=>MediaRecorder.isTypeSupported(type));
        recorder=new MediaRecorder(new MediaStream(tracks),mimeType?{mimeType,videoBitsPerSecond:quality==="1080"?8000000:5000000}:undefined);
        const chunks:BlobPart[]=[];
        recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
        const stopped=new Promise<Blob>((resolve,reject)=>{
          recorder!.onstop=()=>resolve(new Blob(chunks,{type:recorder!.mimeType||"video/webm"}));
          recorder!.onerror=(event)=>reject(new Error("فشل تسجيل الفيديو داخل المتصفح: "+(event instanceof ErrorEvent ? event.message : "MediaRecorder error")+". جرّب 720p وأغلق التطبيقات الأخرى."));
        });
        await audioContext.resume();
        recorder.start(1000);
        if (masterAudioBuffer) {
          const masterSource = audioContext.createBufferSource();
          masterSource.buffer = masterAudioBuffer;
          masterSource.connect(destination);
          masterSource.start(audioContext.currentTime + 0.08);
        }
        let globalOffset=0;
        for(let i=0;i<renderClips.length;i++) {
          if(cancelRef.current) throw new Error("توقف التصدير بطلبك.");
          const clip=renderClips[i];
          const scene=project.scenes.find(item=>item.id===clip.sceneId);
          const image=imageCache.get(clip.sceneId)||null;
          const duration=durationByScene.get(clip.sceneId)||clip.duration;
          let audioOffset=audioContext.currentTime + 0.08;
          if (!masterAudioBuffer) {
            let remainingAudioSeconds = duration;
            for (const id of clip.paragraphIds) {
              const buffer = audioBuffers.get(id);
              if (!buffer || remainingAudioSeconds <= 0) continue;
              const segmentDuration = Math.min(buffer.duration, remainingAudioSeconds);
              const source = audioContext.createBufferSource();
              source.buffer = buffer;
              source.connect(destination);
              source.start(audioOffset, 0, segmentDuration);
              audioOffset += segmentDuration;
              remainingAudioSeconds -= segmentDuration;
            }
          }
          setStatus("كنركبو المشهد "+(i+1)+" من "+renderClips.length+" · "+Math.round((globalOffset/Math.max(totalSeconds,1))*100)+"%");
          const start=performance.now();
          let lastProgress = -1;
          await new Promise<void>(resolve=>{
            const frame=()=>{
              if(cancelRef.current){resolve();return;}
              const elapsed=(performance.now()-start)/1000;
              const overallProgress = Math.min(99, 20 + Math.round(((globalOffset + elapsed) / Math.max(totalSeconds, 1)) * 78));
              if (overallProgress !== lastProgress) { lastProgress = overallProgress; updateRenderProgress(overallProgress); }
              const progress=Math.min(1,elapsed/duration);
              const fade=Math.min(1,elapsed/0.55,(duration-elapsed)/0.45);
              const selected=paragraphs.filter(p=>clip.paragraphIds.includes(p.id));
              const caption=selected.map(p=>p.text).join(" ")||scene?.narration||"";
              drawFrame(ctx,image,width,height,scene?.title||"مشهد",clip.showCaption?caption:"",progress,fade,scene?.motionMode,clip.sceneId);
              if(elapsed<duration) requestAnimationFrame(frame); else resolve();
            };
            requestAnimationFrame(frame);
          });
          globalOffset+=duration;
          updateRenderProgress(Math.min(99, 20 + Math.round((globalOffset / Math.max(totalSeconds, 1)) * 78)));
        }
        if(cancelRef.current) throw new Error("توقف التصدير بطلبك.");
        await new Promise<void>(resolve=>window.setTimeout(resolve,250));
        recorder.stop();
        const blob=await stopped;
        updateRenderProgress(99);
        if (previewVideoUrl) URL.revokeObjectURL(previewVideoUrl);
        previewVideoBlobRef.current = blob;
        setPreviewVideoUrl(URL.createObjectURL(blob));
        setPreviewVideoReady(true);
        setPreviewDownloadPending(false);
        try { await saveLocalPreview(projectId, blob); setStatus("وجد الفيديو وتحفظ فهاد الجهاز. تقدر تدير Actualiser وترجع تكمل."); }
        catch { throw new Error("تعذر حفظ نسخة المعاينة على هاد الجهاز؛ ما نقدرش نعلن اكتمال المرحلة قبل ما تتحفظ."); }
        await progressReportQueueRef.current;
        await reportProductionStage(projectId, "montage", "complete", undefined, 100);
        setRenderProgress(100);
      } else {
        const mimeTypes=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"];
        const mimeType=mimeTypes.find(type=>MediaRecorder.isTypeSupported(type));
        const chunks:BlobPart[]=[];
        recorder=new MediaRecorder(canvasStream,mimeType?{mimeType,videoBitsPerSecond:quality==="1080"?8000000:5000000}:undefined);
        recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
        const stopped=new Promise<Blob>((resolve,reject)=>{
          recorder!.onstop=()=>resolve(new Blob(chunks,{type:recorder!.mimeType||"video/webm"}));
          recorder!.onerror=(event)=>reject(new Error("فشل تسجيل الفيديو داخل المتصفح: "+(event instanceof ErrorEvent ? event.message : "MediaRecorder error")+". جرّب 720p وأغلق التطبيقات الأخرى."));
        });
        recorder.start(1000);
        let globalOffset = 0;
        for(let i=0;i<renderClips.length;i++) {
          if(cancelRef.current) throw new Error("توقف التصدير بطلبك.");
          const clip=renderClips[i];
          const scene=project.scenes.find(item=>item.id===clip.sceneId);
          const image=imageCache.get(clip.sceneId)||null;
          const duration=clip.duration;
          setStatus("كنركبو المشهد "+(i+1)+" من "+renderClips.length+"…");
          const start=performance.now();
          let lastProgress = -1;
          await new Promise<void>(resolve=>{
            const frame=()=>{
              if(cancelRef.current){resolve();return;}
              const elapsed=(performance.now()-start)/1000;
              const overallProgress = Math.min(99, 20 + Math.round(((globalOffset + elapsed) / Math.max(totalSeconds, 1)) * 78));
              if (overallProgress !== lastProgress) { lastProgress = overallProgress; updateRenderProgress(overallProgress); }
              drawFrame(ctx,image,width,height,scene?.title||"مشهد",clip.showCaption?paragraphs.filter(p=>clip.paragraphIds.includes(p.id)).map(p=>p.text).join(" ")||scene?.narration||"":"",Math.min(1,elapsed/duration),Math.min(1,elapsed/0.55,(duration-elapsed)/0.45),scene?.motionMode,clip.sceneId);
              if(elapsed<duration)requestAnimationFrame(frame);else resolve();
            };
            requestAnimationFrame(frame);
          });
          globalOffset += duration;
          updateRenderProgress(Math.min(99, 20 + Math.round((globalOffset / Math.max(totalSeconds, 1)) * 78)));
        }
        if(cancelRef.current)throw new Error("توقف التصدير بطلبك.");
        recorder.stop();
        const blob=await stopped;
        if (previewVideoUrl) URL.revokeObjectURL(previewVideoUrl);
        previewVideoBlobRef.current = blob;
        setPreviewVideoUrl(URL.createObjectURL(blob));
        setPreviewVideoReady(true);
        setPreviewDownloadPending(false);
        updateRenderProgress(99);
        try { await saveLocalPreview(projectId, blob); setStatus("وجد الفيديو وتحفظ فهاد الجهاز. تقدر ترجع ليه حتى من بعد Actualiser."); }
        catch { throw new Error("تعذر حفظ نسخة المعاينة على هاد الجهاز؛ ما نقدرش نعلن اكتمال المرحلة قبل ما تتحفظ."); }
        await progressReportQueueRef.current;
        await reportProductionStage(projectId, "montage", "complete", undefined, 100);
        setRenderProgress(100);
      }
    } catch(e) {
      await progressReportQueueRef.current;
      await reportProductionStage(projectId, "montage", "fail", e instanceof Error ? e.message : "تعذر تركيب فيديو المعاينة", lastProgressReportRef.current.value);
      setError(e instanceof Error?e.message:"تعذر تركيب فيديو المعاينة");
      setStatus("");
    } finally {
      if(recorder&&recorder.state!=="inactive")recorder.stop();
      canvasStream?.getTracks().forEach(track=>track.stop());
      if(audioContext&&audioContext.state!=="closed")await audioContext.close();
      setRendering(false);
    }
  }

  async function runAutomaticProduction() {
    if (rendering || autoBuilding) return;
    setError("");
    setStatus("كنرتبو القصة ونركبو فيديو كامل للمعاينة...");
    if (!embeddedRunRef.current) await reportProductionStage(projectId, "montage", "start", undefined, 0);
    const assembled = await autoAssemble();
    if (assembled?.length) await renderFullPreview(assembled, true);
  }

  async function convertPreviewToMp4() {
    const blob = previewVideoBlobRef.current;
    if (!blob || converting || rendering) return;
    setError("");
    try {
      await reportProductionStage(projectId, "export", "start", undefined, 0);
      await convertAndDownloadMp4(blob, safeName(project?.title || "framepilot-story") + ".mp4");
      await reportProductionStage(projectId, "export", "complete", undefined, 100);
      setPreviewDownloadPending(true);
      setStatus("بدأ تحميل MP4. منين تتأكد أنه وصل للتنزيلات، ضغط على زر حذف المعاينة باش نفرغو المساحة.");
    } catch (e) {
      void reportProductionStage(projectId, "export", "fail", e instanceof Error ? e.message : "تعذر تحويل فيديو المعاينة إلى MP4", conversionProgress);
      setError(e instanceof Error ? e.message : "تعذر تحويل فيديو المعاينة إلى MP4");
      setStatus("");
    }
  }

  async function confirmMp4DownloadedAndClearPreview() {
    if (!previewDownloadPending) return;
    try {
      await deleteLocalPreview(projectId);
      previewVideoBlobRef.current = null;
      setPreviewVideoReady(false);
      setPreviewDownloadPending(false);
      setPreviewVideoUrl(current => { if (current) URL.revokeObjectURL(current); return ""; });
      setStatus("تحيدات المعاينة المؤقتة؛ ملف MP4 اللي حملتي بقى فالتنزيلات.");
    } catch { setError("ما قدرناش نحذف المعاينة المحفوظة؛ ملف MP4 ما تأثرش."); }
  }

  useEffect(() => () => {
    if (previewVideoUrl) URL.revokeObjectURL(previewVideoUrl);
  }, [previewVideoUrl]);

  return <main className="main" style={{maxWidth:1500,margin:"0 auto",minHeight:"100vh"}}>
    <div className="mobile-head"><div className="brand">Frame<span>Pilot</span></div><span className="pill">Video Studio</span></div>
    <header className="top">
      <div><div className="eyebrow">FRAMEPILOT / AUTOMATIC VIDEO STUDIO</div><h1 className="h1">استوديو المونتاج التلقائي</h1><p className="muted">{project?.title||"من السكريبت إلى فيديو جاهز"}</p></div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn secondary" href={"/projects/"+projectId}>رجوع للمشروع</Link><Link className="btn secondary" href={"/projects/"+projectId+"/media"}>استيراد الصور والصوت والموسيقى</Link><Link className="btn secondary" href={"/projects/"+projectId+"/merge"}>FFmpeg Mini · دمج المقاطع</Link><button className="btn" disabled={rendering||autoBuilding||loading||!project?.scenes.length} onClick={()=>void runAutomaticProduction()}>{autoBuilding?"كنرتبو المشاهد…":rendering?"كنركبو الفيديو…":"تركيب القصة للمعاينة"}</button></div>
    </header>
    {loading?<section className="card">كنحمّلو المشروع والوسائط…</section>:error&&!project?<section className="card" role="alert" style={{color:"#ffaaaa"}}>{error}</section>:<>
      <section className="card" style={{marginBottom:16}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
          <div><h2 className="section-title" style={{marginBottom:5}}>الإنتاج الأوتوماتيكي</h2><p className="muted" style={{margin:0,fontSize:13}}>FramePilot كيربط المشاهد بالصور والتسجيلات، كيحسب المدة، وكيبني الفيديو بوحدو.</p></div>
          <button className="btn" disabled={autoBuilding||rendering||!project?.scenes.length} onClick={()=>void runAutomaticProduction()}>{autoBuilding?"كنرتبو المشروع…":rendering?"كنركبو الفيديو…":"تركيب القصة كاملة للمعاينة"}</button>
        </div>
        <div style={{marginTop:14,padding:12,borderRadius:12,border:"1px solid #34445c"}}><label style={{display:"block",fontSize:13,fontWeight:700,marginBottom:7}}>🎧 مصدر الصوت الرئيسي للفيديو</label><select className="field" value={masterAudioScript?.id || (masterAudioScriptId==="none"?"none":"")} onChange={e=>setMasterAudioScriptId(e.target.value)}><option value="">اختيار تلقائي لأول قصة عندها صوت كامل</option><option value="none">استعمال أصوات الفقرات المرتبطة بالمشاهد</option>{scripts.filter(script=>!!script.fullAudioUrl).map(script=><option key={script.id} value={script.id}>{script.title} · {script.fullAudioSource==="upload"?"صوت مرفوع": "صوت مولّد"}</option>)}</select>{masterAudioScript?.fullAudioUrl?<><audio controls preload="metadata" src={masterAudioScript.fullAudioUrl} style={{width:"100%",marginTop:8}}/><p className="muted" style={{fontSize:12,margin:"6px 0 0"}}>غادي نستعملو هاد التسجيل كمسار سرد واحد للفيديو كامل، ونتجاهلو أصوات الفقرات باش ما يتعاودش الصوت.</p></>:<p className="muted" style={{fontSize:12,margin:"6px 0 0"}}>الفيديو غادي يستعمل تسجيلات الفقرات المرتبطة بكل مشهد.</p>}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10,marginTop:16}}>
          <div className="card"><div className="muted" style={{fontSize:12}}>المشاهد</div><b style={{fontSize:22}}>{clips.length}</b></div>
          <div className="card"><div className="muted" style={{fontSize:12}}>المدة التقديرية</div><b style={{fontSize:22}}>{Math.floor(totalDuration/60)}:{String(totalDuration%60).padStart(2,"0")}</b></div>
          <div className="card"><div className="muted" style={{fontSize:12}}>الصور المتوفرة</div><b style={{fontSize:22}}>{clips.filter(c=>!!c.imageId).length}/{clips.length}</b></div>
          <div className="card"><div className="muted" style={{fontSize:12}}>الفقرات المسندة</div><b style={{fontSize:22}}>{clips.reduce((n,c)=>n+c.paragraphIds.length,0)}</b></div>
        </div>
        <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:14}}>
          <label className="muted" style={{fontSize:12}}>اتجاه الفيديو<select className="field" style={{marginTop:5}} value={format} onChange={e=>setFormat(e.target.value as "landscape"|"portrait")}><option value="landscape">أفقي 16:9 – YouTube</option><option value="portrait">عمودي 9:16 – Shorts</option></select></label>
          <label className="muted" style={{fontSize:12}}>الجودة<select className="field" style={{marginTop:5}} value={quality} onChange={e=>setQuality(e.target.value as "720"|"1080")}><option value="720">720p – أسرع</option><option value="1080">1080p – جودة عالية</option></select></label>
          <label className="muted" style={{fontSize:12}}>معدل الإطارات<select className="field" style={{marginTop:5}} value={fps} onChange={e=>setFps(Number(e.target.value) as 24|30)}><option value={24}>24 FPS – سينمائي</option><option value={30}>30 FPS – قياسي</option></select></label>
        </div>
      </section>
      <section className="card" style={{marginBottom:16}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
          <h2 className="section-title" style={{margin:0}}>معاينة المشاهد بالتتابع</h2>
          <button className="btn" disabled={!clips.length || rendering || autoBuilding} onClick={()=>void playFullPreview()}>{previewPlaying?"إيقاف المعاينة":"▶ تشغيل القصة مشهداً بمشهد"}</button>
        </div>
        <p className="muted" style={{fontSize:12,marginTop:8}}>كتعرض كل مشهد وكتشغّل التسجيلات المرتبطة به بالتتابع. هادي معاينة خفيفة قبل أو بجانب تركيب فيديو القصة الكامل.</p>
        <div style={{background:"#05070c",border:"1px solid #29364b",borderRadius:16,overflow:"hidden",aspectRatio:format==="landscape"?"16/9":"9/16",maxHeight:520,display:"grid",placeItems:"center"}}>
          {currentImage?<img src={currentImage.dataUrl} alt={currentScene?.title||"مشهد"} style={{width:"100%",height:"100%",objectFit:"contain"}}/>:<div className="muted">دير التركيب التلقائي باش تربط الصور.</div>}
        </div>
        {currentScene&&<div style={{marginTop:12}}><b>{currentScene.title}</b><p className="muted" style={{fontSize:13,lineHeight:1.7}}>{currentParagraphs.map(p=>p.text).join(" ")||currentScene.narration}</p></div>}
      </section>
      <section className="card" style={{marginBottom:16}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><h2 className="section-title" style={{margin:0}}>مشاهدة القصة كاملة</h2><button className="btn secondary" disabled={!clips.length || rendering || autoBuilding} onClick={()=>void renderFullPreview()}>{rendering?"كنركبو الفيديو…":"إعادة تركيب المعاينة"}</button></div>
        <p className="muted" style={{fontSize:12,marginTop:8}}>المعاينة كتتحفظ محلياً فهاد الجهاز باش ما تضيعش مع Actualiser؛ ما كتستهلكش رصيد AI. التخزين محلي وما كيتزامنش بين الأجهزة.</p>
        {previewVideoUrl ? <video key={previewVideoUrl} controls playsInline preload="metadata" src={previewVideoUrl} style={{display:"block",width:"100%",maxHeight:650,aspectRatio:format==="landscape"?"16/9":"9/16",background:"#05070c",border:"1px solid #29364b",borderRadius:16}} /> : <div style={{background:"#05070c",border:"1px solid #29364b",borderRadius:16,aspectRatio:format==="landscape"?"16/9":"9/16",maxHeight:520,display:"grid",placeItems:"center",padding:20,textAlign:"center"}}><div className="muted">ضغط على «تركيب القصة كاملة للمعاينة» باش يتوجد الفيديو الكامل هنا.</div></div>}
        {currentScene&&<p className="muted" style={{fontSize:12,marginTop:10}}>المشهد المحدد فـ Timeline: {currentScene.title}</p>}
      </section>
      <section className="card">
        <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap",alignItems:"center"}}><h2 className="section-title" style={{margin:0}}>Timeline – المشاهد</h2><span className="pill">{clips.length} مشهد</span></div>
        {!clips.length?<p className="muted" style={{marginTop:18}}>اضغط على «تركيب تلقائي للمشاهد» للبدء.</p>:<div style={{display:"grid",gap:12,marginTop:16}}>
          {clips.map((clip,index)=>{
            const scene=project?.scenes.find(item=>item.id===clip.sceneId);
            const image=images.find(item=>item.id===clip.imageId);
            const selected=paragraphs.filter(p=>clip.paragraphIds.includes(p.id));
            return <article key={clip.sceneId} className="card" style={{padding:14,borderColor:previewClip===index?"#8274ed":"#253248"}}>
              <div style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap"}}>
                <button className="btn secondary" onClick={()=>setPreviewClip(index)}>معاينة</button><b style={{flex:1,minWidth:130}}>{String(index+1).padStart(2,"0")} · {scene?.title||"مشهد"}</b>
                <button className="btn secondary" disabled={index===0} onClick={()=>moveClip(index,-1)}>↑</button><button className="btn secondary" disabled={index===clips.length-1} onClick={()=>moveClip(index,1)}>↓</button>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12,marginTop:12}}>
                <label className="muted" style={{fontSize:12}}>صورة المشهد<select className="field" value={clip.imageId} onChange={e=>updateClip(index,{imageId:e.target.value})}><option value="">اختار صورة…</option>{images.map(asset=><option key={asset.id} value={asset.id}>{asset.scene?.title||asset.character?.name||"صورة محفوظة"} · {asset.model}</option>)}</select></label>
                <label className="muted" style={{fontSize:12}}>مدة إضافية / دنيا (ثانية)<input className="field" type="number" min="2" max="180" value={clip.duration} onChange={e=>updateClip(index,{duration:Math.min(180,Math.max(2,Number(e.target.value)||2))})}/></label>
              </div>
              <details style={{marginTop:10}}><summary style={{cursor:"pointer",fontSize:13}}>الفقرات الصوتية المرتبطة ({selected.length})</summary><div style={{display:"grid",gap:6,marginTop:8}}>
                {paragraphs.map(p=><label key={p.id} style={{display:"flex",gap:8,alignItems:"flex-start",fontSize:12}}><input type="checkbox" checked={clip.paragraphIds.includes(p.id)} onChange={e=>updateClip(index,{paragraphIds:e.target.checked?[...clip.paragraphIds,p.id]:clip.paragraphIds.filter(id=>id!==p.id)})}/><span>{p.text.slice(0,130)} {p.audioUrl?"🔊":"(بلا صوت)"}</span></label>)}
              </div></details>
              <label style={{display:"flex",alignItems:"center",gap:8,fontSize:13,marginTop:10}}><input type="checkbox" checked={clip.showCaption} onChange={e=>updateClip(index,{showCaption:e.target.checked})}/> عرض النص فوق الفيديو</label>
              <div className="muted" style={{fontSize:11,marginTop:8}}>{image?"الصورة مربوطة":"خاصك تختار صورة"} · {selected.filter(p=>p.audioUrl).length} تسجيلات صوتية محفوظة</div>
            </article>;
          })}
        </div>}
      </section>
      <section className="card" style={{marginTop:16}}>
        <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center",justifyContent:"space-between"}}><div><b>تحويل الفيديو إلى MP4</b><p className="muted" style={{fontSize:13,margin:"5px 0"}}>هاد المرحلة كتجي من بعد ما تتفرج فالفيديو الكامل وتأكد أن الصورة والصوت والترتيب مزيانين.</p></div><div style={{display:"flex",gap:8}}><button className="btn secondary" disabled={!rendering} onClick={()=>{cancelRef.current=true;setStatus("كنوقفو التركيب…");}}>إيقاف التركيب</button><button className="btn" disabled={!previewVideoReady||rendering||converting} onClick={()=>void convertPreviewToMp4()}>{converting?"كنحوّلو MP4…":"تحويل المعاينة إلى MP4"}</button>{previewDownloadPending&&<button className="btn secondary" onClick={()=>void confirmMp4DownloadedAndClearPreview()}>تأكدت من التحميل · حذف المعاينة</button>}</div></div>
        {rendering && !converting && <div role="status" aria-live="polite" style={{marginTop:16,padding:14,borderRadius:14,background:"#0d121a",border:"1px solid #343d4c"}}><div style={{display:"flex",justifyContent:"space-between",gap:10,marginBottom:8}}><b>تركيب المشاهد والصوت</b><b>{renderProgress}%</b></div><div style={{height:9,borderRadius:99,background:"#303948",overflow:"hidden"}}><div style={{height:"100%",width:renderProgress+"%",background:"#b65a75",transition:"width .2s ease"}}/></div><p className="muted" style={{margin:"8px 0 0",fontSize:12}}>{status} · المتبقي: {100-renderProgress}%</p></div>}
        {converting && <div role="status" aria-live="polite" style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 16, padding: 14, borderRadius: 14, background: "#0d121a", border: "1px solid #343d4c" }}>
          <div style={{ width: 92, height: 92, flex: "0 0 92px", position: "relative" }}>
            <svg viewBox="0 0 100 100" width="92" height="92" style={{ transform: "rotate(-90deg)" }} aria-hidden="true">
              <circle cx="50" cy="50" r="42" fill="none" stroke="#303948" strokeWidth="9" />
              <circle cx="50" cy="50" r="42" fill="none" stroke="#b65a75" strokeWidth="9" strokeLinecap="round" strokeDasharray={String(2 * Math.PI * 42)} strokeDashoffset={String(2 * Math.PI * 42 * (1 - conversionProgress / 100))} style={{ transition: "stroke-dashoffset .25s ease" }} />
            </svg>
            <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 20 }}>{conversionProgress}%</span>
          </div>
          <div><b>تحويل الفيديو إلى MP4</b><p className="muted" style={{ margin: "5px 0" }}>تقدّم التحويل: {conversionProgress}%</p><p style={{ margin: 0, fontSize: 13, color: "#d6dbe4" }}>المتبقي: {100 - conversionProgress}%</p></div>
        </div>}
        {status&&!converting&&<p role="status" style={{color:"#b8f4df",lineHeight:1.7}}>{status}</p>}{error&&<p role="alert" style={{color:"#ffaaaa",lineHeight:1.7}}>{error}</p>}
        <p className="muted" style={{fontSize:11,lineHeight:1.7}}>ملاحظة: تركيب المشاهد والتحويل إلى MP4 كيدوزو داخل المتصفح وكيحتاجو ذاكرة الجهاز. محرك FFmpeg هنا محلي ومحدود بالمقاطع القصيرة؛ Queue دائمة ورندر السيرفر للفيديوهات الطويلة باقي مرحلة لاحقة.</p>
      </section>
    </>}
    <canvas ref={canvasRef} style={{display:"none"}}/>
  </main>;
}
