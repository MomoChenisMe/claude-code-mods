export type RateLimit = { kind: string; percentUsed: number; resetsAt?: string }

export type Usage = {
  model: string
  effort: string | null
  contextPercent: number | null
  rateLimits: RateLimit[]
  // Fable 的週用量，讀自 `claude -p /usage`；帳號沒有這一列時是 null。
  fable: RateLimit | null
  // `claude -p /usage` 的 Current session（5 小時額度）；引擎沒有 five_hour 時拿來補。沒有這一列時是 null。
  session: RateLimit | null
  // 方案有沒有 5 小時額度。引擎回報 five_hour，或 `/usage` 有 Current session 列，就是有；`/usage`
  // 有週用量卻沒有那一列（Ultra）就是沒有。還不知道時是 null，照有額度畫。
  hasFiveHour: boolean | null
}

// 按了一次、等第二次按下確認的鈕，與第一次按下的時間。
export type Armed = { command: 'compact' | 'clear' | 'erase'; at: number }

declare module 'claude-code' {
  interface PluginState {
    statusbar: { usage: Usage; armed: Armed | null }
  }
}
