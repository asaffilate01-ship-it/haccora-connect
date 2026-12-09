import { Link } from "@tanstack/react-router";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { aiReviewEntries, type AiReviewEntry } from "@/lib/ai-review-presets";

export function GovernedReviewCard({ entry }: { entry: AiReviewEntry }) {
  const { user } = useAuth();
  if (
    !user?.organizationId ||
    user.serviceStatus !== "active" ||
    !["owner", "manager", "chef"].includes(user.role)
  ) {
    return null;
  }

  return (
    <section className="surface no-print flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ShieldCheck size={18} className="shrink-0" aria-hidden="true" />
          {aiReviewEntries[entry].label}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Prepare a draft question using visible organisation evidence counts, not individual records
          or selected-site details. You must confirm before submitting a review.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          AI does not approve controls, labels or incident closure. Review the source registers and
          retain authorised human decisions.
        </p>
      </div>
      <Link
        to="/app/ai-assistant"
        search={{ entry }}
        className="btn-secondary min-h-11 shrink-0 text-sm"
      >
        Prepare AI review <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </section>
  );
}
