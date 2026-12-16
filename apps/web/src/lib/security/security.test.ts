import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  verifyAccessToken,
  encryptSecret,
  decryptSecret,
  generateTotpSecret,
  computeTotpCode,
  verifyTotpCode,
} from "./crypto";
import { inspectMagicBytes } from "./upload";
import { checkRateLimit } from "./rate-limit";
import { getS3Config, signS3PutRequest } from "./s3";

describe("Security Crypto & TOTP", () => {
  it("hashes and verifies passwords with timing-safe comparison", () => {
    const hash = hashPassword("SuperSecret123");
    assert.equal(verifyPassword("SuperSecret123", hash), true);
    assert.equal(verifyPassword("WrongPassword", hash), false);
  });

  it("signs and verifies JWT access tokens", () => {
    const token = signAccessToken("user_1", "sess_1", "USER", 60);
    const payload = verifyAccessToken(token);
    assert.ok(payload);
    assert.equal(payload.sub, "user_1");
    assert.equal(payload.sid, "sess_1");

    const tampered = `${token.slice(0, -4)}aaaa`;
    assert.equal(verifyAccessToken(tampered), null);
  });

  it("encrypts and decrypts TOTP secrets with AES-256-GCM", () => {
    const secret = generateTotpSecret();
    const enc = encryptSecret(secret);
    assert.notEqual(enc, secret);
    assert.equal(decryptSecret(enc), secret);
  });

  it("generates and verifies RFC 6238 TOTP codes", () => {
    const secret = generateTotpSecret();
    const now = 1_760_000_000_000;
    const code = computeTotpCode(secret, now);
    assert.equal(code.length, 6);
    assert.equal(verifyTotpCode(secret, code, now), true);
    assert.equal(verifyTotpCode(secret, "000000", now), false);
  });
});

describe("Upload Magic Bytes & Rate Limit", () => {
  it("validates PNG and rejects arbitrary executable bytes", () => {
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const detected = inspectMagicBytes(pngHeader);
    assert.equal(detected?.mimeType, "image/png");

    const scriptBuf = Buffer.from("#!/bin/sh\nrm -rf /");
    assert.equal(inspectMagicBytes(scriptBuf), null);
  });

  it("enforces sliding window rate limits in memory", async () => {
    const key = `test:${Date.now()}`;
    const r1 = await checkRateLimit(key, 5000, 2);
    const r2 = await checkRateLimit(key, 5000, 2);
    const r3 = await checkRateLimit(key, 5000, 2);
    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
  });

  it("signs deterministic AWS SigV4 PUT requests for S3/MinIO", () => {
    assert.equal(getS3Config({}), null);
    const config = getS3Config({
      S3_ENDPOINT: "http://localhost:9000",
      S3_BUCKET: "gramoss-media",
      S3_ACCESS_KEY: "minioadmin",
      S3_SECRET_KEY: "minioadmin",
      S3_REGION: "us-east-1",
    });
    assert.ok(config);

    const signed = signS3PutRequest({
      config,
      key: "sample.png",
      body: Buffer.from("hello-gramoss"),
      contentType: "image/png",
      now: new Date("2026-12-01T00:00:00.000Z"),
    });
    assert.equal(signed.url, "http://localhost:9000/gramoss-media/sample.png");
    assert.equal(signed.headers["x-amz-date"], "20261201T000000Z");
    assert.match(
      signed.headers.Authorization ?? "",
      /^AWS4-HMAC-SHA256 Credential=minioadmin\/20261201\/us-east-1\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/
    );
  });
});
