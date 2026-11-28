/** Deterministic 5×5 symmetric avatar from a hex string (e.g. a pseudonym). */
export function Identicon({ hex, size = 28 }: { hex: string; size?: number }) {
  const h = hex.replace(/[^0-9a-f]/gi, '').padEnd(32, '0');
  const hue = parseInt(h.slice(0, 4), 16) % 360;
  const fg = `hsl(${hue} 70% 65%)`;
  const bg = `hsl(${hue} 35% 18%)`;
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      const nibble = parseInt(h[4 + y * 3 + x], 16);
      if (nibble % 2 === 0) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
    }
  }
  return (
    <svg className="identicon" width={size} height={size} viewBox="0 0 7 7" aria-hidden="true">
      <rect width="7" height="7" rx="1.6" fill={bg} />
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width="1" height="1" fill={fg} />
      ))}
    </svg>
  );
}
