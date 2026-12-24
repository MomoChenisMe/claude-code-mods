# claude-code-mods

讓 Claude Code 更好讀的 mod。Claude 寫給你的話都留著，背後的工作過程收起來，用量隨時看得到。

這個 repo 就是一個 Claude Code marketplace，可以只裝一個，也可以兩個都裝。這是獨立的專案，不是 Anthropic 官方做的。

[English](README.md)

![裝了兩個 mod 的 Claude Code：Claude 寫的文字之間，工作過程收成「處理了 9 秒 · 讀 4 檔 · 執行 1 次」這樣的一行；輸入框下方是模型、effort 和用量](docs/images/overview.zh-TW.png)

## 有哪些 mod

| mod | 用途 |
|---|---|
| [tidy](tidy/README.zh-TW.md) | 把每一段工具呼叫和思考收成一行，Claude 寫給你的文字都留著 |
| [statusbar](statusbar/README.zh-TW.md) | 在輸入框下方顯示模型、effort 和用量 |

### tidy

- 每一段工作收成一行：花了多久、讀寫幾個檔案、執行幾次指令
- 點一下展開過程，再點一下收起
- Claude 工作時，那一行顯示經過的時間和目前的動作
- 你的訊息和 Claude 問你的問題都維持原樣

![點開之後：改了什麼、執行了什麼，縮排在那一行底下](tidy/docs/expanded.zh-TW.png)

### statusbar

- 上下文用了多少，以及 5 小時、7 天、Fable 的用量和重置時間
- 模型和 effort，各有一顆鈕可以打開切換選單
- 壓縮對話、繼續工作、清除對話、清空輸入框的按鈕
- 終端機不到 85 欄時，改用窄版

![輸入框下方的兩列：左邊是模型和 effort，接著是上下文、7 天、5 小時和 Fable 的用量](statusbar/docs/screenshot.png)

## 安裝

需要 Claude Code 2.1.290 以上。想裝哪一個，就在輸入框輸入那一行：

```text
/plugin install tidy --marketplace MomoChenisMe/claude-code-mods
/plugin install statusbar --marketplace MomoChenisMe/claude-code-mods
```

第一次會問要不要加入這個 marketplace，回答 `y`。範圍選 user，每個專案都會載入。

按鈕和可以點的那幾行，需要全螢幕版面：在 `settings.json` 設定 `"tui": "fullscreen"`。

要更新時，執行 `claude plugin update <mod>`，再重開 Claude Code。要移除時，執行 `claude plugin uninstall <mod>`。

## 設定

都在 `/config` 裡。

| mod | 設定 | 改變什麼 |
|---|---|---|
| tidy | Language | 那幾行字的語言：`zh-TW`（預設）或 `en` |
| statusbar | Usage bars | 百分比旁邊要不要畫進度條，預設會畫 |

## 不做的事

- tidy 不改對話內容，也不改 Claude 讀到的東西，只改畫面怎麼畫。`ctrl+o` 照樣打開完整紀錄。
- statusbar 不會為了顯示用量而花掉用量。數字是用 `claude -p /usage` 讀的，不呼叫模型。
- 不保證每一版 Claude Code 都相容。mod 的 API 還在 early access，Claude Code 改版時，mod 可能要跟著更新。

各個 mod 的已知限制和測試過的版本，寫在它自己的說明頁。

## 開發

```sh
claude plugin validate <mod>
claude plugin test <mod>
```

| 位置 | 內容 |
|---|---|
| `<mod>/.claude-plugin/plugin.json` | 名稱、版本和設定 |
| `<mod>/hooks/` | 程式 |
| `<mod>/types/` | 狀態值的型別 |
| `<mod>/tests/` | 測試 |
| `.claude-plugin/marketplace.json` | mod 清單，新增 mod 時要在這裡加一筆 |

要試自己改的版本，就從你 clone 下來的資料夾安裝。Claude Code 會直接讀工作目錄，改完執行 `/reload-plugins` 就生效：

```sh
claude plugin marketplace add <clone 下來的路徑>
claude plugin install <mod>@claude-code-mods
```

Claude Code 載入過 mod 之後，API 的型別檔會在 `<mod>/.claude-plugin/types/`（git 會忽略），這時執行 `tsc -p <mod>` 就能檢查型別。

## 授權

[MIT](LICENSE)
