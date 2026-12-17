# The changelog voice

The changelog video uses one cloned voice. This file says how to make the clone, and gives a text to read for the recording.

## Which clone

| | Instant Voice Clone | Professional Voice Clone |
|---|---|---|
| ElevenLabs plan | Starter and above | Creator and above (one PVC slot) |
| Audio | 1–2 minutes (not more than 3) | 30 minutes at least, 1–3 hours is best |
| Ready | In about a minute | 3–24 hours of training |
| Check | A consent box | You read verification lines in your own voice. It must be your own voice. |
| Quality | Good. It copies the sound, less the delivery. | Almost the same as the real voice. |

Start with an Instant Voice Clone. If it does not sound like you, or loses the accent, make a Professional Voice Clone. The cost per character is the same for both (1 credit for each character on Eleven v4).

## 1. Record

1. Use a quiet room with soft furniture. A small room with curtains is better than a large empty room.
2. Use a USB or XLR microphone, 15–20 cm from your mouth. Do not use the laptop microphone.
3. Read the text below in the voice you want in the videos: refined, calm, with some enthusiasm. Keep the same tone, speed and distance all the way.
4. Keep the level at about −23 to −18 dB RMS, with peaks below −3 dB. Do not add music, reverb or effects.
5. Export a WAV file, or an MP3 at 192 kbps or more.

For a Professional Voice Clone, record 30 minutes or more: read the text below, then read earlier changelog entries in the same way.

## 2. Make the clone in ElevenLabs

Use the same ElevenLabs account as the API key in `~/.config/artsvp/elevenlabs.env` (or the GitHub secret). A voice in another account does not work with that key.

1. Open elevenlabs.io → **Voices** → **Create a voice** (or **Add a new voice**) → **Instant Voice Clone**.
2. Upload the recording.
3. Name it `ARTSVP changelog`.
4. Turn on **Remove background noise** only if the room was noisy.
5. Tick the box that says you have the right and consent to clone the voice, and save.
6. Open the voice's menu and choose **Copy voice ID**. The voice ID is not a secret.

## 3. Use it

Put the voice ID in `VOICES` in `video/lib/week.mjs` as `changelog`, or in a week's `script.json` as `"voice": "<voice id>"`. Then make a test:

```bash
node video/make.mjs 2026-11-30 --script style-salon.json --preview
```

## Text to read (about 2 minutes)

> This week at ARTSVP, your booking pages can live on a domain of your own. On Settings, Developer, add up to three domains, and choose the one you want live. Every link you send then uses it.
>
> Every organisation can now turn on Inbox. Guest replies collect in one place, on a support address of your own, instead of in somebody's busy personal inbox. It starts with two example conversations, so you can see how it works before your first guest writes in.
>
> Guests can unsubscribe from invitations. From the link in an invitation, a guest can stop them, or choose Subscribe again. Emails about their own bookings still arrive.
>
> When you invite across events, each event now has its own tab, with its own subject, banner and message. One event's wording never reaches another event's guests.
>
> A guest without a pass can claim one from the booking confirmation. A sheet in their name rises once, and they can claim it without leaving the page.
>
> The dashboard has an Inbox tile. Beside the totals, it shows the same count of new messages as the sidebar.
>
> Select all now starts fresh on a filtered list. It replaces your earlier ticks, and a small badge tells you about guests you can't see.
>
> Late payments no longer charge guests. When a booking hold ends, the unfinished payment is cancelled, and any payment that still gets through is refunded automatically.
>
> Also this week: event cards use the sharing image, barcode uploads reject codes you already have, and the currency on the Advanced tab stays where you put it.
>
> That's this week at ARTSVP. You can see every change at changelog dot ARTSVP dot com.
