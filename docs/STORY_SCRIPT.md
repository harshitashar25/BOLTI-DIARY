# Bolti Diary – story narration script (≈ 3 minutes)

A voice-over you read while you drive the app. The story follows one ASHA ("ASHA didi") and one family: **Sunita Kumari, Ward 3**, whose baby is seven days old. Lines in **bold** are what you say aloud; lines marked 👉 are what you do on screen. All data is synthetic.

**Before you start:** open Chrome at http://localhost:3000, go to ⚙ सेटिंग्स → ↺ Reset demo data, return to Home, volume up. See `docs/DEMO_SCRIPT.md` for the exact words to speak into the mic.

## Cheat sheet: only 3 things to say into the mic

| When | Say |
|---|---|
| Scene 2, the visit | **"वार्ड तीन वाली सुनीता के घर गई, बच्चा सात दिन का है, वज़न दो पॉइंट तीन किलो, दूध ठीक से पी रहा है, साँस तेज़ नहीं है, झटके नहीं, पीला नहीं, नाभि में मवाद नहीं, सुस्त नहीं, छाती नहीं धँसती, थोड़ा गरम लग रहा था।"** |
| Scene 4, temperature question | **"साढ़े सैंतीस"** |
| Scene 6, read-back question | **"हाँ"** |

Everything else in the story is narration for the camera (not said to the app). Wait for "बोलिए, मैं सुन रही हूँ" and "🎤 बोलिए… सुन रही हूँ" before each answer.

---

## Scene 1 – The problem (Home, 0:00–0:25)

👉 Show Home with "आज का काम".

**"Meet ASHA didi. Every day she walks from house to house in her village, checking mothers and newborns. And every night she sits with a pile of paper registers, copying what she saw, and she can use up to seven different apps. By evening she is tired, and a small warning sign can get lost.**

**Bolti Diary changes that. She does not type. She just talks. This is her home screen: 'आज का काम', today's work. Five households are due. Sunita Kumari in Ward 3 is one of them, a seven-day-old newborn, due for a home visit."**

👉 Point at the due list, the weekly counter ("N बाक़ी") and the red/amber status of each household.

## Scene 2 – At Sunita's door (Mic, 0:25–1:05)

👉 Tap the green mic. Tap **सहमत हूँ – शुरू करें**. Allow the microphone.

**"Didi reaches Sunita's house, taps the mic, and agrees to the privacy note first. Now the app says, 'बोलिए, मैं सुन रही हूँ', 'speak, I am listening'. She talks naturally, in Hindi or Hinglish, the way she would tell the ANM."**

🎤 **Say into the app (slowly, in one go, then stay quiet ~2.5 s or tap ■ बोल दिया):**

> **"वार्ड तीन वाली सुनीता के घर गई, बच्चा सात दिन का है, वज़न दो पॉइंट तीन किलो, दूध ठीक से पी रहा है, साँस तेज़ नहीं है, झटके नहीं, पीला नहीं, नाभि में मवाद नहीं, सुस्त नहीं, छाती नहीं धँसती, थोड़ा गरम लग रहा था।"**

Your words appear live on screen.

**"She did not pick a form or tick any boxes. She just said what she saw."**

## Scene 3 – Only what she said (Review, 1:05–1:35)

👉 Pause on the processing screen, then the Review screen.

**"In a few seconds the app has found the right person, Sunita Kumari of Ward 3, and filled the newborn visit record: age, weight, feeding, breathing. Here is the part I care about most. Tap any value, say the weight, and the app shows her own words highlighted: 'do point teen kilo'. Every number links back to her exact sentence. The AI is only allowed to write down what she actually said. If a value is not in her words, it is not filled in."**

👉 Tap the weight field to open the evidence sheet; close it.

## Scene 4 – It asks, but never too much (Follow-up, 1:35–1:55)

**"She did not mention the baby's temperature. So the app asks one short question aloud: 'बच्चे का तापमान कितना था?' It will never ask more than three questions. Didi answers, 'साढ़े सैंतीस', thirty-seven and a half."**

🎤 **Say into the app (after "🎤 बोलिए… सुन रही हूँ" shows):**

> **"साढ़े सैंतीस"**

If it mishears, tap the answer button under the question, or **🎤 जवाब बोलिए** to try again.

## Scene 5 – The red alert (Alert, 1:55–2:25)

👉 The full-red **ख़तरा!** screen appears and speaks.

**"And now the screen turns red, and it speaks out loud. A baby of 2.3 kilos with a raised temperature is a danger sign. Notice: this decision was not made by the AI. It comes from fixed, written rules, the same every time. The app does not diagnose and does not give treatment advice. It says one thing: tell the ANM today.**

**Two big buttons: call the ANM, or send a WhatsApp message with the details. The referral is logged automatically. Didi has not had to remember a single rule."**

👉 Point at 📞 एएनएम को कॉल करें, 💬 WhatsApp, the "रेफ़रल दर्ज" stamp. Tap **आगे बढ़ें →**.

## Scene 6 – Read back and save (Review, 2:25–2:45)

**"Before anything is saved, the app reads the record back in Hindi: 'सुनीता कुमारी, सात दिन, वज़न दो पॉइंट तीन किलो, तापमान साढ़े सैंतीस डिग्री। यह सही है?' She says 'हाँ'. Saved, and the voice recording is deleted right then. If something is wrong, she says 'बदलें' and fixes that one field."**

🎤 **Say into the app (when it shows "हाँ" या "बदलें" बोलिए):**

> **"हाँ"**

👉 Show "✓ सेव हो गया · आवाज़ मिटा दी गई".

## Scene 7 – Home updates, ANM sees it (Home + ANM, 2:45–3:15)

👉 Go Home: Sunita now shows "✓ हो गई" and the weekly counter moves up by one.

**"Back on the home screen Sunita is ticked off, and the weekly counter moved up. Four households left for the day."**

👉 Tap **ANM**.

**"Meanwhile the ANM's dashboard shows the whole picture: how many visits are documented, one red alert for Sunita's baby waiting to be acknowledged, and a table of every visit. She can mark the alert acknowledged, send WhatsApp, export CSV or JSON, or print an A4 register page, so the paper register is filled by a click, not a pen."**

👉 Tap **Mark acknowledged**, show the CSV button, optionally **छाप लें**.

## Scene 8 – Closing (3:15–3:30)

**"No typing. No forms. Every value traced to her own words. Danger signs decided by fixed rules, not guesses. A spoken alert and one tap to reach the ANM. And it still works with no network in Demo Mode. That is Bolti Diary: speak the visit, and the record is done."**

---

## Optional extras (30 s each, if time allows)

- **Offline / no keys (Demo Mode):** ▶ DEMO MODE → Clip A replays the same story with no microphone and no network. Clip A2 shows the "कौन सी सुनीता?" question when no ward is said. Clip B (Meena, ANC) shows a normal visit with no alert. Clip C shows the noise re-prompt.
- **Privacy line:** "Records stay in the browser. The server keeps nothing. Raw audio is deleted when she says हाँ. All data in this demo is synthetic."
- **Honest limits:** "Danger-sign thresholds are demo values; production must use the official HBNC/ANC module values. Accuracy on real rural audio is still to be tested."
