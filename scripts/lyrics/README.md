# Lyrics and choreography for a song

How a song in the music player gets its word-by-word lyrics and the moments its visualizer
moves on. Written so any capable agent can follow it. To run it, say:

> Follow `scripts/lyrics/README.md` for the track `<id>`.

What comes out is one JSON document per song, kept in the `lyrics` table of the D1 database
`sql` and served by the API Worker's `/lyrics` route (`workers/api/src/routes/lyrics.js`):

```json
{ "v": 1, "lines": [{ "w": [[31.06, "And"], [31.66, "if"]], "e": 32.4 }], "b": [7.92, 15.12] }
```

`w` is each word with the second it is sung, `e` is when the line leaves the screen, and `b`
is the choreography: at each of those seconds the visualizer moves to its next preset
(`src/lib/lyricsFormat.js` is the format's one definition).

You need Node, ffmpeg, and access to the Cloudflare account (the Cloudflare connector, or an
API token): Workers AI for the listening, R2 for the file, D1 for the result. No Python.

## 1. Get the song

Find its file in `music/catalog.json` on the data bucket (`dogs-data`), or in
`src/data/music/tracks.js` for a built-in song. Download it through the Cloudflare API
(`GET /accounts/{account}/r2/buckets/dogs-data/objects/{key}`): the public address
`https://data.wearedogs.net` only answers the site's own pages. Work in a scratch folder, not
in the repo. Through the Cloudflare connector, return the bytes from `execute` in slices of
about 1.5 MB with `truncate: false`; each result is saved to a tool-results file as
`{ base64, byteLength }`, which Node decodes and joins on disk. A whole song also comes back
in one call when the result is big enough to be saved to a file rather than shown. A song
outside `music/lockup/` can instead be fetched with Node's `fetch` and the header
`Referer: https://dogs.red/`; a `lockup` file only comes through the API.

## 2. Hear the words: several passes, then a vote

Run Workers AI Whisper (`@cf/openai/whisper-large-v3-turbo`) through
`POST /accounts/{account}/ai/run/@cf/openai/whisper-large-v3-turbo` with the audio as base64
and word timestamps on.

- **Never send `vad_filter: true` for a song.** The voice detector takes singing over a band
  for noise and throws nearly all of it away (a two-minute song came back as "Oh").
- One pass is not enough. Run the whole song, then again in overlapping windows of about 40
  seconds cut from the file's bytes. Cut on MP3 frame boundaries: walk the frame headers,
  each frame is 1152 samples, and a window starts at frame number × 1152 / sample rate (a
  straight share of the bytes is only right for a constant-bitrate file). Add each window's
  start to its times. A window that starts on singing hears lines the full pass missed.
- If the full pass returns the same line over and over, discard it and work from the
  windows alone. `condition_on_previous_text: false` stops most of those loops.
- Trust a window only for lines that end at least 3 seconds before it does: a line cut off
  by the window's end comes back garbled.
- The first word after a gap is timed early: Whisper starts it where the segment before it
  ended, often 0.3 to 1 second before it is sung. Ask for each word's `end` as well as its
  `start`, and move such a word to the voice's onset just before the second word, checked
  against the audio or a window that starts in the gap.
- An `initial_prompt` of the song's title can settle the title word. Count it only where
  unprompted passes already heard something close.
- Put the passes side by side and keep what they agree on. For each word take the timing
  from the pass that heard that stretch most cleanly.
- Throw out what Whisper invents over music with no voice: lines in an intro or outro,
  "Thank you", "Subtitles by", a line repeated in one pass only.
- Where the passes disagree and you cannot tell, leave the words out. A missing line is
  better than a wrong one. Write down which stretches those are for the report.
- Vote each repeat of a chorus on its own. Passes can hear one repeat's first word one way
  and the next repeat's another way ("keep out", "kick out", "geek out"). Do not copy the
  winning word onto every repeat; a repeat with no winner loses that word.
- Mind the neuron budget (10,000 a day on the free plan; the Captions app shares it). A song
  costs a few hundred.

Many songs at once: do the listening inside the connector's `execute` itself. It reads the
song from R2, walks the MP3's frame headers, cuts each window on a frame boundary and posts
it to Whisper, five or six at a time, so no audio passes through the conversation. One call
ends after about a minute: keep it under 20 windows, and one call per song for a large file.
Listening costs about 47 neurons per minute of audio, out of 10,000 a day that the Captions
app shares: a 40 second window every 18 seconds hears each moment twice, which is enough for
a first vote, and only the stretches the vote could not settle are heard again.

A voice buried in the band (shoegaze, a wall of guitars) splits the passes on most words.
Time each line's first word where the voice stem's level jumps out of a gap (steps of 0.2
s): local Whisper started those lines 0.3 to 1 second late. Published lyrics can pick
between wordings the passes heard, but where every pass heard another word than the
published one (all heard "I" for a published "Don't"), leave that word out. Windows shorter
than about 12 seconds invent as much as they find.

A voice that belongs to a sample (a radio host talking over an intro, the sampled singer
alone before the verse) is not the song's lyrics: leave those stretches out.

- Whisper leaves out swear words. It hears nothing there, or a short clean word ("my", "big",
  "kind of"). When published lyrics put a swear word where the hearings left a gap the size
  of a word, the published word settles that gap. Say in the report which words went in this
  way.
- When you compare possible wordings with the letter model (`align.mjs`), its block score
  favours fewer letters. Compare only wordings of about the same length.

When the song's instrumental is on hand and sample-aligned with the mix, the mix minus the
instrumental is a voice stem (ffmpeg `amerge` and `pan`, both resampled to one rate first).
Fit the gain first: the mix is usually mastered louder (1.4 times for one song), and a plain
subtraction leaves most of the band in. Even with music left in it, Whisper heard words in
that stem more cleanly than in a separated one; hear both and vote.

Known words help where Whisper hears nothing (a chorus under heavy effects):

- If another repeat of that chorus was heard, its phrase starts set against each other (one
  song's: 0, 2.75, 8.25, 13.5 s into the round) can be matched to the voice's onsets in the
  stem. Where they match, move the heard repeat's times onto them, phrase by phrase.
- To ask whether the words are sung there at all, align them, then align the same letters
  scrambled within each word, in the same window. Where the words are sung, the real text
  scores clearly better (0.06 to 0.1 a frame); where they are not, both score about the same.
- Whisper's starts in long held lines (an outro of slow repeats) can be 0.2 to 0.6 s late.
  The voice stem's level in 0.1 s steps dips between syllables; time those words on the dips.

## 3. Hear the shape

```sh
ffmpeg -v error -i song.mp3 -ac 1 -ar 22050 -f s16le song.pcm
node scripts/lyrics/analyze.js song.pcm 22050
```

It prints the tempo, the section changes at three scales (a time and a strength out of 100)
and a second-by-second loudness table with low, middle and high bands. Read them together:
a strong change at the 8-second scale is a new section (the band comes in, a chorus, the
drop to a hush); the 2-second scale finds the smaller turns inside one.

## 4. Choose the breakpoints

A breakpoint is a moment the picture should change. Choose them the way an editor cuts a
music video:

- every real section change: intro layers arriving, verse, chorus, bridge, the last hit;
- sung moments worth a cut: the title line, a held word, a call that is answered;
- a run of quick cuts where the song itself speeds up or stacks, never as decoration.

Aim for one every 5 to 12 seconds, fewer in a calm stretch. Keep any two at least 1.5
seconds apart; in a run of quick cuts on a build's own hits they may come as close as 0.9. Then put each on the sound rather than near it:

```sh
node scripts/lyrics/beats.js song.analysis.json <bpm> <from s> <to s> <time> <time> ...
```

For each time it gives the nearest beat and the strongest hits around it. A breakpoint on a
sung word takes that word's time; one on a section change takes the hit that starts it; a
drop to a hush has no hit, so it takes the beat where the level falls. The onset times
printed are the start of a 93 ms frame: the hit itself is about 0.05 to 0.07 s later.

## 5. Check it

Write the draft as `{ "lines": [...], "b": [...] }` and run:

```sh
node scripts/lyrics/check.js draft.json out.json
```

It cleans the draft with the player's own code, cuts lines to fit one row, refuses words or
lines out of order, and writes what the player takes.

A song with no voice is a draft with `"lines": []` and its breakpoints: the player shows no
words for it and still runs its show.

## 6. Publish it, and look

The owner can do this by hand: Captions app, import, then Admin > Lyrics > Publish. An agent
with the Cloudflare account writes the row itself (D1 database `sql`):

```sql
INSERT INTO lyrics (track_id, body, updated_at) VALUES (?1, ?2, ?3)
ON CONFLICT(track_id) DO UPDATE SET body = ?2, updated_at = ?3;
```

`?2` is the contents of `out.json`, `?3` is now in milliseconds. The list of songs with
lyrics is cached for two minutes, so within that time `https://api.dogs.red/lyrics` answers
`{ "lyrics": [{ "id", "updatedAt" }] }` with the track in it, and `/lyrics/<id>` answers
`{ "id", "updatedAt", "lyrics": { "v", "lines", "b" } }`. Both need the site's Origin header
and a browser's User-Agent; check with Node's `fetch` (curl cannot reach out from this
machine's shell), a few seconds apart: the zone turns away bursts. Then
play the song on the site with lyrics on and the visualizer in full screen, and watch one
whole pass: late words, a cut that lands off the beat, a line that never clears.

## 7. Report

Say how many lines, words and breakpoints went in, which stretches were left out as
uncertain, and that the words came from a machine's ear: the owner proofreads them in the
Captions app, where every word and breakpoint can be nudged.
