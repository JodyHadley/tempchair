/**
 * Server-side checks for credential documents (PDF, JPEG, PNG, WebP).
 *
 * `File.type` is client-supplied. An empty string used to skip the allowlist
 * (`if (mime && !ALLOWED.has(mime))`). Declared MIME, filename extension, and
 * magic bytes must all name the same allowed type, and the size limit is
 * enforced before the object is stored.
 */

export const MAX_CREDENTIAL_FILE_BYTES = 10 * 1024 * 1024;

const ALLOWED_TYPE_ERROR = "Only PDF, JPG, PNG, or WEBP files are allowed.";

export type CredentialFileKind = "pdf" | "jpeg" | "png" | "webp";

export type CredentialFileValidation =
  | {
      ok: true;
      kind: CredentialFileKind;
      /** Canonical Content-Type to store. Never the raw client MIME. */
      mime: string;
      /** Canonical storage extension. */
      extension: string;
    }
  | { ok: false; error: string };

const MIME_TO_KIND: Record<string, CredentialFileKind> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpeg",
  // Non-standard value some browsers send for JPEG.
  "image/jpg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
};

const KIND_MIME: Record<CredentialFileKind, string> = {
  pdf: "application/pdf",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const KIND_EXTENSIONS: Record<CredentialFileKind, readonly string[]> = {
  pdf: ["pdf"],
  jpeg: ["jpg", "jpeg"],
  png: ["png"],
  webp: ["webp"],
};

const CANONICAL_EXTENSION: Record<CredentialFileKind, string> = {
  pdf: "pdf",
  jpeg: "jpg",
  png: "png",
  webp: "webp",
};

function normalizedMime(type: string | undefined): string {
  return (type ?? "").split(";", 1)[0]?.trim().toLowerCase() ?? "";
}

function extensionOf(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[i] !== signature[i]) return false;
  }
  return true;
}

function detectKind(bytes: Uint8Array): CredentialFileKind | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return "pdf";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (
    bytes.length >= 12 &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

export async function validateCredentialFile(file: File): Promise<CredentialFileValidation> {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: "File is empty." };
  }
  if (file.size > MAX_CREDENTIAL_FILE_BYTES) {
    return { ok: false, error: "File must be 10 MB or smaller." };
  }

  const mime = normalizedMime(file.type);
  if (!mime) {
    return { ok: false, error: `File type is missing. ${ALLOWED_TYPE_ERROR}` };
  }

  const declared = MIME_TO_KIND[mime];
  if (!declared) {
    return { ok: false, error: ALLOWED_TYPE_ERROR };
  }

  const extension = extensionOf(file.name);
  if (!extension || !KIND_EXTENSIONS[declared].includes(extension)) {
    return { ok: false, error: "File extension does not match the declared file type." };
  }

  let header: Uint8Array;
  try {
    header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  } catch {
    return { ok: false, error: "File could not be read." };
  }

  const detected = detectKind(header);
  if (detected !== declared) {
    return { ok: false, error: "File content does not match the declared file type." };
  }

  return {
    ok: true,
    kind: detected,
    mime: KIND_MIME[detected],
    extension: CANONICAL_EXTENSION[detected],
  };
}
