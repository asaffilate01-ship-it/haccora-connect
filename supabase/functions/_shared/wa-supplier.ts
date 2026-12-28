export async function verifiedForm(
  raw: string,
  url: string,
  token: string,
  signature: string,
) {
  if (
    !url.startsWith("https://") || !token ||
    !/^[A-Za-z0-9+/]{27}=$/.test(signature)
  ) return null;
  const form = new URLSearchParams(raw);
  const keys = Array.from(form.keys()).sort();
  if (!keys.length || keys.length !== new Set(keys).size) return null;
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(token),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["verify"],
  );
  const content = url + keys.map((k) => k + form.get(k)).join("");
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    Uint8Array.from(atob(signature), (s) => s.charCodeAt(0)),
    bytes.encode(content),
  );
  return valid ? form : null;
}
export function command(body: string) {
  const text = body.trim().toUpperCase();
  if (
    ["STOP", "UNSUBSCRIBE", "CANCEL", "END", "QUIT", "STOPALL"].includes(text)
  ) return { action: "STOP", code: null };
  const parts =
    /^(ORDER|ACK|DECLINE|SUBSCRIBE) +([0-9A-F]{8}-(?:[0-9A-F]{4}-){3}[0-9A-F]{12})$/
      .exec(
        text,
      );
  return parts ? { action: parts[1], code: parts[2].toLowerCase() } : null;
}
export function twiml(message: string | null) {
  const escaped = message?.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return "<Response>" + (escaped ? "<Message>" + escaped + "</Message>" : "") +
    "</Response>";
}
export async function sendNotice(
  to: string,
  code: string,
  account: string,
  secret: string,
  sender: string,
  template: string,
  send: typeof fetch = fetch,
) {
  if (
    !/^AC[a-fA-F0-9]{32}$/.test(account) || !secret ||
    !/^HX[a-fA-F0-9]{32}$/.test(template) || !/^\+447[1-57-9]\d{8}$/.test(to) ||
    !/^\+447[1-57-9]\d{8}$/.test(sender) || to === sender ||
    command("ORDER " + code)?.code !== code
  ) throw Error("Invalid alert settings");
  const response = await send(
    "https://api.twilio.com/2010-04-01/Accounts/" + account + "/Messages.json",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Basic " + btoa(account + ":" + secret) },
      body: new URLSearchParams({
        From: "whatsapp:" + sender,
        To: "whatsapp:" + to,
        ContentSid: template,
        ContentVariables: JSON.stringify({ "1": code }),
      }),
    },
  );
  if (!response.ok) throw Error("Alert not accepted");
  const receipt = await response.json();
  if (
    !/^(SM|MM)[a-fA-F0-9]{32}$/.test(receipt?.sid) ||
    receipt.account_sid !== account || receipt.to !== "whatsapp:" + to ||
    !["accepted", "queued", "sending", "sent", "delivered", "read"].includes(
      receipt.status,
    )
  ) throw Error("Alert unconfirmed");
  return receipt.sid as string;
}
