import assert from 'node:assert/strict'
import test from 'node:test'

import {
  clipText,
  collectFromArray,
  collectFromLive,
  compactCatalog,
  compactContext,
  compactGoal,
  isHumanPrompt,
  normalizeSelection,
  queueFromInbox,
  segmentFromArray,
  segmentFromLive,
  textFromContent,
  titleOf,
  visibleMessageAt,
} from '../lib/index.js'

function human(text, seq, time = seq) {
  return {
    type: 'user/message',
    seq,
    time,
    data: { role: 'user', source: { kind: 'user', rpcId: `rpc-${seq}` }, content: [{ type: 'text', text }] },
  }
}

function injected(text, seq, time = seq) {
  return {
    type: 'user/message',
    seq,
    time,
    data: { role: 'user', source: { kind: 'runtime-context' }, content: [{ type: 'text', text }] },
  }
}

function assistant(text, seq, time = seq) {
  return {
    type: 'assistant/message',
    seq,
    time,
    data: { message: { role: 'assistant', content: [{ type: 'text', text }] } },
  }
}

function commandRun(name, args, seq, time = seq) {
  return {
    type: 'command/run',
    seq,
    time,
    data: { commandId: `cmd-${seq}`, name, args, source: { kind: 'user' } },
  }
}

function commandDone(text, seq, kind = 'success', time = seq) {
  return {
    type: 'command/done',
    seq,
    time,
    data: { commandId: `cmd-${seq}`, kind, text },
  }
}

function turnError(message, seq, code = 'UNKNOWN', time = seq) {
  return {
    type: 'turn/end',
    seq,
    time,
    data: { turn: 1, reason: { kind: 'error', error: { message, code } } },
  }
}

test('textFromContent joins text blocks and ignores everything else', () => {
  assert.equal(textFromContent('plain'), 'plain')
  assert.equal(
    textFromContent([
      { type: 'text', text: 'hello ' },
      { type: 'image', data: 'xxx' },
      { type: 'text', text: 'world' },
    ]),
    'hello world',
  )
  assert.equal(textFromContent(undefined), '')
  assert.equal(textFromContent([{ type: 'tool-call', name: 'read' }]), '')
})

test('isHumanPrompt accepts only rendered human input', () => {
  assert.equal(isHumanPrompt(human('ask', 1)), true)
  assert.equal(isHumanPrompt(injected('note', 2)), false)
  assert.equal(isHumanPrompt(assistant('answer', 3)), false)
  assert.equal(isHumanPrompt(human('   ', 4)), false)
})

test('visibleMessageAt renders humans, replies, commands, and failures', () => {
  assert.deepEqual(visibleMessageAt(human('ask', 3, 30)), { role: 'user', text: 'ask', time: 30, seq: 3 })
  assert.deepEqual(visibleMessageAt(assistant('answer', 4, 40)), { role: 'assistant', text: 'answer', time: 40, seq: 4 })
  assert.equal(visibleMessageAt(injected('system note', 5)), null)
  assert.equal(visibleMessageAt(assistant('   ', 6)), null)
  assert.deepEqual(visibleMessageAt(commandRun('compact', 'keep code', 7)), {
    role: 'command',
    text: '/compact keep code',
    time: 7,
    seq: 7,
  })
  assert.deepEqual(visibleMessageAt(commandDone('压缩完成', 8)), { role: 'system', text: '压缩完成', time: 8, seq: 8 })
  assert.deepEqual(visibleMessageAt(commandDone('', 9, 'error')), { role: 'error', text: '指令执行失败', time: 9, seq: 9 })
  assert.deepEqual(visibleMessageAt(turnError('rate limited', 10, 'RATE_LIMIT')), {
    role: 'error',
    text: '模型调用失败 (RATE_LIMIT)：rate limited',
    time: 10,
    seq: 10,
  })
  assert.equal(visibleMessageAt(turnError('boom', 11)).text, '模型调用失败：boom')
  assert.deepEqual(visibleMessageAt({ type: 'compaction/end', seq: 12, data: { error: 'out of memory' } }), {
    role: 'error',
    text: '上下文压缩失败：out of memory',
    time: null,
    seq: 12,
  })
  assert.equal(visibleMessageAt({ type: 'tool/result', seq: 13 }), null)
  assert.equal(visibleMessageAt(null), null)
})

test('visibleMessageAt clips oversized text', () => {
  const huge = 'x'.repeat(13000)
  const message = visibleMessageAt(human(huge, 1))
  assert.ok(message.text.length < huge.length)
  assert.ok(message.text.endsWith('…（已截断，完整内容请在完整页面查看）'))
})

test('segmentFromArray opens the latest turn without skipping newer replies', () => {
  const events = [
    human('first', 1),
    assistant('a1', 2),
    human('second', 3),
    assistant('step one', 4),
    assistant('final', 5),
  ]
  const segment = segmentFromArray(events)
  assert.deepEqual(segment.messages.map((message) => message.seq), [3, 4, 5])
  assert.equal(segment.messages[0].text, 'second')
  assert.equal(segment.messages.at(-1).text, 'final')
  assert.equal(segment.historyCursor, 3)
  assert.equal(segment.hasMore, true)
  assert.equal(segment.gap, false)
})

test('segmentFromArray keeps a bounded window and flags the gap', () => {
  const events = [human('ask', 1)]
  for (let seq = 2; seq <= 16; seq += 1) events.push(assistant(`a${seq}`, seq))
  const segment = segmentFromArray(events)
  assert.equal(segment.messages.length, 13)
  assert.equal(segment.messages[0].text, 'ask')
  assert.deepEqual(segment.messages.slice(1).map((message) => message.seq), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
  assert.equal(segment.historyCursor, 5)
  assert.equal(segment.gap, true)
  assert.equal(segment.hasMore, true)
})

test('segmentFromArray accepts wrapped entries and includes command results', () => {
  const events = [
    { type: 'event', event: human('ask', 0) },
    { type: 'event', event: commandRun('compact', '', 1) },
    { type: 'event', event: commandDone('done', 2) },
    { type: 'event', event: turnError('bad key', 3, 'AUTH') },
  ]
  const segment = segmentFromArray(events)
  assert.deepEqual(segment.messages.map((message) => message.role), ['user', 'command', 'system', 'error'])
  assert.equal(segment.historyCursor, 0)
  assert.equal(segment.hasMore, false)
  assert.equal(segment.gap, false)
})

test('segmentFromArray handles empty and human-less logs', () => {
  assert.deepEqual(segmentFromArray([]), { messages: [], historyCursor: null, hasMore: false, gap: false })
  assert.deepEqual(segmentFromArray(null), { messages: [], historyCursor: null, hasMore: false, gap: false })
  const segment = segmentFromArray([assistant('a1', 0), assistant('a2', 1)])
  assert.deepEqual(segment.messages.map((message) => message.seq), [0, 1])
  assert.equal(segment.historyCursor, 0)
  assert.equal(segment.hasMore, false)
  assert.equal(segment.gap, false)
})

test('segmentFromLive reads the same window from session snapshots', () => {
  const events = [human('first', 0), assistant('a1', 1), human('second', 2), assistant('a2', 3), assistant('a3', 4)]
  const session = {
    snapshotEvents(from, to) {
      assert.ok(from >= 0 && to <= events.length && from < to)
      return events.slice(from, to)
    },
  }
  const segment = segmentFromLive(session, 4)
  assert.deepEqual(segment.messages.map((message) => message.seq), [2, 3, 4])
  assert.equal(segment.historyCursor, 2)
  assert.equal(segment.gap, false)
  assert.equal(segment.hasMore, true)
})

test('segmentFromLive flags a human prompt outside the newest window', () => {
  const events = [human('ask', 0)]
  for (let seq = 1; seq <= 14; seq += 1) events.push(assistant(`a${seq}`, seq))
  const session = { snapshotEvents: (from, to) => events.slice(from, to) }
  const segment = segmentFromLive(session, 14)
  assert.equal(segment.gap, true)
  assert.equal(segment.messages[0].text, 'ask')
  assert.equal(segment.messages.length, 13)
  assert.equal(segment.historyCursor, 3)
})

test('collectFromArray pages backwards without crossing beforeSeq', () => {
  const events = [human('one', 1), assistant('a1', 2), human('two', 3), assistant('a2', 4)]
  const page = collectFromArray(events, 4)
  assert.deepEqual(page.messages.map((message) => message.seq), [1, 2, 3])
  assert.equal(page.nextBeforeSeq, 1)
  assert.equal(page.hasMore, false)
  assert.deepEqual(collectFromArray(events, 3).messages.map((message) => message.seq), [1, 2])
  assert.deepEqual(collectFromArray(events, 1).messages, [])
  assert.equal(collectFromArray(events, 1).hasMore, false)
})

test('collectFromArray caps a page at twelve and reports older messages', () => {
  const events = []
  for (let index = 0; index <= 12; index += 1) events.push(human(`m${index}`, index))
  const page = collectFromArray(events, 13)
  assert.equal(page.messages.length, 12)
  assert.deepEqual(page.messages.map((message) => message.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  assert.equal(page.nextBeforeSeq, 1)
  assert.equal(page.hasMore, true)
})

test('collectFromArray includes command results and failures', () => {
  const events = [human('ask', 1), commandRun('goal', 'pause', 2), commandDone('', 3, 'error'), turnError('nope', 4, 'X')]
  const page = collectFromArray(events, 5)
  assert.deepEqual(page.messages.map((message) => message.role), ['user', 'command', 'error', 'error'])
  assert.equal(page.nextBeforeSeq, 1)
})

test('collectFromLive reads the same window from session snapshots', () => {
  const events = [human('one', 0), assistant('a1', 1), human('two', 2), assistant('a2', 3)]
  const session = {
    snapshotEvents(from, to) {
      assert.ok(from >= 0 && to <= events.length && from < to)
      return events.slice(from, to)
    },
  }
  assert.deepEqual(collectFromLive(session, 3, 3).messages.map((message) => message.seq), [0, 1, 2])
  assert.deepEqual(collectFromLive(session, 3, undefined).messages.map((message) => message.seq), [0, 1, 2, 3])
  assert.equal(collectFromLive(session, 3, 2).nextBeforeSeq, 0)
})

test('queueFromInbox keeps only queued human messages and marks steer targets', () => {
  const inbox = {
    'next-turn': [
      { id: 'u1', content: [{ type: 'text', text: '  queued one  ' }], source: { kind: 'user' } },
      { id: 'u2', content: [{ type: 'text', text: 'runtime' }], source: { kind: 'runtime-context' } },
      { id: '', content: [{ type: 'text', text: 'no id' }], source: { kind: 'user' } },
      { id: 'u3', content: [{ type: 'text', text: '   ' }], source: { kind: 'user' } },
    ],
    'next-step': [
      { id: 'u4', content: [{ type: 'text', text: 'queued two' }], source: { kind: 'user' } },
      { id: 'u5', content: [{ type: 'text', text: 'with image' }, { type: 'image', data: 'x' }], source: { kind: 'user' } },
    ],
  }
  assert.deepEqual(queueFromInbox(inbox, true), [
    { id: 'u1', text: 'queued one', target: 'next-turn', steerable: true, editable: true },
    { id: 'u4', text: 'queued two', target: 'next-step', steerable: false, editable: true },
    { id: 'u5', text: 'with image', target: 'next-step', steerable: false, editable: false },
  ])
  assert.deepEqual(queueFromInbox(inbox, false).map((item) => item.steerable), [false, false, false])
  assert.deepEqual(queueFromInbox(null, true), [])
  assert.deepEqual(queueFromInbox({}, true), [])
})

test('queueFromInbox clips oversized queued text', () => {
  const inbox = { 'next-turn': [{ id: 'u1', content: [{ type: 'text', text: 'x'.repeat(5000) }], source: { kind: 'user' } }] }
  const [item] = queueFromInbox(inbox, true)
  assert.ok(item.text.length < 5000)
})

test('compactGoal keeps phase, round limits, and blocked reason', () => {
  assert.deepEqual(
    compactGoal({
      goal: {
        id: 'g1',
        objective: '  ship it  ',
        phase: 'blocked',
        maxGoalRounds: 20,
        blockedReason: { code: 'needs-input', message: 'needs input' },
      },
      roundsStarted: 7,
    }),
    {
      id: 'g1',
      objective: 'ship it',
      phase: 'blocked',
      roundsStarted: 7,
      maxGoalRounds: 20,
      blockedReason: 'needs input',
    },
  )
  assert.deepEqual(
    compactGoal({ goal: { objective: 'plain', phase: 'active' }, roundsStarted: 0 }),
    {
      id: null,
      objective: 'plain',
      phase: 'active',
      roundsStarted: 0,
      maxGoalRounds: null,
    },
  )
  assert.equal(compactGoal(null), null)
  assert.equal(compactGoal({ goal: null }), null)
  assert.equal(compactGoal({ goal: { objective: '   ' } }), null)
})

test('compactContext prefers projected tokens and clamps occupancy', () => {
  assert.deepEqual(
    compactContext({ pressureTokens: 1000, projectedTokens: 1200, contextWindow: 4000 }),
    { used: 1200, window: 4000, percent: 30 },
  )
  assert.deepEqual(
    compactContext({ pressureTokens: 5000, contextWindow: 4000 }),
    { used: 5000, window: 4000, percent: 100 },
  )
  assert.deepEqual(compactContext({ pressureTokens: 10, contextWindow: 0 }), null)
  assert.deepEqual(compactContext({ pressureTokens: 10 }), null)
  assert.deepEqual(compactContext(null), null)
  assert.deepEqual(compactContext({}), null)
})

test('normalizeSelection unwraps next/pending/lastUsed and validates fields', () => {
  const raw = { provider: 'deepseek', model: 'v4' }
  assert.deepEqual(normalizeSelection(raw), raw)
  assert.deepEqual(normalizeSelection({ next: raw }), raw)
  assert.deepEqual(normalizeSelection({ pending: { ...raw, reasoningEffort: 'high' } }), { ...raw, reasoningEffort: 'high' })
  assert.deepEqual(normalizeSelection({ lastUsed: raw }), raw)
  assert.equal(normalizeSelection(null), null)
  assert.equal(normalizeSelection({ provider: 'deepseek' }), null)
  assert.equal(normalizeSelection({ provider: 1, model: 'v4' }), null)
})

test('compactCatalog keeps ids and drops unknown fields', () => {
  const catalog = {
    default: { next: { provider: 'deepseek', model: 'v4' } },
    groups: [
      {
        id: 'g1',
        name: 'DeepSeek',
        secret: 'drop-me',
        models: [
          { id: 'v4', name: 'V4', extra: true },
          {
            id: 'r1',
            name: 'R1',
            reasoning: { efforts: [{ id: 'low', name: 'Low', hint: 'drop' }], defaultEffort: 'low', other: 1 },
          },
        ],
      },
    ],
  }
  assert.deepEqual(compactCatalog(catalog), {
    default: { provider: 'deepseek', model: 'v4' },
    groups: [
      {
        id: 'g1',
        name: 'DeepSeek',
        models: [
          { id: 'v4', name: 'V4' },
          { id: 'r1', name: 'R1', reasoning: { efforts: [{ id: 'low', name: 'Low' }], defaultEffort: 'low' } },
        ],
      },
    ],
  })
  assert.deepEqual(compactCatalog(null), { default: null, groups: [] })
})

test('titleOf falls back from title to cwd basename to id suffix', () => {
  assert.equal(titleOf({ id: 'abcdefghijk', cwd: '/tmp/work' }, { title: '  Hello  ' }), 'Hello')
  assert.equal(titleOf({ id: 'abcdefghijk', cwd: '/tmp/work' }, {}), 'work')
  assert.equal(titleOf({ id: 'abcdefghijk' }, {}), '…defghijk')
  assert.equal(titleOf({ id: 'short' }, {}), 'short')
})

test('clipText preserves short text and truncates long text once', () => {
  assert.equal(clipText('short'), 'short')
  const long = 'y'.repeat(12500)
  const clipped = clipText(long)
  assert.equal(clipped.length, 12000 + '\n\n…（已截断，完整内容请在完整页面查看）'.length)
  assert.ok(clipped.startsWith('y'.repeat(12000)))
})

test('image-only user prompts remain visible in segments, history, and queue', () => {
  const oneImage = {
    type: 'user/message',
    seq: 1,
    time: 100,
    data: { source: { kind: 'user' }, content: [{ type: 'image', mediaType: 'image/png', data: 'abc' }] },
  }
  const twoImages = {
    type: 'user/message',
    seq: 2,
    time: 200,
    data: {
      source: { kind: 'user' },
      content: [
        { type: 'image', mediaType: 'image/png', data: 'a' },
        { type: 'image', mediaType: 'image/jpeg', data: 'b' },
      ],
    },
  }
  assert.equal(isHumanPrompt(oneImage), true)
  assert.equal(isHumanPrompt(twoImages), true)
  assert.deepEqual(visibleMessageAt(oneImage), { role: 'user', text: '[图片]', seq: 1, time: 100 })
  assert.deepEqual(visibleMessageAt(twoImages), { role: 'user', text: '[2 张图片]', seq: 2, time: 200 })

  const seg = segmentFromArray([null, oneImage, null, twoImages])
  assert.equal(seg.messages.length, 1)
  assert.equal(seg.messages[0].text, '[2 张图片]')
  assert.equal(seg.hasMore, true)

  const page = collectFromArray([null, oneImage, null, twoImages], 2)
  assert.equal(page.messages.length, 1)
  assert.equal(page.messages[0].text, '[图片]')

  const queued = queueFromInbox({
    'next-turn': [
      { id: 'q-img', source: { kind: 'user' }, content: [{ type: 'image', mediaType: 'image/png', data: 'x' }] },
    ],
  }, true)
  assert.deepEqual(queued, [
    { id: 'q-img', text: '[图片]', target: 'next-turn', steerable: true, editable: false },
  ])
})
