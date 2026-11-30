# Bolti Diary – full demo script (story + working, one file)

One file to record the video from. Each scene has three parts:

- 🎙 **Narration** – the story you tell to the camera (Sunita's visit, told through ASHA didi).
- 🎤 **You say into the app** – the exact words for the microphone (only 3 lines in total).
- 🖥 **What the app does** – the working on screen, so you can point at it as it happens.

All data is synthetic. Story: ASHA didi visits **Sunita Kumari, Ward 3**, whose newborn is 7 days old.

## Before you record

1. `docker compose up --build`, open **Chrome** at http://localhost:3000 (the mic needs localhost or HTTPS). Stay online.
2. **⚙ सेटिंग्स → ↺ Reset demo data** before every take. This restores all 5 due visits, including Sunita (Ward 3). If Ward 3 already shows "✓ हो गई", you skipped this.
3. Volume up. The app speaks every question. Always wait for the listening cue before you answer.

## Cheat sheet: the only 3 things you say into the mic

| Scene | Say |
|---|---|
| 2, the visit | **"वार्ड तीन वाली सुनीता के घर गई, बच्चा सात दिन का है, वज़न दो पॉइंट तीन किलो, दूध ठीक से पी रहा है, साँस तेज़ नहीं है, झटके नहीं, पीला नहीं, नाभि में मवाद नहीं, सुस्त नहीं, छाती नहीं धँसती, थोड़ा गरम लग रहा था।"** |
| 4, temperature question | **"साढ़े सैंतीस"** |
| 6, read-back question | **"हाँ"** |

---

## Scene 1 – The problem (Home, 0:00–0:25)

🎙 **"Meet ASHA didi. Every day she walks from house to house checking mothers and newborns. Every night she copies what she saw into paper registers, and she can use up to seven different apps. By evening she is tired, and a small warning sign can get lost. Bolti Diary changes that: she does not type, she just talks. This is her home screen, 'आज का काम', today's work. Five households are due. Sunita Kumari in Ward 3 is one of them, a seven-day-old newborn."**

🖥 **Working:** Home lists today's due households from the local due list (stored in the browser, no server database). The weekly counter counts households done versus remaining. A banner says the data is synthetic. With a Sarvam key set, the banner and DEMO MODE button are hidden. 👉 Point at the due list and the counter.

## Scene 2 – At Sunita's door (Mic, 0:25–1:05)

🎙 **"Didi reaches Sunita's house, taps the mic and agrees to the privacy note. The app says 'बोलिए, मैं सुन रही हूँ', speak, I am listening. She talks naturally in Hindi or Hinglish, the way she would tell the ANM. No form, no boxes."**

🎤 **Say (slowly, in one go, then stay quiet ~2.5 s or tap ■ बोल दिया):**

> **"वार्ड तीन वाली सुनीता के घर गई, बच्चा सात दिन का है, वज़न दो पॉइंट तीन किलो, दूध ठीक से पी रहा है, साँस तेज़ नहीं है, झटके नहीं, पीला नहीं, नाभि में मवाद नहीं, सुस्त नहीं, छाती नहीं धँसती, थोड़ा गरम लग रहा था।"**

🖥 **Working:** 👉 Tap the green mic → **सहमत हूँ – शुरू करें** → allow the microphone. The app first speaks the cue (so it is not recorded), then opens the mic: waveform, timer, "बोलिए… सुन रही हूँ 🎤". Audio is cut into 16 kHz WAV and sent to Sarvam speech-to-text (`saaras:v4`). Without a key, Chrome's own recogniser is used and labelled "Browser STT (Chrome, demo only)". If audio is too quiet or noisy, it asks her to repeat instead of guessing.

## Scene 3 – Only what she said (Review, 1:05–1:35)

🎙 **"In seconds the app has found the right person, Sunita Kumari of Ward 3, and filled the newborn visit record: age, weight, feeding, breathing. And here is what matters most: tap any value and it shows her own words highlighted. 'do point teen kilo'. Every number links back to her exact sentence. The AI may only write down what she actually said; if a value is not in her words, it stays empty."**

🖥 **Working:** The transcript goes to the LLM (`sarvam-105b`, temperature 0) which only *extracts* fields as JSON. Code then verifies each value: the quote must appear verbatim in the transcript, numbers must be inside the quote, and a yes/no must match the negation ("tez nahi" = false). Failing values are blanked and flagged. Empty fields are filled by the keyless rule-based extractor only if they pass the same check. The person is matched by name and ward in code; the AI never picks the person. 👉 Tap the weight field to open the evidence sheet, then close it.

## Scene 4 – It asks, but never too much (Follow-up, 1:35–1:55)

🎙 **"She did not mention the baby's temperature, so the app asks one short question out loud: 'बच्चे का तापमान कितना था?' It never asks more than three questions. Didi answers: thirty-seven and a half."**

🎤 **Say (after "🎤 बोलिए… सुन रही हूँ" shows):**

> **"साढ़े सैंतीस"**

🖥 **Working:** A single follow-up queue (max 3) asks only what is missing and matters, in a fixed order: temperature, feeding, breathing, sweep, weight. The answer is turned into 37.5 by the Hindi number parser (*saadhe*, *dhai*, *dedh*, *sawa*...). If it mishears, tap the answer button under the question, or **🎤 जवाब बोलिए** to retry.

## Scene 5 – The red alert (Alert, 1:55–2:25)

🎙 **"Now the screen turns red and speaks. A baby of 2.3 kilos with a raised temperature is a danger sign. This decision was not made by the AI. It comes from fixed, written rules, the same every time. The app does not diagnose and gives no treatment advice. It says one thing: tell the ANM today. Two big buttons: call the ANM, or WhatsApp the details. The referral is logged automatically."**

🖥 **Working:** 17 deterministic rules (`rules/rules.json`, version demo-0.2) run on the verified fields. Here **HBNC-N08** (raised temperature + birth weight 2.4 kg or less) is shown above **HBNC-N01** (fever). The spoken alert plays alone; nothing else talks over it. Fields the rules cannot use go to "यह जाँच नहीं हो पाई" instead of being guessed. A referral record is stamped ("रेफ़रल दर्ज"). 👉 Point at 📞 एएनएम को कॉल करें, 💬 WhatsApp से भेजें, the stamp; tap **आगे बढ़ें →**.

## Scene 6 – Read back and save (Review, 2:25–2:45)

🎙 **"Before anything is saved, the app reads the record back in Hindi: 'सुनीता कुमारी, सात दिन, वज़न दो पॉइंट तीन किलो, तापमान साढ़े सैंतीस डिग्री। यह सही है?' She says 'हाँ'. Saved, and the voice recording is deleted at that moment. If something is wrong she says 'बदलें' and fixes that one field."**

🎤 **Say (when it shows "हाँ" या "बदलें" बोलिए):**

> **"हाँ"**

🖥 **Working:** The read-back is a short Devanagari template (120 characters at most) and never says "सब ठीक है". On "हाँ" the record is written to the browser database (Dexie/IndexedDB), the visit's due item is marked done, the next due date is computed (HBNC visits at day 3/7/14/21/28/42), and the raw audio is deleted. 👉 Show "✓ सेव हो गया · आवाज़ मिटा दी गई".

## Scene 7 – Home updates, ANM sees it (Home + ANM, 2:45–3:15)

🎙 **"Back on the home screen Sunita is ticked off and the weekly counter moved up: four households left. Meanwhile the ANM's dashboard shows the whole picture: visits documented, one red alert for Sunita's baby waiting to be acknowledged, and a table of every visit. She can acknowledge the alert, send WhatsApp, export CSV or JSON, or print an A4 register page. The paper register is filled by a click, not a pen."**

🖥 **Working:** Home keeps today's finished visits in the list with a tick, so the list matches the counter. The ANM page (`/anm`) reads this browser's data: six KPI cards, one alert card per visit, a visit table with status chips (phone view shows cards), **⬇ CSV** and JSON export, and **छाप लें** opens the A4 register print view. 👉 Tap **ANM** → **Mark acknowledged** → show **⬇ CSV** → optionally **छाप लें**.

## Scene 8 – Closing (3:15–3:30)

🎙 **"No typing. No forms. Every value traced to her own words. Danger signs decided by fixed rules, not guesses. A spoken alert and one tap to reach the ANM. And it still works with no network, in Demo Mode. That is Bolti Diary: speak the visit, and the record is done."**

---

## Optional extras (30 s each)

- **Offline Demo Mode (no mic, no network, no keys):** only shows when no Sarvam key is set (rename `.env` to `.env.off`, restart Docker). Home → **▶ DEMO MODE**: **Clip A** replays this story; **Clip A2** (no ward said) asks "कौन सी सुनीता?" and auto-picks Ward 3; **Clip B** (Meena, ANC, BP 110/80) has no questions and no alert; **Clip C** (noise) re-prompts, then "Clip A से दोबारा".
- **Privacy line:** "Records stay in the browser, the server keeps nothing, raw audio is deleted on हाँ, and everything here is synthetic."
- **Honest limits:** "Thresholds are demo values; production must use the official HBNC/ANC module values. Accuracy on real rural audio is still to be tested."
