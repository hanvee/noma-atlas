const line = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const PlayIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor" aria-hidden>
    <path d="M2 1.8C2 .5 3.300 0 4.200.600l8 5.200c1 .600 1 1.800 0 2.400l-8 5.200C3.300 14 2 13.500 2 12.200z" />
  </svg>
);
export const StopIcon = () => (
  <svg width="12" height="12" fill="currentColor" aria-hidden>
    <rect width="12" height="12" rx="2.5" />
  </svg>
);
export const PauseIcon = () => (
  <svg width="18" height="18" {...line}>
    <path d="M6 3.500v11M12 3.500v11" />
  </svg>
);
export const ResumeIcon = () => (
  <svg width="18" height="18" {...line}>
    <path d="M5 3l10 6-10 6z" />
  </svg>
);
export const FrameIcon = () => (
  <svg width="16" height="16" {...line}>
    <path d="M1 5V1h4M11 1h4v4M15 11v4h-4M5 15H1v-4" />
  </svg>
);
export const GripIcon = () => (
  <svg width="8" height="18" fill="currentColor" aria-hidden>
    {[3, 9, 15].flatMap((y) =>
      [2, 6.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.600" />),
    )}
  </svg>
);
export const DotsIcon = () => (
  <svg width="18" height="4" fill="currentColor" aria-hidden>
    {[2, 9, 16].map((x) => (
      <circle key={x} cx={x} cy="2" r="2" />
    ))}
  </svg>
);
