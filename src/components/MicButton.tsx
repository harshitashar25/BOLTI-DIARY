"use client";

export function MicButton({
  onClick,
  label = "दबाइए और बोलिए",
  active = false,
  disabled = false,
}: {
  onClick: () => void;
  label?: string;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <button
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={`relative flex h-40 w-40 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 disabled:opacity-50 ${
          active ? "bg-danger" : "bg-brand"
        }`}
      >
        {active && <span className="absolute inset-0 animate-ping rounded-full bg-danger/40" />}
        <svg viewBox="0 0 24 24" className="relative h-16 w-16" fill="currentColor" aria-hidden>
          {active ? (
            <rect x="6" y="6" width="12" height="12" rx="2" />
          ) : (
            <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
          )}
        </svg>
      </button>
      <span className="text-lg font-bold text-brand">{label}</span>
    </div>
  );
}
