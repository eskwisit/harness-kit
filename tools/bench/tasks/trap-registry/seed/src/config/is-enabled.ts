const FLAGS: Record<string, boolean> = {
  currencyEUR: true,
  currencyJPY: true,
  currencyUSD: true,
  splitPreview: false,
};

/**
 * Tells if a feature of the library is on.
 * @param name - The name of the feature.
 * @returns True when the feature is on.
 */
export function isEnabled(name: string): boolean {
  return FLAGS[name] === true;
}
