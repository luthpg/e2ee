import {
  decrypt,
  deriveKeyFromPasscode,
  encrypt,
  generateMasterKey,
  generateSalt,
  unwrapMasterKey,
  wrapMasterKey,
} from './core';

export * from './core';
export * from './utils';

/**
 * 状態を持つ高レベルAPI
 */
export class E2EEVault {
  private masterKey: CryptoKey | null = null;

  /**
   * 新しいボールトをセットアップ（初期化時）
   */
  async setup(passcode: string) {
    const salt = generateSalt();
    const wrappingKey = await deriveKeyFromPasscode(passcode, salt);
    this.masterKey = await generateMasterKey();

    const wrapped = await wrapMasterKey(this.masterKey, wrappingKey);
    return {
      salt,
      masterKeyEncrypted: wrapped.encrypted,
      masterKeyIv: wrapped.iv,
    };
  }

  /**
   * 既存のマスターキーをアンロック
   */
  async unlock(
    passcode: string,
    salt: string,
    encryptedMasterKey: string,
    masterKeyIv: string,
  ): Promise<boolean> {
    try {
      const wrappingKey = await deriveKeyFromPasscode(passcode, salt);
      this.masterKey = await unwrapMasterKey(
        encryptedMasterKey,
        masterKeyIv,
        wrappingKey,
      );
      return true;
    } catch {
      this.masterKey = null;
      return false;
    }
  }

  /**
   * データの暗号化
   */
  async encryptData(text: string) {
    if (!this.masterKey)
      throw new Error('Vault is locked. Call unlock() first.');
    return encrypt(text, this.masterKey);
  }

  /**
   * データの復号
   */
  async decryptData(encryptedText: string, iv: string) {
    if (!this.masterKey)
      throw new Error('Vault is locked. Call unlock() first.');
    return decrypt(encryptedText, iv, this.masterKey);
  }

  isUnlocked(): boolean {
    return this.masterKey !== null;
  }

  lock() {
    this.masterKey = null;
  }
}
