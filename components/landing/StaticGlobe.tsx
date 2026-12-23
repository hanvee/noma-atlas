export function StaticGlobe({ label }: { label?: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <svg
        viewBox="0 0 400 400"
        className="aspect-square h-[78%] max-w-full"
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <circle cx="200" cy="200" r="168" fill="#f5f5f7" stroke="#d6d6d6" strokeWidth="1.5" />
        <path
          d="M118 236 C 170 120, 270 110, 312 170"
          fill="none"
          stroke="#b64400"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="118" cy="236" r="4" fill="#b64400" />
        <circle cx="312" cy="170" r="4" fill="#b64400" />
      </svg>
    </div>
  );
}
