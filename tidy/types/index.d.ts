// 一輪裡依序出現的列：模型寫的一段文字、畫在畫面上的思考內容（列 id 與內文指紋）、一次工具呼叫（tool_use id），
// 一輪進行中送進來的訊息（note：subagent 的回報、背景工作完成的通知；列 id），或你在這時插的話（said）。
// key 是 null：記下時還沒有內文。舊版記下的列沒有 key。agents：這次呼叫的工具全是 Agent；ask：全是問你的
// 工具（AskUserQuestion、ExitPlanMode），answeredAt 是你回答的時間。errors：出錯的呼叫數。did：每個呼叫的類別，
// 讀檔與改檔後面接路徑的指紋。at：記下的時間（epoch 毫秒）。舊版記下的列沒有 did、at。
export type Row =
  | { kind: 'text'; id: string; key?: string | null; at?: number }
  | { kind: 'thought'; id: string; key: string; at?: number }
  | { kind: 'tools'; ids: string[]; did?: string[]; agents?: true; ask?: true; answeredAt?: number; errors?: number; at?: number }
  | { kind: 'note' | 'said'; id: string; at?: number }

// 一次工具呼叫的類別：標頭上「讀 5 檔 · 執行 3 次」照它數。
export type Did = 'read' | 'edit' | 'run' | 'search' | 'web' | 'agent' | 'other'

// 一個正在跑的工具呼叫，與它在標頭上的說明（「讀取 register.tsx」）。
export type Step = { id: string; label: string }

export type Turn = {
  // turn.start 給的 id。
  id: string
  rows: Row[]
  // 這一輪花的時間；還在進行是 null。
  durationMs: number | null
  // 正在跑的工具呼叫，與這一段過程最近一個動作（最近開始的工具，或最近一段思考的第一句，看哪個晚）；
  // 「處理中」標頭顯示它們。舊版記下的輪次沒有。
  running?: Step[]
  recent?: string
  // 開始的時間（epoch 毫秒）；第一段過程的時間從這裡算。舊版記下的輪次沒有。
  startedAt?: number
}

// 一段過程的「處理了 …」標頭：哪一段（第一列的 id）、標籤、是否展開。
export type Header = { group: string; label: string; isOpen: boolean }

// 一列的畫法：一段過程的「處理了 …」標頭、收起來的過程列（屬於哪一段），或照原樣畫的列（模型寫的文字、
// 問你的問題）。一段裡沒有列畫得出標頭時，標頭畫在緊接著的文字上面（header）。
export type View =
  | ({ kind: 'header' } & Header)
  | { kind: 'work'; group: string; isOpen: boolean }
  | { kind: 'answer'; header?: Header }

// subagent 的類型、任務說明，與完成通知帶來的狀態和花費時間（還沒收到是 null）。
export type Agent = { type: string; description: string; status: string | null; durationMs: number | null }

declare module 'claude-code' {
  interface PluginState {
    // turns 是做完的輪次，current 是進行中的那一輪（沒有是 null）：每記一列只重寫 current。
    // kept 是跟著對話存的那一份，每輪一份（以輪次的 id 取）：--resume、/branch 之後引擎寫回來，再併回 turns。
    // view 每列一份，各列只讀自己那份：新增一列時只有變了的列重畫。null 是不在輪次表裡的列。
    // sender（送來回報的 subagent id）以回報列的 id、agent 以 subagent 的 id 各一份。
    tidy: {
      turns: Turn[]
      current: Turn | null
      kept: StateFamily<Turn | null>
      expanded: string[]
      view: StateFamily<View | null>
      sender: StateFamily<string | null>
      agent: StateFamily<Agent | null>
    }
  }
}
