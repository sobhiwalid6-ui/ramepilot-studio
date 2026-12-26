"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";

type FFmpegInstance = import("@ffmpeg/ffmpeg").FFmpeg;

function safeFileName(index: number, file: File) {
  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
  return `part-${String(index + 1).padStart(3, "0")}.${ext}`;
}

export default function VideoMergePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const ffmpegRef = useRef<FFmpegInstance | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [loadingEngine, setLoadingEngine] = useState(false);
  const [merging, setMerging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("زيد المقاطع اللي بغيتي تجمع.");
  const [error, setError] = useState("");
  const [outputUrl, setOutputUrl] = useState("");
  const [outputName, setOutputName] = useState("framepilot-merged-video.mp4");

  useEffect(() => () => {
    if (outputUrl) URL.revokeObjectURL(outputUrl);
  }, [outputUrl]);

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const formatSize = (bytes: number) => bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + " MB" : (bytes / 1024).toFixed(0) + " KB";

  async function loadEngine() {
    if (ffmpegRef.current?.loaded) return ffmpegRef.current;
    setLoadingEngine(true);
    setError("");
    try {
      const { FFmpeg } = await import("@ffmpeg/ffmpeg");
      const { toBlobURL } = await import("@ffmpeg/util");
      const ffmpeg = new FFmpeg();
      ffmpeg.on("log", ({ message }) => {
        if (message) setStatus(message.slice(-140));
      });
      ffmpeg.on("progress", ({ progress: value }) => setProgress(Math.max(0, Math.min(99, Math.round(value * 100)))));
      const base = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd";
      const coreURL = await toBlobURL(base + "/ffmpeg-core.js", "text/javascript");
      const wasmURL = await toBlobURL(base + "/ffmpeg-core.wasm", "application/wasm");
      await ffmpeg.load({ coreURL, wasmURL });
      ffmpegRef.current = ffmpeg;
      setStatus("محرك FFmpeg واجد.");
      return ffmpeg;
    } catch (e) {
      const message = e instanceof Error ? e.message : "تعذر تشغيل محرك FFmpeg.";
      setError(message + " تأكد من اتصال الإنترنت وجرّب متصفح Chrome على الحاسوب.");
      throw e;
    } finally {
      setLoadingEngine(false);
    }
  }

  function addFiles(selected: FileList | null) {
    if (!selected?.length) return;
    setError("");
    setOutputUrl(current => { if (current) URL.revokeObjectURL(current); return ""; });
    const incoming = Array.from(selected);
    const valid = incoming.filter(file => file.type.startsWith("video/"));
    if (valid.length !== incoming.length) setError("تجاهلنا الملفات اللي ماشي فيديو.");
    const combined = [...files, ...valid];
    if (combined.length > 15) {
      setError("الحد الأقصى هو 15 مقطع فعملية وحدة.");
      return;
    }
    if (combined.some(file => file.size > 150 * 1024 * 1024) || combined.reduce((sum, file) => sum + file.size, 0) > 350 * 1024 * 1024) {
      setError("حجم الملفات كبير على النسخة المصغرة. الحد هو 150MB للمقطع و350MB للمجموع.");
      return;
    }
    setFiles(combined);
  }

  function moveFile(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= files.length) return;
    setFiles(current => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function merge() {
    if (files.length < 2) {
      setError("خاصك تختار جوج مقاطع على الأقل.");
      return;
    }
    setMerging(true);
    setError("");
    setProgress(0);
    setOutputUrl(current => { if (current) URL.revokeObjectURL(current); return ""; });
    let ffmpeg: FFmpegInstance | null = null;
    const written: string[] = [];
    try {
      ffmpeg = await loadEngine();
      setStatus("كنوجد ملفات الفيديو...");
      const { fetchFile } = await import("@ffmpeg/util");
      const list: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const name = safeFileName(i, files[i]);
        await ffmpeg.writeFile(name, await fetchFile(files[i]));
        written.push(name);
        list.push("file '" + name + "'");
        setProgress(Math.round(((i + 1) / files.length) * 10));
      }
      const manifest = "parts.txt";
      await ffmpeg.writeFile(manifest, new TextEncoder().encode(list.join("\n")));
      written.push(manifest);
      setStatus("FFmpeg كيدمج المقاطع وكيحوّل النتيجة إلى MP4...");
      await ffmpeg.exec([
        "-f", "concat", "-safe", "0", "-i", manifest,
        "-map", "0:v:0", "-map", "0:a?",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "23",
        "-c:a", "aac", "-b:a", "160k", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", "merged-output.mp4"
      ]);
      const data = await ffmpeg.readFile("merged-output.mp4");
      const blob = new Blob([data as Uint8Array<ArrayBuffer>], { type: "video/mp4" });
      const url = URL.createObjectURL(blob);
      setOutputUrl(url);
      setProgress(100);
      setStatus("سالا الدمج! الفيديو MP4 واجد للتحميل.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "وقع خطأ أثناء دمج الفيديوهات.");
      setStatus("ما كملاتش عملية الدمج.");
    } finally {
      if (ffmpeg) {
        for (const name of [...written, "merged-output.mp4"]) {
          try { await ffmpeg.deleteFile(name); } catch { /* temporary file may not exist */ }
        }
      }
      setMerging(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#080b14] px-4 py-6 text-white sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href={`/projects/${projectId}/editor`} className="text-sm text-violet-300 hover:text-violet-200">← الرجوع لاستوديو الفيديو</Link>
            <h1 className="mt-3 text-2xl font-bold sm:text-3xl">FFmpeg Mini</h1>
            <p className="mt-1 text-sm text-slate-400">جمع عدة مقاطع فيديو في ملف MP4 واحد.</p>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">معالجة محلية · بلا AI Credits</span>
        </div>

        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">1. اختار المقاطع</h2>
              <p className="mt-1 text-xs text-slate-400">MP4 وMOV وWebM والصيغ اللي كيدعمها FFmpeg.</p>
            </div>
            <label className="cursor-pointer rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold hover:bg-violet-500">
              + إضافة فيديوهات
              <input className="hidden" type="file" accept="video/*" multiple disabled={merging} onChange={event => { addFiles(event.target.files); event.currentTarget.value = ""; }} />
            </label>
          </div>
          {files.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-white/20 p-8 text-center text-sm text-slate-400">مازال ما زدتي حتى مقطع فيديو.</div>
          ) : (
            <div className="mt-5 space-y-2">
              {files.map((file, index) => (
                <div key={index + "-" + file.name + "-" + file.size} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-sm font-bold text-violet-300">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <p className="text-xs text-slate-500">{formatSize(file.size)}</p>
                  </div>
                  <button onClick={() => moveFile(index, -1)} disabled={index === 0 || merging} className="rounded-lg border border-white/10 px-2 py-1 text-xs disabled:opacity-30" title="طلع">↑</button>
                  <button onClick={() => moveFile(index, 1)} disabled={index === files.length - 1 || merging} className="rounded-lg border border-white/10 px-2 py-1 text-xs disabled:opacity-30" title="هبط">↓</button>
                  <button onClick={() => setFiles(current => current.filter((_, i) => i !== index))} disabled={merging} className="rounded-lg border border-red-400/20 px-2 py-1 text-xs text-red-300 disabled:opacity-30">حذف</button>
                </div>
              ))}
              <div className="flex justify-between text-xs text-slate-400"><span>{files.length} مقاطع</span><span>{formatSize(totalBytes)} مجموع الحجم</span></div>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <h2 className="font-semibold">2. دمج وتصدير</h2>
          <p className="mt-1 text-xs leading-6 text-slate-400">الترتيب اللي باين فوق هو نفس الترتيب النهائي. غادي نخرجو MP4 بترميز H.264 وصوت AAC.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={merge} disabled={merging || loadingEngine || files.length < 2} className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40">{merging ? "جاري الدمج..." : "▶ دمج المقاطع وإخراج MP4"}</button>
            <button onClick={() => void loadEngine()} disabled={merging || loadingEngine} className="rounded-xl border border-white/15 px-4 py-3 text-sm disabled:opacity-40">{loadingEngine ? "تحميل المحرك..." : "تحميل محرك FFmpeg"}</button>
            <button onClick={() => { setFiles([]); setError(""); setOutputUrl(current => { if (current) URL.revokeObjectURL(current); return ""; }); setProgress(0); }} disabled={merging} className="rounded-xl border border-white/10 px-4 py-3 text-sm text-slate-300 disabled:opacity-40">مسح الكل</button>
          </div>
          {(merging || progress > 0) && <div className="mt-5"><div className="mb-2 flex justify-between text-xs text-slate-400"><span>{status}</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: progress + "%" }} /></div></div>}
          {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
          {outputUrl && <div className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4"><p className="font-semibold text-emerald-300">الفيديو النهائي واجد</p><video src={outputUrl} controls className="mt-3 max-h-80 w-full rounded-lg bg-black" /><a href={outputUrl} download={outputName} className="mt-3 inline-flex rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold hover:bg-emerald-500">تحميل الفيديو MP4</a><input value={outputName} onChange={event => setOutputName(event.target.value.endsWith(".mp4") ? event.target.value : event.target.value + ".mp4")} className="mr-3 mt-3 w-56 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs" aria-label="اسم ملف الفيديو" /></div>}
        </section>
        <p className="text-xs leading-6 text-slate-500">ملاحظة: المعالجة كتوقع داخل المتصفح وكتحتاج RAM وموارد الجهاز. هاد النسخة محدودة بـ15 مقطع و350MB للمجموع. المقاطع خاصها تكون متقاربة فخصائص الفيديو والصوت باش ينجح الدمج. إلا كان المتصفح كيتقل، نقص الحجم أو عدد المقاطع.</p>
      </div>
    </main>
  );
}
