export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="xp">
      <div className="xp__label"><span>{label}</span><span className="font-mono">{value}/{max}</span></div>
      <div className="xp__track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
        <div className="xp__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
