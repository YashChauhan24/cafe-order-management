import {
  constants,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  privateDecrypt,
  type KeyObject,
} from "node:crypto";
import { z } from "zod";

export const ownerLoginSecretEnvelopeSchema = z
  .object({
    encryptedKey: z.string().min(1).max(2048).regex(/^[A-Za-z0-9_-]+$/),
    iv: z.string().length(16).regex(/^[A-Za-z0-9_-]+$/),
    ciphertext: z.string().min(22).max(8192).regex(/^[A-Za-z0-9_-]+$/),
  })
  .strict();

export type OwnerLoginSecretEnvelope = z.infer<
  typeof ownerLoginSecretEnvelopeSchema
>;

export class OwnerLoginCryptoConfigError extends Error {
  constructor() {
    super("Owner login encryption is not configured correctly");
    this.name = "OwnerLoginCryptoConfigError";
  }
}

export class InvalidOwnerLoginSecretError extends Error {
  constructor() {
    super("Invalid encrypted owner login secret");
    this.name = "InvalidOwnerLoginSecretError";
  }
}

function getPrivateKey(): KeyObject {
  const encodedKey = process.env.OWNER_LOGIN_PRIVATE_KEY_BASE64?.trim();
  if (!encodedKey || !/^[A-Za-z0-9+/]+={0,2}$/.test(encodedKey)) {
    throw new OwnerLoginCryptoConfigError();
  }

  try {
    const key = createPrivateKey(Buffer.from(encodedKey, "base64"));
    if (
      key.asymmetricKeyType !== "rsa" ||
      (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
    ) {
      throw new OwnerLoginCryptoConfigError();
    }
    return key;
  } catch {
    throw new OwnerLoginCryptoConfigError();
  }
}

function decodeBase64Url(value: string): Buffer {
  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) {
    throw new InvalidOwnerLoginSecretError();
  }
  return decoded;
}

export function getOwnerLoginPublicKey(): string {
  const publicKey = createPublicKey(getPrivateKey());
  return publicKey
    .export({ format: "der", type: "spki" })
    .toString("base64url");
}

export function decryptOwnerLoginSecret(
  envelope: OwnerLoginSecretEnvelope,
): string {
  const parsed = ownerLoginSecretEnvelopeSchema.safeParse(envelope);
  if (!parsed.success) {
    throw new InvalidOwnerLoginSecretError();
  }

  const privateKey = getPrivateKey();
  const encryptedKey = decodeBase64Url(parsed.data.encryptedKey);
  const iv = decodeBase64Url(parsed.data.iv);
  const ciphertext = decodeBase64Url(parsed.data.ciphertext);
  if (
    encryptedKey.length !==
      Math.ceil((privateKey.asymmetricKeyDetails?.modulusLength ?? 0) / 8) ||
    iv.length !== 12 ||
    ciphertext.length < 16
  ) {
    throw new InvalidOwnerLoginSecretError();
  }

  let symmetricKey: Buffer | undefined;
  let plaintext: Buffer | undefined;
  try {
    symmetricKey = privateDecrypt(
      {
        key: privateKey,
        padding: constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: "sha256",
      },
      encryptedKey,
    );
    if (symmetricKey.length !== 32) {
      throw new InvalidOwnerLoginSecretError();
    }

    const decipher = createDecipheriv("aes-256-gcm", symmetricKey, iv);
    decipher.setAuthTag(ciphertext.subarray(-16));
    plaintext = Buffer.concat([
      decipher.update(ciphertext.subarray(0, -16)),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  } catch (error) {
    if (error instanceof InvalidOwnerLoginSecretError) {
      throw error;
    }
    throw new InvalidOwnerLoginSecretError();
  } finally {
    symmetricKey?.fill(0);
    plaintext?.fill(0);
  }
}
