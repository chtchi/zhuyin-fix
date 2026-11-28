# 注音救星 Zhuyin Fix

忘記切注音輸入法的時候，這個工具可以讓你一鍵把打完的英文亂碼轉換成注音輸入法的中文。
不用刪掉重打，只要在 Chrome 裡就能用！

## 安裝（開發者模式）

1. Chrome 開 `chrome://extensions`，打開右上角「開發人員模式」
2. 「載入未封裝項目」→ 選這個專案的 `extension/` 資料夾

## 用法

- **選取亂碼 → Alt+Z**（或右鍵 →「轉成注音中文」）
- **沒選取**：直接按 Alt+Z，會自動抓游標前面的亂碼（`hello su3cl3` 只會轉 `su3cl3`）
- **英文單字保留原樣**：自動偵測是否有合法英文單字，如果有就不會轉換。
- 提供選字面板：`Tab`（或 `↓`）直接換成下一個候選字、`Shift+Tab`（或 `↑`）換回上一個、`←→` 換詞、`Enter`/`Esc` 完成；打其他字會自動關掉面板
- `Ctrl+Z` 可以復原成原本的英文
- 改快捷鍵：`chrome://extensions/shortcuts`

<!-- ## 網頁版

`web/` 是貼上亂碼轉換的單頁網頁版，和擴充功能共用同一個引擎與詞庫。
改了引擎或詞庫之後執行 `node tools/build-web.mjs` 重建（會把 `extension/engine.js` 內嵌進 `web/index.html`，並複製 `dict.json`、`bigram.json`）。

## 架構

```
extension/
  engine.js      按鍵→注音解析、Viterbi 選字、候選字（純 JS，Node 也能跑）
  background.js  載入詞庫、處理快捷鍵/右鍵選單
  content.js     抓取/取代輸入框文字、選字面板（Shadow DOM）
  popup.*        測試用小視窗
  dict.json      由 tools/build-dict.mjs 產生
tools/
  build-dict.mjs           從小麥注音資料產生 dict.json
  mcbopomofo-data-src/     小麥注音原始詞庫與詞頻（MIT）
test/
  run.mjs + sentences.txt  準確度測試：node test/run.mjs
  mixed.mjs                中英混合測試：node test/mixed.mjs
  e2e.mjs                  Playwright 端對端測試（需要另外裝 playwright）
```

選字方法：把每個連續片段的所有詞典詞彙排成網格，用詞頻加上「相鄰字搭配」（字的 bigram PMI）
做 beam search 找最佳句子。詞頻部分與小麥注音的 Gramambular 引擎相同概念；上下文統計見 `tools/corpus/`。

準確度（沒用來統計或調參數的句子，逐字正確率）：口語句 91.8% → 93.9%，維基句 88.4% → 91.6%。 -->

## 已知限制

- 只支援標準（大千）鍵盤配置
- Google Docs 用自己畫的畫布，不能直接取代（可以在 Docs 裡選取後用右鍵，結果會複製到剪貼簿——待做）
- 上下文只看相鄰的字，「程式/城市」這種前後字幫不上忙的還是會選錯，需要用 Tab 手動換（刻意不記住選字：同一個音在不同語境要用不同字，例如「試試看」和「是這樣」）

## 授權

上下文統計（`bigram.json`）由中文維基百科（CC BY-SA 4.0）與 Mozilla Common Voice 台灣華語句子（CC0）計算而來，見 `extension/DATA-SOURCES.txt`。

詞庫資料來自 [McBopomofo 小麥注音](https://github.com/openvanilla/McBopomofo)，MIT License，
見 `tools/mcbopomofo-data-src/LICENSE`。
