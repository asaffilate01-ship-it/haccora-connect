export function publicContactUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !host.includes(".") ||
      /^\d+(\.\d+){3}$/.test(host) ||
      /(?:^|\.)(?:localhost|local|test|invalid|example|example\.(?:com|org|net))$/.test(host)
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

export function publicLegalValue(name: string, raw: string | null): string | null {
  const value = raw?.trim();
  if (!value || /^(?:tbd|tbc|pending|placeholder|replace(?:[ _-]?me)?|n\/a|todo)$/i.test(value))
    return null;
  if (name === "VITE_LEGAL_EMAIL") {
    const match = /^[^\s@<>]+@([a-z0-9.-]+)$/i.exec(value);
    if (!match || !publicContactUrl("https://" + match[1])) return null;
  }
  return value;
}
