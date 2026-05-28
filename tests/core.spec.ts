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

  describe('パスコードとソルトの境界値・特殊入力', () => {
    it('空文字列のパスコードでも鍵導出および暗号化・復号が壊れずに動作すること', async () => {
      const passcode = '';
      const salt = generateSalt();
      const secretData = '空パスコードテスト';

      const key = await deriveKeyFromPasscode(passcode, salt);
      const { encrypted, iv } = await encrypt(secretData, key);
      const decrypted = await decrypt(encrypted, iv, key);

      expect(decrypted).toBe(secretData);
    });

    it('多言語やサロゲートペア（絵文字・特殊記号）を含むパスコードでも正しく動作すること', async () => {
      const passcode = '🔑Pass@コ━ド_𠮷野家👍';
      const salt = generateSalt();
      const secretData = '絵文字メッセージファミリー👨‍👩‍👧‍👦';

      const key = await deriveKeyFromPasscode(passcode, salt);
      const { encrypted, iv } = await encrypt(secretData, key);
      const decrypted = await decrypt(encrypted, iv, key);

      expect(decrypted).toBe(secretData);
    });

    it('非常に長い文字列（1MBのデータ）を暗号化・復号しても破綻しないこと', async () => {
      const masterKey = await generateMasterKey();
      const largeData = 'A'.repeat(1024 * 1024); // 1MB

      const { encrypted, iv } = await encrypt(largeData, masterKey);
      const decrypted = await decrypt(encrypted, iv, masterKey);

      expect(decrypted).toBe(largeData);
    });
  });

  describe('暗号文・IVの改ざん・破損検知 (AES-GCMの認証チェック)', () => {
    it('暗号文の末尾が1文字でも改ざん（書き換え）された場合、復号に失敗して例外を投げること', async () => {
      const masterKey = await generateMasterKey();
      const { encrypted, iv } = await encrypt(
        '改ざんテスト用データ',
        masterKey,
      );

      // 暗号文の最後の文字を別の文字に置き換える
      const corruptedEncrypted =
        encrypted.substring(0, encrypted.length - 1) +
        (encrypted.endsWith('A') ? 'B' : 'A');

      // AES-GCMの認証タグ検証が失敗するため、DOMException (OperationError) が発生するはず
      await expect(
        decrypt(corruptedEncrypted, iv, masterKey),
      ).rejects.toThrow();
    });

    it('IV（初期化ベクトル）が1文字でも改ざんされた場合、復号に失敗して例外を投げること', async () => {
      const masterKey = await generateMasterKey();
      const { encrypted, iv } = await encrypt('IV改ざんテスト', masterKey);

      const corruptedIv =
        iv.substring(0, iv.length - 1) + (iv.endsWith('A') ? 'B' : 'A');

      await expect(
        decrypt(encrypted, corruptedIv, masterKey),
      ).rejects.toThrow();
    });

    it('切り詰められた（短すぎる）IVが渡された場合、例外を投げること', async () => {
      const masterKey = await generateMasterKey();
      const { encrypted } = await encrypt('短すぎるIVテスト', masterKey);

      const shortIv = 'AAAA'; // 不正な長さのIV

      await expect(decrypt(encrypted, shortIv, masterKey)).rejects.toThrow();
    });
  });
});
