/**
 * @param {{ label: string, shortcut?: string, active?: boolean, children: import('react').ReactNode }
 *   & import('react').ComponentProps<'button'>} props
 */
export function IconButton({ label, shortcut, active = false, className = '', children, ...props }) {
  return (
    <button
      type="button"
      className={`icon-button ${active ? 'active' : ''} ${className}`}
      aria-label={label}
      {...props}
    >
      {children}
      <span className="tooltip" aria-hidden="true">
        {label}
        {shortcut && <kbd>{shortcut}</kbd>}
      </span>
    </button>
  )
}
