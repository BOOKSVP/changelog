# The weekly bot and the video

The bot reads `AGENTS.md` before every run. The "Video" section there has all the rules. This file tells you how to set up the bot's machine, and what to send it each week.

## Set up the bot's machine, one time

The bot runs on a Linux machine in the cloud. It does not need the Mac or Blender: the wall is already rendered in `video/wall/render/`.

1. Install these packages on the machine image: Node 22 or later, and `ffmpeg`.
2. Add this install command, so it runs when the machine starts:

   ```bash
   cd video && npm ci && npm run setup && npx playwright-core install-deps chromium-headless-shell
   ```

   The last command installs the libraries that headless Chrome needs. It needs root. If the image already has them, leave it out.
3. Add the secret `ELEVENLABS_API_KEY` to the bot's environment secrets. Use the key from your ElevenLabs account. Do not put it in the repo or in a prompt.
4. Add the Epidemic Sound MCP server to the bot's MCP settings:
   - In Epidemic Sound, go to Account → API keys and make an MCP Server API key.
   - The server address is in the Epidemic Sound developer docs, at developers.epidemicsound.com/docs/mcp.
   - Give the key to the MCP settings as a secret, not in the repo.

   If the bot cannot use MCP servers, it uses the music bed in the repo. The video still works.
5. Optional: In ElevenLabs, give the API key the "Speech to Text" permission. A later version of the tool can then check how the voice says names.

## The weekly prompt

Save this as the bot's weekly scheduled task. It needs no date: the bot finds the week itself.

```text
You are the ARTSVP changelog bot. Do this week's full run in the BOOKSVP/changelog repo, from start to finish, with no help. Read AGENTS.md first and follow it exactly. It wins over this prompt if the two disagree.

1. Find the week.
   - The week is the Monday of the current week, as YYYY-MM-DD.
   - If an entry or an open pull request for this week already exists, stop and report that.

2. Write the entry (AGENTS.md, "The weekly run", "Entry format", "Copy").
   - Collect what shipped since the last entry: merged pull requests in BOOKSVP/artsvp and related repos, Linear issues moved to Done, and Granola notes about releases.
   - Keep only what a customer would notice.
   - Take the screenshots with the fake data (AGENTS.md, "Screenshots").
   - For each main feature with a clear action, also record 10 to 15 seconds of it in use, in the same capture spec, and save it in video/weeks/<date>/ (AGENTS.md, "Screen recordings").

3. Make the video, if the entry has at least one screenshot (AGENTS.md, "Video").
   - Check the machine: node 22 or later, ffmpeg, and that ELEVENLABS_API_KEY is set. Never print the key. Run `npm ci` and `npm run setup` in video/ if node_modules is missing.
   - Write video/weeks/<date>/script.json. The narration is warm and relaxed, as if you tell a friend in the art world about this week's update. Give each of the three best screenshots a scene, mention the smaller changes in an "also" scene, and keep it under 60 seconds (about 110 words).
   - Find an upbeat instrumental track on Epidemic Sound with its MCP server: 110 to 125 BPM, no vocals, longer than 60 seconds, not used in an earlier week (see the earlier pull requests). Save it in video/music/local/ and name it in the script. If Epidemic Sound is not available, leave out "music".
   - Run `node video/make.mjs <date>`. Every check must show ✓. If one fails, fix the script and run it again, three times at most.
   - Open video/out/<date>/sheet.jpg and look at it. Each screenshot must be large and sharp, and no text may go off the screen.
   - Add `video:` and `poster:` to the entry.
   - If you cannot make a good video after three tries, leave `video:` out, and continue. The entry is more important than the video.

4. Build and check.
   - Run `node build.js`. It must finish with no error.
   - Serve _site/ locally and look at the week: every image, and the video plays.

5. Open the pull request from changelog/week-of-<date>.
   - Include the entry, the screenshots, week.mp4, week-poster.jpg, the script and the recordings.
   - Never commit _site/, video/cache/, video/out/ or any music file.
   - In the description, list the changes, the screenshots, the video length, the ElevenLabs characters used, and the name and link of the music track. If there is no video, say why.

Never:
- call the Anthropic API or use an Anthropic SDK;
- add a [promo];
- change build.js, assets/site.css, assets/site.js, widget.js, or video/lib/, video/composer/, video/wall/;
- name a customer, a guest or a team member;
- use real data in a screenshot or a recording.
```

## What each week costs

- About 600 ElevenLabs characters for the voice.
- About 3 minutes to render on 6 processor cores. A smaller machine takes longer.
- About 8 MB in the repo for `week.mp4`, and a few MB for each recording.

GitHub Pages publishes 1 GB at most. The site is now 30 MB, and the videos add about 8 MB each week. So in about two years, someone must remove or shrink the old videos.
