// Answer drafting for question cards — pure and DOM-free so the browser and the
// Node tests share one implementation. Semantics follow the host's own card
// (dsh-client-ui-user-questions) and dsh-tool-ask-user's README:
//
//   skipped             -> { id, selected: [] }            (no custom)
//   custom + single     -> { id, selected: [], custom }    (custom replaces the choice)
//   custom + multi      -> { id, selected, custom }        (custom supplements)
//   custom, no options  -> { id, selected: [], custom }
//
// A draft is { selected: Set<string>, custom: string, skipped: boolean }.

/** Whether the question offers options (as opposed to free text). */
export function hasOptions(question) {
  return Array.isArray(question?.options) && question.options.length > 0
}

/** A choice or non-blank custom text counts as answered. */
export function isAnswered(draft) {
  return draft.selected.size > 0 || draft.custom.trim() !== ''
}

/** Answered or explicitly skipped: everything the model may receive. */
export function isCompleted(draft) {
  return draft.skipped === true || isAnswered(draft)
}

/** Wire answer for one question. */
export function answerFor(question, draft) {
  if (draft.skipped === true) return { id: question.id, selected: [] }
  const selected = [...draft.selected]
  const custom = draft.custom.trim()
  if (custom.length === 0) return { id: question.id, selected }
  return { id: question.id, selected: question.multiSelect === true ? selected : [], custom }
}

/**
 * Build the whole batch. Returns `{ missing: index }` for the first question
 * that is neither answered nor skipped — earlier answers are kept, nothing is
 * sent — or `{ answers }` when every question is complete.
 */
export function buildAnswerBatch(questions, drafts) {
  const missing = drafts.findIndex((draft) => !isCompleted(draft))
  if (missing >= 0) return { missing }
  return { answers: questions.map((question, index) => answerFor(question, drafts[index])) }
}
