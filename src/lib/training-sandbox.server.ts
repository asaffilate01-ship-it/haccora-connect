import {
  applySandboxAction,
  initialSandboxState,
  sandboxSnapshot,
  trainingAssetLabel,
} from "./training-sandbox-model";
import { renderQrDataUrl } from "./qr";
import type { SandboxState } from "./training-sandbox-model";
import { isTrainingSandboxOrigin } from "./training-host";

const COOKIE = "__Host-haccora-training";
const HOUR = 60 * 60;
const MAX_BODY = 4096;
const MAX_MEDIA_BODY = 4 * 1024 * 1024 + MAX_BODY;
const MAX_PHOTO = 1024 * 1024;
const MAX_VIDEO = 3 * 1024 * 1024;
const MAX_ATTACHMENTS = 4;
const digestPattern = /^[a-f0-9]{64}$/;

function json(body: unknown, status = 200, cookie?: string) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (cookie) headers.set("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
}

function sessionCookie(token: string, maxAge = HOUR) {
  return COOKIE + "=" + token + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" + maxAge;
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function equalDigest(left: string, right: string) {
  if (!digestPattern.test(left) || !digestPattern.test(right)) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function body(request: Request, limit = MAX_BODY): Promise<Record<string, unknown> | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let content = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    content += decoder.decode(chunk.value, { stream: true });
  }
  try {
    const parsed = JSON.parse(content + decoder.decode());
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function validateAttachment(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { mime, base64 } = value as Record<string, unknown>;
  if (
    typeof mime !== "string" ||
    !["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"].includes(mime) ||
    typeof base64 !== "string" ||
    !base64.length ||
    base64.length > 4 * 1024 * 1024 ||
    base64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
  )
    return null;
  let decoded: string;
  try {
    decoded = atob(base64);
  } catch {
    return null;
  }
  const limit = mime.startsWith("image/") ? MAX_PHOTO : MAX_VIDEO;
  if (decoded.length < 12 || decoded.length > limit) return null;
  const bytes = Uint8Array.from(decoded, (char) => char.charCodeAt(0));
  const starts = (signature: number[]) => signature.every((value, i) => bytes[i] === value);
  const matches =
    (mime === "image/jpeg" && starts([255, 216, 255])) ||
    (mime === "image/png" && starts([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (mime === "image/webp" && decoded.startsWith("RIFF") && decoded.slice(8, 12) === "WEBP") ||
    (mime === "video/mp4" && decoded.slice(4, 8) === "ftyp") ||
    (mime === "video/webm" && starts([26, 69, 223, 163]));
  if (!matches) return null;
  const checksum = await crypto.subtle.digest("SHA-256", bytes);
  return {
    mime,
    base64,
    bytes: bytes.length,
    sha256: Array.from(new Uint8Array(checksum), (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    ),
  };
}

export async function handleTrainingSandbox(request: Request) {
  const url = new URL(request.url);
  if (!isTrainingSandboxOrigin(url.origin) || url.pathname !== "/api/training-sandbox")
    return json({ error: "Not found" }, 404);
  if (
    request.method !== "POST" ||
    request.headers.get("Origin") !== url.origin ||
    !request.headers.get("Content-Type")?.startsWith("application/json")
  ) {
    return json({ error: "Request rejected" }, 403);
  }
  const cookie = request.headers.get("Cookie") ?? "";
  const token = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE + "="))
    ?.slice(COOKIE.length + 1);
  const mediaRequest = request.headers.get("X-Haccora-Training-Media") === "1";
  if (mediaRequest && (!token || !digestPattern.test(token))) {
    return json({ error: "Enter the demo access code" }, 401);
  }
  const input = await body(request, mediaRequest ? MAX_MEDIA_BODY : MAX_BODY);
  if (!input) return json({ error: "Invalid request or attachment too large" }, 400);
  if (mediaRequest && input.action !== "asset-event") {
    return json({ error: "Invalid media action" }, 400);
  }
  if (input.attachment !== undefined && !mediaRequest) {
    return json({ error: "Invalid attachment request" }, 400);
  }
  if (
    ![
      "login",
      "load",
      "logout",
      "switch",
      "reset",
      "add-business",
      "record",
      "resolve",
      "review-evidence",
      "assess-practice",
      "asset-register",
      "asset-scan",
      "asset-event",
      "asset-label",
      "media-get",
    ].some((action) => action === input.action)
  )
    return json({ error: "Invalid practice action" }, 400);

  if (input.action !== "login" && (!token || !digestPattern.test(token))) {
    return json({ error: "Enter the demo access code" }, 401);
  }
  if (
    input.action === "login" &&
    (typeof input.code !== "string" || input.code.length < 16 || input.code.length > 128)
  ) {
    return json({ error: "Access code not accepted" }, 401);
  }
  // Never expose this server client, or use it for any production record here.
  const { supabaseAdmin } = await import("../integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const settings = await db
    .from("training_sandbox_settings")
    .select("enabled,code_digest,generation")
    .eq("singleton", true)
    .maybeSingle();
  if (settings.error || !settings.data?.enabled) {
    return json({ error: "Training setup is not activated. Contact Haccora support." }, 503);
  }
  const generation = settings.data.generation;
  if (input.action === "login") {
    if (typeof input.code !== "string" || input.code.length < 16 || input.code.length > 128) {
      return json({ error: "Access code not accepted" }, 401);
    }
    if (!equalDigest(await digest(input.code), settings.data.code_digest)) {
      return json({ error: "Access code not accepted" }, 401);
    }
    const now = new Date();
    const deleted = await db
      .from("training_sandbox_sessions")
      .delete()
      .lte("expires_at", now.toISOString());
    if (deleted.error) return json({ error: "Training service unavailable" }, 503);
    const capacity = await db
      .from("training_sandbox_sessions")
      .select("token_digest", { count: "exact", head: true });
    if (capacity.error || capacity.count === null || capacity.count >= 100) {
      return json({ error: "Training capacity reached. Retry later." }, 503);
    }
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    const state = initialSandboxState();
    const result = await db.from("training_sandbox_sessions").insert({
      token_digest: await digest(token),
      generation,
      expires_at: new Date(now.getTime() + HOUR * 1000).toISOString(),
      state,
    });
    if (result.error) return json({ error: "Training service unavailable" }, 503);
    return json(
      { snapshot: { ...sandboxSnapshot(state), revision: 0 } },
      200,
      sessionCookie(token),
    );
  }
  if (!token) return json({ error: "Enter the demo access code" }, 401);
  const hash = await digest(token);
  const sessions = db.from("training_sandbox_sessions");
  if (input.action === "logout") {
    const result = await sessions.delete().eq("token_digest", hash).eq("generation", generation);
    if (result.error) return json({ error: "Sign-out could not be confirmed" }, 503);
    return json({ signedOut: true }, 200, sessionCookie("", 0));
  }
  const result = await sessions
    .select("state,revision")
    .eq("token_digest", hash)
    .eq("generation", generation)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (result.error) return json({ error: "Training service unavailable" }, 503);
  if (!result.data) return json({ error: "Training session expired" }, 401, sessionCookie("", 0));
  const state = result.data.state as SandboxState;
  if (input.action === "load") {
    return json({ snapshot: { ...sandboxSnapshot(state), revision: result.data.revision } });
  }
  if (input.revision !== result.data.revision) {
    return json({ error: "Workspace changed. Refresh and try again." }, 409);
  }
  if (input.action === "asset-label") {
    const value = trainingAssetLabel(state, input.assetId);
    if (!value) return json({ error: "Asset is not available at this premises" }, 404);
    return json({ label: { value, qr: renderQrDataUrl(value, 4) } });
  }
  if (input.action === "media-get") {
    const record = sandboxSnapshot(state).records.find(
      (item) => item.attachment?.id === input.mediaId,
    );
    if (!record?.attachment)
      return json({ error: "Attachment not available at this premises" }, 404);
    const media = await db
      .from("training_sandbox_media")
      .select("mime,payload")
      .eq("session_digest", hash)
      .eq("id", record.attachment.id)
      .maybeSingle();
    if (media.error || !media.data || media.data.mime !== record.attachment.mime) {
      return json({ error: "Attachment unavailable" }, 404);
    }
    return json({
      media: { ...record.attachment, base64: media.data.payload, recordId: record.id },
    });
  }
  const next = applySandboxAction(state, input);
  if (!next) return json({ error: "Action unavailable for this role or invalid details" }, 400);
  let uploadedMediaId: string | null = null;
  if (mediaRequest) {
    const upload = await validateAttachment(input.attachment);
    const record = next.records.at(-1);
    if (
      !upload ||
      !record?.assetId ||
      input.action !== "asset-event" ||
      record.eventKind === "retired"
    ) {
      return json(
        { error: "Choose a supported photo (up to 1 MB) or short video (up to 3 MB)" },
        400,
      );
    }
    const existing = await db
      .from("training_sandbox_media")
      .select("slot")
      .eq("session_digest", hash);
    if (existing.error || !Array.isArray(existing.data)) {
      return json({ error: "Attachment store is not ready" }, 503);
    }
    const slot = Array.from({ length: MAX_ATTACHMENTS }, (_, i) => i + 1).find(
      (value) => !existing.data.some((row: { slot: number }) => row.slot === value),
    );
    if (!slot)
      return json(
        { error: "Four practice attachments per session. Reset or end your session." },
        400,
      );
    uploadedMediaId = crypto.randomUUID();
    record.attachment = {
      id: uploadedMediaId,
      mime: upload.mime,
      bytes: upload.bytes,
      sha256: upload.sha256,
    };
    // Quota slots are unique in the database; concurrent uploads cannot bypass the cap.
    if (new TextEncoder().encode(JSON.stringify(next)).byteLength > 60000) {
      return json({ error: "Practice session is full. Export or reset it." }, 400);
    }
    const stored = await db.from("training_sandbox_media").insert({
      session_digest: hash,
      id: uploadedMediaId,
      slot,
      mime: upload.mime,
      payload: upload.base64,
      byte_count: upload.bytes,
      sha256: upload.sha256,
    });
    if (stored.error) return json({ error: "Attachment could not be saved. Try again." }, 503);
  }
  if (new TextEncoder().encode(JSON.stringify(next)).byteLength > 60000) {
    return json({ error: "Practice session is full. Export or reset it." }, 400);
  }
  const saved = await db
    .from("training_sandbox_sessions")
    .update({ state: next, revision: result.data.revision + 1 })
    .eq("token_digest", hash)
    .eq("generation", generation)
    .eq("revision", result.data.revision)
    .gt("expires_at", new Date().toISOString())
    .select("revision")
    .maybeSingle();
  if (saved.error || !saved.data) {
    if (uploadedMediaId) {
      await db
        .from("training_sandbox_media")
        .delete()
        .eq("session_digest", hash)
        .eq("id", uploadedMediaId);
    }
    if (saved.error) return json({ error: "Training record could not be saved" }, 503);
    return json({ error: "Workspace changed. Refresh and try again." }, 409);
  }
  if (input.action === "reset") {
    // Delete only attachments from the exact previous revision, never a new concurrent upload.
    for (const record of state.records) {
      if (record.attachment)
        await db
          .from("training_sandbox_media")
          .delete()
          .eq("session_digest", hash)
          .eq("id", record.attachment.id);
    }
  }
  return json({ snapshot: { ...sandboxSnapshot(next), revision: saved.data.revision } });
}
