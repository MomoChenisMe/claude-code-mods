// 畫面上的字。預設台灣繁體中文；設定的 language 是 en 時換成英文。
import type { Did } from '../types'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const ZH = {
  duration: (h: number, m: number, s: number) => (h > 0 ? `${h} 小時 ${m} 分` : m > 0 ? `${m} 分 ${s} 秒` : `${s} 秒`),
  worked: '處理了',
  working: '處理中',
  errors: (n: number) => `${n} 個錯誤`,
  // 一段過程做了什麼，依這個順序寫。
  did: {
    read: (n: number) => `讀 ${n} 檔`,
    edit: (n: number) => `改 ${n} 檔`,
    run: (n: number) => `執行 ${n} 次`,
    search: (n: number) => `搜尋 ${n} 次`,
    web: (n: number) => `查網頁 ${n} 次`,
    agent: (n: number) => `subagent ${n} 個`,
    other: (n: number) => `其他 ${n} 次`,
  } satisfies Record<Did, (n: number) => string>,
  // 同時跑好幾個工具：第一個的說明，加上總數。
  several: (first: string, n: number) => `${first} 等 ${n} 項`,
  // 工具在標頭上的說明：動詞，後面接要顯示的那個參數。
  verbs: {
    Read: '讀取 ',
    Edit: '編輯 ',
    MultiEdit: '編輯 ',
    Write: '寫入 ',
    NotebookEdit: '編輯 ',
    Grep: '搜尋 ',
    Glob: '找檔案 ',
    Agent: 'subagent：',
    WebFetch: '讀取網頁 ',
    WebSearch: '搜尋網路：',
    Skill: '技能 ',
    Bash: '執行：',
  } as Record<string, string>,
  runCommand: '執行指令',
  waiting: '等你回答',
  mcp: (server: string, tool: string) => `${server}：${tool}`,
  // subagent 的狀態；其他字照原樣。
  status: { completed: '完成', failed: '失敗', killed: '已停止' } as Record<string, string>,
  report: '回報',
  collapse: '收起',
}

const EN: typeof ZH = {
  duration: (h, m, s) => (h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s}s` : `${s}s`),
  worked: 'Worked',
  working: 'Working',
  errors: n => plural(n, 'error'),
  did: {
    read: n => `read ${plural(n, 'file')}`,
    edit: n => `edited ${plural(n, 'file')}`,
    run: n => `ran ${plural(n, 'command')}`,
    search: n => plural(n, 'search', 'searches'),
    web: n => plural(n, 'web lookup'),
    agent: n => plural(n, 'subagent'),
    other: n => plural(n, 'other call'),
  },
  several: (first, n) => `${first} and ${n - 1} more`,
  verbs: {
    Read: 'Read ',
    Edit: 'Edit ',
    MultiEdit: 'Edit ',
    Write: 'Write ',
    NotebookEdit: 'Edit ',
    Grep: 'Search ',
    Glob: 'Find files ',
    Agent: 'subagent: ',
    WebFetch: 'Fetch ',
    WebSearch: 'Search the web: ',
    Skill: 'Skill ',
    Bash: 'Run: ',
  },
  runCommand: 'Run a command',
  waiting: 'Waiting for your answer',
  mcp: (server, tool) => `${server}: ${tool}`,
  status: { completed: 'completed', failed: 'failed', killed: 'stopped' },
  report: 'Report',
  collapse: 'Collapse',
}

let current = ZH

export const setLanguage = (language: unknown) => {
  current = language === 'en' ? EN : ZH
}

export const t = () => current
