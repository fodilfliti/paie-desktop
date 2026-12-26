/** Paradox grade 000 is stored as **** and is not a real رتبة. */
export function isPlaceholderGradeName(name: string | null | undefined): boolean {
  const trimmed = (name ?? '').trim();
  return trimmed.length > 0 && /^\*+$/.test(trimmed);
}
