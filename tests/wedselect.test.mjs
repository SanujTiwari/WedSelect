import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";

// Replicate & verify core security invariants
test("Password hashing & timing-safe verification", () => {
  const password = "Wedding@2026!";
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  const stored = `${salt}:${hash}`;

  const [s, h] = stored.split(":");
  const derived = crypto.scryptSync(password, s, 64);
  const expected = Buffer.from(h, "hex");
  assert.equal(crypto.timingSafeEqual(derived, expected), true);

  const wrong = crypto.scryptSync("WrongPassword", s, 64);
  assert.equal(crypto.timingSafeEqual(wrong, expected), false);
});

test("Image magic-byte signature validation rejects spoofed files", () => {
  function detectMime(buf) {
    if (buf.length < 12) return null;
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
      return "image/png";
    if (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    )
      return "image/webp";
    return null;
  }

  const fakeJpg = Buffer.from("not actually a jpeg file at all");
  assert.equal(detectMime(fakeJpg), null);

  const realJpgHeader = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  ]);
  assert.equal(detectMime(realJpgHeader), "image/jpeg");

  const realPngHeader = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  assert.equal(detectMime(realPngHeader), "image/png");
});

test("Storage path resolution blocks directory traversal", () => {
  const STORAGE_ROOT = path.resolve(process.cwd(), "storage");
  function resolveStoragePath(relativePath) {
    const normalized = path
      .normalize(relativePath)
      .replace(/^(\.\.(\/|\\|$))+/, "");
    const resolved = path.resolve(STORAGE_ROOT, normalized);
    if (!resolved.startsWith(STORAGE_ROOT + path.sep) && resolved !== STORAGE_ROOT) {
      throw new Error("Invalid storage path");
    }
    return resolved;
  }

  const valid = resolveStoragePath("originals/user1/proj1/photo.jpg");
  assert.equal(valid.startsWith(STORAGE_ROOT), true);

  const traversalStripped = resolveStoragePath("../../etc/passwd");
  assert.equal(traversalStripped.startsWith(STORAGE_ROOT), true);
});

test("Signed download token verification rejects tampering and expiry", () => {
  const secret = "test-secret";
  function sign(payload) {
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = crypto
      .createHmac("sha256", secret)
      .update(encoded)
      .digest("base64url");
    return `${encoded}.${sig}`;
  }
  function verify(token) {
    const [encoded, sig] = token.split(".");
    const expected = crypto
      .createHmac("sha256", secret)
      .update(encoded)
      .digest("base64url");
    if (sig !== expected) return null;
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (Date.now() > parsed.exp) return null;
    return parsed;
  }

  const validToken = sign({
    kind: "ZIP",
    resourceId: "job_1",
    exp: Date.now() + 60_000,
  });
  assert.equal(verify(validToken)?.resourceId, "job_1");

  const tampered = validToken.slice(0, -3) + "xyz";
  assert.equal(verify(tampered), null);

  const expiredToken = sign({
    kind: "ZIP",
    resourceId: "job_1",
    exp: Date.now() - 1000,
  });
  assert.equal(verify(expiredToken), null);
});
