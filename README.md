# Tips_SE iPad版（PWA）

デスクトップ版 Tips_SE の iPad 版。**ブラウザではなくホーム画面アプリ**として動作する PWA。
WebAudio で「全音源を事前デコードして常駐 → 即発音」というデスクトップ版の低遅延思想を移植している。

## なぜ PWA か
Apple費用ゼロ・Mac無しの条件では、実機ネイティブ(Swift/Flutter)は配信・署名・開発のいずれも不可。
PWA ならホーム画面から全画面起動でき（ブラウザ枠が出ない＝見た目はアプリ）、費用ゼロ・Mac不要で
iPad に配備できる。WebAudio の事前デコード再生で ONJO の 2秒ラグは再現しない。

## v1 でできること（MVP）
- パッドグリッド（タッチ最適化・番号付き）。タップで再生／もう一度タップで停止（トグル）
- 音源の割当: 編集モードで空パッドをタップ →「音源を選択」で Files/iCloud から選択
- パッドごとに 音量フェーダー / ループ / 排他再生 / フェードイン・アウト / 表示名
- 全停止（フェード付き）、マスター音量
- **音源とプリセットを IndexedDB に保存** → アプリを閉じても次回復元（オフライン動作）
- ホーム画面アプリ化（manifest + Service Worker）

## 使い方
1. アプリを開き、**画面を1回タップ**して開始（iOSのオーディオ解錠＋音源読み込み）
2. **✎ 編集** をON → 空パッドをタップ →「音源を選択…」で割り当て。設定（音量/ループ/フェード等）も同じ画面で
3. 編集をOFF → パッドをタップで再生／停止。**■ 全停止** で一括停止
4. **⚙** から 行・列数や全停止フェードを変更

## iPad へのインストール（GitHub Pages 経由）
1. このフォルダを GitHub Pages（無料・HTTPS）で公開
2. iPad の Safari で公開URLを開く
3. 共有 →「ホーム画面に追加」→ アプリアイコンから全画面起動
※ PWAインストールには HTTPS 配信が必須（一度入ればオフラインで起動可能）

## まだ無いもの（後続フェーズ）
- 戯曲PDFビューア（連続スクロール）＋ 音出しスタンプ ＋ きっかけメモ
- レベルメーター（L+R統合）
- 外付けキーボード割当

## 構成
```
Tips_SE_iPad/
├─ index.html
├─ styles.css
├─ js/engine.js     WebAudio 低遅延ミキサー（事前デコード＋常駐）
├─ js/storage.js    IndexedDB（音源Blob・プリセット）
├─ js/app.js        UI・パッドグリッド・配線
├─ manifest.webmanifest
├─ sw.js            Service Worker（アプリシェルをキャッシュ）
└─ icons/           PWAアイコン
```

## 開発（ローカルプレビュー）
ESモジュール/Service Worker は file:// では動かないため、HTTPで配信する:
```
python -m http.server 8137 --directory .
```
ブラウザで http://localhost:8137/ を開く。
（Service Worker が古いJSをキャッシュするため、変更が反映されない時はDevToolsで
 Application → Service Workers を Unregister、または Clear storage）

## 技術
Vanilla JS / WebAudio API / IndexedDB / Service Worker（PWA）。ビルド不要・依存ゼロ。
