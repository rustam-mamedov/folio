import { useEffect } from 'react'
import { Check, Info, Undo2 } from 'lucide-react'

const VISIBLE_MS = { action: 6000, error: 6000, success: 2400 }

export function Toast({ toast, onDismiss }) {
  const { action, kind, message } = toast

  useEffect(() => {
    const timer = setTimeout(onDismiss, VISIBLE_MS[action ? 'action' : kind])
    return () => clearTimeout(timer)
  }, [action, kind, onDismiss])

  const runAction = () => {
    onDismiss()
    action.run()
  }

  return (
    <div className={`toast ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {kind === 'error' ? <Info size={16} /> : <Check size={16} />}
      <span>{message}</span>
      {action && (
        <button type="button" className="toast-action" onClick={runAction}>
          <Undo2 size={13} />
          {action.label}
        </button>
      )}
    </div>
  )
}
