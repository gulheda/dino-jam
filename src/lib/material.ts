/** Eğitim materyali dosya türleri (FR-06.2). İçerik imzası uzantıyla birlikte denetlenir. */
export const MATERIAL_MAX_BYTES = 25 * 1024 * 1024;

const TYPES = [
  { ext: ["pdf"], type: "application/pdf", label: "PDF", magic: [0x25, 0x50, 0x44, 0x46] },
  { ext: ["zip"], type: "application/zip", label: "ZIP", magic: [0x50, 0x4b] },
  { ext: ["pptx"], type: "application/vnd.openxmlformats-officedocument.presentationml.presentation", label: "PPT", magic: [0x50, 0x4b] },
  { ext: ["png"], type: "image/png", label: "IMG", magic: [0x89, 0x50, 0x4e, 0x47] },
  { ext: ["jpg", "jpeg"], type: "image/jpeg", label: "IMG", magic: [0xff, 0xd8, 0xff] },
] as const;

export const MATERIAL_ACCEPT = ".pdf,.zip,.pptx,.png,.jpg,.jpeg";

export function detectMaterial(name: string, bytes: Uint8Array): { contentType: string; ext: string } | { error: string } {
  if (bytes.byteLength === 0) return { error: "Dosya boş." };
  if (bytes.byteLength > MATERIAL_MAX_BYTES) return { error: "Materyal en fazla 25 MB olabilir." };
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const t = TYPES.find((x) => (x.ext as readonly string[]).includes(ext));
  if (!t) return { error: "PDF, ZIP, PPTX, PNG ya da JPG yükleyebilirsin." };
  if (!t.magic.every((b, i) => bytes[i] === b)) return { error: "Dosyanın içeriği uzantısıyla uyuşmuyor." };
  return { contentType: t.type, ext: t.ext[0] };
}

export function materialLabel(contentType: string | null, kind: "file" | "link") {
  if (kind === "link") return "↗";
  return TYPES.find((t) => t.type === contentType)?.label ?? "DOSYA";
}

export function extOf(contentType: string | null) {
  return TYPES.find((t) => t.type === contentType)?.ext[0] ?? "bin";
}
