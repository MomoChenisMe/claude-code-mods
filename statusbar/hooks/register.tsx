import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Settings, SettingsSource } from 'claude-code'

import type { Armed, RateLimit, Usage } from '../types'

const EMPTY: Usage = {
  model: '',
  effort: null,
  contextPercent: null,
  rateLimits: [],
  fable: null,
  session: null,
  hasFiveHour: null,
}
const usage = atom({ plugin: 'statusbar', key: 'usage' } as const, EMPTY)
// 等第二次按下的 compact／clear 鈕；null 是兩顆都沒按。
const armed = atom({ plugin: 'statusbar', key: 'armed' } as const, null as Armed | null)

const ORANGE = '#ff8700'
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const EFFORT_COLOR: Record<string, string> = {
  low: 'success',
  medium: 'warning',
  high: ORANGE,
  xhigh: 'error',
  max: 'error',
}

// 百分比膠囊固定白字，底色由藍到紅，任何主題都讀得清楚。
const WHITE = '#ffffff'
const BLUE = '#3a7cc0'
const ROSE = '#c9605f'
const RED = '#b03a3a'

// 寬版（兩列三欄、有進度條）要的寬度；終端機比這窄就改用三列兩欄、標籤放進百分比膠囊的窄版。
const WIDE_COLUMNS = 85

const capitalized = (word: string) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`

// claude-opus-5-5 → 家族 opus、版本 5 與 5。日期、`[1m]` 與雲端供應商的前後綴（us.anthropic.…-v1:0、
// …@20250929）都不算；認不出來的 id 回 null。
const parseModel = (id: string) => {
  const m = id.match(/claude-([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?(?!\d)/)
  return m === null ? null : { family: m[1]!, major: Number(m[2]), minor: m[3] === undefined ? undefined : Number(m[3]) }
}

// claude-opus-5-5 → Opus 5.5。認不出來的 id 照原樣。
export const modelName = (id: string) => {
  const m = parseModel(id)
  return m === null ? capitalized(id) : `${capitalized(m.family)} ${m.major}${m.minor === undefined ? '' : `.${m.minor}`}`
}

// 沒有存過 effort 時，這個模型的預設值；null 是不能調 effort 的模型，認不出來的模型是 undefined。
// 這幾個版本以後的模型預設 medium，而且不理會使用者設定最上層的 effortLevel。
const OWN_LEVEL_SINCE: Record<string, [major: number, minor: number]> = { opus: [5, 5], sonnet: [5, 5], haiku: [5, 5], fable: [5, 2] }
const EFFORT_SINCE: Record<string, [major: number, minor: number]> = { opus: [4, 6], sonnet: [4, 6], haiku: [5, 5], fable: [0, 0] }

const isSince = (id: string, since: Record<string, [major: number, minor: number]>) => {
  const m = parseModel(id)
  const from = m === null ? undefined : since[m.family]
  return m !== null && from !== undefined && (m.major > from[0] || (m.major === from[0] && (m.minor ?? 0) >= from[1]))
}

const defaultEffort = (id: string) => {
  const m = parseModel(id)
  if (m === null || EFFORT_SINCE[m.family] === undefined) return undefined
  if (!isSince(id, EFFORT_SINCE)) return null
  if (isSince(id, OWN_LEVEL_SINCE)) return 'medium'
  return m.family === 'opus' && m.major === 4 && m.minor === 7 ? 'xhigh' : 'high'
}

// 模型在設定裡的 effort，和 Claude Code 自己挑的一樣：由優先順序最高、有寫到這個模型的設定檔決定，同一個檔裡
// `modelSettings` 的那一筆先於最上層的 `effortLevel`；都沒寫就是模型的預設值。layers 由高到低。
export const savedEffort = (layers: readonly { source: SettingsSource; settings: Settings }[], model: string) => {
  const fallback = defaultEffort(model)
  if (fallback === null) return null
  for (const { source, settings } of layers) {
    const saved = Object.entries((settings.modelSettings ?? {}) as Record<string, { effortLevel?: unknown }>).find(
      ([id, one]) => modelName(id) === modelName(model) && typeof one?.effortLevel === 'string',
    )?.[1].effortLevel
    const level = saved ?? (source === 'user' && isSince(model, OWN_LEVEL_SINCE) ? undefined : settings.effortLevel)
    if (typeof level === 'string') return level
  }
  return fallback
}

// <50 綠、<75 黃、<90 橘、其餘紅。
export const colorFor = (pct: number) =>
  pct < 50 ? 'success' : pct < 75 ? 'warning' : pct < 90 ? ORANGE : 'error'

// 百分比膠囊的底色：<50 藍、<75 玫瑰紅、其餘紅。
export const pillColor = (pct: number) => (pct < 50 ? BLUE : pct < 75 ? ROSE : RED)

// 補到 3 格，5% 和 13% 的膠囊一樣寬。
const percent = (pct: number | null) => (pct === null ? '--%' : `${Math.round(pct)}%`).padStart(3)

export const bar = (pct: number, width: number) => {
  const filled = Math.max(0, Math.min(width, Math.round((pct / 100) * width)))
  return '▰'.repeat(filled) + '▱'.repeat(width - filled)
}

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const dayHhmm = (d: Date) => `${DAYS[d.getDay()]} ${hhmm(d)}`

const rowText = (content: readonly { type: string; [field: string]: unknown }[]) =>
  content.map(b => (b.type === 'text' && typeof b.text === 'string' ? b.text : '')).join('\n')

// `/effort`、`/model` 輸出列帶來的變動；其他列回 null。effort 是這次選的等級（`/model` 選單裡也能拉 effort：
// 「Set model to `Haiku 5.5` … with `medium` effort」）；'auto' 是清掉選過的；只換模型時是 undefined。
export const pickerChange = (text: string) => {
  if (/Effort (level )?set to auto|Cleared effort/.test(text)) {
    return { effort: 'auto' }
  }
  const effort = (text.match(/Set effort level to (\w+)/) ?? text.match(/Set model to .* with `?(\w+)`? effort/))?.[1]
  return effort !== undefined || text.includes('Set model to') ? { effort } : null
}

// `claude -p /usage` 裡的一列，例如「Current week (Fable): 17% used · resets Oct 11 at 4:59am (Asia/Taipei)」；
// 重置時間是本機時區，不在今年時多一個年份（`Jan 2, 2027 at 5am`）；用量與重置時間之間可能還有別的
// （`22% used · day 3 of 7 · resets …`）。沒有這一列回 null。
const usageRow = (text: string, title: string, kind: string, now: Date): RateLimit | null => {
  const escaped = title.replace(/[()]/g, '\\$&')
  const m = text.match(
    new RegExp(
      `^${escaped}: ([\\d.]+)% used(?:.*? · resets (\\w{3}) (\\d{1,2})(?:, (\\d{4}))? at (\\d{1,2})(?::(\\d{2}))?(am|pm))?`,
      'm',
    ),
  )
  if (m === null) {
    return null
  }
  const [, pct, month, day, year, hour, minute, half] = m
  if (month === undefined) {
    return { kind, percentUsed: Number(pct) }
  }
  const at = new Date(
    year === undefined ? now.getFullYear() : Number(year),
    MONTHS.indexOf(month),
    Number(day),
    (Number(hour) % 12) + (half === 'pm' ? 12 : 0),
    Number(minute ?? 0),
  )
  // 沒寫年份，十二月卻看到一月的重置日：跨年。
  if (year === undefined && now.getTime() - at.getTime() > 86_400_000) {
    at.setFullYear(at.getFullYear() + 1)
  }
  return { kind, percentUsed: Number(pct), resetsAt: at.toISOString() }
}

// 帳號沒有 Fable 額度時沒有這一列。
export const fableUsage = (text: string, now: Date) => usageRow(text, 'Current week (Fable)', 'fable', now)

// 5 小時額度那一列；方案沒有 5 小時額度（Ultra）時沒有。
export const sessionUsage = (text: string, now: Date) => usageRow(text, 'Current session', 'five_hour', now)

// 方案有沒有 5 小時額度：有 Current session 列就是有。讀得到每週用量卻沒有那一列，才算沒有；
// 兩列都沒有（沒登入、API key、`/usage` 改了說法）回 null，不下判斷。
export const planHasFiveHour = (text: string) =>
  /^Current session: /m.test(text) ? true : /^Current week \(all models\): /m.test(text) ? false : null

// `/usage` 的輸出裡這個 mod 要的三樣。一列用量都沒有（連不上、登入過期、改了說法）回 null，呼叫的人才知道
// 要留著舊的數字，而不是當成帳號沒有 Fable。
export const readableUsage = (text: string, now: Date) => {
  const fable = fableUsage(text, now)
  const hasFiveHour = planHasFiveHour(text)
  return fable === null && hasFiveHour === null ? null : { fable, session: sessionUsage(text, now), hasFiveHour }
}

// 重置時間過了，那一段已經結束，用量是 0。閒置時沒有人來更新數字，這裡不處理就會一直畫舊的。
const isOver = (r: RateLimit, now: number) => r.resetsAt !== undefined && Date.parse(r.resetsAt) <= now
const currentUsage = (r: RateLimit | null | undefined, now: number): RateLimit | null =>
  r == null ? null : isOver(r, now) ? { kind: r.kind, percentUsed: 0 } : r

// 引擎回報的 5 小時額度；沒有或已經過了，就用 `/usage` 讀到的。
export const fiveHourUsage = (u: Pick<Usage, 'rateLimits' | 'session'>, now: number): RateLimit | null => {
  const fromEngine = u.rateLimits.find(one => one.kind === 'five_hour')
  return currentUsage(fromEngine !== undefined && !isOver(fromEngine, now) ? fromEngine : (u.session ?? fromEngine), now)
}

// 和在輸入框打 `/<command>` 一樣：記進對話，模型回覆中則排隊等這一輪結束。
// `/model`、`/effort` 打開選單，選完的變動由 session.append 讀回來。
const run = ($: EngineInterface, command: string) => $.command.run({ command })

// 和自己在輸入框打「繼續工作」再按 Enter 一樣；模型回覆中時，等這一輪結束才送出。
const CONTINUE_TEXT = '繼續工作'
const continueWork = ($: EngineInterface) => $.prompt.submit({ text: CONTINUE_TEXT, asUser: true })

// 清空輸入框。Claude 工作中按 Esc 會中斷這一輪而不是清掉打到一半的字，這顆鈕只清輸入框。
const clearInput = ($: EngineInterface) => $.prompt.fill({ text: '' })

// `/compact`、`/clear` 都會改掉整段對話，清空輸入框會丟掉打好的字，所以都要按兩次：第一次只把
// 鈕換成 `↓ compact?`、`× clear?`、`⌫ clear input?`，3 秒內再按同一顆才執行，否則恢復原狀；
// 改按另一顆就換成等那一顆。比對指令與按下的時間，免得上一次的計時把新的一次提早收掉。
const CONFIRM_MS = 3000

// 按 Esc 中斷後、使用者自己送出輸入前，引擎只收按下當下送出的指令：onPress 回傳的 promise 還沒
// 結束（最多 10 秒）才算。所以第二次按下在回傳前送出指令，但不等它跑完：compact 會超過 10 秒，
// 模型回覆中還要排隊。3 秒的計時也不留在按下裡。
const pressTwice = async ($: EngineInterface, command: Armed['command']) => {
  if ((await read($, armed))?.command === command) {
    await update($, armed, () => null)
    void (command === 'erase' ? clearInput($) : run($, command))
    return
  }
  const at = await $.clock.now()
  await update($, armed, () => ({ command, at }))
  void disarmLater($, command, at)
}

// 3 秒內沒有第二次按下就恢復原狀。
const disarmLater = async ($: EngineInterface, command: Armed['command'], at: number) => {
  try {
    await $.clock.sleep(CONFIRM_MS)
  } catch {
    // 計時中模組被卸下（/reload-plugins、session 結束）會中止等待；那時沒有東西要恢復。
    return
  }
  await update($, armed, a => (a?.command === command && a.at === at ? null : a))
}

// 這個行程裡用 `/effort` 或 `/model` 選過的 effort；沒選過是 undefined。選過的會一直沿用，換模型也一樣。
let picked: string | undefined
// 最近一次知道的模型與它實際的 effort（null 是沒有 effort 的模型）；isSaved：那就是這個模型在設定裡的值。
// `/clear`、`/branch` 之後 session 換了、實際的 effort 沒變，不該重讀設定；別的 session 改了設定，這裡也不變。
let last: { model: string; effort: string | null; isSaved: boolean } | undefined

const readSavedEffort = async ($: EngineInterface, model: string) => {
  const sources = ['policy', 'flag', 'local', 'project', 'user'] as const
  const layers = await Promise.all(sources.map(async source => ({ source, settings: await $.settings.read({ source }) })))
  return savedEffort(layers, model)
}

// 用 model 時實際的 effort，並記成最近一次知道的。沒選過時，換模型就換成新模型存的值；但上一次用的不是存的值，
// 就是還有別的在決定（`--effort`、CLAUDE_CODE_EFFORT_LEVEL、手機上選的），換模型也沿用。
const effortOn = async ($: EngineInterface, model: string): Promise<string | null> => {
  const saved = await readSavedEffort($, model)
  if (saved === null) {
    last = { model, effort: null, isSaved: true }
  } else if (picked !== undefined) {
    last = { model, effort: picked, isSaved: false }
  } else if (last === undefined || (last.model !== model && last.isSaved)) {
    last = { model, effort: saved ?? null, isSaved: true }
  } else {
    last = { ...last, model }
  }
  return last.effort
}

// 不等第一輪對話，先把模型、effort 與用量讀進來。`/resume` 接回的對話帶著它最後一次
// 回覆的 token 數（contextTokens），ctx 照它算；這時引擎的值還是換過去之前那段對話的。
const refresh = async ($: EngineInterface, contextTokens?: number) => {
  const [model, measured] = await Promise.all([$.session.model(), $.session.usage()])
  const effort = await effortOn($, model)
  const window = measured.context.window
  const percent = contextTokens === undefined ? measured.context.percent : Math.min(100, Math.round((contextTokens / window) * 100))
  await update($, usage, u => ({
    ...u,
    model,
    effort: u.effort ?? effort,
    contextPercent: percent ?? null,
    rateLimits: measured.rateLimits,
  }))
  await noteEngineFiveHour($, measured.rateLimits)
  if (percent === undefined) {
    await estimateContext($, window)
  }
}

// compact 換掉對話後，引擎要等下一次回覆才有新的 ctx，在那之前還是 compact 前的數字。
// 新的對話在 session.compact 的 hook 都回去之後才換上，所以等一下再讀，改用本機估算。
const refreshAfterCompact = async ($: EngineInterface) => {
  try {
    await $.clock.sleep(0)
  } catch {
    return
  }
  await refresh($)
}

// 引擎要等第一次回覆才有 ctx（開 session、/clear、compact 之後）。這之前先用本機估算：系統提示、
// 工具、記憶檔與對話已經佔掉的量，不發請求、不呼叫模型；回覆後由 session.measure 換成實際值。
// 估不出來就維持空的，畫成 0%。
const estimateContext = async ($: EngineInterface, window: number) => {
  const { context } = await $.session.usage({ breakdown: 'summary' })
  const tokens = context.breakdown?.totalTokens
  if (tokens !== undefined) {
    const estimate = Math.round((tokens / window) * 100)
    await update($, usage, u => (u.contextPercent === null ? { ...u, contextPercent: estimate } : u))
  }
}

// 方案有沒有 5 小時額度，記在 $.store 跨 session 保留：開 session 時 `/usage` 還要 2～4 秒才讀完，
// 這段時間照上次的判斷畫，Ultra 不會先閃出一格空的 5h。
const PLAN_KEY = 'hasFiveHour'

const recallPlan = async ($: EngineInterface) => {
  const stored = await $.store.get(PLAN_KEY).catch(() => undefined)
  if (typeof stored === 'boolean') {
    await update($, usage, u => ((u.hasFiveHour ?? null) === null ? { ...u, hasFiveHour: stored } : u))
  }
}

const rememberPlan = async ($: EngineInterface, hasFiveHour: boolean) => {
  let changed = false
  await update($, usage, u => {
    changed = u.hasFiveHour !== hasFiveHour
    return changed ? { ...u, hasFiveHour } : u
  })
  if (changed) {
    await $.store.set(PLAN_KEY, hasFiveHour).catch(() => undefined)
  }
}

// 引擎回報 five_hour 就是有 5 小時額度。反過來不成立：重置時間過了（閒置超過 5 小時）或第一次
// 回覆前，引擎也不會給 five_hour，所以「沒有」只聽 `/usage` 的。
const noteEngineFiveHour = async ($: EngineInterface, rateLimits: readonly RateLimit[]) => {
  if (rateLimits.some(one => one.kind === 'five_hour')) {
    await rememberPlan($, true)
  }
}

// 引擎只回報 five_hour、seven_day，而且 five_hour 只在那一段 5 小時還沒結束時才有；Fable 的週用量
// 與方案有沒有 5 小時額度只在 `/usage`，借 `claude -p /usage` 讀。一次約 2～4 秒、不呼叫模型，
// 所以背景跑、最多每 5 分鐘一次。`claude -p` 也會載入這個 mod，只在互動 session 讀，免得一路生下去。
// 電腦很忙時一次要 30 秒以上，所以逾時放寬；沒讀到時 1 分鐘後就能再試，不必空等 5 分鐘。
const USAGE_EVERY_MS = 5 * 60 * 1000
const USAGE_RETRY_MS = 60 * 1000
const USAGE_TIMEOUT_MS = 90 * 1000
let interactive = false
// 這個時間（epoch 毫秒）之後才再讀。
let nextUsageAt = 0
// 正在讀（或剛讀完）的那一次，與最近讀到的結果。用量是整個帳號的，換 session 時直接沿用。
let reading: Promise<void> = Promise.resolve()
let latest: Pick<Usage, 'fable' | 'session'> | null = null

const refreshUsage = async ($: EngineInterface) => {
  if (!interactive) {
    return
  }
  const now = await $.clock.now()
  if (now >= nextUsageAt) {
    nextUsageAt = now + USAGE_EVERY_MS
    // 讀到一半模組被卸下時，$ 的呼叫會被拒絕；那時沒有東西要更新。
    reading = readUsage($).catch(() => undefined)
  }
  await reading
}

// `/clear`、`/resume`、`/branch` 之後新 session 的值是空的，填回最近讀到的，Fable 那一格才不會先消失幾秒。
const showUsage = async ($: EngineInterface) => {
  const held = latest
  if (held !== null) {
    await update($, usage, u => ({ ...u, ...held }))
  }
}

const readUsage = async ($: EngineInterface) => {
  if (!(await tryReadUsage($).catch(() => false))) {
    // 找不到 claude、逾時或一列用量都讀不到：維持上一次的值。
    nextUsageAt = (await $.clock.now()) + USAGE_RETRY_MS
  }
}

// 讀到了回 true。
const tryReadUsage = async ($: EngineInterface) => {
  const { stdout } = await $.process.run(
    ['claude', '-p', '/usage', '--no-session-persistence', '--strict-mcp-config'],
    { timeoutMs: USAGE_TIMEOUT_MS },
  )
  const got = readableUsage(stdout, new Date())
  if (got === null) {
    return false
  }
  const { fable, session, hasFiveHour } = got
  latest = { fable, session }
  const shown = await update($, usage, u => ({ ...u, fable, session }))
  // 引擎剛回報過 five_hour，就不因為 `/usage` 少了那一列而藏起來。
  if (hasFiveHour === true || (hasFiveHour === false && !shown.rateLimits.some(one => one.kind === 'five_hour'))) {
    await rememberPlan($, hasFiveHour)
  }
  return true
}

export const register: Register = (on, options) => {
  // 設定的 bars 關掉時，寬版不畫進度條，其餘照舊：標籤是灰字，只有百分比在膠囊裡。
  const showBars = options.bars !== false

  on('session.start', async ($, e, next) => {
    interactive = e.isInteractive
    await recallPlan($)
    await refresh($)
    void refreshUsage($)

    return next(e)
  })

  // `/clear`、`/resume`、`/branch`（fork）換成另一個 session，卻不發 session.start；新 session 的值是
  // 空的，模型、effort 與用量會空白到第一輪對話結束。`/usage` 可能還在讀，讀完再填一次。
  on('classic.SessionStart', async ($, e, next) => {
    if (e.source === 'clear' || e.source === 'resume' || e.source === 'fork') {
      await recallPlan($)
      await refresh($, e.context_tokens)
      await showUsage($)
      void refreshUsage($).then(() => showUsage($))
    }

    return next(e)
  })

  // 主對話的 compact（`/compact`、自動 compact、ctx 旁的 ↓）；precompute 只是先算好摘要，對話不變。
  on('session.compact', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined && e.trigger !== 'precompute' && done.skip === undefined) {
      void refreshAfterCompact($)
    }

    return done
  })

  // 開 session 後不久也會量一次，那時還沒有回覆、沒有 ctx；保留目前的值（本機估算），
  // 不要蓋成空的。
  on('session.measure', async ($, e, next) => {
    await update($, usage, u => ({
      ...u,
      contextPercent: e.context.percent ?? u.contextPercent,
      rateLimits: e.rateLimits,
    }))
    await noteEngineFiveHour($, e.rateLimits)
    void refreshUsage($)

    return next(e)
  })

  // 主對話送出請求時的 effort；subagent 的請求帶 agentId，不算。
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      const effort = e.effort === undefined ? null : String(e.effort)
      if (last?.model !== e.model || last.effort !== effort) {
        const saved = await readSavedEffort($, e.model)
        last = { model: e.model, effort, isSaved: saved === undefined || saved === effort }
      }
      await update($, usage, u => ({ ...u, model: e.model, effort }))
    }

    return yield* next(e)
  })

  // `/effort`、`/model` 不送模型請求，turn.step 看不到；它們的 command.run 又在
  // 選單一打開就結束。選單關掉後留下的輸出列（`Set effort level to max (this
  // session only): ...`、`Set model to ...`）會記進對話，從這裡讀。只換模型時輸出沒寫 effort，
  // 自己算出新模型會用哪個。只看 door
  // `command`，模型與使用者自己打的同一句話不算。
  on('session.append', { door: 'command' }, async ($, e, next) => {
    const kept = await next(e)
    const change = pickerChange(rowText(e.message.content))
    if (change !== null) {
      const model = await $.session.model()
      if (change.effort === 'auto') {
        picked = undefined
        last = undefined
      } else {
        picked = change.effort ?? picked
      }
      const effort = await effortOn($, model)
      await update($, usage, u => ({ ...u, model, effort }))
    }

    return kept
  })

  // 畫在輸入框下方的提示列位置：引擎自己的那一列（`⏵⏵ auto mode on`、`? for shortcuts`）
  // 永遠在最上面，狀態列排在它下面。
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const hint = await next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const u = await read($, usage)

    // 模型、effort 的膠囊字色跟著主題反白；百分比膠囊固定白字。
    const pill = (text: string, background: string, color: string) => (
      <Text backgroundColor={background} color={color} bold>
        {` ${text} `}
      </Text>
    )

    // 膠囊旁的 ▾：按下送出同名指令，滑鼠移上去會反白。Button 的字不能上色，所以白字
    // 膠囊只能是文字。不等指令結束：選單開著或 compact 跑超過 10 秒，按鈕會被引擎判逾時。
    const control = (command: string) => (
      <Button key={command} label="▾" plain dimColor onPress={() => void run($, command)} />
    )

    // ctx 旁的 ↓ compact（把對話壓下去）、→ 送出「繼續工作」、× clear（清掉對話）、⌫ 清空輸入框；
    // ↓、×、⌫ 要按兩次，等第二次時鈕上寫著它的名稱。
    const waiting = (await read($, armed))?.command ?? null
    const confirmButton = (command: Armed['command'], glyph: string, name: string = command) => (
      <Button
        key={command}
        label={waiting === command ? `${glyph} ${name}?` : glyph}
        plain
        dimColor={waiting !== command}
        hover={{ scope: `hint:${command}` }}
        onPress={() => pressTwice($, command)}
      />
    )
    // 和膠囊之間空一格，跟 7d、5h 那幾列的重置時間一樣。
    const contextActions = (
      <Box flexShrink={0} marginLeft={1}>
        {confirmButton('compact', '↓')}
        <Text> </Text>
        <Button
          key="continue"
          label="→"
          plain
          dimColor
          hover={{ scope: 'hint:continue' }}
          onPress={() => void continueWork($)}
        />
        <Text> </Text>
        {confirmButton('clear', '×')}
        <Text> </Text>
        {confirmButton('erase', '⌫', 'clear input')}
      </Box>
    )

    // 寬版 `ctx ▰▰▰▰▱▱▱▱▱▱ [38%]`，進度條依用量上色。窄版沒有進度條，標籤放進膠囊 `[ctx 38%]`，
    // 百分比靠右補到 3 格，同一欄的膠囊一樣寬。標籤都補到同欄一樣寬。
    const isNarrow = (e.viewport?.columns ?? WIDE_COLUMNS) < WIDE_COLUMNS
    const narrowText = (label: string, pct: number | null) => `${label} ${percent(pct)}`
    const gauge = (label: string, pct: number | null, width: number) =>
      isNarrow ? (
        pct === null ? (
          <Text dimColor>{` ${narrowText(label, pct)} `}</Text>
        ) : (
          pill(narrowText(label, pct), pillColor(pct), WHITE)
        )
      ) : (
        <Text>
          <Text dimColor>{`${label} `}</Text>
          {showBars && (
            <Text color={pct === null ? undefined : colorFor(pct)} dimColor={pct === null}>
              {`${bar(pct ?? 0, width)} `}
            </Text>
          )}
          {pct === null ? <Text dimColor>{` ${percent(pct)} `}</Text> : pill(percent(pct), pillColor(pct), WHITE)}
        </Text>
      )

    const resets = (r: RateLimit | null | undefined, when: (d: Date) => string) =>
      r?.resetsAt !== undefined && <Text dimColor>{` ↻${when(new Date(r.resetsAt))}`}</Text>

    const now = Date.now()
    const fiveHour = fiveHourUsage(u, now)
    const sevenDay = currentUsage(u.rateLimits.find(one => one.kind === 'seven_day'), now)
    const fable = currentUsage(u.fable, now)
    // 方案沒有 5 小時額度（Ultra）時不畫 5h；還不知道時照有額度畫。
    const showFiveHour = fiveHour !== null || u.hasFiveHour !== false

    const modelPill = (
      <Box>
        {pill(modelName(u.model), 'gray', 'inverseText')}
        {control('model')}
      </Box>
    )
    const effortPill = u.effort !== null && (
      <Box>
        {pill(u.effort, EFFORT_COLOR[u.effort] ?? 'gray', 'inverseText')}
        {control('effort')}
      </Box>
    )

    // 滑鼠移到四顆鈕上，鈕的右邊浮出反白的名稱標籤，像工具提示一樣暫時蓋在 5h 那一欄上（沒有 5h
    // 時是空的），不推擠版面。後畫的元素蓋在先畫的上面，所以標籤放在整列最後、位置用前面的寬度算：
    // 寬版先是模型／effort 那一欄與 3 格間隔，ctx 列是「ctx 」、進度條、百分比膠囊；窄版的 ctx
    // 列在模型下面那一列，只有放進標籤的膠囊。再空一格才是鈕。四個標籤補到一樣寬，每個都整個
    // 蓋住「5h」，不會露出半個字。有一顆在等確認時不浮出，免得和 `compact?` 疊在一起。
    const ctxPercent = u.contextPercent ?? 0
    const modelColumn = Math.max(modelName(u.model).length, u.effort?.length ?? 0) + 3 + 3
    const buttonsAt = isNarrow
      ? narrowText('ctx', ctxPercent).length + 2 + 1
      : modelColumn + 4 + (showBars ? 11 : 0) + percent(ctxPercent).length + 2 + 1
    const hoverLabel = (scope: string, text: string) => (
      <Box
        position="absolute"
        top={isNarrow ? 1 : 0}
        left={buttonsAt + 8}
        display="none"
        hover={{ scope, display: 'flex' }}
      >
        <Text inverse>{` ${text.padEnd(11)} `}</Text>
      </Box>
    )
    const hoverLabels = waiting === null && [
      hoverLabel('hint:compact', 'compact'),
      hoverLabel('hint:continue', 'continue'),
      hoverLabel('hint:clear', 'clear'),
      hoverLabel('hint:erase', 'clear input'),
    ]

    // 用量的配對：短期的 ctx／5h 一列，每週的 7d／Fable 一列。沒有 5h 時那一格空著，Fable 仍和 7d
    // 同一列。終端機太窄時，5h、Fable 那欄從尾巴截斷。
    const ctxRow = (
      <Box>
        {gauge('ctx', ctxPercent, 10)}
        {contextActions}
      </Box>
    )
    const sevenDayRow = (
      <Text>
        {gauge('7d ', sevenDay?.percentUsed ?? null, 10)}
        {resets(sevenDay, dayHhmm)}
      </Text>
    )
    const fiveHourRow = showFiveHour ? (
      <Text wrap="truncate-end">
        {gauge(fable === null ? '5h' : '5h   ', fiveHour?.percentUsed ?? null, 8)}
        {resets(fiveHour, hhmm)}
      </Text>
    ) : (
      <Text> </Text>
    )
    const fableRow = fable !== null && (
      <Text wrap="truncate-end">
        {gauge('Fable', fable.percentUsed, 8)}
        {resets(fable, dayHhmm)}
      </Text>
    )

    // 寬版：模型／effort 疊成最左一欄，兩列三欄。窄版：三列兩欄，模型、effort 各在一欄的最上面，
    // 底下是那一欄的用量，所以每個膠囊都從兩條直線開始；沒有 effort 時那一格空著。
    return (
      <Box flexDirection="column">
        {hint}
        {isNarrow ? (
          <Box>
            <Box flexDirection="column" flexShrink={0} marginRight={3}>
              {modelPill}
              {ctxRow}
              {sevenDayRow}
            </Box>
            <Box flexDirection="column">
              {effortPill || <Text> </Text>}
              {fiveHourRow}
              {fableRow}
            </Box>
            {hoverLabels}
          </Box>
        ) : (
          <Box>
            <Box flexDirection="column" flexShrink={0} marginRight={3}>
              {modelPill}
              {effortPill}
            </Box>
            <Box flexDirection="column" flexShrink={0} marginRight={3}>
              {ctxRow}
              {sevenDayRow}
            </Box>
            {(showFiveHour || fableRow) && (
              <Box flexDirection="column">
                {fiveHourRow}
                {fableRow}
              </Box>
            )}
            {hoverLabels}
          </Box>
        )}
      </Box>
    )
  })
}
