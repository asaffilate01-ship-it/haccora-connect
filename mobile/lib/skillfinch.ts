export function credentialCode(input: string) {
  const code = input.trim().toLowerCase();
  return /^[a-f0-9]{32}$/.test(code) ? code : null;
}
export function credentialLink(input: string) {
  const code = credentialCode(input);
  return code ? "https://skillfinch.co.uk/verify/" + code : null;
}
export function decodeCredential(data: unknown, now = Date.now()) {
  if (!Array.isArray(data) || data.length !== 1) throw Error("Credential unavailable");
  const x = data[0];
  const date = (v: unknown) =>
    typeof v === "string" &&
    /^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v.slice(0, 10);
  if (
    !x ||
    !["active", "revoked", "expired", "superseded"].includes(x.status) ||
    !["training_completion", "cpd_record", "third_party_accredited"].includes(x.certificate_kind) ||
    typeof x.course_title !== "string" ||
    !x.course_title.trim() ||
    !date(x.issued_at) ||
    Date.parse(x.issued_at) > now ||
    (x.expires_at !== null &&
      (!date(x.expires_at) || Date.parse(x.expires_at) < Date.parse(x.issued_at)))
  )
    throw Error("Invalid issuer result");
  return {
    title: x.course_title.trim() as string,
    issued: x.issued_at.slice(0, 10) as string,
    expiry: (x.expires_at?.slice(0, 10) ?? "") as string,
    status: (x.status === "active" && x.expires_at && Date.parse(x.expires_at) <= now
      ? "expired"
      : x.status) as string,
    kind: x.certificate_kind as string,
  };
}
export async function checkCredential(
  input: string,
  key: string | undefined,
  send: typeof fetch = fetch,
) {
  const code = credentialCode(input);
  if (!code || !key || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key))
    throw Error("Issuer configuration unavailable");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const r = await send(
      "https://sgjlxpmrswsnciaikzyx.supabase.co/rest/v1/rpc/verify_governed_training_credential",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key },
        body: JSON.stringify({ _verification_code: code }),
        signal: controller.signal,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
      },
    );
    if (!r.ok || r.redirected) throw Error("Issuer unavailable");
    return decodeCredential(await r.json());
  } finally {
    clearTimeout(timer);
  }
}
