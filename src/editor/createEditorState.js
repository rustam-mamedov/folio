import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { bracketMatching } from '@codemirror/language'
import { Compartment, EditorState } from '@codemirror/state'
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
} from '@codemirror/view'
import { findHighlights } from './findHighlights.js'
import { editorHighlighting } from './theme.js'

export const themeSlot = new Compartment()

export const createEditorState = (text) =>
  EditorState.create({
    doc: text,
    extensions: [
      themeSlot.of([]),
      editorHighlighting,
      markdown({ base: markdownLanguage }),
      findHighlights,
      lineNumbers(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      drawSelection(),
      history(),
      bracketMatching(),
      closeBrackets(),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': 'Markdown source' }),
      placeholder('Start writing…'),
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap]),
    ],
  })
