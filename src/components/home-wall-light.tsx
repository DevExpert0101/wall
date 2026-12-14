import { useId } from "react";

/** Projected light with soft occlusion, composited over the existing stone. */
export function HomeWallLight() {
  const id = useId();
  const falloff = `${id}-falloff`;
  const penumbra = `${id}-penumbra`;
  const scatter = `${id}-scatter`;
  const occlusion = `${id}-occlusion`;

  return (
    <svg
      className="home-wall-light"
      viewBox="0 0 1200 800"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={falloff} gradientUnits="userSpaceOnUse" x1="120" y1="0" x2="1050" y2="660">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.9" />
          <stop offset="0.43" stopColor="currentColor" stopOpacity="0.58" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
        <filter id={penumbra} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id={scatter} x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="28" />
        </filter>
        <mask id={occlusion} maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="800">
          <rect width="1200" height="800" fill="white" />
          {/* Irregular shadow from the rough opening the light passes through. */}
          <path
            d="M92 -40 131 -40 162 12 211 41 218 63 286 114 314 147 384 196 405 225 487 286 565 363 477 310 420 258 370 227 332 190 265 151 230 114 184 86 166 62 112 22Z"
            fill="black"
            opacity="0.76"
            filter={`url(#${penumbra})`}
          />
          <path
            d="M258 -34 293 -34 587 227 633 276 589 257 523 204 387 100Z"
            fill="black"
            opacity="0.62"
            filter={`url(#${penumbra})`}
          />
        </mask>
      </defs>
      <g fill={`url(#${falloff})`}>
        <path
          d="M-94 -54 H388 L1162 650 1002 743 736 614 425 432 -94 140Z"
          opacity="0.36"
          filter={`url(#${scatter})`}
        />
        <g mask={`url(#${occlusion})`}>
          <path
            d="M-52 -40 H328 L1084 639 938 678 814 632 690 543 539 457 461 392 369 343 314 300 237 258 178 215 113 184 54 135 -52 78Z"
            opacity="0.71"
            filter={`url(#${penumbra})`}
          />
          <path d="M12 -26 H83 L594 429 513 383Z" opacity="0.35" filter={`url(#${penumbra})`} />
          <path d="M329 -28 H351 L999 558 934 524Z" opacity="0.46" filter={`url(#${penumbra})`} />
        </g>
      </g>
    </svg>
  );
}
