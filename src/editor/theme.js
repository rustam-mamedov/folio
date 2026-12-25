import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'

// Colours are the CSS variables of src/styles/tokens.css, so the editor follows
// the theme of the app. `dark` only tells CodeMirror which defaults to use.
export const editorTheme = (isDark) =>
  EditorView.theme(
    {
      '&': { backgroundColor: 'var(--editor-bg)', color: 'var(--editor-ink)', height: '100%' },
      '&.cm-focused': { outline: 'none' },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: 'var(--font-mono)',
        fontSize: '14px',
        lineHeight: '25px',
      },
      '.cm-content': { caretColor: 'var(--accent)', padding: '32px 0 120px' },
      '.cm-line': { padding: '0 28px' },
      '.cm-gutters': {
        backgroundColor: 'var(--editor-gutter)',
        color: 'var(--editor-gutter-ink)',
        borderRight: '1px solid var(--editor-divider)',
      },
      '.cm-gutterElement': { boxSizing: 'border-box', fontSize: '11px', lineHeight: '25px' },
      '.cm-lineNumbers .cm-gutterElement': { minWidth: '54px', padding: '0 15px 0 18px' },
      '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--line-active)' },
      '.cm-activeLineGutter': { color: 'var(--editor-gutter-active)' },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
        backgroundColor: 'var(--selection) !important',
      },
      '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
      '.cm-placeholder': { color: 'var(--editor-placeholder)', fontStyle: 'italic' },
      '.cm-matchingBracket': {
        backgroundColor: 'var(--accent-soft)',
        outline: '1px solid var(--accent)',
      },
      '.cm-find-match': { backgroundColor: 'var(--find-match)', borderRadius: '2px' },
      '.cm-find-current': { backgroundColor: 'var(--find-current)', color: 'var(--find-current-ink)' },
      '.cm-find-current *': { color: 'inherit' },
    },
    { dark: isDark },
  )

export const editorHighlighting = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.heading, color: 'var(--syntax-heading)', fontWeight: '650' },
    { tag: [tags.keyword, tags.modifier, tags.operatorKeyword], color: 'var(--syntax-keyword)' },
    { tag: [tags.atom, tags.bool, tags.number], color: 'var(--syntax-number)' },
    { tag: [tags.string, tags.inserted, tags.monospace], color: 'var(--syntax-string)' },
    { tag: [tags.comment, tags.quote], color: 'var(--syntax-comment)', fontStyle: 'italic' },
    { tag: tags.variableName, color: 'var(--syntax-variable)' },
    { tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--syntax-type)' },
    { tag: [tags.propertyName, tags.attributeName, tags.labelName], color: 'var(--syntax-property)' },
    { tag: [tags.link, tags.url], color: 'var(--syntax-link)', textDecoration: 'underline' },
    { tag: [tags.meta, tags.processingInstruction], color: 'var(--syntax-meta)' },
    { tag: tags.strong, fontWeight: '700' },
    { tag: tags.emphasis, fontStyle: 'italic' },
    { tag: tags.strikethrough, textDecoration: 'line-through' },
    { tag: tags.invalid, color: 'var(--syntax-invalid)', textDecoration: 'underline wavy' },
  ]),
)
