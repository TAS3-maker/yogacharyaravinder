export default function Loading({ label = 'Loading workspace…' }) {
  return <div className="loading-panel" role="status" aria-label={label}>
    <span className="loading-panel__label">{label}</span>
    <div aria-hidden="true" className="loading-panel__lines"><i /><i /><i /></div>
  </div>;
}
