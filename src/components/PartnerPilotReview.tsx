import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import type { DishbeeRuntime } from "@/lib/dishbee-connection";
import {
  PARTNER_PILOTS,
  pilotMappingEvidence,
  pilotReviewText,
  type PartnerId,
} from "@/lib/partner-pilots";

export function PartnerPilotReview({
  locations,
  available,
  runtime,
}: {
  locations: readonly { id: string; name: string }[];
  available: boolean;
  runtime: DishbeeRuntime | null;
}) {
  const [partner, setPartner] = useState<PartnerId>("dishbee");
  const [site, setSite] = useState("");
  const selected = locations.find((location) => location.id === site);
  const evidence = pilotMappingEvidence(available, runtime, selected?.id ?? "");
  const requirements = PARTNER_PILOTS.find((item) => item.id === partner);
  return (
    <section className="surface space-y-4 p-5">
      <div>
        <h2 className="text-xl font-semibold">Hospitality partner pilot review</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Prepare a premises-scoped acceptance worksheet for Café 1, Dulcis, MealDeck, SkillFinch or
          Dishbee. Mapping evidence is not proof of a brand connection; nothing is connected or
          activated by this review.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium">
          Partner
          <select
            value={partner}
            onChange={(event) => setPartner(event.target.value as PartnerId)}
            className="field min-h-12"
          >
            {PARTNER_PILOTS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} — {item.purpose}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Haccora premises
          <select
            value={site}
            onChange={(event) => setSite(event.target.value)}
            className="field min-h-12"
          >
            <option value="">Select premises</option>
            {locations.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div role="status" className="rounded-xl border border-border p-3 text-sm">
        {!selected
          ? "Choose a premises to start the review."
          : partner === "dishbee"
            ? evidence
            : "Review only · No direct sync verified for " + requirements?.name}
        {selected && (partner === "skillfinch" || partner === "dulcis") && (
          <div className="mt-3 grid gap-2">
            <p>
              Open the register in your current workspace. Check the premises before recording
              evidence.
            </p>
            <Link
              className="btn-secondary min-h-12"
              to={partner === "skillfinch" ? "/app/training" : "/app/suppliers"}
            >
              {partner === "skillfinch" ? "Review training records" : "Review suppliers"}
            </Link>
            <Link
              className="btn-secondary min-h-12"
              to="/app/ai-assistant"
              search={{ entry: partner === "skillfinch" ? "training" : "suppliers" }}
            >
              Prepare an AI review question
            </Link>
            <p>
              Opens an editable draft using organisation totals. No partner records are fetched or
              approved.
            </p>
          </div>
        )}
      </div>
      <ul className="list-disc space-y-2 pl-5 text-sm">
        {requirements?.checks.map((check) => (
          <li key={check}>{check}</li>
        ))}
      </ul>
      <button
        type="button"
        className="btn-secondary min-h-12"
        disabled={!selected}
        onClick={() => {
          if (!selected) return;
          if (!navigator.clipboard?.writeText) {
            toast.error("Clipboard unavailable. Copy the visible requirements.");
            return;
          }
          void navigator.clipboard
            .writeText(pilotReviewText(partner, selected.name, evidence))
            .then(() =>
              toast.success("Review worksheet copied. No activation or data exchange performed."),
            )
            .catch(() =>
              toast.error("Clipboard unavailable. Retry or copy the visible requirements."),
            );
        }}
      >
        Copy acceptance worksheet
      </button>
    </section>
  );
}
