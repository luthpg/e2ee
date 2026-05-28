import {
  base64ToBuffer,
  bufferToBase64,
  bufferToText,
  textToBuffer,
} from './utils';

const DEFAULT_ALGORITHM = 'AES-GCM';
const DEFAULT_KEY_LENGTH = 256;
const DEFAULT_PBKDF2_ITERATIONS = 300000;

function getCrypto(): Crypto {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    globalThis.crypto.subtle
  ) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is not supported in this environment.');
}

/**
 * パスコードとソルトから鍵を導出 (PBKDF2)
 */
export async function deriveKeyFromPasscode(
  passcode: string,
  salt: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const crypto = getCrypto();
  const passwordKey = await crypto.subtle.importKey(
    'raw',
    textToBuffer(passcode),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: textToBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    passwordKey,
    { name: DEFAULT_ALGORITHM, length: DEFAULT_KEY_LENGTH },
    false,
    ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey'],
  );
}

/**
 * 新しいマスターキーを生成
 */
export async function generateMasterKey(): Promise<CryptoKey> {
  const crypto = getCrypto();
  return crypto.subtle.generateKey(
    { name: DEFAULT_ALGORITHM, length: DEFAULT_KEY_LENGTH },
    true,
    ['encrypt', 'decrypt'],
  );
}

/**
 * データを暗号化
 */
export async function encrypt(
  data: string,
  key: CryptoKey,
): Promise<{ encrypted: string; iv: string }> {
  const crypto = getCrypto();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: DEFAULT_ALGORITHM, iv },
    key,
    textToBuffer(data),
  );

  return {
    encrypted: bufferToBase64(encrypted),
    iv: bufferToBase64(iv.buffer as ArrayBuffer),
  };
}

/**
 * データを復号
 */
export async function decrypt(
  encryptedBase64: string,
  ivBase64: string,
  key: CryptoKey,
): Promise<string> {
  const crypto = getCrypto();
  const encrypted = base64ToBuffer(encryptedBase64);
  const iv = base64ToBuffer(ivBase64);

  const decrypted = await crypto.subtle.decrypt(
    { name: DEFAULT_ALGORITHM, iv },
    key,
    encrypted,
  );

  return bufferToText(decrypted);
}

/**
 * マスターキーをパスコード鍵でラップ（暗号化）
 */
export async function wrapMasterKey(
  masterKey: CryptoKey,
  wrappingKey: CryptoKey,
): Promise<{ encrypted: string; iv: string }> {
  const crypto = getCrypto();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey('raw', masterKey, wrappingKey, {
    name: DEFAULT_ALGORITHM,
    iv,
  });

  return {
    encrypted: bufferToBase64(wrapped),
    iv: bufferToBase64(iv.buffer as ArrayBuffer),
  };
}

/**
 * ラップされたマスターキーを復号
 */
export async function unwrapMasterKey(
  encryptedBase64: string,
  ivBase64: string,
  unwrappingKey: CryptoKey,
): Promise<CryptoKey> {
  const crypto = getCrypto();
  const wrapped = base64ToBuffer(encryptedBase64);
  const iv = base64ToBuffer(ivBase64);

  return crypto.subtle.unwrapKey(
    'raw',
    wrapped,
    unwrappingKey,
    { name: DEFAULT_ALGORITHM, iv },
    { name: DEFAULT_ALGORITHM, length: DEFAULT_KEY_LENGTH },
    true,
    ['encrypt', 'decrypt'],
  );
}

export function generateSalt(): string {
  const crypto = getCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return bufferToBase64(salt.buffer as ArrayBuffer);
}

export async function exportKeyToBase64(key: CryptoKey): Promise<string> {
  const crypto = getCrypto();
  const exported = await crypto.subtle.exportKey('raw', key);
  return bufferToBase64(exported);
}

export async function importKeyFromBase64(base64: string): Promise<CryptoKey> {
  const crypto = getCrypto();
  const buffer = base64ToBuffer(base64);
  return crypto.subtle.importKey('raw', buffer, DEFAULT_ALGORITHM, true, [
    'encrypt',
    'decrypt',
  ]);
}
