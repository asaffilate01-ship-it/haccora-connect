export type District = { code: string; nation: string; places: string[] };
export function normalPlace(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
export function districts(data: string): District[] {
  return data
    .trim()
    .split("\n")
    .map((line) => {
      const [code, nation, list] = line.split("\t");
      const names = new Map<string, string>();
      for (const place of list.split("|"))
        if (!names.has(normalPlace(place))) names.set(normalPlace(place), place);
      return { code, nation, places: [...names.values()] };
    });
}
export function areaResults(rows: District[], input: string) {
  const key = normalPlace(input);
  if (!key) return [];
  const code = key.toUpperCase().replace(/^([A-Z]{1,2}\d[\dA-Z]?)\d[A-Z]{2}$/, "$1");
  const exact = rows.filter((row) => row.code === code);
  if (exact.length) return exact;
  if (key.length < 2) return [];
  const hits: District[] = [],
    partial: District[] = [];
  for (const row of rows) {
    const places = row.places.map(normalPlace);
    if (places.includes(key)) hits.push(row);
    else if (row.code.startsWith(code) || places.some((p) => p.startsWith(key))) partial.push(row);
  }
  return hits.length ? hits : partial;
}
