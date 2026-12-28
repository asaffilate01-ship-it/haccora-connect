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
    /^(ORDER|ACK|DECLINE) +([0-9A-F]{8}-(?:[0-9A-F]{4}-){3}[0-9A-F]{12})$/.exec(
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
