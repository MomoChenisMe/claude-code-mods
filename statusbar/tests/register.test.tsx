import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import {
  bar,
  colorFor,
  fableUsage,
  fiveHourUsage,
  modelName,
  pickerChange,
  pillColor,
  planHasFiveHour,
  readableUsage,
  savedEffort,
  sessionUsage,
} from '../hooks/register'
import type { RateLimit } from '../types'

const WEEK = 'Current week (all models): 35% used\n'
const FABLE = 'Current week (Fable): 17% used\n'

const HINT = {
  component: 'PromptHint',
  props: { isDraft: false, isWorking: false, hint: '? for shortcuts' },
} as const

test('模型名稱、進度條與用量顏色', () => {
  expect(modelName('claude-opus-5-5')).toBe('Opus 5.5')
  expect(modelName('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
  expect(modelName('claude-fable-5')).toBe('Fable 5')
  expect(modelName('claude-opus-5-6[1m]')).toBe('Opus 5.6')
  expect(modelName('us.anthropic.claude-opus-4-5-20251101-v1:0')).toBe('Opus 4.5')
  expect(modelName('claude-sonnet-4-5@20250929')).toBe('Sonnet 4.5')
  expect(modelName('')).toBe('')
  expect(bar(38, 10)).toBe('▰▰▰▰▱▱▱▱▱▱')
  expect(bar(100, 8)).toBe('▰▰▰▰▰▰▰▰')
  expect(colorFor(49)).toBe('success')
  expect(colorFor(80)).toBe('#ff8700')
  expect(colorFor(95)).toBe('error')
  expect(pillColor(11)).toBe('#3a7cc0')
  expect(pillColor(60)).toBe('#c9605f')
  expect(pillColor(95)).toBe('#b03a3a')
})

test('從 claude -p /usage 讀出 Fable 的週用量', () => {
  const now = new Date(2026, 9, 6, 15, 0)
  const usage = (fable: string) => `Current week (all models): 35% used · resets Oct 11 at 5am (Asia/Taipei)
Current week (Fable): ${fable}
`

  expect(fableUsage(usage('17% used · resets Oct 11 at 4:59am (Asia/Taipei)'), now)).toEqual({
    kind: 'fable',
    percentUsed: 17,
    resetsAt: new Date(2026, 9, 11, 4, 59).toISOString(),
  })
  expect(fableUsage(usage('2.5% used · resets Oct 11 at 5pm (Asia/Taipei)'), now)?.resetsAt).toBe(
    new Date(2026, 9, 11, 17, 0).toISOString(),
  )
  // 十二月看到一月的重置日：跨年。
  expect(fableUsage(usage('80% used · resets Jan 2 at 12am (UTC)'), new Date(2026, 11, 30))?.resetsAt).toBe(
    new Date(2027, 0, 2, 0, 0).toISOString(),
  )
  // 重置日不在今年時，`/usage` 會寫出年份。
  expect(fableUsage(usage('80% used · resets Jan 2, 2027 at 5am (UTC)'), new Date(2026, 11, 30))?.resetsAt).toBe(
    new Date(2027, 0, 2, 5, 0).toISOString(),
  )
  expect(fableUsage(usage('0% used'), now)).toEqual({ kind: 'fable', percentUsed: 0 })
  expect(fableUsage('Current week (all models): 35% used', now)).toBeNull()
})

test('從 claude -p /usage 讀出 5 小時額度，與方案有沒有這個額度', () => {
  const now = new Date(2026, 10, 3, 12, 0)
  const week = 'Current week (all models): 15% used · resets Nov 8 at 5am (Asia/Taipei)'
  const pro = `Current session: 9% used · resets Nov 3 at 7:30pm (Asia/Taipei)\n${week}\n`

  expect(sessionUsage(pro, now)).toEqual({
    kind: 'five_hour',
    percentUsed: 9,
    resetsAt: new Date(2026, 10, 3, 19, 30).toISOString(),
  })
  // 閒置中，沒有正在跑的那一段 5 小時：沒有重置時間。
  expect(sessionUsage(`Current session: 0% used\n${week}\n`, now)).toEqual({ kind: 'five_hour', percentUsed: 0 })
  expect(planHasFiveHour(pro)).toBe(true)
  // Ultra：有每週用量，沒有 Current session。
  expect(sessionUsage(`${week}\nCurrent week (Fable): 0% used\n`, now)).toBeNull()
  expect(planHasFiveHour(`${week}\nCurrent week (Fable): 0% used\n`)).toBe(false)
  // 新版在用量與重置時間之間多一段「day 3 of 7」。
  expect(sessionUsage('Current session: 9% used · hour 2 of 5 · resets Nov 3 at 7:30pm (Asia/Taipei)\n', now)).toEqual({
    kind: 'five_hour',
    percentUsed: 9,
    resetsAt: new Date(2026, 10, 3, 19, 30).toISOString(),
  })
  // 沒登入、API key 或輸出改了說法：不下判斷。
  expect(planHasFiveHour('Error: not logged in\n')).toBeNull()
})

test('/usage 一列用量都讀不到時不算讀到，舊的數字才留得住；帳號沒有 Fable 則是讀到了「沒有」', () => {
  const now = new Date(2026, 11, 22)
  expect(readableUsage('Unable to load usage data\n', now)).toBeNull()
  expect(readableUsage(WEEK, now)).toEqual({ fable: null, session: null, hasFiveHour: false })
  expect(readableUsage(FABLE, now)).toEqual({ fable: { kind: 'fable', percentUsed: 17 }, session: null, hasFiveHour: null })
})

test('5 小時額度先看引擎的，沒有才用 /usage 讀到的；重置時間過了算 0%', () => {
  const at = Date.parse('2026-11-03T11:30:00.000Z')
  const engine: RateLimit = { kind: 'five_hour', percentUsed: 41 }
  const fromUsage: RateLimit = { kind: 'five_hour', percentUsed: 60, resetsAt: '2026-11-03T11:30:00.000Z' }

  expect(fiveHourUsage({ rateLimits: [engine], session: fromUsage }, at - 1)).toBe(engine)
  expect(fiveHourUsage({ rateLimits: [], session: fromUsage }, at - 1)).toBe(fromUsage)
  expect(fiveHourUsage({ rateLimits: [], session: fromUsage }, at)).toEqual({ kind: 'five_hour', percentUsed: 0 })
  expect(fiveHourUsage({ rateLimits: [], session: null }, at)).toBeNull()
  // 引擎的值也一樣：閒置到重置時間過了，引擎還沒重新量之前是舊的數字。
  const stale: RateLimit = { ...engine, resetsAt: '2026-11-03T11:30:00.000Z' }
  expect(fiveHourUsage({ rateLimits: [stale], session: null }, at - 1)).toBe(stale)
  expect(fiveHourUsage({ rateLimits: [stale], session: null }, at)).toEqual({ kind: 'five_hour', percentUsed: 0 })
})

test('狀態列畫在輸入框下方，引擎的提示列保留在上面', async ($, on) => {
  const clock = mock.clock(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 200000, percent: 38 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 41 }],
    },
  }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('process.run', () => ({
    value: {
      exitCode: 0,
      stdout: 'Current week (Fable): 17% used\n',
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

  expect(await ui.find({ type: 'Text', text: ' Opus 5.5 ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' xhigh ' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'model', text: '▾' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'effort', text: '▾' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'ctx ▰▰▰▰▱▱▱▱▱▱  38% ' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'compact', text: '↓' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'clear', text: '×' })).toBeDefined()
  // 有 Fable 時，5h 的標籤補到和 Fable 一樣寬，兩列的進度條對齊。
  expect(await ui.find({ type: 'Text', text: '5h    ▰▰▰▱▱▱▱▱  41% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Fable ▰▱▱▱▱▱▱▱  17% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '7d  ▱▱▱▱▱▱▱▱▱▱  --% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '? for shortcuts' })).toBeDefined()
})

test('終端機比寬版窄時，三列兩欄、標籤放進百分比膠囊，不畫進度條', async ($, on) => {
  const clock = mock.clock(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 200000, percent: 38 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 41 }],
    },
  }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('process.run', () => ({
    value: {
      exitCode: 0,
      stdout: 'Current week (Fable): 17% used\n',
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({
    plugin: 'statusbar',
    surface: 'terminal',
    viewport: { columns: 60, rows: 30 },
    ...HINT,
  })

  expect(await ui.find({ type: 'Text', text: ' Opus 5.5 ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' xhigh ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' ctx 38% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' 5h    41% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' 7d  --% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' Fable 17% ' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'compact', text: '↓' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /▰|▱/ })).toBeUndefined()
})

test('設定 bars 關掉時，寬版不畫進度條，標籤仍是灰字、百分比在膠囊裡', { options: { bars: false } }, async ($, on) => {
  const clock = mock.clock(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 200000, percent: 38 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 5 }],
    },
  }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('process.run', () => ({
    value: {
      exitCode: 0,
      stdout: 'Current week (Fable): 17% used\n',
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({
    plugin: 'statusbar',
    surface: 'terminal',
    viewport: { columns: 120, rows: 30 },
    ...HINT,
  })

  expect(await ui.find({ type: 'Text', text: 'ctx  38% ' })).toBeDefined()
  // 標籤是灰字、沒有底色；只有百分比在膠囊裡。
  const label = (await ui.findAll({ type: 'Text', text: 'ctx ' })).map(one => one.props)
  expect(label).toContainEqual({ dimColor: true })
  const pct = (await ui.findAll({ type: 'Text', text: ' 38% ' })).map(one => one.props)
  expect(pct.some(props => props.backgroundColor !== undefined)).toBe(true)
  // 個位數也補到 3 格，膠囊和兩位數的一樣寬。
  expect(await ui.find({ type: 'Text', text: '   5% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '7d   --% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Fable  17% ' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'compact', text: '↓' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /▰|▱/ })).toBeUndefined()
})

// 方案判斷測試的引擎替身。rateLimits 是引擎回報的；stdout 是 `claude -p /usage` 的輸出，沒給就是
// 非互動 session、不讀 `/usage`；stored 是上次記在 $.store 的判斷。新記下的判斷放進 saved。
const plan = (
  on: On,
  { rateLimits, stdout, stored }: { rateLimits: RateLimit[]; stdout?: string; stored?: boolean },
  saved: unknown[] = [],
) => {
  const clock = mock.clock(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, percent: 24 }, rateLimits } }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('store.get', ($, e) => ({ value: e.key === 'hasFiveHour' ? stored : undefined }))
  on('store.set', ($, e) => {
    saved.push({ [e.key]: e.value })
    return { value: undefined }
  })
  on('process.run', () => ({
    value: { exitCode: 0, stdout: stdout ?? '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.measure', ($, e) => ({ changed: e.changed }))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })
  // 開 session 後在背景讀 `/usage`；settle 等它讀完、記下判斷。
  const start = async ($: Engine) => {
    await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: stdout !== undefined })
    await clock.settle()
  }
  return { start }
}

// 畫出來的元素顯示的字：字串子節點依序接起來。
const shown = (node: unknown): string =>
  typeof node === 'string' ? node : ((node as { children?: unknown[] }).children ?? []).map(shown).join('')

test('方案沒有 5 小時額度（Ultra）時不畫 5h，Fable 仍和 7d 同一列', async ($, on) => {
  const saved: unknown[] = []
  const { start } = plan(on, { rateLimits: [{ kind: 'seven_day', percentUsed: 35 }], stdout: WEEK + FABLE }, saved)

  await start($)
  expect(saved).toEqual([{ hasFiveHour: false }])

  const wide = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', viewport: { columns: 120, rows: 30 }, ...HINT })
  expect(await wide.find({ type: 'Text', text: /5h/ })).toBeUndefined()
  expect(await wide.find({ type: 'Text', text: '7d  ▰▰▰▰▱▱▱▱▱▱  35% ' })).toBeDefined()
  // Fable 不必再補到和 5h 一樣寬；那一欄的第一列空著，Fable 在第二列。
  const column = (await wide.findAll({ type: 'Box', text: /Fable/ })).at(-1)
  expect(column?.children.map(shown)).toEqual([' ', 'Fable ▰▱▱▱▱▱▱▱  17% '])

  const narrow = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', viewport: { columns: 60, rows: 30 }, ...HINT })
  expect(await narrow.find({ type: 'Text', text: /5h/ })).toBeUndefined()
  expect(await narrow.find({ type: 'Text', text: ' Fable 17% ' })).toBeDefined()
})

test('沒有 5h 也沒有 Fable 時，寬版不留第三欄', async ($, on) => {
  const { start } = plan(on, { rateLimits: [{ kind: 'seven_day', percentUsed: 35 }], stdout: WEEK })

  await start($)
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', viewport: { columns: 120, rows: 30 }, ...HINT })

  expect(await ui.find({ type: 'Text', text: /5h|Fable/ })).toBeUndefined()
  // 直排的 Box：整個狀態列，加上模型／effort、ctx／7d 兩欄。
  const columns = (await ui.findAll({ type: 'Box' })).filter(box => box.props.flexDirection === 'column')
  expect(columns).toHaveLength(3)
})

test('Pro／Max 閒置、引擎沒有 five_hour 時，照 /usage 的 Current session 畫', async ($, on) => {
  const saved: unknown[] = []
  const { start } = plan(
    on,
    { rateLimits: [{ kind: 'seven_day', percentUsed: 35 }], stdout: `Current session: 0% used\n${WEEK}${FABLE}` },
    saved,
  )

  await start($)
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

  expect(await ui.find({ type: 'Text', text: '5h    ▱▱▱▱▱▱▱▱   0% ' })).toBeDefined()
  expect(saved).toEqual([{ hasFiveHour: true }])
})

test('開 session 時沿用上次記下的判斷；之後引擎回報 five_hour 就畫回來', async ($, on) => {
  const saved: unknown[] = []
  const { start } = plan(on, { rateLimits: [{ kind: 'seven_day', percentUsed: 35 }], stored: false }, saved)

  // 非互動 session 不讀 `/usage`，只靠上次記下的判斷。
  await start($)
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })
  expect(await ui.find({ type: 'Text', text: /5h/ })).toBeUndefined()

  await $.session.measure({
    context: { window: 200000, percent: 24 },
    rateLimits: [
      { kind: 'five_hour', percentUsed: 41 },
      { kind: 'seven_day', percentUsed: 35 },
    ],
    changed: ['rateLimits'],
  })
  expect(await ui.find({ type: 'Text', text: '5h ▰▰▰▱▱▱▱▱  41% ' })).toBeDefined()
  expect(saved).toEqual([{ hasFiveHour: true }])
})

test('引擎正回報 five_hour 時，/usage 少了 Current session 也不藏 5h', async ($, on) => {
  const saved: unknown[] = []
  const { start } = plan(
    on,
    { rateLimits: [{ kind: 'five_hour', percentUsed: 41 }], stdout: WEEK + FABLE, stored: true },
    saved,
  )

  await start($)
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

  expect(await ui.find({ type: 'Text', text: '5h    ▰▰▰▱▱▱▱▱  41% ' })).toBeDefined()
  expect(saved).toEqual([])
})

test('/clear 之後沒有 session.start，模型、effort 與用量仍然補讀', async ($, on) => {
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 200000 },
      rateLimits: [{ kind: 'seven_day', percentUsed: 33 }],
    },
  }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('classic.SessionStart', () => ({}))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })

  await $.classic.SessionStart({ source: 'clear' })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

  expect(await ui.find({ type: 'Text', text: ' Opus 5.5 ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' xhigh ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '7d  ▰▰▰▱▱▱▱▱▱▱  33% ' })).toBeDefined()
  // 還沒有回覆、也估不出來時，ctx 畫成 0%。
  expect(await ui.find({ type: 'Text', text: 'ctx ▱▱▱▱▱▱▱▱▱▱   0% ' })).toBeDefined()
})

test('第一次回覆前先用本機估算的 ctx', async ($, on) => {
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.usage', ($, e) => ({
    value: {
      startedAt: 0,
      context:
        e?.breakdown === 'summary'
          ? { window: 200000, breakdown: { totalTokens: 8000 } as never }
          : { window: 200000 },
      rateLimits: [],
    },
  }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.measure', ($, e) => ({ changed: e.changed }))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: false })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

  // 8000 / 200000 = 4%。
  expect(await ui.find({ type: 'Text', text: 'ctx ▱▱▱▱▱▱▱▱▱▱   4% ' })).toBeDefined()

  // 開 session 後引擎會先量一次，還沒有 ctx：估算值不能被蓋掉。
  await $.session.measure({ context: { window: 200000 }, rateLimits: [], changed: [] })
  expect(await ui.find({ type: 'Text', text: 'ctx ▱▱▱▱▱▱▱▱▱▱   4% ' })).toBeDefined()

  // 第一次回覆後量到實際值。
  await $.session.measure({ context: { window: 200000, percent: 6 }, rateLimits: [], changed: [] })
  expect(await ui.find({ type: 'Text', text: 'ctx ▰▱▱▱▱▱▱▱▱▱   6% ' })).toBeDefined()
})

test('/resume 之後沒有 session.start，ctx 照接回的對話最後一次回覆算', async ($, on) => {
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  // 這時引擎的值還是換過去之前那段對話的。
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000, percent: 40 }, rateLimits: [{ kind: 'seven_day', percentUsed: 33 }] },
  }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('classic.SessionStart', () => ({}))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })

  await $.classic.SessionStart({ source: 'resume', context_tokens: 24000 })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

  expect(await ui.find({ type: 'Text', text: ' Opus 5.5 ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '7d  ▰▰▰▱▱▱▱▱▱▱  33% ' })).toBeDefined()
  // 24000 / 200000 = 12%。
  expect(await ui.find({ type: 'Text', text: 'ctx ▰▱▱▱▱▱▱▱▱▱  12% ' })).toBeDefined()
})

test('compact 之後 ctx 改用本機估算，不停在 compact 前的數字', async ($, on) => {
  const summary = [{ role: 'user', text: '摘要', toolUses: [] }] as never
  const clock = mock.clock(on)
  let compacted = false
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  // compact 前量到 40%；compact 後引擎沒有 ctx，估算是 8000 / 200000 = 4%。
  on('session.usage', ($, e) => ({
    value: {
      startedAt: 0,
      context: !compacted
        ? { window: 200000, percent: 40 }
        : e?.breakdown === 'summary'
          ? { window: 200000, breakdown: { totalTokens: 8000 } as never }
          : { window: 200000 },
      rateLimits: [],
    },
  }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.compact', () => {
    compacted = true
    return { messages: summary }
  })
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: false })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })
  expect(await ui.find({ type: 'Text', text: 'ctx ▰▰▰▰▱▱▱▱▱▱  40% ' })).toBeDefined()

  await $.session.compact({ trigger: 'manual', messages: summary } as never)
  await clock.advance(0)
  expect(await ui.find({ type: 'Text', text: 'ctx ▱▱▱▱▱▱▱▱▱▱   4% ' })).toBeDefined()
})

test('/branch（source 是 fork）之後，模型、effort、ctx 與用量也補讀', async ($, on) => {
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000 }, rateLimits: [{ kind: 'seven_day', percentUsed: 33 }] },
  }))
  on('settings.read', () => ({ value: { effortLevel: 'xhigh' } }))
  on('classic.SessionStart', () => ({}))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })

  await $.classic.SessionStart({ source: 'fork', context_tokens: 24000 })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })
  expect(await ui.find({ type: 'Text', text: ' Opus 5.6 ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'ctx ▰▱▱▱▱▱▱▱▱▱  12% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '7d  ▰▰▰▱▱▱▱▱▱▱  33% ' })).toBeDefined()
})

// 數 `/usage` 跑了幾次。swap 把 mod 記在 $.state 的值清空，和 `/clear` 換成新的 session 一樣。
const usageRuns = (on: On, ...outputs: string[]) => {
  const clock = mock.clock(on)
  const runs = { count: 0 }
  let held: { value: unknown; version: number } = { value: undefined, version: 0 }
  on('state.get', { plugin: 'statusbar', key: 'usage' }, () => ({ value: held }) as never)
  on('state.set', { plugin: 'statusbar', key: 'usage' }, ($, e) => {
    held = { value: (e as { value: unknown }).value, version: held.version + 1 }
    return { value: { isSet: true, version: held.version } } as never
  })
  const swap = () => {
    held = { value: undefined, version: 0 }
  }
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, percent: 10 }, rateLimits: [] } }))
  on('settings.read', () => ({ value: { effortLevel: 'high' } }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('classic.SessionStart', () => ({}))
  on('session.measure', ($, e) => ({ changed: e.changed }))
  on('process.run', () => {
    const stdout = outputs[Math.min(runs.count, outputs.length - 1)]!
    runs.count += 1
    return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })
  return { clock, runs, swap }
}

test('/clear 沿用剛讀到的 Fable 用量，不必馬上再跑一次 /usage', async ($, on) => {
  const { clock, runs, swap } = usageRuns(on, WEEK + FABLE)
  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  await clock.settle()
  expect(runs.count).toBe(1)

  swap()
  await $.classic.SessionStart({ source: 'clear' })
  await clock.settle()
  expect(runs.count).toBe(1)
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })
  expect(await ui.find({ type: 'Text', text: 'Fable ▰▱▱▱▱▱▱▱  17% ' })).toBeDefined()
})

test('/usage 讀到後 5 分鐘內不再讀；讀不到時舊的 Fable 留著，1 分鐘後就能再試', async ($, on) => {
  const { clock, runs } = usageRuns(on, WEEK + FABLE, 'Unable to load usage data\n', WEEK + 'Current week (Fable): 60% used\n')
  const measureAfter = async (ms: number) => {
    await clock.advance(ms)
    await $.session.measure({ context: { window: 200000, percent: 10 }, rateLimits: [], changed: ['context'] })
    await clock.settle()
    return runs.count
  }
  const fable = async (text: string) => {
    const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })
    expect(await ui.find({ type: 'Text', text })).toBeDefined()
    await ui.unmount()
  }
  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  await clock.settle()

  expect(await measureAfter(4 * 60_000)).toBe(1)
  expect(await measureAfter(60_000)).toBe(2)
  await fable('Fable ▰▱▱▱▱▱▱▱  17% ')
  expect(await measureAfter(30_000)).toBe(2)
  expect(await measureAfter(30_000)).toBe(3)
  await fable('Fable ▰▰▰▰▰▱▱▱  60% ')
})

test('每週用量的重置時間過了、還沒重新量之前，7d 與 Fable 畫 0%', async ($, on) => {
  const past = '2020-01-01T00:00:00.000Z'
  const { start } = plan(on, { rateLimits: [{ kind: 'seven_day', percentUsed: 80, resetsAt: past }], stdout: 'Current week (Fable): 60% used · resets Jan 2, 2020 at 5am (UTC)\n' })
  await start($)
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })
  expect(await ui.find({ type: 'Text', text: '7d  ▱▱▱▱▱▱▱▱▱▱   0% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Fable ▱▱▱▱▱▱▱▱   0% ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /↻/ })).toBeUndefined()
})

// 按鈕測試的引擎替身：記下送出的指令與訊息。
const buttons = (on: On, ran: string[], said: string[] = []) => {
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [] } }))
  on('settings.read', () => ({ value: { effortLevel: 'high' } }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.run', ($, e) => {
    ran.push(e.command)
    return { text: '' }
  })
  on('prompt.submit', ($, e) => {
    said.push(e.origin.kind === 'plugin' && e.origin.asUser === true ? e.text : `(framed) ${e.text}`)
    return { text: e.text }
  })
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })
}

test('按 ▾ 送出 /model、/effort，按一次 → 就以使用者的話送出「繼續工作」；滑鼠移上去會浮出名稱', async ($, on) => {
  const ran: string[] = []
  const said: string[] = []
  mock.clock(on)
  buttons(on, ran, said)

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

  await ui.press({ key: 'model' })
  await ui.press({ key: 'effort' })
  await ui.press({ key: 'continue' })
  expect(ran).toEqual(['model', 'effort'])
  expect(said).toEqual(['繼續工作'])
  expect(await ui.find({ type: 'Button', key: 'continue', text: '→' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' compact     ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' continue    ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' clear       ' })).toBeDefined()
})

test('⌫ 也要按兩次：第一次換成 clear input?，3 秒內再按才清空輸入框；Claude 工作中也一樣', async ($, on) => {
  const ran: string[] = []
  const filled: string[] = []
  const clock = mock.clock(on)
  buttons(on, ran)
  on('prompt.fill', ($, e) => {
    filled.push(e.text)
    return { isFilled: true }
  })

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({
    plugin: 'statusbar',
    surface: 'terminal',
    component: 'PromptHint',
    props: { ...HINT.props, isWorking: true },
  })
  expect(await ui.find({ type: 'Text', text: ' clear input ' })).toBeDefined()

  await ui.press({ key: 'erase' })
  expect(filled).toEqual([])
  expect(await ui.find({ type: 'Button', key: 'erase', text: '⌫ clear input?' })).toBeDefined()

  await clock.advance(3000)
  expect(await ui.find({ type: 'Button', key: 'erase', text: '⌫' })).toBeDefined()

  await ui.press({ key: 'erase' })
  await clock.advance(1000)
  await ui.press({ key: 'erase' })
  expect(filled).toEqual([''])
  expect(ran).toEqual([])
  expect(await ui.find({ type: 'Button', key: 'erase', text: '⌫' })).toBeDefined()
})

for (const [command, glyph] of [
  ['compact', '↓'],
  ['clear', '×'],
] as const) {
  test(`${glyph} 要按兩次：第一次換成 ${command}?，3 秒內再按才送出 /${command}，逾時恢復`, async ($, on) => {
    const ran: string[] = []
    const clock = mock.clock(on)
    buttons(on, ran)

    await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
    const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

    await ui.press({ key: command })
    expect(ran).toEqual([])
    expect(await ui.find({ type: 'Button', key: command, text: `${glyph} ${command}?` })).toBeDefined()

    await clock.advance(3000)
    expect(await ui.find({ type: 'Button', key: command, text: glyph })).toBeDefined()

    await ui.press({ key: command })
    await clock.advance(1000)
    await ui.press({ key: command })
    expect(ran).toEqual([command])
    expect(await ui.find({ type: 'Button', key: command, text: glyph })).toBeDefined()
  })
}

test('按了 ↓ 之後改按 ×：換成等 × 確認，兩個指令都不送出', async ($, on) => {
  const ran: string[] = []
  const clock = mock.clock(on)
  buttons(on, ran)

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })

  await ui.press({ key: 'compact' })
  await clock.advance(2000)
  await ui.press({ key: 'clear' })
  expect(await ui.find({ type: 'Button', key: 'compact', text: '↓' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'clear', text: '× clear?' })).toBeDefined()

  // ↓ 的計時到了，不會把 × 的等待提早收掉。
  await clock.advance(1500)
  expect(await ui.find({ type: 'Button', key: 'clear', text: '× clear?' })).toBeDefined()

  await clock.advance(1500)
  expect(await ui.find({ type: 'Button', key: 'clear', text: '×' })).toBeDefined()
  expect(ran).toEqual([])
})

test('從 /effort、/model 的輸出列讀出變動', () => {
  const stdout = (text: string) => `<local-command-stdout>${text}</local-command-stdout>`

  expect(pickerChange(stdout('Set effort level to max (this session only): Maximum capability'))).toEqual({
    effort: 'max',
  })
  expect(pickerChange(stdout('Set effort level to low (saved as your default for new sessions): Quick'))).toEqual({
    effort: 'low',
  })
  expect(pickerChange(stdout('Set model to `Fable 5.1` and saved as your default for new sessions'))).toEqual({
    effort: undefined,
  })
  // 在 /model 選單裡拉 effort。
  expect(pickerChange(stdout('Set model to `Haiku 5.5` for this session only with `medium` effort'))).toEqual({
    effort: 'medium',
  })
  expect(pickerChange(stdout('Effort level set to auto'))).toEqual({ effort: 'auto' })
  expect(pickerChange(stdout('Compacted the conversation'))).toBeNull()
})

test('設定裡的 effort：每個模型各存一份，由優先順序最高、有寫到的設定檔決定', () => {
  const user = (settings: Record<string, unknown>) => [{ source: 'user' as const, settings }]
  const mine = user({ effortLevel: 'xhigh', modelSettings: { 'claude-fable-5-2': { effortLevel: 'high' }, 'claude-opus-5': { effortLevel: 'low' } } })
  expect(savedEffort(mine, 'claude-fable-5-2')).toBe('high')
  expect(savedEffort(mine, 'us.anthropic.claude-fable-5-2[1m]')).toBe('high')
  expect(savedEffort(mine, 'claude-opus-5')).toBe('low')
  // 新模型不理會使用者設定最上層的 effortLevel，沒存過就是 medium；舊模型照它。
  expect(savedEffort(mine, 'claude-opus-5-6')).toBe('medium')
  expect(savedEffort(mine, 'claude-opus-4-8')).toBe('xhigh')
  // 專案設定最上層的 effortLevel 對新模型也有效，而且先於使用者設定。
  expect(savedEffort([{ source: 'project', settings: { effortLevel: 'low' } }, ...mine], 'claude-fable-5-2')).toBe('low')
  // 都沒寫：模型的預設值。不能調 effort 的模型是 null，認不出來的是 undefined。
  expect(savedEffort([], 'claude-opus-4-7')).toBe('xhigh')
  expect(savedEffort([], 'claude-sonnet-5')).toBe('high')
  expect(savedEffort(mine, 'claude-haiku-4-5-20251001')).toBeNull()
  expect(savedEffort([], 'team-prod')).toBeUndefined()
})

// 換模型時的引擎替身：目前的模型，與使用者設定裡各模型存的 effort。
const switching = (on: On) => {
  const now = { model: 'claude-fable-5-2' }
  mock.session(on)
  on('session.model', () => ({ value: now.model }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [] } }))
  on('settings.read', ($, e) => ({
    value:
      e.source === 'user'
        ? { effortLevel: 'low', modelSettings: { 'claude-fable-5-2': { effortLevel: 'high' }, 'claude-opus-5-6': { effortLevel: 'xhigh' } } }
        : {},
  }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>{e.props.hint}</Text>
  })
  return now
}
let printed = 0
const print = ($: Engine, line: string) =>
  $.session.append({
    uuid: `00000000-0000-4000-8000-${String(++printed).padStart(12, '0')}`,
    door: 'command',
    origin: { kind: 'unclassified' },
    message: { type: 'user', role: 'user', content: [{ type: 'text', text: `<local-command-stdout>${line}</local-command-stdout>` }] },
  } as never)

test('開場與換模型時，effort 是那個模型在設定裡存的值', async ($, on) => {
  const now = switching(on)
  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: false })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })
  expect(await ui.find({ type: 'Text', text: ' high ' })).toBeDefined()

  now.model = 'claude-opus-5-6'
  await print($, 'Set model to `Opus 5.6` and saved as your default for new sessions')
  expect(await ui.find({ type: 'Text', text: ' Opus 5.6 ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: ' xhigh ' })).toBeDefined()
})

test('用 /effort 選過之後，換模型沿用選的值；在 /model 裡拉的也算', async ($, on) => {
  const now = switching(on)
  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: false })
  const ui = await $.ui.mount({ plugin: 'statusbar', surface: 'terminal', ...HINT })
  await print($, 'Set effort level to high (saved as your default for new sessions): Comprehensive')
  now.model = 'claude-opus-5-6'
  await print($, 'Set model to `Opus 5.6` and saved as your default for new sessions')
  expect(await ui.find({ type: 'Text', text: ' high ' })).toBeDefined()

  await print($, 'Set model to `Opus 5.6` for this session only with `max` effort')
  expect(await ui.find({ type: 'Text', text: ' max ' })).toBeDefined()
  // 清掉選過的，回到存的值。
  await print($, 'Effort level set to auto')
  expect(await ui.find({ type: 'Text', text: ' xhigh ' })).toBeDefined()
})
