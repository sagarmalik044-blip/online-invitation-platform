# Device test script for the owner (B13, T-033)

**Hinglish mein saar:** yeh test aapko apne asli phone par karne hain, WhatsApp, Instagram aur Facebook ke andar link khol kar. Computer par emulation se jo jaanch ho sakti thi woh ho chuki hai (`scripts/qa/inapp-check.mjs`), lekin asli app ka browser sirf asli phone par dikhta hai. Koi payment poora mat kijiye, aur message sirf apne hi number par bhejiye.

Phase 4 exit needs these checks on real phones (PHASE-4-PLAN.md, section E). Emulation already covers the logic; this script covers what only a real app's browser shows: its own toolbar, the keyboard, the UPI app hand-off, sound, and real scrolling speed.

## 1. Before you start (10 minutes, once)

1. Phones: at least one Android phone; an iPhone too if you have one. Install WhatsApp, Instagram and Facebook (with Messenger) and sign in with your own accounts.
2. The prototype runs on your computer, so the phone must reach it over your home Wi-Fi:
   - On the computer, in the `prototype/web` folder, run `pnpm build`, then `pnpm exec vite preview --host --port 5174`.
   - The command prints a "Network" address such as `http://192.168.1.20:5174/`. That is the address for the phone.
   - Windows may ask whether Node.js can use private networks. Allowing it is your choice; allow "Private networks" only, never "Public".
   - The phone must be on the same Wi-Fi. Open the address in the phone's normal browser once to confirm it loads.
3. In WhatsApp, open the chat with yourself ("Message yourself"). You will send each link there and tap it. For Instagram and Facebook, send the link to yourself in a direct message, or to a close friend who agrees to help.

The links to send (replace the address with yours):

| What | Link |
|---|---|
| Marketing site | `http://<address>:5174/` |
| A guest's invitation | `http://<address>:5174/invite/?g=k7x2qa` |
| Hindi invitation | `http://<address>:5174/invite/?g=k7x2qa&lang=hi` |
| Templates | `http://<address>:5174/templates` |

## 2. In each app: WhatsApp, Instagram, Facebook (and Messenger)

Tap the link inside the app, so it opens in the app's own browser. Then go through the list. Write Pass or Fail, and take a screenshot of anything that looks wrong.

### Marketing site

| # | Check | WhatsApp | Instagram | Facebook |
|---|---|---|---|---|
| M1 | The page opens within a few seconds; the opening name animation finishes | | | |
| M2 | Scrolling down and up is smooth; nothing jumps or stays stuck | | | |
| M3 | The words of each hero are readable; nothing runs off the screen's edge | | | |
| M4 | The menu opens and closes; its links work | | | |
| M5 | The language switch changes to Hindi in one tap | | | |
| M6 | Turning the phone sideways and back keeps the page whole | | | |

### Invitation (the guest's page)

| # | Check | WhatsApp | Instagram | Facebook |
|---|---|---|---|---|
| I1 | The closed doors show; one tap opens them | | | |
| I2 | Music starts after the tap (if the phone is not on silent); the music button mutes and unmutes | | | |
| I3 | The top button changes the language in one tap | | | |
| I4 | Instagram and Facebook show a short note suggesting the phone's browser; WhatsApp does not | | | |
| I5 | The functions, dates and venue show; the map link opens the map | | | |
| I6 | The reply form: choose an answer, send it; the thank-you shows | | | |
| I7 | Shagun: choose an amount, tap "Pay with a UPI app". A UPI app opens with the amount filled. **Do not pay: go back or cancel in the UPI app.** | | | |
| I8 | Shagun: "Show the UPI QR code" shows the code; a second phone's UPI scanner reads it (again, **do not pay**) | | | |
| I9 | Photos: the gallery opens and swipes | | | |
| I10 | The keyboard does not hide the field you are typing in | | | |

### The host's send queue (only in your phone's normal browser, as a host would use it)

| # | Check | Result |
|---|---|---|
| S1 | In the studio, add one guest with **your own** phone number, then open the send queue | |
| S2 | "Send to …" opens WhatsApp with the message and the guest's personal link filled in; send it to yourself only | |
| S3 | Back in the browser, the queue moves to the next guest and marks the first as sent | |

## 3. What to send back

- The three tables with Pass or Fail, the phone model and its Android or iOS version, and the app versions (each app's Settings → About).
- Screenshots of every Fail.
- Anything that felt slow or cheap, in your own words: that is the "feels expensive" check (register row D06) that only you can judge.

## 4. Safety

- No real payment: every UPI screen is cancelled before paying.
- Messages go only to your own number or to someone who agreed to help.
- The prototype keeps its records only in the phone's browser; nothing is sent to a server. Clearing the browser's data removes them.
- When you finish, stop the preview on the computer (Ctrl+C in its window).
