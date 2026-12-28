import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { legalPublishReady } from "@/lib/public-config";

export const Route = createFileRoute("/legal/company-details")({
  head: () => ({
    meta: [
      { title: "Company details — Haccora" },
      {
        name: "description",
        content:
          "Company and contact details for Haccora, a trading name of ITECHLOUNGE LTD: registered address, company number, email, phone and VAT/ICO registration.",
      },
      {
        name: "robots",
        content: legalPublishReady ? "index, follow" : "noindex, nofollow",
      },
      { property: "og:title", content: "Company details — Haccora" },
      {
        property: "og:description",
        content:
          "Official company and contact details for Haccora (ITECHLOUNGE LTD): address, registration number, email, phone and VAT/ICO information.",
      },
      { property: "og:type", content: "website" },
      {
        property: "og:url",
        content: "https://haccora.co.uk/legal/company-details",
      },
      {
        property: "og:image",
        content: "https://haccora.co.uk/og-haccora-v2.png",
      },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:image",
        content: "https://haccora.co.uk/og-haccora-v2.png",
      },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:type", content: "image/png" },
      { name: "twitter:title", content: "Company details — Haccora" },
      {
        name: "twitter:description",
        content:
          "Company and contact details for Haccora, a trading name of ITECHLOUNGE LTD: registered address, company number, email, phone and VAT/ICO registration.",
      },
    ],
    links: [{ rel: "canonical", href: "https://haccora.co.uk/legal/company-details" }],
  }),
  component: () => <LegalPage k="company" />,
});
