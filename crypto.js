const PBKDF2_ITERATIONS = 200000;
const PBKDF2_SALT_BYTES = 16;
const AES_GCM_IV_BYTES = 12;
const KEY_LENGTH_BITS = 256;
const MAGIC_HEADER_V1 = "SFE1";
const MAGIC_HEADER_V2 = "SFE2";

function toBytes(value) {
  return new TextEncoder().encode(value);
}

function concatUint8Arrays(chunks) {
  const totalLength = chunks.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;

  for (const part of chunks) {
    result.set(part, offset);
    offset += part.length;
  }

  return result;
}

async function deriveAesKey(password, salt) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    toBytes(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    {
      name: "AES-GCM",
      length: KEY_LENGTH_BITS,
    },
    false,
    ["encrypt", "decrypt"]
  );
}

function buildEncryptedPayload({ salt, iv, encryptedBytes, originalNameBytes, metadataBytes }) {
  const headerBytes = toBytes(MAGIC_HEADER_V2);
  const nameLengthBytes = new Uint8Array(2);
  new DataView(nameLengthBytes.buffer).setUint16(0, originalNameBytes.length, false);
  const metadataLengthBytes = new Uint8Array(2);
  new DataView(metadataLengthBytes.buffer).setUint16(0, metadataBytes.length, false);

  return concatUint8Arrays([
    headerBytes,
    salt,
    iv,
    nameLengthBytes,
    originalNameBytes,
    metadataLengthBytes,
    metadataBytes,
    encryptedBytes,
  ]);
}

function createMetadata(file) {
  return {
    version: 2,
    algorithm: "AES-GCM",
    kdf: "PBKDF2-SHA256",
    iterations: PBKDF2_ITERATIONS,
    ivBytes: AES_GCM_IV_BYTES,
    keyLengthBits: KEY_LENGTH_BITS,
    originalType: file.type || "application/octet-stream",
    createdAt: new Date().toISOString(),
  };
}

function parseV2Payload(fileBytes) {
  let offset = 4;
  const salt = fileBytes.slice(offset, offset + PBKDF2_SALT_BYTES);
  offset += PBKDF2_SALT_BYTES;

  const iv = fileBytes.slice(offset, offset + AES_GCM_IV_BYTES);
  offset += AES_GCM_IV_BYTES;

  const nameLength = new DataView(fileBytes.buffer, fileBytes.byteOffset + offset, 2).getUint16(0, false);
  offset += 2;

  if (nameLength < 1 || offset + nameLength > fileBytes.length) {
    throw new Error("Corrupted encrypted file.");
  }

  const originalNameBytes = fileBytes.slice(offset, offset + nameLength);
  offset += nameLength;

  if (offset + 2 > fileBytes.length) {
    throw new Error("Corrupted encrypted file.");
  }

  const metadataLength = new DataView(fileBytes.buffer, fileBytes.byteOffset + offset, 2).getUint16(0, false);
  offset += 2;

  if (offset + metadataLength > fileBytes.length) {
    throw new Error("Corrupted encrypted file.");
  }

  const metadataBytes = fileBytes.slice(offset, offset + metadataLength);
  offset += metadataLength;

  const ciphertext = fileBytes.slice(offset);
  if (ciphertext.length < 16) {
    throw new Error("Corrupted encrypted file.");
  }

  const originalName = new TextDecoder().decode(originalNameBytes);
  let metadata = null;

  try {
    metadata = JSON.parse(new TextDecoder().decode(metadataBytes));
  } catch {
    metadata = null;
  }

  return { salt, iv, ciphertext, originalName, metadata };
}

function parseV1Payload(fileBytes) {
  let offset = 4;
  const salt = fileBytes.slice(offset, offset + PBKDF2_SALT_BYTES);
  offset += PBKDF2_SALT_BYTES;

  const iv = fileBytes.slice(offset, offset + AES_GCM_IV_BYTES);
  offset += AES_GCM_IV_BYTES;

  const nameLength = new DataView(fileBytes.buffer, fileBytes.byteOffset + offset, 2).getUint16(0, false);
  offset += 2;

  if (nameLength < 1 || offset + nameLength > fileBytes.length) {
    throw new Error("Corrupted encrypted file.");
  }

  const originalNameBytes = fileBytes.slice(offset, offset + nameLength);
  offset += nameLength;

  const ciphertext = fileBytes.slice(offset);
  if (ciphertext.length < 16) {
    throw new Error("Corrupted encrypted file.");
  }

  const originalName = new TextDecoder().decode(originalNameBytes);
  return { salt, iv, ciphertext, originalName, metadata: null };
}

function parseEncryptedPayload(fileBytes) {
  const minimumLength = 4 + PBKDF2_SALT_BYTES + AES_GCM_IV_BYTES + 2;
  if (fileBytes.length < minimumLength) {
    throw new Error("Invalid encrypted file format.");
  }

  const header = new TextDecoder().decode(fileBytes.slice(0, 4));
  if (header !== MAGIC_HEADER_V1 && header !== MAGIC_HEADER_V2) {
    throw new Error("Unsupported encrypted file format.");
  }

  if (header === MAGIC_HEADER_V2) {
    return parseV2Payload(fileBytes);
  }

  return parseV1Payload(fileBytes);
}

async function encryptFile(file, password, onProgress) {
  if (typeof onProgress === "function") {
    onProgress("Reading file...");
  }

  const fileBuffer = await file.arrayBuffer();
  const fileBytes = new Uint8Array(fileBuffer);

  if (typeof onProgress === "function") {
    onProgress("Deriving secure key...");
  }

  const salt = crypto.getRandomValues(new Uint8Array(PBKDF2_SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTES));
  const key = await deriveAesKey(password, salt);

  if (typeof onProgress === "function") {
    onProgress("Encrypting file...");
  }

  const encryptedBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
    },
    key,
    fileBytes
  );

  const encryptedBytes = new Uint8Array(encryptedBuffer);
  const originalNameBytes = toBytes(file.name);
  const metadataBytes = toBytes(JSON.stringify(createMetadata(file)));

  if (typeof onProgress === "function") {
    onProgress("Finalizing encrypted package...");
  }

  const payload = buildEncryptedPayload({
    salt,
    iv,
    encryptedBytes,
    originalNameBytes,
    metadataBytes,
  });

  const encryptedName = file.name.endsWith(".enc") ? file.name : `${file.name}.enc`;
  return {
    blob: new Blob([payload], { type: "application/octet-stream" }),
    fileName: encryptedName,
  };
}

function removeEncSuffix(fileName) {
  if (fileName.toLowerCase().endsWith(".enc")) {
    return fileName.slice(0, -4);
  }
  return `${fileName}.decrypted`;
}

async function decryptFile(file, password, onProgress) {
  if (typeof onProgress === "function") {
    onProgress("Reading encrypted file...");
  }

  const encryptedBuffer = await file.arrayBuffer();
  const encryptedBytes = new Uint8Array(encryptedBuffer);
  const { salt, iv, ciphertext, originalName, metadata } = parseEncryptedPayload(encryptedBytes);

  if (typeof onProgress === "function") {
    onProgress("Recreating secure key...");
  }

  const key = await deriveAesKey(password, salt);

  if (typeof onProgress === "function") {
    onProgress("Decrypting file...");
  }

  let decryptedBuffer;
  try {
    decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
      },
      key,
      ciphertext
    );
  } catch {
    throw new Error("Decryption failed. Check your password or file.");
  }

  const resolvedName = originalName && originalName.trim() ? originalName : removeEncSuffix(file.name);
  return {
    blob: new Blob([decryptedBuffer], {
      type: metadata && metadata.originalType ? metadata.originalType : "application/octet-stream",
    }),
    fileName: resolvedName,
    metadata,
  };
}
