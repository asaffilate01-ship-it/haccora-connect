import { env, readLimitedText } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { command, twiml, verifiedForm } from "../_shared/wa-supplier.ts";
const fail = (status: number) => new Response(null, { status });
const reply = (body: string | null) =>
  new Response(twiml(body), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
Deno.serve(async (request) => {
  if (request.method !== "POST") return fail(405);
  if (Deno.env.get("HACCORA_WA_ENABLED") !== "true") return fail(503);
  if (
    request.headers.get("content-type")?.split(";")[0].trim() !==
      "application/x-www-form-urlencoded" || new URL(request.url).search
  ) return fail(400);
  try {
    const url = env("HACCORA_WA_WEBHOOK_URL");
    if (
      !url.endsWith("/functions/v1/whatsapp-supplier") || new URL(url).search
    ) return fail(503);
    const form = await verifiedForm(
      await readLimitedText(request, 32768),
      url,
      env("HACCORA_TWILIO_AUTH_TOKEN"),
      request.headers.get("x-twilio-signature") ?? "",
    );
    if (
      !form || form.get("AccountSid") !== env("HACCORA_TWILIO_ACCOUNT_SID") ||
      form.get("To") !== "whatsapp:" + env("HACCORA_WA_SENDER")
    ) return fail(403);
    const from = form.get("From") ?? "", sid = form.get("MessageSid") ?? "";
    if (
      !/^whatsapp:\+447[1-57-9]\d{8}$/.test(from) ||
      !/^SM[a-fA-F0-9]{32}$/.test(sid)
    ) return reply(null);
    const body = form.get("Body") ?? "";
    const parsed = command(form.get("OptOutType") === "STOP" ? "STOP" : body);
    if (!parsed) {
      return reply(
        /^trial$/i.test(body.trim())
          ? "Request a reviewed two-month trial at https://haccora.co.uk/contact?interest=trial"
          : "Haccora UK. Send ORDER and your private kitchen code. Reply STOP to cancel open links. For a trial send TRIAL. Support https://haccora.co.uk/contact",
      );
    }
    const { data, error } = await serviceClient().rpc("wa_receive", {
      p_org: env("HACCORA_WA_ORG"),
      p_phone: from.slice(9),
      p_sid: sid,
      p_action: parsed.action,
      p_code: parsed.code,
    });
    if (error) return fail(503);
    return reply(form.has("OptOutType") ? null : data);
  } catch {
    return fail(503);
  }
});
