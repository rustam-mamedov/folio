import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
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
import { parseOrGiveUp } from '../lib/markdownSyntax.js'
import { findHighlights } from './findHighlights.js'
import { editorHighlighting } from './theme.js'

export const themeSlot = new Compartment()

export const createEditorState = (text) =>
  EditorState.create({
    doc: text,
    extensions: [
      themeSlot.of([]),
      editorHighlighting,
      markdown({ base: markdownLanguage, extensions: parseOrGiveUp }),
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
      // Escape and then Tab still leaves the editor from the keyboard.
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
    ],
  })
