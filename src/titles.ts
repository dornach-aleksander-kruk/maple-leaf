/**
 * Titles that differ only in case or surrounding spaces count as the same,
 * so the model can't create "Backend" next to "backend" (accents still
 * count: "Notatki" and "Notątki" are different words).
 */
export const sameTitle = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), undefined, { sensitivity: "accent" }) === 0;
