/** `?template=` is 1-based for people; the result is a 0-based index or nothing. */
export function parseTemplateParam(raw: unknown, count: number): number | undefined {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= count ? n - 1 : undefined;
}

/** A random template that is never the last one shown. */
export function pickTemplate(last: number | undefined, count: number, random: () => number = Math.random): number {
  if (last === undefined || count < 2) return Math.min(count - 1, Math.floor(random() * count));
  // Draw from the others and step past `last`, so no reroll loop is needed.
  const offset = 1 + Math.min(count - 2, Math.floor(random() * (count - 1)));
  return (last + offset) % count;
}

// Reading `localStorage` itself throws when site data is blocked, so it is resolved inside the try.
function browserStorage(): Storage | undefined {
  return globalThis.localStorage;
}

export function readLastTemplate(key: string, count: number, storage?: Storage): number | undefined {
  try {
    const raw = (storage ?? browserStorage())?.getItem(key);
    if (raw === null || raw === undefined) return undefined;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 && n < count ? n : undefined;
  } catch {
    return undefined;
  }
}

export function writeLastTemplate(key: string, index: number, storage?: Storage): void {
  try {
    (storage ?? browserStorage())?.setItem(key, String(index));
  } catch {
    // A blocked storage only means the next visit may repeat this template.
  }
}
