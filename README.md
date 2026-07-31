# SHOWCASE One 法人サイト一体型プロトタイプ

SHOWCASEの法人サイトTOPを入口に、SIMサービス「SHOWCASE One」の説明から発行申込み、重要事項への同意、本人確認までを一つの体験にした試作です。社名、ロゴ、サービス名はヒアリング前のデザイン検証用仮案です。

公開デモ：<https://rikimaru63.github.io/Tukihi_HP/>

## 実装済み

- SHOWCASEの仮ロゴとブランドシステム
- 法人サイトTOPとSIM発行導線を一体化
- スクロールに連動するSIMカードの3Dモーション
- 個人向けSIMの申込み
- 申込情報入力 → 重要事項確認 → eKYC → 受付完了
- PC／スマートフォン対応
- 入力チェック、フォーカス表示、キーボード操作、動きを減らす設定への対応
- `ProTech ID Checker` の本番タグを読み込める接続口
- GitHub ActionsによるGitHub Pages自動公開

初期設定は安全な `mock` モードです。入力内容や撮影データは保存・送信されません。実在する個人情報は入力しないでください。

## ローカル確認

```powershell
python -m http.server 4173
```

ブラウザで <http://localhost:4173/> を開きます。

## ProTech ID Checkerへの接続

eKYC提供元から「SHOWCASEの本番URL用」として発行されたタグを受領後、`ekyc-config.js` を切り替えます。

```js
window.SHOWCASE_EKYC_CONFIG = Object.freeze({
  mode: "live",
  scriptUrl: "https://app.protechidchecker.com/apps/orgXXXX",
  loadTimeoutMs: 10000,
});
```

他法人用のタグは、利用元URL、完了URL、契約テナント、課金先などに紐づくため転用できません。

## 本番化に必要なもの

- SHOWCASEの正式な会社情報、ブランド素材、SIMプラン・料金
- 正式な申込項目と業務フロー
- 正式な重要事項説明書、利用規約、個人情報の取扱い
- eKYC提供元が発行する専用タグとテスト環境
- 完了URL、受付ID・審査結果の受取方法
- 申込情報を保存する場合のバックエンド、暗号化、権限管理、監査ログ
- エラー、離脱、再申請、審査NG時の運用
- スマートフォン実機でのカメラ・IC認証テスト

## ファイル

- `index.html` — 法人サイトTOPと申込フロー
- `styles.css` — デザイン、スクロールモーション、レスポンシブ対応
- `app.js` — 画面操作、入力チェック、eKYCタグ読込み、完了処理
- `ekyc-config.js` — `mock` / `live` 接続設定
- `.github/workflows/deploy-pages.yml` — GitHub Pages自動デプロイ

## 注意

掲載中の会社情報、サービス説明、重要事項説明書は画面確認用の仮内容です。契約条件を表すものではなく、そのまま本番利用できません。
