/**
 * True inner shadows for engraved letters: drawn inside each glyph (CSS
 * text-shadow can only fall outside it). The groove is dark under its upper
 * edge and catches light along its lower edge. Small and large variants keep
 * the depth in proportion to the letter size.
 */
export function EngraveFilters() {
  const filter = (id: string, depth: number, blur: number, strength: number) => (
    <filter key={id} id={id} x="-10%" y="-30%" width="120%" height="160%" colorInterpolationFilters="sRGB">
      {/* everything outside the letter, as alpha */}
      <feComponentTransfer in="SourceAlpha" result="outside">
        <feFuncA type="table" tableValues="1 0" />
      </feComponentTransfer>
      {/* shadow of the upper edge, falling down into the groove */}
      <feOffset in="outside" dy={depth} result="down" />
      <feGaussianBlur in="down" stdDeviation={blur} result="downSoft" />
      <feFlood style={{ floodColor: "var(--inset-shadow)" }} result="dark" />
      <feComposite in="dark" in2="downSoft" operator="in" result="shade" />
      <feComposite in="shade" in2="SourceAlpha" operator="in" result="innerShade0" />
      <feComponentTransfer in="innerShade0" result="innerShade">
        <feFuncA type="linear" slope={strength} />
      </feComponentTransfer>
      {/* light caught by the lower edge of the groove */}
      <feOffset in="outside" dy={-depth * 0.6} result="up" />
      <feGaussianBlur in="up" stdDeviation={blur * 0.7} result="upSoft" />
      <feFlood style={{ floodColor: "var(--inset-light)" }} result="light" />
      <feComposite in="light" in2="upSoft" operator="in" result="lit" />
      <feComposite in="lit" in2="SourceAlpha" operator="in" result="innerLit0" />
      <feComponentTransfer in="innerLit0" result="innerLit">
        <feFuncA type="linear" slope={strength} />
      </feComponentTransfer>
      <feMerge>
        <feMergeNode in="SourceGraphic" />
        <feMergeNode in="innerShade" />
        <feMergeNode in="innerLit" />
      </feMerge>
    </filter>
  );
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
      <defs>
        <filter id="engrave-featured" x="-4%" y="-12%" width="108%" height="124%" colorInterpolationFilters="sRGB">
          {/* The recessed letter and fine mineral grain share one height map. */}
          <feGaussianBlur in="SourceAlpha" stdDeviation="0.62" result="softCut" />
          <feComponentTransfer in="softCut" result="recess">
            <feFuncA type="table" tableValues="1 0" />
          </feComponentTransfer>
          <feTurbulence type="fractalNoise" baseFrequency="0.23 0.32" numOctaves="2" seed="12" result="grain" />
          <feColorMatrix in="grain" type="matrix"
            values="0 0 0 0 0   0 0 0 0 0   0 0 0 0 0   0.06 0.09 0.04 0 0" result="roughness" />
          <feComposite in="recess" in2="roughness" operator="arithmetic" k2="0.88" k3="1" result="depth" />
          <feDiffuseLighting in="depth" surfaceScale="3.1" diffuseConstant="1.03"
            style={{ lightingColor: "var(--feature-diffuse)" }} result="diffuse">
            <feDistantLight azimuth="225" elevation="48" />
          </feDiffuseLighting>
          <feComposite in="diffuse" in2="SourceGraphic" operator="arithmetic" k1="0.74" k3="0.38" result="shaded" />
          <feComposite in="shaded" in2="SourceAlpha" operator="in" result="letter" />
          <feSpecularLighting in="depth" surfaceScale="3.1" specularConstant="0.5" specularExponent="22"
            style={{ lightingColor: "var(--feature-reflection)" }} result="reflection">
            <feDistantLight azimuth="225" elevation="48" />
          </feSpecularLighting>
          <feComposite in="reflection" in2="SourceAlpha" operator="in" result="facet" />
          <feMerge>
            <feMergeNode in="letter" />
            <feMergeNode in="facet" />
          </feMerge>
        </filter>
        {/* depth ≈ 2.5% and softness ≈ 2.5% of the letter size, never under
            half a pixel; strength grows with size, so thin small letters get
            only a trace of shadow and large ones a visible groove */}
        {ENGRAVE_SIZES.map((size, n) =>
          filter(
            `engrave-inset-${n + 1}`,
            Math.max(0.5, size * 0.025),
            Math.max(0.6, size * 0.025),
            ENGRAVE_STRENGTH[n]!,
          ),
        )}
      </defs>
    </svg>
  );
}

/** Letter sizes (px) the inner-shadow filters are made for, smallest first. */
export const ENGRAVE_SIZES = [12, 17, 24, 34, 48, 68, 96] as const;

/** How strong the inner shadow is at each size: faint on small text. */
const ENGRAVE_STRENGTH = [0, 0, 0, 0.22, 0.36, 0.5, 0.6] as const;

/** Which filter (1..7) suits letters of this size. */
export function engraveCut(fontPx: number): number {
  let best = 0;
  for (let i = 0; i < ENGRAVE_SIZES.length; i += 1) {
    if (Math.abs(ENGRAVE_SIZES[i]! - fontPx) < Math.abs(ENGRAVE_SIZES[best]! - fontPx)) best = i;
  }
  return best + 1;
}
