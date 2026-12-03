const MAX_TENANT_SLUG_LENGTH = 80;

export function slugifyCafeName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_TENANT_SLUG_LENGTH)
    .replace(/-+$/g, "");

  return slug || "cafe";
}

export async function generateUniqueCafeSlug(
  cafeName: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const baseSlug = slugifyCafeName(cafeName);

  for (let suffix = 1; suffix <= 9999; suffix += 1) {
    const suffixText = suffix === 1 ? "" : `-${suffix}`;
    const prefix = baseSlug
      .slice(0, MAX_TENANT_SLUG_LENGTH - suffixText.length)
      .replace(/-+$/g, "");
    const candidate = `${prefix}${suffixText}`;

    if (!(await isTaken(candidate))) {
      return candidate;
    }
  }

  throw new Error("Could not generate a unique Cafe ID");
}
