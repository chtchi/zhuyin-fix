# 注音救星 Zhuyin Fix

忘記切注音、打出 `5k4g4j;4ru4fu, gj bj4z83`？選起來按 **Alt+Z** → 「這是忘記切輸入法」。

全部在本機運算，不會把你打的字送到任何伺服器。

## 安裝（開發者模式）

1. Chrome 開 `chrome://extensions`，打開右上角「開發人員模式」
2. 「載入未封裝項目」→ 選這個專案的 `extension/` 資料夾
3. **已經開著的分頁要重新整理**才會生效

## 用法

- **選取亂碼 → Alt+Z**（或右鍵 →「轉成注音中文」）
- **沒選取**：直接按 Alt+Z，會自動抓游標前面的亂碼（`hello su3cl3` 只會轉 `su3cl3`）
- **英文單字保留原樣**：`su3ul4eo3ji3 access 8 ` → 「你要給我 access 啊」
  - 拆不成合法注音的字（`access`、`hello`）、有大寫、網址、email 都保留
  - `up`、`no`、`i` 這種剛好也是合法注音的短字，看旁邊：旁邊是英文就當英文
- 轉完會跳出選字面板：`←→` 選詞、`1–9` 選字、`↑↓` 翻頁、`Enter` 確定、`Esc` 關閉
- `Ctrl+Z` 可以復原成原本的英文
- 你選過的字會被記住，下次優先
- 改快捷鍵：`chrome://extensions/shortcuts`
- 點擴充圖示可以貼亂碼測試

## 架構

```
extension/
  engine.js      按鍵→注音解析、Viterbi 選字、候選字（純 JS，Node 也能跑）
  background.js  載入詞庫、處理快捷鍵/右鍵選單、記住使用者選字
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

選字方法：把每個連續片段的所有詞典詞彙排成網格，用 unigram 詞頻做 Viterbi 找最佳路徑，
與小麥注音的 Gramambular 引擎相同概念。

## 已知限制

- 只支援標準（大千）鍵盤配置
- Google Docs 用自己畫的畫布，不能直接取代（可以在 Docs 裡選取後用右鍵，結果會複製到剪貼簿——待做）
- 只看單詞詞頻，「再/在」「程式/城市」這種要靠上下文的會選錯，需要手動改一次（之後會記住）
- 選字面板開著時，數字鍵會被拿來選字

## 授權

詞庫資料來自 [McBopomofo 小麥注音](https://github.com/openvanilla/McBopomofo)，MIT License，
見 `tools/mcbopomofo-data-src/LICENSE`。
