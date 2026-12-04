import { useEffect, useMemo, useState } from "react";
import {
  ROTATION_PAGE_SIZE,
  reviewRotation,
  type RotationBand,
  type RotationLot,
  type RotationMode,
} from "@/lib/batch-rotation";
import { operationalDate } from "@/lib/operational-day";

type Props = {
  organizationId: string;
  locationId: string;
  lots: RotationLot[];
  ingredients: { id: string; name: string }[];
  disabled: boolean;
  onInspect: (id: string) => void;
};

const labels: Record<RotationBand, string> = {
  held: "Quarantined",
  expired: "Past use-by",
  "date-review": "Date evidence needs review",
  undated: "Use-by not recorded",
  soon: "Use-by within 3 days",
  dated: "Dated lot",
};

export function BatchRotationReview({
  organizationId,
  locationId,
  lots,
  ingredients,
  disabled,
  onInspect,
}: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState<RotationMode>("fefo");
  const [filter, setFilter] = useState<"all" | "attention" | "dated">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);

  const today = operationalDate(new Date(now), "Europe/London");
  const review = useMemo(() => {
    try {
      return reviewRotation(lots, { organizationId, locationId }, today, now, mode);
    } catch {
      return null;
    }
  }, [lots, organizationId, locationId, today, now, mode]);
  const names = useMemo(
    () => new Map(ingredients.map((item) => [item.id, item.name])),
    [ingredients],
  );
  const matches = (review ?? []).filter(({ lot, band }) => {
    const query = search.trim().toLowerCase();
    const matching = [
      lot.product_name,
      lot.supplier_name,
      lot.batch_code,
      names.get(lot.ingredient_id),
    ].some((value) => value?.toLowerCase().includes(query));
    return (
      matching &&
      (filter === "all" ||
        (filter === "attention" ? band !== "dated" : band === "dated" || band === "soon"))
    );
  });
  const pages = Math.max(1, Math.ceil(matches.length / ROTATION_PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const visible = matches.slice(
    currentPage * ROTATION_PAGE_SIZE,
    (currentPage + 1) * ROTATION_PAGE_SIZE,
  );

  return (
    <section className="surface space-y-4 p-5" aria-label="Batch rotation review">
      <div>
        <div className="eyebrow">Selected kitchen · recorded lots</div>
        <h2 className="font-display text-xl">Batch rotation & date review</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Review held, expired and undated lots first. Compare dated lots by ingredient using
          earliest use-by (FEFO) or earliest receipt (FIFO).
        </p>
      </div>
      <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
        Recorded lots are not a live stock balance. Confirm actual remaining quantities, packaging,
        storage conditions, recalls and your approved food safety procedures before use. A dated lot
        is not a safety or release approval.
      </p>
      {review === null ? (
        <p role="alert" className="text-sm text-destructive">
          Batch rotation evidence cannot be verified. Refresh the traceability register.
        </p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              ["Quarantined", review.filter((row) => row.band === "held").length],
              ["Past use-by", review.filter((row) => row.band === "expired").length],
              [
                "Date review / missing",
                review.filter((row) => row.band === "date-review" || row.band === "undated").length,
              ],
            ].map(([label, count]) => (
              <div key={label} className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{count}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-2 md:grid-cols-3">
            <label className="grid gap-1 text-sm">
              Search lots
              <input
                className="min-h-11 rounded-lg border border-border bg-card px-3"
                value={search}
                placeholder="Ingredient, product, supplier or lot"
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(0);
                }}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Rotation order
              <select
                className="min-h-11 rounded-lg border border-border bg-card px-3"
                value={mode}
                onChange={(event) => {
                  setMode(event.target.value === "fifo" ? "fifo" : "fefo");
                  setPage(0);
                }}
              >
                <option value="fefo">FEFO · earliest use-by</option>
                <option value="fifo">FIFO · earliest received</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Review filter
              <select
                className="min-h-11 rounded-lg border border-border bg-card px-3"
                value={filter}
                onChange={(event) => {
                  const value = event.target.value;
                  setFilter(value === "attention" || value === "dated" ? value : "all");
                  setPage(0);
                }}
              >
                <option value="all">All recorded lots</option>
                <option value="attention">Needs attention</option>
                <option value="dated">Dated lots only</option>
              </select>
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            UK date: {today} · {matches.length} matching records
          </p>
          {visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No matching lot evidence. Check physical stock separately.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visible.map(({ lot, band, days }) => (
                <li key={lot.id} className="grid gap-3 py-3 sm:grid-cols-12 sm:items-center">
                  <div className="min-w-0 break-words sm:col-span-5">
                    <p className="text-sm font-semibold">
                      {names.get(lot.ingredient_id) ?? "Ingredient not visible"}
                    </p>
                    <p className="text-sm">
                      {lot.product_name} · {lot.batch_code}
                    </p>
                    <p className="text-xs text-muted-foreground">{lot.supplier_name}</p>
                  </div>
                  <div className="text-sm sm:col-span-3">
                    <p className="text-xs text-muted-foreground">Recorded use-by</p>
                    <p>{lot.use_by ?? "Not recorded"}</p>
                    <p className="text-xs text-muted-foreground">
                      Received:{" "}
                      {Number.isFinite(Date.parse(lot.received_at))
                        ? new Date(lot.received_at).toLocaleDateString("en-GB", {
                            timeZone: "Europe/London",
                          })
                        : "Date unavailable"}
                    </p>
                  </div>
                  <div className="text-sm sm:col-span-2">
                    <p
                      className={
                        band === "held" || band === "expired"
                          ? "font-semibold text-destructive"
                          : "font-medium"
                      }
                    >
                      {labels[band]}
                    </p>
                    {band === "soon" && (
                      <p className="text-xs">{days === 0 ? "Today" : `${days} days`}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn-secondary min-h-11 px-3 text-sm sm:col-span-2"
                    disabled={disabled}
                    aria-label={`Inspect lot ${lot.batch_code}`}
                    onClick={() => onInspect(lot.id)}
                  >
                    Inspect lot
                  </button>
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <nav
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
              aria-label="Batch rotation pages"
            >
              <span>
                Page {currentPage + 1} of {pages}
              </span>
              <div className="flex gap-2">
                <button
                  className="btn-secondary min-h-11 px-3"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Previous
                </button>
                <button
                  className="btn-secondary min-h-11 px-3"
                  disabled={currentPage + 1 >= pages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
