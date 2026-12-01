import assert from 'node:assert/strict'
import test from 'node:test'

import { answerFor, buildAnswerBatch, hasOptions, isAnswered, isCompleted } from '../public/question-answers.js'

// Semantics mirror the host's own card (dsh-client-ui-user-questions) and the
// dsh-tool-ask-user README: a skipped item is `{ id, selected: [] }` with no
// custom; custom replaces a single-select choice and supplements a multi-select.
const single = { id: 'q1', question: 'Ship it?', options: [{ label: 'Yes' }, { label: 'No' }] }
const multi = { id: 'q2', question: 'Pick', multiSelect: true, options: [{ label: 'A' }, { label: 'B' }] }
const free = { id: 'q3', question: 'Why?' }

function draft(selected, custom = '', skipped = false) {
  return { selected: new Set(selected), custom, skipped }
}

test('hasOptions distinguishes option questions from free text', () => {
  assert.equal(hasOptions(single), true)
  assert.equal(hasOptions(free), false)
  assert.equal(hasOptions({ id: 'x', options: [] }), false)
  assert.equal(hasOptions(null), false)
})

test('a question is answered by a choice or by custom text, and complete once skipped', () => {
  assert.equal(isAnswered(draft([])), false)
  assert.equal(isAnswered(draft([], '   ')), false)
  assert.equal(isAnswered(draft(['Yes'])), true)
  assert.equal(isAnswered(draft([], 'because')), true)
  assert.equal(isCompleted(draft([])), false)
  assert.equal(isCompleted(draft([], '', true)), true)
})

test('a skipped question becomes an explicit empty answer without custom', () => {
  assert.deepEqual(answerFor(single, draft(['Yes'], 'note', true)), { id: 'q1', selected: [] })
  assert.deepEqual(answerFor(free, draft([], 'note', true)), { id: 'q3', selected: [] })
})

test('custom text replaces a single-select choice and supplements a multi-select', () => {
  assert.deepEqual(answerFor(single, draft(['Yes'], 'actually maybe')), { id: 'q1', selected: [], custom: 'actually maybe' })
  assert.deepEqual(answerFor(multi, draft(['A', 'B'], 'and C')), { id: 'q2', selected: ['A', 'B'], custom: 'and C' })
  assert.deepEqual(answerFor(free, draft([], '  free text  ')), { id: 'q3', selected: [], custom: 'free text' })
})

test('a plain choice is sent alone, in click order, with no custom key', () => {
  assert.deepEqual(answerFor(multi, draft(['B', 'A'])), { id: 'q2', selected: ['B', 'A'] })
  assert.deepEqual(answerFor(single, draft(['No'])), { id: 'q1', selected: ['No'] })
})

test('the batch stops at the first question that is neither answered nor skipped', () => {
  const questions = [single, multi, free]
  assert.deepEqual(buildAnswerBatch(questions, [draft(['Yes']), draft([]), draft([], 'x')]), { missing: 1 })
  assert.deepEqual(buildAnswerBatch(questions, [draft(['Yes']), draft([], '', true), draft([])]), { missing: 2 })
})

test('the batch keeps earlier answers when a later question is skipped', () => {
  const batch = buildAnswerBatch([single, multi, free], [draft(['Yes']), draft([], '', true), draft([], 'note')])
  assert.deepEqual(batch, {
    answers: [
      { id: 'q1', selected: ['Yes'] },
      { id: 'q2', selected: [] },
      { id: 'q3', selected: [], custom: 'note' },
    ],
  })
})

test('skip-all marks every question skipped, discarding drafted answers by design', () => {
  const questions = [single, multi, free]
  const drafts = [draft(['Yes']), draft(['A'], 'x'), draft([], 'y')]
  const batch = buildAnswerBatch(questions, drafts.map((item) => ({ ...item, skipped: true })))
  assert.deepEqual(batch, {
    answers: [{ id: 'q1', selected: [] }, { id: 'q2', selected: [] }, { id: 'q3', selected: [] }],
  })
})
