# Recording the prototype video (≈ 2 minutes)

## Before you record

1. Start the app: `docker compose up --build` (or `npm run build && npm start`).
2. Open **Google Chrome** at **http://localhost:3000**. The microphone needs `localhost` or HTTPS; Chrome or Edge are needed for keyless voice input.
3. Stay **online**. Without a Sarvam key, the live mic uses Chrome's own speech recognition (labelled "Browser STT (Chrome, demo only)"). For an offline take, use **DEMO MODE** instead (Part B).
4. **⚙ सेटिंग्स → ↺ Reset demo data** right before every take. This brings back all 5 due visits (including Sunita Kumari, Ward 3) and clears test records. If Ward 3 already shows "✓ हो गई", you forgot this step.
5. Turn the volume up: the app speaks every question. Wait for **"🎤 बोलिए… सुन रही हूँ"** before you answer.

## Part A: live voice visit (Clip A story, spoken by you)

| Step | You do / say | The app does |
|---|---|---|
| 1 | Home: point at "आज का काम", the due list and the synthetic-data banner. Tap the green mic, then **सहमत हूँ – शुरू करें**. Allow the microphone. | "बोल रही हूँ…", waveform and timer; your words appear live. |
| 2 | Say slowly, in one go: **"वार्ड तीन वाली सुनीता के घर गई, बच्चा सात दिन का है, वज़न दो पॉइंट तीन किलो, दूध ठीक से पी रहा है, साँस तेज़ नहीं है, झटके नहीं, पीला नहीं, नाभि में मवाद नहीं, सुस्त नहीं, छाती नहीं धँसती, थोड़ा गरम लग रहा था।"** Then stay quiet (it stops after ~2.5 s) or tap **■ बोल दिया**. | Picks Sunita Kumari (Ward 3, newborn), fills the HBNC record. |
| 3 | It asks **"बच्चे का तापमान कितना था?"**. Answer: **"साढ़े सैंतीस"**. | Full-red **ख़तरा!** screen speaks: N08 (low birth weight + temperature) above N01 (fever). |
| 4 | Show **📞 एएनएम को कॉल करें** and **💬 WhatsApp से भेजें** (and the "रेफ़रल दर्ज" stamp). Tap **आगे बढ़ें →**. | Review screen; it reads back *"सुनीता कुमारी, 7 दिन, वज़न 2.3 किलो, तापमान 37.5 डिग्री। यह सही है?"* |
| 5 | When it shows **"हाँ" या "बदलें" बोलिए**, say **"हाँ"**. | "✓ सेव हो गया · आवाज़ मिटा दी गई". |
| 6 | Optional before step 5: tap any field (e.g. वज़न) to show the **evidence sheet**: your exact words highlighted. | |
| 7 | Tap **ANM**: KPIs, the red alerts (Mark acknowledged / WhatsApp), the visit table, **⬇ CSV**. Then **छाप लें** on the record for the A4 register print. | |

If recognition mishears a follow-up answer, use the tap buttons under the question (or **🎤 जवाब बोलिए** to try again). Any field can be corrected by tapping it.

## Part B: offline DEMO MODE (no mic, no network, no keys)

DEMO MODE and the synthetic-data banner only appear when **no** Sarvam key is set. To record Part B, start without `.env` (e.g. rename it to `.env.off`) and restart Docker.

Home → **▶ DEMO MODE**:

- **Clip A**: the same story replayed: 1 question → red alert → read-back → tap **हाँ**.
- **Clip A2**: no ward said → **"कौन सी सुनीता?"** sheet (auto-picks Ward 3).
- **Clip B**: Meena, ANC 8 months, BP 110/80 → no questions, no alert.
- **Clip C**: noise → "पीछे शोर ज़्यादा है…" → **Clip A से दोबारा**.

## Lines to say on camera (optional)

- "The AI only fills what she said, and every value links to her exact words."
- "Danger signs are decided by fixed rules, never the AI; the alert always says: tell the ANM today."
- "Audio is deleted the moment she says हाँ. All data here is synthetic."
