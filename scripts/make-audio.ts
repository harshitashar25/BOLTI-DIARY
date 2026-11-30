// Pre-generate the phrase bank as WAV files. Run manually: SARVAM_API_KEY=... npm run make-audio
// Output: public/audio/<id>.wav + public/audio/manifest.json (commit both). Without the files the app
// falls back to speechSynthesis + on-screen text.
import fs from "node:fs";
import path from "node:path";
import { PHRASES } from "../src/lib/i18n/hi";
import { sarvamTts } from "../src/lib/server/providers/sarvam";

async function main() {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    console.error("SARVAM_API_KEY not set – nothing generated. The app will use speechSynthesis fallback.");
    process.exit(1);
  }
  const model = process.env.SARVAM_TTS_MODEL?.trim() || "bulbul:v3";
  const outDir = path.join(__dirname, "..", "public", "audio");
  fs.mkdirSync(outDir, { recursive: true });
  const done: string[] = [];
  for (const [id, text] of Object.entries(PHRASES)) {
    try {
      const bytes = await sarvamTts(text.slice(0, 120), { apiKey, model, timeoutMs: 20000 });
      fs.writeFileSync(path.join(outDir, `${id}.wav`), bytes);
      done.push(id);
      console.log(`ok   ${id}`);
    } catch (e) {
      console.log(`fail ${id}: ${(e as Error).message}`);
    }
  }
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(done, null, 2) + "\n");
  console.log(`${done.length}/${Object.keys(PHRASES).length} phrases written.`);
}

void main();
