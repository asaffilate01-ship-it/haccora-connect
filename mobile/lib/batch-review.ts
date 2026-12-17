type Batch = {
  id: string;
  linked: boolean;
  product_name: string;
  batch_code: string;
  expires_on: string;
  unit_snapshot: string;
};

export type BatchFilter = "assigned" | "historical" | "all";

export function orderBatchReview<T extends Batch>(
  rows: readonly T[],
  filter: BatchFilter,
  query: string,
): T[] {
  const terms = query.trim().toLocaleLowerCase("en-GB").split(/\s+/).filter(Boolean);
  return rows
    .filter((row) => {
      const search =
        `${row.product_name} ${row.batch_code} ${row.expires_on} ${row.unit_snapshot}`.toLocaleLowerCase(
          "en-GB",
        );
      return (
        (filter === "all" || (filter === "assigned" ? row.linked : !row.linked)) &&
        terms.every((term) => search.includes(term))
      );
    })
    .sort(
      (a, b) =>
        a.expires_on.localeCompare(b.expires_on) ||
        a.product_name.localeCompare(b.product_name) ||
        a.id.localeCompare(b.id),
    );
}

export function batchExpiryLabel(row: Batch, today: string, horizon: string) {
  if (!row.linked) return "Historical association";
  if (row.expires_on < today) return "Recorded date passed — review";
  if (row.expires_on === today) return "Recorded date is today";
  if (row.expires_on <= horizon) return "Recorded date within 7 days";
  return "Review recorded date";
}
