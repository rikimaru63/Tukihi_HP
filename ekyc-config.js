/**
 * ProTech ID Checker 接続設定
 *
 * 初期状態は安全なデモモードです。
 * ショーケース社から「株式会社つきひの公開URL用」として発行されたタグだけを設定してください。
 * 参照元ページ用の既存タグを転用してはいけません。
 */
window.TSUKIHI_EKYC_CONFIG = Object.freeze({
  mode: "mock",

  // 例: https://app.protechidchecker.com/apps/orgXXXX
  // Showcase社からつきひ用に発行された値を設定します。
  scriptUrl: "",

  // ProTech ID Checkerの完了イベントを待つ上限（ミリ秒）
  loadTimeoutMs: 10000,
});
