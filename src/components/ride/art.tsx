/** Two stacked parcels, flat colours only. Used on the rider home screen. */
export function BoxesArt({ className }: { className?: string }) {
  const box = (x: number, y: number, s: number) => {
    const h = s * 0.5;
    return (
      <g transform={`translate(${x} ${y})`}>
        <path d={`M0 ${h} L${s} 0 L${s * 2} ${h} L${s} ${h * 2} Z`} fill="#f2c27b" />
        <path d={`M0 ${h} L${s} ${h * 2} L${s} ${h * 2 + s * 1.05} L0 ${h + s * 1.05} Z`} fill="#d79a4e" />
        <path d={`M${s} ${h * 2} L${s * 2} ${h} L${s * 2} ${h + s * 1.05} L${s} ${h * 2 + s * 1.05} Z`} fill="#bf8139" />
        <path d={`M${s * 0.5} ${h * 0.5} L${s * 1.5} ${h * 1.5}`} stroke="#fbe3b9" strokeWidth={s * 0.16} />
        <path d={`M${s * 1.5} ${h * 1.5} L${s * 1.5} ${h * 1.5 + s * 1.05}`} stroke="#e6b66f" strokeWidth={s * 0.16} />
        <rect x={s * 0.2} y={h + s * 0.55} width={s * 0.38} height={s * 0.24} rx="2" fill="#fff" opacity="0.85" transform={`skewY(26.6) translate(0 ${-s * 0.1})`} />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 160 150" className={className} aria-hidden>
      <ellipse cx="82" cy="138" rx="66" ry="9" fill="#000" opacity="0.12" />
      {box(8, 52, 46)}
      {box(70, 70, 38)}
      {box(28, 2, 34)}
    </svg>
  );
}
