import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'

/**
 * Replaces the highlighted matches.
 *
 * @type {import('@codemirror/state').StateEffectType<{ matches: { start: number, end: number }[], current: number }>}
 */
export const setFindHighlights = StateEffect.define()

const matchMark = Decoration.mark({ class: 'cm-find-match' })
const currentMark = Decoration.mark({ class: 'cm-find-current' })

export const findHighlights = StateField.define({
  create: () => Decoration.none,
  update(decorations, transaction) {
    for (const effect of transaction.effects) {
      if (!effect.is(setFindHighlights)) continue
      const { matches, current } = effect.value
      return Decoration.set(
        matches.map(({ start, end }, index) =>
          (index === current ? currentMark : matchMark).range(start, end),
        ),
      )
    }
    // Until the search runs again the marks move with the text around them.
    return decorations.map(transaction.changes)
  },
  provide: (field) => EditorView.decorations.from(field),
})
