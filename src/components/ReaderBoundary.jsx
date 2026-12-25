import { Component } from 'react'

/**
 * Catches documents that cannot be rendered. A few thousand nested quotes, for
 * example, overflow the call stack. Without a boundary React would clear the
 * whole window, and again at every start, because the document is still open.
 *
 * @extends {Component<{ onError: () => void, children: import('react').ReactNode }>}
 */
export class ReaderBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
