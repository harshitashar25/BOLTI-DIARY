import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md p-6 text-center">
      <h1 className="text-xl font-bold">यह पेज नहीं मिला</h1>
      <Link href="/" className="btn-primary mt-4">
        होम – आज का काम
      </Link>
    </main>
  );
}
