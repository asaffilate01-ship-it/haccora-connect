const haccora = ["https://app.haccora.co.uk", "https://haccora.co.uk"];
export type PanelKind = "workspace" | "issuer" | "evidence";
export function panelPolicy(input: string, kind: PanelKind, configured?: string) {
  const base = new URL(configured || haccora[0]);
  if (
    base.protocol !== "https:" ||
    base.href !== base.origin + "/" ||
    base.username ||
    base.password
  )
    throw Error();
  const origins = haccora.includes(base.origin) ? haccora : [base.origin];
  const start = new URL(input, base);
  if (start.protocol !== "https:" || start.username || start.password) throw Error();
  if (kind === "workspace" && !origins.includes(start.origin)) throw Error();
  if (kind === "issuer" && !/^https:\/\/skillfinch\.co\.uk\/verify\/[a-f0-9]{32}$/.test(start.href))
    throw Error();
  if (kind === "evidence" && !input.startsWith("https://")) throw Error();
  const billing = kind === "workspace" && start.pathname === "/app/billing";
  function allows(value: string) {
    try {
      const u = new URL(value);
      if (u.protocol !== "https:" || u.username || u.password) return false;
      if (kind !== "workspace") return u.origin === start.origin;
      return (
        origins.includes(u.origin) ||
        (billing &&
          ["https://billing.stripe.com", "https://checkout.stripe.com"].includes(u.origin))
      );
    } catch {
      return false;
    }
  }
  return { uri: start.href, allows, kind };
}
