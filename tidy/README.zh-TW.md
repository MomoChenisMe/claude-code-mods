# tidy：把 Claude Code 的工作過程收起來

[English](README.md)

Claude 寫給你的文字都留著；文字之間的工具呼叫和思考，每一段收成一行，點一下才展開。

## 功能

### 1. 過程收成一行

Claude 寫的每一段文字都留在對話裡。夾在文字之間的工具呼叫和結果、畫在畫面上的思考內容，以及工作中送來的訊息，每一段收成一行 `› 處理了 N 秒`。

![tidy 截圖：Claude 先寫了查法，中間兩段工作各收成「› 處理了」一行，原因和最後的回覆都留著，文字開頭都標著 ✻](docs/collapsed.zh-TW.png)

- **你的訊息**：維持 Claude Code 原本的灰底樣式，tidy 不改。
- **Claude 寫的文字**：開頭的圓點換成橘色粗體的 `✻`，換行的部分縮排兩格對齊。先寫說明再做事時，說明也留著。
- 每一段的時間從前一段文字算到後一段文字，後面寫這一段做了什麼：`› 處理了 1 分 23 秒 · 讀 5 檔 · 改 2 檔 · 執行 3 次`。讀和改算的是不重複的檔案，其他算次數。有工具出錯時，時間後面加上 `1 個錯誤`。
- **問你問題時**（AskUserQuestion、批准計畫的 ExitPlanMode）：問題照原樣留在對話裡，不收進任何一段。下一段的時間從你回答之後才開始算。
- **Claude 工作中你插的話**：照原樣留在對話裡，並把過程切成前後兩段。
- 原本每輪結尾的 `Worked for …` 不再顯示，因為時間已經寫在各段的那一行。還有背景 subagent 沒跑完時的 `Waiting for 1 background agent to finish` 會留著。

### 2. 點開看過程

點 `›` 變成 `⌄`，這一段過程照原樣顯示，縮排兩格放在這一行底下。再點一次就收起來。每一段各自展開、收起。

![tidy 截圖：點開後，改了哪些檔案、執行了什麼，縮排在「⌄ 處理了」底下](docs/expanded.zh-TW.png)

展開的內容很長、捲到看不見 `⌄ 處理了` 那一行時，輸入框上方會出現一列 `⌄ 處理了 N 秒 · ⌃ 收起`。按 `⌃ 收起` 就收起這一段，並把畫面捲回它的那一行，不用自己捲回去找。捲回看得到那一行時，這一列就消失。

![tidy 截圖：捲到展開內容的中間，輸入框上方出現「⌄ 處理了 · ⌃ 收起」](docs/sticky.zh-TW.png)

### 3. 工作中顯示經過的時間與目前的動作

Claude 還在工作時，正在進行的那一段寫成 `› 處理中 N 秒 · 目前的動作`：

![tidy 截圖：工作中的標頭寫著「處理中 3 秒 · 讀取 package.json」](docs/working.zh-TW.png)

- 時間從這一段開始算（前一段文字、你插的話或你的回答之後，第一段從這一輪開始），每秒更新。這一段結束後換成 `› 處理了 N 秒`。
- 工具在跑時寫工具和參數，例如 `執行：Run the tests`、`讀取 register.tsx`。同時跑好幾個時加上「等 n 項」。
- 工具跑完後保留最近一個動作，直到下一個工具開始，或模型寫出新的思考（顯示思考的第一句）。
- 太長時截成一行。

### 4. subagent 回報卡片

回答之後才送來的 subagent 回報會讓 Claude 開始新的一輪，所以留在對話裡，畫成一行卡片：類型、任務說明，以及完成通知帶來的狀態和時間。

![tidy 截圖：subagent 的回報畫成一行卡片「◆ Explore · 整理頁尾程式 · 完成 5 秒 › 回報」](docs/card.zh-TW.png)

點一下這一列，回報全文縮排兩格展開在底下（Claude Code 會替展開的這一則加上淺灰底）；再點一下收起。subagent 失敗或被停止時，`◆` 和狀態是紅色。

![tidy 截圖：點一下卡片，回報全文縮排兩格展開在底下](docs/report.zh-TW.png)

卡片在 auto mode 才會出現：這時 subagent 會把回報當成一則訊息送進對話。其他權限模式和 `fork` 型 subagent 的回報夾在完成通知裡交給 Claude，沒有卡片：通知照樣收起來（見下一節），結果看 Claude 接下來的回答。

### 5. 其他一起收起來的列

- 執行中指令下方的 `(ctrl+b to run in background)` 提示。
- 工作中送來的 subagent 回報（`Message from @…`），收進那時候的那一段過程。
- 背景工作完成的通知（`Agent "…" finished`、`Background command "…" completed`）：工作中送來的收進那時候的那一段；回答之後才送來的，收進開這個工作的那一段。

## 需求

- Claude Code 2.1.290 以上（以 2.1.291、2.1.292、2.1.354、2.1.357、2.1.358 測試）。mod 的 API 目前是 early access，Claude Code 改版時，這個 mod 可能要跟著更新。
- 用滑鼠點 `›` 展開需要 Claude Code 的全螢幕版面（settings.json 的 `"tui": "fullscreen"`）。沒開全螢幕時，過程一樣會收起來，只是點了沒有反應。

## 安裝

在 Claude Code 的輸入框輸入：

```
/plugin install tidy --marketplace MomoChenisMe/claude-code-mods
```

第一次會問要不要加入 `github:MomoChenisMe/claude-code-mods` 這個 marketplace，回答 `y`；範圍選 user，每個專案都會載入。

不想用時，執行 `/plugin` 把 tidy 停用，畫面就恢復原樣。

## 設定

- **language**（預設 `zh-TW`）：標頭、卡片與收起鈕的語言，可以改成 `en`。在 `/config` 找到 tidy 的 Language 切換；安裝時的設定畫面也能改。

## 已知限制

- 只整理載入 tidy 之後的對話：載入前就在畫面上的列維持原樣。
- `--resume`、`/resume`、`/branch` 之後，最近 100 輪會照樣收合（工作特別多時會少一些）。tidy 為此在對話紀錄檔裡每輪多存一份摘要：列的 id、時間，以及檔案路徑的指紋，不含內容，也不會送給模型。0.5.0 之前的對話沒有這份摘要，接回後維持原樣；subagent 回報卡片接回後也恢復成 Claude Code 原本的樣子。
- 權限詢問、問答視窗、斜線指令的輸出照常顯示。
- 同時開好幾個 subagent 時，Claude Code 把它們畫成一列 `N background agents launched`。這一列 mod 畫不到，收不起來；這種段落的 `› 處理了` 會畫在緊接著的文字上面。
- 離開一陣子回來時出現的 `※ recap:` 摘要也是 Claude Code 自己畫的，收不起來。不想看可以在 `/config` 關掉 recap。
- 只改畫面：對話紀錄與模型讀到的內容都不變。`ctrl+o` 打開的完整紀錄照樣列出每個工具呼叫和結果，只有一個例外：點開過裡面某一列（例如被截斷的輸出）、又收起來的那一段，在完整紀錄裡也是收著的，按它的 `›` 就能展開。

## 開發

```bash
claude plugin validate tidy
claude plugin test tidy
```

本機開發方式見 [repo 的 README](../README.zh-TW.md#開發)。
