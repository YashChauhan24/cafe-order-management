import {
  constants,
  createCipheriv,
  generateKeyPairSync,
  publicEncrypt,
  randomBytes,
} from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  decryptOwnerLoginSecret,
  InvalidOwnerLoginSecretError,
  ownerLoginSecretEnvelopeSchema,
} from "./owner-login-crypto";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

function encryptSecret(secret: string) {
  const aesKey = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", aesKey, iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const encryptedKey = publicEncrypt(
    {
      key: publicKey,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: "sha256",
    },
    aesKey,
  );

  return {
    encryptedKey: encryptedKey.toString("base64url"),
    iv: iv.toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("owner login encryption", () => {
  it("decrypts valid encrypted secrets", () => {
    vi.stubEnv(
      "OWNER_LOGIN_PRIVATE_KEY_BASE64",
      Buffer.from(privateKey).toString("base64"),
    );

    expect(decryptOwnerLoginSecret(encryptSecret("pa$$w0rd-🔒"))).toBe(
      "pa$$w0rd-🔒",
    );
  });

  it("rejects tampered encrypted secrets", () => {
    vi.stubEnv(
      "OWNER_LOGIN_PRIVATE_KEY_BASE64",
      Buffer.from(privateKey).toString("base64"),
    );
    const envelope = encryptSecret("654321");
    const firstCharacter = envelope.ciphertext[0];
    envelope.ciphertext = `${firstCharacter === "A" ? "B" : "A"}${envelope.ciphertext.slice(1)}`;

    expect(() => decryptOwnerLoginSecret(envelope)).toThrow(
      InvalidOwnerLoginSecretError,
    );
  });

  it("requires a structurally valid envelope", () => {
    expect(
      ownerLoginSecretEnvelopeSchema.safeParse({
        encryptedKey: "not-base64",
        iv: "too-short",
        ciphertext: "bad",
      }).success,
    ).toBe(false);
  });
});
