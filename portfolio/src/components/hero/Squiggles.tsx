// Thin hand-drawn lines over the hero, traced from the reference layout (1014 x 768).
const PATHS = [
  { d: "M392 258 C300 300 150 350 40 405 C-22 436 -12 482 22 520 C32 533 42 541 50 546", delay: 0.5 },
  { d: "M270 133 C275 220 261 330 266 420 C268 455 266 478 262 492", delay: 1.1 },
  {
    d: "M612 127 C631 117 649 150 640 186 L735 153 L641 187 C660 215 680 262 700 280 C716 292 723 270 740 235 C752 212 762 192 772 188 C783 186 790 223 803 220 C821 216 850 160 880 140 C900 128 912 150 930 140 C950 128 965 105 976 86",
    delay: 1.5,
  },
];

export function Squiggles({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1014 768"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    >
      {PATHS.map((path) => (
        <path
          key={path.d}
          d={path.d}
          pathLength={1}
          className="squiggle-path"
          style={{ animationDelay: `${path.delay}s` }}
        />
      ))}
    </svg>
  );
}
