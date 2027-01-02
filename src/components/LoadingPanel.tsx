
export function LoadingPanel({ label }: { label: string }) {
  return <div className="card loading-panel" role="status" aria-live="polite">
    <p>{label}</p>
    <div className="skeleton-layout" aria-hidden="true">
      <span/><span/><span/><span/>
    </div>
    <div className="skeleton-table" aria-hidden="true"><span/><span/><span/></div>
  </div>;
}
