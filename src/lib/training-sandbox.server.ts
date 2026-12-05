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

async function body(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let content = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > MAX_BODY) {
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
  const input = await body(request);
  if (!input) return json({ error: "Invalid request" }, 400);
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
      "asset-register",
      "asset-scan",
      "asset-event",
      "asset-label",
    ].some((action) => action === input.action)
  )
    return json({ error: "Invalid practice action" }, 400);
  const cookie = request.headers.get("Cookie") ?? "";
  const token = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE + "="))
    ?.slice(COOKIE.length + 1);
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
  const next = applySandboxAction(state, input);
  if (!next) return json({ error: "Action unavailable for this role or invalid details" }, 400);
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
  if (saved.error) return json({ error: "Training record could not be saved" }, 503);
  if (!saved.data) return json({ error: "Workspace changed. Refresh and try again." }, 409);
  return json({ snapshot: { ...sandboxSnapshot(next), revision: saved.data.revision } });
}
