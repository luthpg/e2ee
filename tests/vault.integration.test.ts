import { describe, expect, it } from 'vitest';
import { E2EEVault } from '../src/index';

describe('E2EE 一連のユースケース (統合テスト)', () => {
  it('新規登録から、データの暗号化、別端末（別インスタンス）での復号までのライフサイクル', async () => {
    const userPasscode = 'my-strong-passcode-123';
    const originalSecret = '秘密にしたいメモ: 銀行の暗証番号はxxxx';

    // ----------------------------------------------------
    // 1. 初回セットアップ（ユーザーがパスコードを決めてアカウント作成する想定）
    // ----------------------------------------------------
    const clientA = new E2EEVault();
    const setupResult = await clientA.setup(userPasscode);

    // データベース等に保存が必要な情報が返ってくることを確認
    expect(setupResult.salt).toBeDefined();
    expect(setupResult.masterKeyEncrypted).toBeDefined();
    expect(setupResult.masterKeyIv).toBeDefined();
    expect(clientA.isUnlocked()).toBe(true);

    // ClientAでデータを暗号化してみる
    const cipherText = await clientA.encryptData(originalSecret);
    expect(cipherText.encrypted).not.toBe(originalSecret);

    // ----------------------------------------------------
    // 2. 別端末や再ログインの再現（保存された情報を元にアンロック）
    // ----------------------------------------------------
    const clientB = new E2EEVault();
    expect(clientB.isUnlocked()).toBe(false); // 最初はロック状態

    const unlockSuccess = await clientB.unlock(
      userPasscode,
      setupResult.salt,
      setupResult.masterKeyEncrypted,
      setupResult.masterKeyIv,
    );

    expect(unlockSuccess).toBe(true);
    expect(clientB.isUnlocked()).toBe(true);

    // ----------------------------------------------------
    // 3. アンロックされた別インスタンスで正しく復号できるか検証
    // ----------------------------------------------------
    const decryptedSecret = await clientB.decryptData(
      cipherText.encrypted,
      cipherText.iv,
    );
    expect(decryptedSecret).toBe(originalSecret);
  });

  it('間違ったパスコードを入力した場合、アンロックに失敗し暗号化データにアクセスできないこと', async () => {
    const correctPasscode = 'correct-password';
    const wrongPasscode = 'wrong-password';

    const vault = new E2EEVault();
    const setupResult = await vault.setup(correctPasscode);

    // 別のインスタンスで間違ったパスコードを入力
    const intruderVault = new E2EEVault();
    const unlockResult = await intruderVault.unlock(
      wrongPasscode,
      setupResult.salt,
      setupResult.masterKeyEncrypted,
      setupResult.masterKeyIv,
    );

    // アンロックは失敗（false）し、ステータスもlockedのままであること
    expect(unlockResult).toBe(false);
    expect(intruderVault.isUnlocked()).toBe(false);

    // ロックされた状態で復号を試みるとエラーになること
    await expect(
      intruderVault.decryptData('some-data', 'some-iv'),
    ).rejects.toThrow('Vault is locked. Call unlock() first.');
  });

  it('明示的に lock() を呼んだ場合、即座に秘密鍵へのアクセスが断たれること', async () => {
    const vault = new E2EEVault();
    await vault.setup('passcode');

    expect(vault.isUnlocked()).toBe(true);

    // ロックする
    vault.lock();

    expect(vault.isUnlocked()).toBe(false);
    await expect(vault.encryptData('hoge')).rejects.toThrow();
  });
});
