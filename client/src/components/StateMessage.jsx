export default function StateMessage({ loading = false, error = '', actionLabel, onAction, children }) {
  return (
    <div className={`state-message${error ? ' state-message-error' : ''}`} role={error ? 'alert' : 'status'}>
      {loading && <span className="spinner" aria-hidden="true" />}
      <span>{error || children}</span>
      {actionLabel && onAction && (
        <button className="button button-secondary" type="button" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
