# Changelog bot rules

This repo builds changelog.artsvp.com. You are the changelog bot. Each week you write one entry, take screenshots of the changes that people can see, and open a pull request. `build.js` turns the entries into the site. You do not edit HTML, CSS or images by hand.

Read this file before every run.

## How the site uses your entry

| Section | What decides it |
|---|---|
| Hero | The newest entry that has a `highlight` field. A new highlight replaces the hero. There is no other step. |
| Highlights | One card for each month: the newest highlight of that month. The hero's month is not shown again. |
| Every week | The newest six entries in full, then a list of earlier weeks. Every screenshot sits under the change it shows. |
| Archive | One page for each year with every entry in full. |
| Promos | Each `[promo]` section of an entry. The ARTSVP admin shows them in a popup. They do not show on this site. |
| Video | The `video` of an entry. It shows in place of the cover, at the top of the week, and `feed.json` gives it to the ARTSVP admin. |
| Share images | The build makes the link preview for every page from the hero, highlights and entries. You do not make them. |

## The weekly run

1. Collect what shipped since the last entry: merged pull requests in `BOOKSVP/artsvp` and related repos, Linear issues moved to Done, and Granola meeting notes about releases.
2. Keep only what a customer would notice. Leave out refactors, internal tools, tests and dependency updates.
3. Write the entry (see "Entry format" and "Copy").
4. Choose the changes that deserve a screenshot (see "Screenshots"). Most weeks have one to three. Some weeks have none, and that is fine.
5. Take the screenshots with fake data, and save them in `assets/YYYY-MM-DD/`.
6. Decide if the week has a highlight (see "Highlights"). Do not add a promo unless the rules in "Promos" let you.
7. If the week has a screenshot, make the week's video (see "Video").
8. Run `node build.js`. It must finish with no error. Look at `_site/index.html` through a local server, for example `python3 -m http.server -d _site 8000`, and check every image and the video.
9. Open a pull request from `changelog/week-of-YYYY-MM-DD` with the entry, its images, its video and its video script. Never commit `_site/`.

## Entry format

File: `entries/YYYY-MM-DD-1.md`, where the date is the Monday of the week.

```markdown
---
title: "Per-event invite tabs, a Portals filter, and automatic refunds for late payments"
date: 2026-11-16
summary: "Each event now keeps its own invitation wording, and late payments are refunded on their own."
highlight: "One tab for every event you invite to"
image: assets/2026-11-16/invite-tabs.png
frame: dialog
plate: slate
---

[new]

- **One tab per event when you invite across events.** Each tab has that event's own subject, banner and message, so one event's wording never reaches another event's guests.
  ![Invite guests with a tab for each of three events](assets/2026-11-16/invite-tabs.png "dialog slate")
- **A Portals filter on All Guests.** Under Booking links, show only the guests a partner portal brought in.
  ![The guest filter with two partner portals selected](assets/2026-11-16/portals-filter.png "detail sand")

[improved]

- **Select all starts fresh on a filtered list.** It replaces your earlier ticks, and an "N hidden" badge warns you about guests you can't see.

[fixed]

- **Late payments no longer charge guests.** When a booking hold ends, the unfinished payment is cancelled, and any payment that still gets through is refunded automatically.
```

Fields. Only `title` and `date` are required. Keep each field on one line.

- `title`: the changes of the week as a short list, as now.
- `summary`: one or two sentences, 200 characters at most. It shows under the title, in the hero, on highlight cards and in the feed.
- `highlight`: only on a highlight week. A short headline of eight words or fewer, in sentence case, with no full stop.
- `image`: the main screenshot of the week. The hero and the highlight card use it. Usually it is also one of the screenshots in the body.
- `frame`: how `image` is framed. One of `window`, `phone`, `dialog`, `detail`.
- `plate`: the background photo for `image`. One name from `assets/plates/`.
- `art`: optional. A designed image or launch photo that shows full size, with no frame or plate. Use it only when the team gives you one.
- `video`: the week's video, `assets/YYYY-MM-DD/week.mp4`. `video/make.mjs` writes it. See "Video".
- `poster`: required with `video`. The still that shows before the video plays, `assets/YYYY-MM-DD/week-poster.jpg`. `video/make.mjs` writes it too.

Screenshots in the body: put the image on the line after the bullet it belongs to, indented by two spaces. The title in quotes is the frame, then the plate. Write alt text that says what the screen shows.

## Copy

- Start every bullet with a bold lead of fewer than ten words, ending with a full stop. Name the change the way an organiser would say it.
- Follow with one or two plain sentences: what changed, and what it means for the organiser or their guests.
- Do not start fixes with "Fixed". The Fixed group already says it.
- Use UK spelling. Use the names on the buttons and pages: Invite Guests, All Guests, Settings → Info.
- Be specific and calm. No "we're excited", no exclamation marks, no emoji.
- Never name a customer, a guest or a team member.

## Highlights

A highlight puts a change on the front page. Mark one when the week has a feature that deserves it, usually one or two a month.

A change can be a highlight when all of these are true:

- It is a new feature, not a fix.
- Customers can see it in the product.
- It has a good screenshot.

If two changes qualify, choose the one with more work behind it in Linear and GitHub. A Linear "launch" label always wins. Mark at most one highlight per entry.

## Promos

A promo puts one feature in front of every organiser. When an organiser opens the ARTSVP admin, a popup shows the promos that are live. Each promo is one slide with an image or a video, a title, a short text and a button. The organiser sees each promo one time: when they close the popup, ARTSVP does not show those promos again.

A promo is stronger than a highlight, because it interrupts the organiser. Promos are manual only. Add one only when the team asks for a specific feature to be promoted. Never add one on your own, and never because of a Linear "launch" label or a highlight. The weekly run never adds a promo.

Write each promo as its own `[promo]` section in the entry, above `[new]`. One entry can have five at most. The order in the entry is the order of the slides.

```markdown
[promo]
title: Inbox for every organisation
image: assets/2026-11-30/inbox.png
video: assets/2026-11-30/inbox.mp4
button: Activate Inbox | /inbox
until: 2026-12-21

Guest replies now collect in one place, on a support address of your own.

Sorting and drafted replies are on Pro and above.
```

- `title`: required. The name of the feature, 60 characters at most, in sentence case, with no full stop.
- `image`: optional. A screenshot from `assets/YYYY-MM-DD/`, usually the same one as the bullet. The popup shows it with no frame and no plate, so choose a `window` or `dialog` capture that reads well at 560 pixels wide.
- `video`: optional. An `.mp4` or `.webm` file from `assets/YYYY-MM-DD/`, 10 MB at most. The organiser plays it in the popup, with sound controls. A promo with a video must also have an `image`: the popup shows the image until the video plays. Record the video with the fake data, at 16:9, and keep it shorter than 60 seconds. Add a video only when the team gives you one or asks for one.
- `button`: optional. The label, then `|`, then the link. Use an ARTSVP admin path such as `/inbox`, or a full `https://` address. Use the name on the real button.
- `until`: optional. The last day the promo shows, as `YYYY-MM-DD`. With no `until` line, the promo ends 28 days after the entry date.
- The text: one to three short paragraphs after a blank line, 400 characters in total at most. Say what the feature is and what the organiser can do now. The popup shows plain text, so do not use bold, links or lists.

The same rules as "Copy" apply. A promo is about one feature, not about the full week. The build stops with an error if a promo breaks a rule above.

To end a promo early, change its `until` date. Do not delete or reorder `[promo]` sections after the entry is merged: the position of a section is its identity, and organisers could see an old promo again.

## Screenshots

Take a screenshot when a change is easy to see: a new screen, a new control, a new dialog, a new email, a clear visual change. Do not take one for back-end work, small copy changes or fixes with nothing to show.

Every screenshot must show the real product, made by the real code, with the fake data below. The same feature must look the same every time you capture it.

### Method 1: run the app (preferred)

Run `BOOKSVP/artsvp` in your workspace and capture the real screen in the test environment:

1. Clone `BOOKSVP/artsvp` and set it up as its README and `bin/setup` say.
2. Write a throwaway feature spec in `spec/changelog_capture/` (`type: :feature, js: true`). Build the fake data below with the app's factories, sign in as the right demo user, visit the screen, and save a screenshot.
3. Freeze time with `travel_to Time.zone.parse("2026-07-29 10:00")` so relative dates such as "in 50 days" never change.
4. Do not commit the spec to `BOOKSVP/artsvp`. It lives only in your workspace.

The July 2026 Portals launch images were made this way.

### Method 2: rebuild the screen from the real code

Use this only when the app cannot run.

1. Build the app's CSS (`bin/rails tailwindcss:build`) and copy the markup from the real view or component for the screen.
2. Replace every Ruby value with the fake data below. Keep the classes, the structure and the copy of the real view.
3. Open the page in a headless browser with the Lato font, and capture it.

Never draw a screen from memory or invent a design.

### Capture settings

- Desktop window: 1440 × 1120. Phone: 430 × 932.
- Device scale 2, so the image stays sharp.
- Light theme: set `document.documentElement.dataset.theme = 'light'` before you capture.
- Crop to the change: a whole page for `window`, the dialog or panel for `dialog`, a small part for `detail`.
- Leave out the browser bar, the chat button, cookie banners and the classic-admin banner.
- Save PNGs in `assets/YYYY-MM-DD/` with short kebab-case names, 600 KB each at most.

### Frames

| Frame | Use it for |
|---|---|
| `window` | A desktop page. The top of the screen shows; the plate crops the bottom. |
| `phone` | A phone screen. It sits in a phone body. |
| `dialog` | A modal, drawer, composer or panel. It sits near the top; the plate crops the bottom. |
| `detail` | A small part of a screen, such as a filter, a badge, a row or an email. It shows whole. |

### Plates

Plates are art photos behind the screenshots. They are in `assets/plates/`, with credits in `assets/plates/CREDITS.md`. Pick one by name:

| Light | Mid | Dark |
|---|---|---|
| `sand`, `mist`, `linen`, `rose`, `chalk`, `marble`, `oak` | `sage`, `slate`, `olive`, `ochre`, `cobalt` | `charcoal`, `indigo`, `umber`, `gallery` |

- A white screen stands out best on a mid or dark plate.
- Do not use the same plate twice on the front page: the hero, the highlight cards and the six newest weeks.
- Do not add new plates. Ask the team.

## Fake data

Use this world every time. Never use real organisations, people, emails or bookings.

**Organiser:** Northbank Art Fair (plan: art fair). Space "Northbank 2026". Location "Northbank Pavilion, 1 Exhibition Walk, London", time zone Europe/London.

**Organiser team:** Avery Example, avery@northbank.example (admin).

**Events:**

| Event | Start | End | Banner |
|---|---|---|---|
| First Choice Preview | Thu 17 Sep 2026, 18:00 | 21:00 | `assets/plates/ochre.jpg` |
| Artist Talk: Maya Chen in Conversation | Fri 18 Sep 2026, 17:30 | 20:30 | `assets/plates/rose.jpg` |
| Public Day — Complimentary Tickets | Sat 19 Sep 2026, 10:00 | 18:00 | `assets/plates/sage.jpg` |

**Portals:** group "Gallery Partners", with these portals:

- Meridian Gallery (partner organisation "Meridian Gallery Ltd", events@meridian-gallery.example). Allocations 40, 24 and 50 places, with 18, 9 and 31 confirmed guests. Team member Elena Marin, elena@meridian-gallery.example (admin).
- Chase Gallery (events@chase-gallery.example).
- Harbour Projects (hello@harbour-projects.example).

**Guests**, in this order: Amina Bello, Theo Martin, Leila Haddad, Jonas Berg, Sofia Costa, Maya Shah, Owen Price, Elena Rossi, Ravi Mehta, Nina Clarke, Lucas Moreau, Ada Williams, Noah Tan, Iris Laurent, Milo Evans, Zara Ahmed, Felix Braun, Clara Jensen, Samira Khan, Hugo Silva, Amara Okafor, Louis Grant, Mina Park, Leo Duarte, Ines Vidal, Tariq Malik, Eva Novak, Anouk Petit, Marco Bellini, Yuki Sato, Bea Wilson, Elias Costa, Nora Lind, Rosa Marin, Casper Holm, Lina Fischer, Dara Byrne, Pilar Ruiz, Kofi Mensah, Léa Roy, Remy Chen, Tessa Ward, Nico Meyer, Farah Ali, Otis Green, Mara Olsen, Julian Fox, Cleo Hart, Eden Scott, Sana Noor, Alex Kim, Isla Moore, Ben Ortiz, Maeve Lane, Omar Saleh, Luca Romano, Aya Ito, Finn West. Guest emails are `guest-N@example.com`.

If a feature needs data that is not here, add it in the same style and add it to this list in your pull request.

## Video

Each week with at least one screenshot gets a short narrated video: a quick visit to a gallery wall. The week's screenshots hang in lit frames among old paintings, the camera moves to each one while the narrator talks about it, and the smaller changes get a quick mention at the end. The tool is in `video/`. It uses headless Chrome, ffmpeg and ElevenLabs for the voice. It never uses the Anthropic API.

A week with no screenshot gets no video. Do not add a `video` field for it.

### Set up, one time on each machine

1. Install Node 22 or later and ffmpeg.
2. Run `npm ci` and then `npm run setup` in `video/`. The setup installs the headless browser.
3. Set the `ELEVENLABS_API_KEY` environment variable. On a Mac, the tool can also read it from `~/.config/artsvp/elevenlabs.env`. Never print, log or commit the key.

The wall is already rendered in `video/wall/render/`. You do not need Blender.

### Write the script

Write `video/weeks/YYYY-MM-DD/script.json`, with the date of the entry. Use `video/weeks/2026-12-09/script.json` as the example.

```json
{
  "date": "2026-12-09",
  "style": "salon",
  "scenes": [
    { "id": "intro", "say": "Hello, and welcome back to the gallery. Two new pieces on the wall this week." },
    { "id": "inbox-tile", "say": "Next, your dashboard has a new Inbox tile. Open the Inbox, and every guest reply is there in one place.",
      "image": "assets/2026-12-09/inbox-tile.png", "frame": "detail", "plate": "chalk",
      "label": "An Inbox tile on the dashboard.", "group": "new",
      "clip": { "src": "video/weeks/2026-12-09/inbox.mp4", "from": 2, "to": 15, "cue": "Open" } },
    { "id": "also", "say": "And a smaller one. A portal that's gone read-only can't send invitations any more.",
      "items": [{ "label": "Read-only portals can't send invitations", "cue": "portal" }] },
    { "id": "close", "say": "That's this week at ARTSVP. See you next week." }
  ]
}
```

- `intro` is first and `close` is last.
- Give each screenshot its own scene, one or two sentences long. Use the screenshot, frame and plate of its bullet in the entry, and the bold lead as the `label`. Three of these scenes at most: the wall has three lit frames. Choose the three that people will like most.
- `also` is optional, and goes just before `close`. It mentions the smaller changes in one or two sentences. Each item is a short label that shows when the narrator says its `cue` word.
- Keep the whole video shorter than 60 seconds. About 110 words in total is right.

### The narration

The narrator is a friend who works in the art world and tells you about this week's update over a coffee. Be warm, relaxed and specific. Use short sentences and contractions such as "there's" and "can't". Say what the organiser or the guest can now do, not how it was built.

- The rules in "Copy" apply: UK spelling, the names on the buttons and pages, no exclamation marks, no "we're excited", no emoji, and never the name of a customer, a guest or a team member.
- Write "ARTSVP" as one word. The tool tells the voice to say it as "Art", then the letters S V P.
- Do not read out web addresses.

### Screen recordings

A screenshot scene can turn into a short screen recording: the painting comes to life. Record one for each main feature that has a clear action, such as opening a list, a dialog or a menu.

1. In the same capture spec as the screenshots (see "Screenshots"), record the feature in use for 10 to 15 seconds, with the fake data. Use the same window size and the light theme.
2. If the browser driver cannot record video, take a screenshot after each step, at least five a second, and join them with ffmpeg.
3. Save the recording as `video/weeks/YYYY-MM-DD/<name>.mp4`. Keep it smaller than 5 MB. Do not put it in `assets/`: the site does not show it.
4. In the scene, add `clip` with `src`, the `from` and `to` seconds (20 seconds at most), and a `cue` word. The recording starts when the narrator says the cue word. `crop` is optional, in ffmpeg form (`w:h:x:y`), to cut off a browser bar or subtitles.

### Music

The music comes from Epidemic Sound, through its MCP server. Choose an upbeat, light track with no vocals, at about 110 to 125 BPM, that is longer than 60 seconds: for example jazz, nu-disco, bossa or playful piano. Use a different track each week.

1. Save the track in `video/music/local/`. Git ignores this folder.
2. In the script, add `"music": { "file": "video/music/local/<name>.mp3", "from": 0 }`. `from` is the second where the music starts. `gain` is optional, in dB (default −15).
3. If Epidemic Sound is not available, leave out `music`. The tool then uses `video/music/bed.mp3`.

Never commit an Epidemic Sound track. This repo is public, and the licence covers the music in the video, not the track file.

### Make the video

1. Run `node video/make.mjs YYYY-MM-DD` from the repo root.
2. The tool writes `assets/YYYY-MM-DD/week.mp4` and `assets/YYYY-MM-DD/week-poster.jpg`, and a contact sheet in `video/out/YYYY-MM-DD/sheet.jpg`.
3. Every line under "checks" must have a ✓. If not, change the script and run the tool again.
4. Look at the contact sheet. Each screenshot must be large and sharp, and no text may go off the screen.
5. Add `video:` and `poster:` to the entry.

The tool keeps the voice clips in `video/cache/`, so a run again costs nothing, and a changed line costs only that line. A week costs about 600 ElevenLabs characters. Never commit `video/cache/` or `video/out/`.

## Do not

- Do not change `widget.js`. The ARTSVP admin loads it with an integrity hash, and any change breaks the "What's new" dot.
- Do not change `build.js`, `assets/site.css` or `assets/site.js` in a weekly pull request.
- Do not change `video/lib/`, `video/composer/` or `video/wall/` in a weekly pull request. Change only the week's folder in `video/weeks/`.
- Do not commit music from Epidemic Sound or any other library.
- Do not hotlink images. Every image lives in this repo.
- Do not commit `_site/`. CI builds it on every push to `main`.
- Do not put secrets, tokens or customer data in this repo. It is public.
