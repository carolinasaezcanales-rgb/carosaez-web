import { ean13Modules, isValidEan13 } from "@/lib/identifiers";

/** Código de barras EAN-13 en SVG (vectorial, imprimible). Devuelve null si el EAN no es válido. */
export function EanBarcode({ code, className }: { code: string; className?: string }) {
  if (!isValidEan13(code)) return null;
  const modules = ean13Modules(code);
  const bars: { x: number; w: number }[] = [];
  for (let i = 0; i < modules.length; ) {
    if (modules[i] === "1") {
      let j = i;
      while (modules[j] === "1") j++;
      bars.push({ x: i, w: j - i });
      i = j;
    } else i++;
  }
  // Barras de guarda (3 módulos al inicio, centro y fin) más largas que el resto, como en el símbolo real.
  const guard = (x: number) => x < 3 || (x >= 45 && x < 50) || x >= 92;
  const quiet = 9;
  return (
    <svg viewBox={`0 0 ${95 + quiet * 2} 62`} className={className} role="img" aria-label={`Código de barras EAN-13 ${code}`}>
      <rect width={95 + quiet * 2} height="62" fill="#fff" />
      {bars.map((b) => (
        <rect key={b.x} x={b.x + quiet} y="3" width={b.w} height={guard(b.x) ? 52 : 47} fill="#000" />
      ))}
      <g fill="#000" fontFamily="ui-monospace, Menlo, monospace" fontSize="8">
        <text x={quiet - 7} y="58">{code[0]}</text>
        <text x={quiet + 5} y="58" letterSpacing="2.2">{code.slice(1, 7)}</text>
        <text x={quiet + 51} y="58" letterSpacing="2.2">{code.slice(7)}</text>
      </g>
    </svg>
  );
}
