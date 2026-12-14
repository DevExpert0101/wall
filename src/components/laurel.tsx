/**
 * A laurel wreath: the one ornament Sunstone uses, reserved for Victors.
 * Two branches rise from a tied stem and open at the top.
 * Decorative only; it inherits colour from `currentColor`.
 */
export function Laurel({ className }: { className?: string }) {
  // leaf positions along the left branch, from the stem up; mirrored for the right
  const leaves: [number, number, number][] = [
    [50, 70, -20],
    [40, 64, -38],
    [32, 55, -52],
    [26, 44, -66],
    [23, 32, -80],
    [24, 20, -96],
  ];
  return (
    <svg className={className} viewBox="0 0 120 80" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M58 76 C34 70 20 50 24 12" />
        <path d="M62 76 C86 70 100 50 96 12" />
        <path d="M52 77 L68 77" />
      </g>
      <g fill="currentColor">
        {leaves.map(([x, y, angle]) => (
          <g key={`${x}-${y}`}>
            <ellipse cx={x} cy={y} rx="8" ry="3.4" transform={`rotate(${angle} ${x} ${y})`} />
            <ellipse cx={120 - x} cy={y} rx="8" ry="3.4" transform={`rotate(${-angle} ${120 - x} ${y})`} />
          </g>
        ))}
      </g>
    </svg>
  );
}
