type RecallFields = { product: string; batch: string | null; reason: string; status: string };

export function filterRecalls<T extends RecallFields>(
  rows: T[],
  query: string,
  status: string,
): T[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (status && row.status !== status) return false;
    const text = [row.product, row.batch, row.reason].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}
