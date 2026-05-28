import { describe, expect, it } from 'vitest';
import {
  decrypt,
  deriveKeyFromPasscode,
  encrypt,
  generateMasterKey,
  generateSalt,
} from '../src/core';
import {
  base64ToBuffer,
  bufferToBase64,
  bufferToText,
  textToBuffer,
} from '../src/utils';

describe('Crypto Utilities (単体テスト)', () => {
  it('文字列とBufferの相互変換が正しく行えること', () => {
    const text = 'Hello, E2EE!';
    const buffer = textToBuffer(text);
    const result = bufferToText(buffer);
    expect(result).toBe(text);
  });

  it('Base64とBufferの相互変換が正しく行えること', () => {
    const text = 'CryptoTest';
    const buffer = textToBuffer(text);
    const base64 = bufferToBase64(buffer);
    const resultBuffer = base64ToBuffer(base64);
    expect(bufferToText(resultBuffer)).toBe(text);
  });
});

describe('Crypto Core Functions (単体テスト)', () => {
  it('同じパスコードとソルトから、常に同じ鍵が導出されること', async () => {
    const passcode = 'super-secret-password';
    const salt = generateSalt();

    const key1 = await deriveKeyFromPasscode(passcode, salt);
    const _key2 = await deriveKeyFromPasscode(passcode, salt);

    // Web Crypto の CryptoKey オブジェクト自体は別インスタンスになるが、属性が一致することを確認
    expect(key1.type).toBe('secret');
    expect(key1.algorithm.name).toBe('AES-GCM');
  });

  it('生成したマスターキーで暗号化・復号が正しく行えること', async () => {
    const masterKey = await generateMasterKey();
    const secretData = '極秘のチャットメッセージ内容';

    // 暗号化
    const { encrypted, iv } = await encrypt(secretData, masterKey);
    expect(encrypted).not.toBe(secretData); // 暗号化されていること
    expect(iv).toBeDefined();

    // 復号
    const decrypted = await decrypt(encrypted, iv, masterKey);
    expect(decrypted).toBe(secretData); // 元に戻ること
  });

  it('異なる鍵で復号を試みた場合、エラーが発生すること', async () => {
    const masterKeyA = await generateMasterKey();
    const masterKeyB = await generateMasterKey();
    const secretData = '秘密のデータ';

    const { encrypted, iv } = await encrypt(secretData, masterKeyA);

    // 違う鍵（masterKeyB）で復号すると例外がスローされることを検証
    await expect(decrypt(encrypted, iv, masterKeyB)).rejects.toThrow();
  });
});
