"use client";
import Link from "next/link";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md p-6 text-center">
      <p className="text-4xl">😕</p>
      <h1 className="mt-2 text-xl font-bold">कुछ गड़बड़ हो गई</h1>
      <div className="mt-4 grid gap-3">
        <button className="btn-primary" onClick={reset}>
          दोबारा कोशिश करें
        </button>
        <Link href="/?demo=1" className="btn-outline">
          DEMO MODE
        </Link>
        <Link href="/" className="btn text-brand">
          होम
        </Link>
      </div>
    </main>
  );
}
