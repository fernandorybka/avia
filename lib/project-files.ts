/** Each file attached to a project's Ficha: checked in the browser before sending, and again on the server. */
export const MAX_PROJECT_FILE_BYTES = 2 * 1024 * 1024;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

export function fileTooLargeMessage(bytes: number): string {
  return `O arquivo tem ${formatFileSize(bytes)}; o limite é 2 MB.`;
}

/** The extension of the original file ("pdf"), kept so a download opens in the right program. */
export function fileExtension(filename: string): string {
  const match = /\.([a-z0-9]{1,10})$/i.exec(filename);
  return match ? match[1].toLowerCase() : "";
}

/**
 * Name for the download: the name the person gave, made safe for a header, plus the original
 * extension when it isn't already there.
 */
export function downloadFilename(name: string, originalFilename: string): string {
  const base = name.replace(/[\\/:*?"<>|\x00-\x1F\x7F]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150) || "arquivo";
  const extension = fileExtension(originalFilename);
  if (!extension || base.toLowerCase().endsWith(`.${extension}`)) return base;
  return `${base}.${extension}`;
}
