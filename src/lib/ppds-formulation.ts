export type PpdsWeightUnit = "g" | "kg" | "mg";

type FormulationLink = { ingredient_id: string; quantity: number; unit: string };

const factors: Record<PpdsWeightUnit, number> = { g: 1, kg: 1000, mg: 0.001 };

/** Never infer mass from volumes, counts or placeholder specification quantities. */
export function ppdsMass(quantity: number, unit: string): number | null {
  const normalized = unit.trim().toLowerCase();
  if (
    typeof quantity !== "number" ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    !Object.hasOwn(factors, normalized)
  ) {
    return null;
  }
  const grams = quantity * factors[normalized as PpdsWeightUnit];
  return Number.isFinite(grams) && grams > 0 ? grams : null;
}

export function parsePpdsWeight(value: string, unit: string): number | null {
  const text = value.trim().replace(",", ".");
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return null;
  const quantity = Number(text);
  return ppdsMass(quantity, unit) === null ? null : quantity;
}

/** Draft ordering only: the business must review compound ingredients and applicable exceptions. */
export function ppdsFormulationOrder<T extends FormulationLink>(links: T[]): T[] | null {
  const seen = new Set<string>();
  const weighted: Array<{ link: T; grams: number }> = [];
  for (const link of links) {
    const grams = ppdsMass(link.quantity, link.unit);
    if (!link.ingredient_id || seen.has(link.ingredient_id) || grams === null) return null;
    seen.add(link.ingredient_id);
    weighted.push({ link, grams });
  }
  return weighted
    .sort((a, b) => b.grams - a.grams || a.link.ingredient_id.localeCompare(b.link.ingredient_id))
    .map(({ link }) => link);
}
