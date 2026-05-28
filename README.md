# @ciderjs/e2ee

Web Crypto API（AES-GCM & PBKDF2）をベースにした、ブラウザおよびモダンなNode.js環境向けの軽量で安全なエンドツーエンド暗号化（E2EE）ライブラリです。

外部依存関係は一切なく（Zero-dependency）、TypeScriptの型定義をネイティブでサポートしています。

## 🚀 特徴

* **ゼロ依存 (Zero Dependencies):** ブラウザ標準の Web Crypto API のみを使用。
* **堅牢な暗号化アルゴリズム:** データの暗号化には `AES-GCM (256-bit)`、パスコードからの鍵導出には `PBKDF2 (SHA-256, 300,000 iterations)` を採用。
* **デュアルパッケージサポート:** `tsdown` により、ESM と CJS の両方の環境に向けて最適にビルド。
* **高レベル・低レベルAPIの双方を提供:** 状態を管理する `E2EEVault` クラスと、ステートレスな暗号化関数群のどちらでも利用可能。

---

## 📦 インストール

```bash
npm install @ciderjs/e2ee

# または

yarn add @ciderjs/e2ee
pnpm add @ciderjs/e2ee
```

---

## 🛠 クイックスタート (`E2EEVault` の使用例)

フロントエンドの状態管理（React ContextやVueのストアなど）と親和性の高い高レベルAPIです。

### 1. 新規セットアップ（初期化）

ユーザーがパスコードを設定した際、マスターキーを生成してパスコードで暗号化（ラップ）します。

```typescript
import { E2EEVault } from '@ciderjs/e2ee';

const vault = new E2EEVault();

// パスコードから初期設定を実行
const { salt, masterKeyEncrypted, masterKeyIv } = await vault.setup('my-secure-password');

// ⚠️ 上記の `salt`, `masterKeyEncrypted`, `masterKeyIv` は
// 復号に必要となるため、サーバーのデータベース等に保存してください。
```

### 2. 再ログイン・復号の有効化（アンロック）

保存された情報を元に、パスコードを使ってマスターキーを復号します。

```typescript
const vault = new E2EEVault();

const isUnlocked = await vault.unlock(
  'my-secure-password', // ユーザーが入力したパスコード
  savedSalt,
  savedMasterKeyEncrypted,
  savedMasterKeyIv
);

if (isUnlocked) {
  console.log('ボールトのアンロックに成功しました！');
}
```

### 3. データの暗号化と復号

アンロックされた状態であれば、データの暗号化・復号が自由に行えます。

```typescript
// 暗号化
const { encrypted, iv } = await vault.encryptData('極秘のメッセージ');
// encrypted: "dGhpcyBpcyBhIHNlY3JldA==" (Base64)
// iv: "YWJjZGVmZ2hpamtsbW5vcA==" (Base64)

// 復号
const originalText = await vault.decryptData(encrypted, iv);
console.log(originalText); // -> "極秘のメッセージ"
```

---

## ⚛️ Reactとの統合例（Context API）

本パッケージ自体は特定のUIフレームワークに依存していませんが、Reactアプリケーションに導入する場合は、以下のようにアプリケーション側で **Context API** と **カスタムフック** を組み合わせることで、安全かつクリーンに暗号化セッションを管理できます。

### 1. Context & Provider の作成 (`src/contexts/VaultContext.tsx`)

```tsx
import React, { createContext, useContext, useState, useMemo, ReactNode } from 'react';
import { E2EEVault } from '@ciderjs/e2ee';

interface VaultContextType {
  isUnlocked: boolean;
  setupVault: (passcode: string) => Promise<{ salt: string; masterKeyEncrypted: string; masterKeyIv: string }>;
  unlockVault: (passcode: string, salt: string, encryptedMasterKey: string, masterKeyIv: string) => Promise<boolean>;
  lockVault: () => void;
  encryptText: (text: string) => Promise<{ encrypted: string; iv: string }>;
  decryptText: (encryptedText: string, iv: string) => Promise<string>;
}

const VaultContext = createContext<VaultContextType | null>(null);

export const VaultProvider = ({ children }: { children: ReactNode }) => {
  // コンポーネントの再レンダリングを跨いで同一インスタンスを保持
  const vault = useMemo(() => new E2EEVault(), []);
  // クラス内部の状態（鍵の有無）をReactのStateと同期させる
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);

  const setupVault = async (passcode: string) => {
    const result = await vault.setup(passcode);
    setIsUnlocked(true);
    return result;
  };

  const unlockVault = async (passcode: string, salt: string, encryptedMasterKey: string, masterKeyIv: string) => {
    const success = await vault.unlock(passcode, salt, encryptedMasterKey, masterKeyIv);
    setIsUnlocked(success);
    return success;
  };

  const lockVault = () => {
    vault.lock();
    setIsUnlocked(false);
  };

  const encryptText = async (text: string) => {
    return await vault.encryptData(text);
  };

  const decryptText = async (encryptedText: string, iv: string) => {
    return await vault.decryptData(encryptedText, iv);
  };

  return (
    <VaultContext.Provider value={{ isUnlocked, setupVault, unlockVault, lockVault, encryptText, decryptText }}>
      {children}
    </VaultContext.Provider>
  );
};

export const useVault = () => {
  const context = useContext(VaultContext);
  if (!context) throw new Error('useVault must be used within a VaultProvider');
  return context;
};
```

### 2. コンポーネントでの利用例 (`src/components/SecretForm.tsx`)

```tsx
import React, { useState } from 'react';
import { useVault } from '../contexts/VaultContext';

export function SecretForm() {
  const { isUnlocked, unlockVault, lockVault, encryptText } = useVault();
  const [passcode, setPasscode] = useState('');
  const [text, setText] = useState('');

  // 擬似データ（実際はDBから取得）
  const mockSavedKey = { salt: 'xxx', masterKeyEncrypted: 'yyy', masterKeyIv: 'zzz' };

  if (!isUnlocked) {
    return (
      <div>
        <input type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
        <button onClick={() => unlockVault(passcode, mockSavedKey.salt, mockSavedKey.masterKeyEncrypted, mockSavedKey.masterKeyIv)}>
          アンロック
        </button>
      </div>
    );
  }

  return (
    <div>
      <button onClick={lockVault}>ロック（ログアウト）</button>
      <input type="text" value={text} onChange={(e) => setText(e.target.value)} />
      <button onClick={async () => console.log(await encryptText(text))}>暗号化して送信</button>
    </div>
  );
}
```

---

## 🧩 低レベルAPI (関数ベースの利用)

状態を持たずに、単発で暗号化ルーチンを実行したい場合は、コア関数を直接インポートして使用できます。

```typescript
import { deriveKeyFromPasscode, encrypt, decrypt } from '@ciderjs/e2ee';

// 1. パスコードから一時的な鍵を導出
const cryptoKey = await deriveKeyFromPasscode('passcode123', 'random-salt-string');

// 2. 暗号化
const { encrypted, iv } = await encrypt('ハローワールド', cryptoKey);

// 3. 復号
const decrypted = await decrypt(encrypted, iv, cryptoKey);
```

---

## 📖 API リファレンス

### `E2EEVault` クラス

| メソッド / プロパティ | 引数 | 戻り値 | 説明 |
| :--- | :--- | :--- | :--- |
| `setup(passcode)` | `string` | `Promise<SetupResult>` | 新しいマスターキーとソルトを生成し、パスコードでラップして返す。 |
| `unlock(passcode, salt, encMasterKey, iv)` | `string, string, string, string` | `Promise<boolean>` | パスコードを用いてマスターキーを復号し、インスタンスを活性化する。 |
| `encryptData(text)` | `string` | `Promise<{ encrypted: string; iv: string }>` | 活性化されたマスターキーでテキストを暗号化する。 |
| `decryptData(encrypted, iv)` | `string, string` | `Promise<string>` | 活性化されたマスターキーでテキストを復号する。 |
| `lock()` | なし | `void` | メモリ上のマスターキーを破棄し、ロック状態にする。 |
| `isUnlocked()` | なし | `boolean` | 現在アンロックされているかどうかを返す。 |

---

## 🛠 開発とテスト

プロジェクトへの貢献やローカルでの動作確認手順です。

### ビルド

`tsdown` を使用して、`dist/` ディレクトリに ESM/CJS パッケージと型定義（`.d.ts`）を出力します。

```bash
pnpm run build
```

### テストの実行

`vitest` を使用して単体テストおよび統合テストを実行します（Node.js環境の Web Crypto API を使用するため、Polyfill は不要です）。

```bash

# 一発実行

pnpm test

# ウォッチモード（開発時）

pnpm test:watch
```

---

## 🔒 セキュリティ上の考慮事項

* **パスコードの強度:** 本ライブラリは `PBKDF2` でストレッチングを行っていますが、総当たり攻撃に対する耐性はユーザーが設定するパスコードの強度に依存します。
* **メモリ管理:** `vault.lock()` を呼び出すことで、メモリ上の鍵（`CryptoKey`）への参照をクリアできますが、JavaScriptのガベージコレクションのタイミングを厳密に制御することはできません。機密性の高い画面のコンポーネントがアンマウントされる際は、明示的に `.lock()` を呼び出すことを推奨します。

---

## 📄 ライセンス

MIT License
