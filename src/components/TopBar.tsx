import Link from "next/link";

export function TopBar({ title, back = "/" }: { title: string; back?: string | null }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 bg-brand px-2 py-1 text-white no-print">
      {back !== null && (
        <Link
          href={back}
          className="flex min-h-tap min-w-tap items-center justify-center text-2xl"
          aria-label="वापस"
        >
          ←
        </Link>
      )}
      <h1 className="flex-1 truncate text-lg font-bold">{title}</h1>
      <Link href="/anm" className="min-h-tap px-2 py-3 text-sm font-semibold">
        ANM
      </Link>
      <Link
        href="/settings"
        className="flex min-h-tap min-w-tap items-center justify-center text-xl"
        aria-label="सेटिंग्स"
      >
        ⚙
      </Link>
    </header>
  );
}
