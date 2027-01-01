const origin = "https://haccora.co.uk";
function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(
    ">",
    "&gt;",
  ).replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
export function brandedMail(
  input: {
    from: string;
    to: string[];
    subject: string;
    text: string;
    link?: string;
    label?: string;
    enquiry?: boolean;
  },
) {
  const address = input.from.trim().match(
    /^(?:[^<>\r\n]*<)?([a-z0-9._+-]+@haccora\.co\.uk)>?$/i,
  )?.[1];
  if (!address) throw Error("Configure a Haccora sender");
  const reply = input.enquiry ? "hello@haccora.co.uk" : "info@haccora.co.uk";
  const subject = input.subject.replace(/[\r\n]+/g, " ").slice(0, 150);
  const message = input.text.trim();
  if (
    /lovable/i.test(
      [address, subject, message, input.link, input.label].join(" "),
    )
  ) throw Error("Unapproved outbound branding");
  if (input.link) {
    const u = new URL(input.link);
    if (
      ![origin, "https://app.haccora.co.uk"].includes(u.origin) || u.username ||
      u.password
    ) throw Error("Invalid mail destination");
  }
  const button = input.link
    ? '<p style="margin:26px 0"><a style="background:#bd0b2a;color:#fff;padding:13px 19px;border-radius:8px;font-weight:bold;text-decoration:none" href="' +
      escapeHtml(input.link) + '">' +
      escapeHtml(input.label || "Open Haccora") + "</a></p>"
    : "";
  const html =
    `<!doctype html><html lang="en-GB"><body style="background:#f5f5f2;padding:18px;margin:0;font-family:Arial,sans-serif;color:#17181b"><table role="presentation" width="100%" style="max-width:560px;margin:auto;background:white;border-top:4px solid #c8102e"><tr><td style="padding:26px"><img alt="Haccora" src="${origin}/brand/haccora-wordmark-v2.png" width="136" style="display:block;height:auto"><h1 style="font-size:22px;line-height:1.25;margin-top:26px">${
      escapeHtml(subject)
    }</h1><p style="font-size:16px;line-height:1.55">${
      escapeHtml(message).replaceAll("\n", "<br>")
    }</p>${button}<p>Kind regards,</p><div style="padding-left:12px;border-left:3px solid #c8102e;font-size:14px;line-height:1.6"><strong>Haccora</strong><br><a style="color:#17181b" href="mailto:${reply}">${reply}</a><br><a style="color:#b80726" href="${origin}">haccora.co.uk</a></div></td></tr></table></body></html>`;
  return {
    from: "Haccora <" + address + ">",
    to: input.to,
    reply_to: reply,
    subject,
    html,
    text: [
      message,
      input.link,
      "Kind regards,\nHaccora\n" + reply + "\nhaccora.co.uk",
    ].filter(Boolean).join("\n\n"),
  };
}
