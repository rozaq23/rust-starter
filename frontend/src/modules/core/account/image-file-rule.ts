export interface ImageFileRule {
  types: readonly string[];
  typeLabel: string;
  maxBytes: number;
}

const MB = 1024 * 1024;

/** "800 KB" / "1,5 MB" — Indonesian decimal comma. */
export function formatBytes(bytes: number): string {
  if (bytes < MB) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / MB).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;
}

/** Why a picked file cannot be used, or null when it can. */
export function imageFileProblem(file: File, rule: ImageFileRule): string | null {
  if (!rule.types.includes(file.type)) {
    const ext = file.name.includes(".") ? file.name.split(".").pop()!.toUpperCase() : "ini";
    return `Jenis berkas ${ext} tidak didukung. Gunakan ${rule.typeLabel}.`;
  }
  if (file.size > rule.maxBytes) {
    return `Berkas terlalu besar (${formatBytes(file.size)}). Ukuran maksimal ${formatBytes(rule.maxBytes)}.`;
  }
  return null;
}
