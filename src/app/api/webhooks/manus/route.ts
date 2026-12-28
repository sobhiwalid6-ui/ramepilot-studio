import { NextResponse, after } from "next/server";
import { createHash, createVerify } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

type ManusWebhookPayload = {
  event_id?: string;
  event_type?: string;
  task_detail?: {
    task_id?: string;
    stop_reason?: string;
    attachments?: Array<{
      file_name?: string;
      url?: string;
      size_bytes?: number;
    }>;
  };
};

let publicKeyCache: { value: string; expiresAt: number } | null = null;

async function getManusWebhookPublicKey() {
  if (publicKeyCache && publicKeyCache.expiresAt > Date.now()) return publicKeyCache.value;
  const apiKey = process.env.MANUS_API_KEY;
  if (!apiKey) throw new Error("MANUS_API_KEY is not configured");
  const response = await fetch("https://api.manus.ai/v2/webhook.publicKey", {
    headers: { "x-manus-api-key": apiKey },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok || typeof data.public_key !== "string") {
    throw new Error("Unable to retrieve Manus webhook public key");
  }
  publicKeyCache = { value: data.public_key, expiresAt: Date.now() + 60 * 60 * 1000 };
  return data.public_key;
}

async function verifyManusWebhook(rawBody: Buffer, signature: string, timestamp: string, requestUrl: string) {
  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds) || Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > 300) return false;

  // Prefer the exact externally registered URL to avoid reverse-proxy URL differences.
  const signedUrl = process.env.MANUS_WEBHOOK_URL || requestUrl;
  const bodyHash = createHash("sha256").update(rawBody).digest("hex");
  const signedContent = `${timestamp}.${signedUrl}.${bodyHash}`;
  const publicKey = await getManusWebhookPublicKey();
  const verifier = createVerify("RSA-SHA256");
  verifier.update(signedContent);
  verifier.end();
  try {
    return verifier.verify(publicKey, signature, "base64");
  } catch {
    return false;
  }
}

async function processCompletedAudio(payload: ManusWebhookPayload) {
  const detail = payload.task_detail;
  const taskId = detail?.task_id;
  if (!taskId || detail?.stop_reason !== "finish") return;

  const attachment = (detail.attachments || []).find((file) => {
    const name = String(file.file_name || "").toLowerCase();
    return /^https:\/\//i.test(String(file.url || "")) && (name.endsWith(".mp3") || name.endsWith(".wav"));
  });
  if (!attachment?.url || !attachment.file_name) {
    console.warn("Manus task finished without an MP3/WAV attachment", taskId);
    return;
  }

  const paragraph = await prisma.scriptParagraph.findFirst({
    where: { status: "manus_pending:" + taskId },
    select: { id: true, script: { select: { projectId: true } } },
  });
  if (!paragraph) return;

  const download = await fetch(attachment.url, {
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  if (!download.ok) throw new Error("Manus audio attachment download failed: " + download.status);
  const bytes = Buffer.from(await download.arrayBuffer());
  if (!bytes.length || bytes.length > 12 * 1024 * 1024) throw new Error("Manus audio attachment is empty or exceeds 12MB");

  const isMp3 = attachment.file_name.toLowerCase().endsWith(".mp3");
  const mimeType = isMp3 ? "audio/mpeg" : "audio/wav";
  const audioUrl = "data:" + mimeType + ";base64," + bytes.toString("base64");
  const mediaName = "Manus · " + paragraph.id + " · " + taskId + (isMp3 ? ".mp3" : ".wav");

  const updated = await prisma.scriptParagraph.updateMany({
    where: { id: paragraph.id, status: "manus_pending:" + taskId },
    data: { audioUrl, status: "recorded" },
  });
  if (updated.count !== 1) return;

  // Persist the paragraph first. Media library indexing is secondary and must
  // not roll back a valid recording if its table is missing or unavailable.
  try {
    const existing = await prisma.mediaAsset.findFirst({
      where: { projectId: paragraph.script.projectId, name: mediaName },
      select: { id: true },
    });
    if (!existing) {
      await prisma.mediaAsset.create({
        data: {
          projectId: paragraph.script.projectId,
          kind: "audio",
          name: mediaName,
          mimeType,
          dataUrl: audioUrl,
          sizeBytes: bytes.length,
        },
      });
    }
  } catch (mediaError) {
    console.error("Manus audio saved on paragraph; media library sync failed", mediaError);
  }
}

export async function POST(request: Request) {
  const signature = request.headers.get("x-webhook-signature") || "";
  const timestamp = request.headers.get("x-webhook-timestamp") || "";
  if (!signature || !timestamp) {
    return NextResponse.json({ error: "Missing webhook signature" }, { status: 401 });
  }

  const rawBody = Buffer.from(await request.arrayBuffer());
  let valid = false;
  try {
    valid = await verifyManusWebhook(rawBody, signature, timestamp, request.url);
  } catch (error) {
    console.error("Manus webhook verification setup failed", error);
    return NextResponse.json({ error: "Webhook verification unavailable" }, { status: 503 });
  }
  if (!valid) return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });

  let payload: ManusWebhookPayload;
  try {
    payload = JSON.parse(rawBody.toString("utf8")) as ManusWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  // Acknowledge quickly; audio download and database persistence run after the response.
  after(async () => {
    try {
      if (payload.event_type === "task_stopped") await processCompletedAudio(payload);
    } catch (error) {
      console.error("Manus webhook audio processing failed", error);
    }
  });

  return NextResponse.json({ ok: true });
}
