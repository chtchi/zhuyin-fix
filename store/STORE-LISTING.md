# 注音救星：Chrome 線上應用程式商店上架資料

複製貼上用。`【 】` 裡是要填到開發人員資訊主頁哪個欄位。

---

## 【商店資訊 → 說明】

### 中文（台灣）— 主要語言

```
忘記切注音，打出「su3cl3」這種英文亂碼？選起來按 Alt+Z，馬上變回「你好」。

━━ 怎麼用 ━━
・在任何網頁的輸入框，選取打錯的亂碼，按 Alt+Z（或按右鍵 →「轉成注音中文」）
・沒有選取的話，會自動抓游標前面的亂碼
・轉換後會跳出選字列：Tab 換字、←→ 換詞、Enter 完成
・想復原就按 Ctrl+Z
・點工具列的圖示，也可以貼上亂碼轉換、一鍵複製

━━ 特色 ━━
・中英夾雜也沒問題：「5k4u;4 OK a8」→「這樣 OK 嗎」、「1; ji3 check u vu84」→「幫我 check 一下」，英文單字保留原樣
・會看上下文選字：「開會再討論」不會變成「開會在討論」
・支援標準（大千）注音鍵盤配置

━━ 隱私 ━━
・所有轉換都在你的電腦上運算，不會上傳、儲存或分析任何文字
・平常不會讀取任何網頁，只有在你按下快捷鍵或右鍵選單的那一刻，才會進入目前的分頁
・沒有廣告、沒有追蹤、不需要帳號

━━ 小提醒 ━━
・快捷鍵可以在 chrome://extensions/shortcuts 更改（例如 Alt+Z 和 NVIDIA GeForce 的覆蓋畫面衝突時）
・Google 文件等使用特殊編輯器的網站目前不支援直接取代

詞庫來自小麥注音（McBopomofo，MIT 授權）；上下文統計資料來自中文維基百科（CC BY-SA 4.0）與 Mozilla Common Voice（CC0）。
```

### English

```
Forgot to switch to Zhuyin (Bopomofo) and typed gibberish like "su3cl3"? Select it and press Alt+Z to turn it back into Traditional Chinese: 你好.

HOW TO USE
• In any text box, select the gibberish and press Alt+Z (or right-click → 轉成注音中文)
• With nothing selected, it converts the gibberish right before the cursor
• A candidate bar appears: Tab to switch characters, ←/→ to move between words, Enter to finish
• Ctrl+Z undoes the conversion
• Click the toolbar icon to paste text and convert it there

FEATURES
• Mixed Chinese and English: English words are kept as typed, e.g. "1; ji3 check u vu84" → 幫我 check 一下
• Context-aware character choice
• Standard (Dachen) Zhuyin keyboard layout

PRIVACY
• Everything runs locally on your computer. No text is uploaded, stored or analyzed.
• The extension does not read any page until you press the shortcut or use the context menu.
• No ads, no tracking, no account.

Dictionary from McBopomofo (MIT). Context statistics from Chinese Wikipedia (CC BY-SA 4.0) and Mozilla Common Voice (CC0).
```

## 【商店資訊 → 類別】

工具（Tools）

## 【商店資訊 → 圖片】

| 欄位 | 檔案 |
|---|---|
| 商店圖示 128×128 | `../extension/icon128.png` |
| 螢幕截圖 1280×800（依序上傳） | `screenshot-main.png`、`screenshot-english.png`、`screenshot-tab.png`、`screenshot-popup.png` |
| 小型宣傳圖塊 440×280 | `promo-small-440x280.png` |
| 頂端宣傳圖塊 1400×560（選填） | `promo-marquee-1400x560.png` |

---

## 【隱私權 → 單一用途說明】

```
將使用者忘記切換注音輸入法時打出的英文亂碼（例如「su3cl3」），轉換回繁體中文（「你好」）。
Converts text typed on a QWERTY layout while the user meant to type Zhuyin (Bopomofo) back into Traditional Chinese.
```

## 【隱私權 → 權限理由】

**activeTab**
```
只在使用者按下快捷鍵（Alt+Z）或點選右鍵選單時，暫時存取目前分頁，以讀取使用者選取的亂碼並替換成轉換後的中文。擴充功能平常不會存取任何網頁。
Used only when the user presses the shortcut or clicks the context menu item, to read the selected gibberish in the current tab and replace it with the converted Chinese text.
```

**scripting**
```
在使用者觸發轉換時，把轉換用的程式注入到目前分頁（搭配 activeTab），用來取代輸入框中的文字並顯示選字列。不會預先注入任何網頁。
Injects the conversion script into the current tab only when the user triggers a conversion (together with activeTab), to replace the text in the text box and show the candidate bar.
```

**contextMenus**
```
在選取文字或輸入框的右鍵選單中，提供「轉成注音中文」選項，讓不用快捷鍵的使用者也能轉換。
Adds a "轉成注音中文" item to the right-click menu on selected text and text boxes, as an alternative to the keyboard shortcut.
```

## 【隱私權 → 是否使用遠端程式碼】

```
否。所有程式碼與詞庫都包含在套件中。
No. All code and data are bundled in the package.
```

## 【隱私權 → 資料使用】

收集的資料類型：**全部不要勾**。這個擴充功能不會收集任何使用者資料。（使用者選取的文字只在本機轉換，不會傳出去，也不會儲存，所以不算「收集」。）

下面三個聲明都**勾選**：
- ☑ 我不會出售或轉移使用者資料給第三方（核准的用途除外）
- ☑ 我不會將使用者資料用於與單一用途無關的目的
- ☑ 我不會將使用者資料用於判斷信用或貸款資格

## 【隱私權 → 隱私權政策網址】

把 `PRIVACY.md`（或 `privacy.html`）放到一個公開網址，再把網址貼進來，例如：
- GitHub repo 公開後：`https://github.com/<你的帳號>/zhuyin-fix/blob/main/store/PRIVACY.md`
- 或建立一個公開的 GitHub Gist、Google Sites、Notion 公開頁面
