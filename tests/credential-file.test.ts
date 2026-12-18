import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_CREDENTIAL_FILE_BYTES,
  validateCredentialFile,
} from "@/lib/uploads/credential-file";

function makeFile(bytes: number[], name: string, type = ""): File {
  return new File([Uint8Array.from(bytes)], name, { type });
}

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d];
const WEBP = [
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
];
const WAVE = [
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20,
];
const HTML = Array.from(new TextEncoder().encode("<html><script>alert(1)</script></html>"));
const EXE = [0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00];

test("accepts PDF, JPEG, PNG, and WebP when MIME, extension, and magic bytes agree", async () => {
  const pdf = await validateCredentialFile(makeFile(PDF, "license.PDF", "application/pdf"));
  assert.equal(pdf.ok, true);
  if (pdf.ok) {
    assert.equal(pdf.kind, "pdf");
    assert.equal(pdf.mime, "application/pdf");
    assert.equal(pdf.extension, "pdf");
  }

  const jpg = await validateCredentialFile(makeFile(JPEG, "scan.jpg", "image/jpeg"));
  assert.equal(jpg.ok, true);
  if (jpg.ok) {
    assert.equal(jpg.mime, "image/jpeg");
    assert.equal(jpg.extension, "jpg");
  }

  const jpegExt = await validateCredentialFile(makeFile(JPEG, "scan.jpeg", "image/jpg"));
  assert.equal(jpegExt.ok, true);
  if (jpegExt.ok) {
    assert.equal(jpegExt.kind, "jpeg");
    assert.equal(jpegExt.mime, "image/jpeg");
    assert.equal(jpegExt.extension, "jpg");
  }

  const png = await validateCredentialFile(
    makeFile(PNG, "card.png", "image/png; charset=binary"),
  );
  assert.equal(png.ok, true);
  if (png.ok) assert.equal(png.mime, "image/png");

  const webp = await validateCredentialFile(makeFile(WEBP, "card.webp", "image/webp"));
  assert.equal(webp.ok, true);
  if (webp.ok) {
    assert.equal(webp.kind, "webp");
    assert.equal(webp.extension, "webp");
  }
});

test("rejects an empty or missing MIME type even when the bytes are a valid PDF", async () => {
  const empty = await validateCredentialFile(makeFile(PDF, "license.pdf", ""));
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.error, /missing/i);

  const blank = await validateCredentialFile(makeFile(PDF, "license.pdf", "   "));
  assert.equal(blank.ok, false);
  if (!blank.ok) assert.match(blank.error, /missing/i);

  const omitted = await validateCredentialFile(new File([Uint8Array.from(PDF)], "license.pdf"));
  assert.equal(omitted.ok, false);
  if (!omitted.ok) assert.match(omitted.error, /missing/i);
});

test("rejects a spoofed MIME type whose bytes are a different format", async () => {
  const jpegClaim = await validateCredentialFile(makeFile(PDF, "photo.jpg", "image/jpeg"));
  assert.equal(jpegClaim.ok, false);
  if (!jpegClaim.ok) assert.match(jpegClaim.error, /content/i);

  const pdfClaim = await validateCredentialFile(makeFile(JPEG, "license.pdf", "application/pdf"));
  assert.equal(pdfClaim.ok, false);
  if (!pdfClaim.ok) assert.match(pdfClaim.error, /content/i);

  const html = await validateCredentialFile(makeFile(HTML, "license.pdf", "application/pdf"));
  assert.equal(html.ok, false);
  if (!html.ok) assert.match(html.error, /content/i);

  const exe = await validateCredentialFile(makeFile(EXE, "license.pdf", "application/pdf"));
  assert.equal(exe.ok, false);

  const wave = await validateCredentialFile(makeFile(WAVE, "card.webp", "image/webp"));
  assert.equal(wave.ok, false);
  if (!wave.ok) assert.match(wave.error, /content/i);
});

test("rejects disallowed MIME types, extension mismatches, empty files, and oversize files", async () => {
  const svg = await validateCredentialFile(
    makeFile(Array.from(new TextEncoder().encode("<svg></svg>")), "logo.svg", "image/svg+xml"),
  );
  assert.equal(svg.ok, false);
  if (!svg.ok) assert.match(svg.error, /PDF, JPG, PNG, or WEBP/);

  const octet = await validateCredentialFile(makeFile(PDF, "license.pdf", "application/octet-stream"));
  assert.equal(octet.ok, false);

  const wrongExt = await validateCredentialFile(makeFile(PDF, "license.png", "application/pdf"));
  assert.equal(wrongExt.ok, false);
  if (!wrongExt.ok) assert.match(wrongExt.error, /extension/i);

  const noExt = await validateCredentialFile(makeFile(PDF, "license", "application/pdf"));
  assert.equal(noExt.ok, false);

  const nested = await validateCredentialFile(
    makeFile(PDF, "C:\\fakepath\\license.pdf.exe", "application/pdf"),
  );
  assert.equal(nested.ok, false);

  const empty = await validateCredentialFile(new File([], "license.pdf", { type: "application/pdf" }));
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.error, /empty/i);

  const tooBig = new File(
    [new Uint8Array(MAX_CREDENTIAL_FILE_BYTES + 1)],
    "license.pdf",
    { type: "application/pdf" },
  );
  const oversized = await validateCredentialFile(tooBig);
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.error, "File must be 10 MB or smaller.");
});
