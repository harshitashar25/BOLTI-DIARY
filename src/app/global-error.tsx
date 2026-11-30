"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="hi">
      <body style={{ fontFamily: "sans-serif", padding: 24, textAlign: "center" }}>
        <h1>कुछ गड़बड़ हो गई</h1>
        <p>
          <button onClick={reset} style={{ minHeight: 56, padding: "0 20px", fontSize: 18 }}>
            दोबारा कोशिश करें
          </button>
        </p>
        <p>
          <a href="/?demo=1" style={{ fontSize: 18 }}>
            DEMO MODE
          </a>
        </p>
      </body>
    </html>
  );
}
