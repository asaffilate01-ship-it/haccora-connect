import { renderSVG } from "uqr";

export function renderQrDataUrl(value: string, border = 2) {
  const svg = renderSVG(value, { ecc: "M", border });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
