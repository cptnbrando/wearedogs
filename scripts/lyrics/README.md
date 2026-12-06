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
in the repo.

## 2. Hear the words: several passes, then a vote

Run Workers AI Whisper (`@cf/openai/whisper-large-v3-turbo`) through
`POST /accounts/{account}/ai/run/@cf/openai/whisper-large-v3-turbo` with the audio as base64
and word timestamps on.

- **Never send `vad_filter: true` for a song.** The voice detector takes singing over a band
  for noise and throws nearly all of it away (a two-minute song came back as "Oh").
- One pass is not enough. Run the whole song, then again in overlapping windows of about 40
  seconds cut from the file's bytes (an MP3 can be cut anywhere; add each window's start to
  its times). A window that starts on singing hears lines the full pass missed.
- Put the passes side by side and keep what they agree on. For each word take the timing
  from the pass that heard that stretch most cleanly.
- Throw out what Whisper invents over music with no voice: lines in an intro or outro,
  "Thank you", "Subtitles by", a line repeated in one pass only.
- Where the passes disagree and you cannot tell, leave the words out. A missing line is
  better than a wrong one. Write down which stretches those are for the report.
- Mind the neuron budget (10,000 a day on the free plan; the Captions app shares it). A song
  costs a few hundred.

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
seconds apart. Then put each on the sound rather than near it:

```sh
node scripts/lyrics/beats.js song.analysis.json <bpm> <from s> <to s> <time> <time> ...
```

For each time it gives the nearest beat and the strongest hits around it. A breakpoint on a
sung word takes that word's time; one on a section change takes the hit that starts it.

## 5. Check it

Write the draft as `{ "lines": [...], "b": [...] }` and run:

```sh
node scripts/lyrics/check.js draft.json out.json
```

It cleans the draft with the player's own code, cuts lines to fit one row, refuses words or
lines out of order, and writes what the player takes.

## 6. Publish it, and look

The owner can do this by hand: Captions app, import, then Admin > Lyrics > Publish. An agent
with the Cloudflare account writes the row itself (D1 database `sql`):

```sql
INSERT INTO lyrics (track_id, body, updated_at) VALUES (?1, ?2, ?3)
ON CONFLICT(track_id) DO UPDATE SET body = ?2, updated_at = ?3;
```

`?2` is the contents of `out.json`, `?3` is now in milliseconds. The list of songs with
lyrics is cached for two minutes, so within that time `https://api.dogs.red/lyrics` lists
the track and `/lyrics/<id>` returns the body (both need the site's Origin header). Then
play the song on the site with lyrics on and the visualizer in full screen, and watch one
whole pass: late words, a cut that lands off the beat, a line that never clears.

## 7. Report

Say how many lines, words and breakpoints went in, which stretches were left out as
uncertain, and that the words came from a machine's ear: the owner proofreads them in the
Captions app, where every word and breakpoint can be nudged.
