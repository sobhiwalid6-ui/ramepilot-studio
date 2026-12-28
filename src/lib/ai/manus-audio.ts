const MANUS_API = "https://api.manus.ai/v2";
type ManusAttachment = { filename?: string; content_type?: string; url?: string };
type ManusMessage = {
  type?: string;
  assistant_message?: { attachments?: ManusAttachment[]; delivery_kind?: string; content?: string };
  status_update?: { agent_status?: string };
  error_message?: { content?: string };
};
type ManusApiError = { message?: string };
type ManusTask = { status?: string; has_running_background_jobs?: boolean };
type ManusMessagesResponse = { ok?: boolean; error?: ManusApiError; messages?: ManusMessage[] };
type ManusTaskDetailResponse = { ok?: boolean; error?: ManusApiError; task?: ManusTask };
export const SHARED_NARRATOR_PROMPT = "Adult male narrator voice, low and deep, warm and smooth. Language: Modern Standard Arabic (ar-001). Style: warm, cinematic, restrained, moderately brisk. Medium pace leaning slightly brisk. Clear pronunciation and precise Arabic articulation, calm and dignified tone, natural pauses after punctuation. No exaggeration, no sound effects. Maintain one consistent narrator identity, pitch, and timbre across every paragraph; vary only subtle expression to fit the story.";
export const MANUS_NARRATOR_PROMPT = SHARED_NARRATOR_PROMPT;

function apiKey() {
  const key = process.env.MANUS_API_KEY;
  if (!key) throw new Error("خاصك تضيف MANUS_API_KEY فـ Vercel Environment Variables.");
  return key;
}

export async function createManusAudioTask(text: string, voiceProfile?: string) {
  const prompt = [
    "You are an audio-production agent. Complete the audio generation autonomously in this task. Do not ask the user questions, do not request confirmation or approval, and do not pause for interactive input. If a detail is unspecified, use the voice and production settings below.",
    "Generate audio only. Do not create videos, images, slides, documents, or research reports.",
    "Use the preset voice Algieba and Modern Standard Arabic language/locale ar-001 if the voice controls are available. If that exact preset is unavailable, use the closest adult male Arabic narrator voice matching the description and continue without asking.",
    "أخرج ملفاً صوتياً قابلاً للتنزيل بصيغة MP3 مفضلة (أو WAV عند تعذر MP3)، واحتفظ بالنص كما هو دون تلخيص أو إعادة صياغة أو إضافة كلمات.",
    "VOICE DIRECTION — follow exactly:",
    SHARED_NARRATOR_PROMPT,
    voiceProfile?.trim() ? "تعليمات أداء إضافية للمشروع: " + voiceProfile.trim() : "",
    "النص المراد نطقه حرفياً:",
    text,
    "Return the actual generated audio file as an MP3 attachment (WAV only if MP3 is unavailable). Do not merely describe the audio or provide instructions. Do not purchase or subscribe to any service, and never ask for payment details or API keys. If audio generation is technically unavailable, finish the task with a clear explanation rather than asking the user for clarification."
  ].filter(Boolean).join("\n\n");

  const response = await fetch(MANUS_API + "/task.create", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-manus-api-key": apiKey() },
    body: JSON.stringify({
      message: { content: [{ type: "text", text: prompt, visibility: "visible" }] },
      agent_profile: "lite",
      locale: "ar",
      interactive_mode: false,
      share_visibility: "private",
      title: "FramePilot · Arabic narrator audio"
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20000)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok || !data?.task_id) {
    throw new Error(data?.error?.message || "Manus ما قدرش ينشئ مهمة الصوت.");
  }
  return { taskId: String(data.task_id), taskUrl: typeof data.task_url === "string" ? data.task_url : "" };
}

export async function getManusAudioTaskResult(taskId: string) {
  const key = apiKey();
  const [messagesResponse, detailResponse] = await Promise.all([
    fetch(MANUS_API + "/task.listMessages?task_id=" + encodeURIComponent(taskId) + "&order=desc&limit=50", {
      headers: { "x-manus-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(15000)
    }),
    fetch(MANUS_API + "/task.detail?task_id=" + encodeURIComponent(taskId), {
      headers: { "x-manus-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(15000)
    })
  ]);
  const [messagesData, detailData] = await Promise.all([
    messagesResponse.json().catch(() => null) as Promise<ManusMessagesResponse | null>,
    detailResponse.json().catch(() => null) as Promise<ManusTaskDetailResponse | null>
  ]);
  if (!messagesResponse.ok || !messagesData?.ok) throw new Error(messagesData?.error?.message || "تعذر قراءة نتيجة مهمة Manus.");
  if (!detailResponse.ok || !detailData?.ok) throw new Error(detailData?.error?.message || "تعذر قراءة حالة مهمة Manus.");

  const messages = Array.isArray(messagesData.messages) ? messagesData.messages : [];
  const attachments = messages.flatMap((message: ManusMessage) =>
    message?.type === "assistant_message" && Array.isArray(message?.assistant_message?.attachments)
      ? message.assistant_message.attachments : []
  );
  const audio = attachments.find((item: ManusAttachment) => {
    const filename = String(item?.filename || "").toLowerCase();
    const mime = String(item?.content_type || "").toLowerCase();
    return typeof item?.url === "string" && (mime.startsWith("audio/") || /\.(wav|mp3|m4a|aac|ogg|webm)$/.test(filename));
  });

  if (audio?.url) {
    const download = await fetch(audio.url, { cache: "no-store", signal: AbortSignal.timeout(30000) });
    if (!download.ok) throw new Error("Manus أنهى المهمة ولكن تعذر تنزيل الملف الصوتي.");
    const mimeRaw = (audio.content_type || download.headers.get("content-type") || "").split(";")[0].toLowerCase();
    const mimeType = mimeRaw.startsWith("audio/") ? mimeRaw : String(audio.filename || "").toLowerCase().endsWith(".mp3") ? "audio/mpeg" : "audio/wav";
    const bytes = Buffer.from(await download.arrayBuffer());
    if (!bytes.length || bytes.length > 4 * 1024 * 1024) throw new Error("حجم ملف Manus الصوتي فارغ أو تجاوز 4MB؛ أعد التوليد بجودة MP3 مضغوطة أو قسّم الفقرة.");
    return { status: "completed" as const, audioUrl: "data:" + mimeType + ";base64," + bytes.toString("base64"), bytes: bytes.length, mimeType, filename: String(audio.filename || (mimeType === "audio/mpeg" ? "manus-narration.mp3" : "manus-narration.wav")) };
  }

  const task = detailData.task || {};
  const status = String(task.status || "running");
  const latestStatus = messages.find((message: ManusMessage) => message?.type === "status_update")?.status_update?.agent_status;
  if (status === "error" || latestStatus === "error") {
    const errorEvent = messages.find((message: ManusMessage) => message?.type === "error_message");
    throw new Error(errorEvent?.error_message?.content || "مهمة Manus فشلات.");
  }
  if (status === "waiting" || latestStatus === "waiting") {
    return { status: "waiting" as const, message: "Manus محتاج توضيح أو تأكيد داخل المهمة قبل ما يكمل." };
  }
  if (status === "stopped" && !task.has_running_background_jobs) {
    const lastText = messages.find((message: ManusMessage) => message?.type === "assistant_message" && message?.assistant_message?.delivery_kind === "result")?.assistant_message?.content;
    throw new Error(lastText ? "Manus سالى بلا ملف صوتي قابل للاسترجاع: " + String(lastText).slice(0, 300) : "Manus سالى المهمة ولكن ما رجّع حتى ملف WAV أو MP3.");
  }
  return { status: "running" as const, message: "Manus كينتج التسجيل الصوتي…" };
}
