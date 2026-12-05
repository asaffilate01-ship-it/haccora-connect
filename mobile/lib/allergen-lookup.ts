export const ALLERGENS = [
  "gluten",
  "crustaceans",
  "egg",
  "fish",
  "peanut",
  "soya",
  "milk",
  "tree nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
];
const aliases: Record<string, string> = {
  "cereals containing gluten": "gluten",
  crustacean: "crustaceans",
  crust: "crustaceans",
  eggs: "egg",
  peanuts: "peanut",
  soy: "soya",
  soybean: "soya",
  nuts: "tree nuts",
  nut: "tree nuts",
  "sulphur dioxide and sulphites": "sulphites",
  sulphite: "sulphites",
  sulph: "sulphites",
  mollusc: "molluscs",
};
const normalise = (value: string) => {
  const key = value.toLowerCase().trim();
  return Object.prototype.hasOwnProperty.call(aliases, key) ? aliases[key] : key;
};

export function describeAllergenEvidence(row: { allergens: unknown; flagged: unknown }) {
  const recorded = Array.isArray(row.allergens) ? row.allergens : null;
  const valid =
    recorded !== null &&
    recorded.every((value) => typeof value === "string" && value.trim().length > 0);
  const declarations = valid && recorded ? [...new Set(recorded.map(normalise))] : [];
  const unknown = declarations.filter((value) => !ALLERGENS.includes(value));
  const needsReview = row.flagged !== false || !valid || unknown.length > 0;
  return { valid, declarations, unknown, needsReview };
}

export function matchesAllergenFilter(
  row: { allergens: unknown; flagged: unknown },
  allergen: string,
  reviewOnly: boolean,
) {
  const { declarations, needsReview } = describeAllergenEvidence(row);
  const uncertain = needsReview || declarations.length === 0;
  if (reviewOnly && !uncertain) return false;
  return !allergen || uncertain || declarations.includes(allergen);
}
