# 02 — Design

The intentions behind every screen. Reference captures, taken on the real bar, are in [screenshots/](../screenshots/), and the scripts that take them in [scripts/](../scripts/); the capture, not a PC render, is the reference. Screen-by-screen behaviour is in [01](01-behaviour.md).

## Intentions

1. **Readable at arm's length, while singing.** The lyric line is the one focal point, in the largest font that fits; the comet above it carries the rhythm. Giant words for a room.
2. **A tiny karaoke machine, not a terminal.** Count-in, colour, a finale: the bar should feel like a toy that is happy to see you sing.
3. **Use the platform, don't fight it.** Native text scroll instead of per-frame redraws, firmware fonts, the stock "event" sound for applause.

## Grid (72×16 front)

| Role | Font / shape | Position | Notes |
|---|---|---|---|
| Stage | the song's 72×16 background image | z 0, behind every front screen | Text from z 1 |
| Song list | `small` credit in the stage's accent + amber position, then the title in `bold` | y = −1, then y = 5 | The title is the focal point |
| Comet | 3×3 star, 1×2 rainbow streak | rows 0–5 | The rhythm, made visible |
| Lyric line | `bold` (caps rows 7–13 at y = 5) | x = 1, y = 5 | Sung part redrawn in the sung colour; slides when wider than 70 px |
| Giant word | `extra_large` | centred, y = 1 | One word, readable from across a room |
| Count-in | `bold` amber digit at x 1 with the comet bouncing on it, line dimmed after; the giant digit itself in words | lyric row | On the beat |
| Row 15 | — | — | Descenders only: nothing else touches it |

No `tiny` anywhere a person must read (its "3" looks like ">" on the LEDs).

## Grid (160×80 back, greyscale)

Usable width 146 px: the system icons cover x ≥ 148 and cut any text that reaches them.

| Role | Font / shape | Position | Grey |
|---|---|---|---|
| Header | `small` song title (or `KARAOKE` on the list) | y = −1 | dim `#5A5A5A` |
| Progress | 1 px rule, filled as the song plays | row 9 | `#2A2A2A`, fill `#8C8C8C` |
| Line just sung | `bold` | y = 13 | faint `#3C3C3C` |
| Current line | `bold`, up to two rows, 12 px apart; sung part on top | y = 26 | `#8C8C8C`, sung white |
| Lines to come | `bold` | below, down to y = 66 | dim `#5A5A5A` |
| Song list | `bold` titles, 13 px apart, `>` before the chosen one | y = 12 … 64 | chosen white, others dim |

On the back every colour turns grey (amber, pink and cyan all read as mid-grey), so the palette below becomes four brightness levels: white = sung, grey = to sing now, dim = coming, faint = gone. Light stands in for the front's rainbow: BRAVO's letters carry a wave of light. Nothing on the back moves between syllables, so the front keeps its frame rate.

## Stages

Each song plays on a stage: a 72×16 background drawn by `scripts/art.mjs` at build time and chosen by name in its `song.json` ([03](03-songs.md)). The stage shows behind the song list, the lyrics, the volume box and BRAVO; it is one image element per song, sent once and then skipped by the display sender, so it costs no frame during a song.

| Stage | Picture | Credit accent |
|---|---|---|
| `default` | plain violet night | `#C89CFF` |
| `moonlight` | indigo sky, faint stars, roofs at the right with a candle-lit window | `#7CC4FF` |
| `snow` | deep blue night, flakes thinning downwards, a snowy ground | `#7CC4FF` |
| `mantel` | burgundy dusk, a pine garland with red and gold baubles along the top | `#6EE8C0` |
| `holy-night` | violet blue, a guiding star at the top right, a pale hill | `#C89CFF` |
| `naples` | rose-violet dusk, a volcano with an ember and smoke, a funicular track | `#FFB880` |
| `fiesta` | warm magenta night, paper bunting across the top | `#6EE8C0` |
| `cabaret` | red velvet curtains at both edges, a scalloped valance, a gold fringe | `#FF8CB0` |

Rules every stage keeps, checked by `scripts/art.test.mjs`: the lyric rows (caps on 7–13) stay near-black (luminance ≤ 50 of 255) away from the far edges, so white and amber keep their contrast; colour and motifs live in rows 0–5, where the comet flies, dim enough for its rainbow to read over them, and at the edges; a floor of about (6,6,16) against banding. The volume box takes the stage's own dark tone (`tone`) instead of black.

## Palette

Colour carries one meaning each, everywhere:

| Colour | Meaning |
|---|---|
| White `#FFFFFF` | words still to sing |
| Amber `#FFB000` | words sung; the count-in |
| Rainbow | the rhythm's joy: the comet's streak, giant words, BRAVO |

## Motion

- **The rhythm drives everything that moves**: the comet lands on each syllable on its note, words pop on their syllable, the count-in ticks on the beat. Nothing blinks for its own sake: what disturbs the reading goes (no pulses at the edges).
- Text moves only when it must (a line too wide), following the action.
- No blank frame, ever: elements are replaced in place, never deleted between frames.
- Motion is kept for moments: a song's opening and BRAVO. Menus stay still (an animated icon on the song list would only decorate).
- Moments are firmware animations (`.anim`, 72×16, argb8888 with partial alpha), sent once and played by the bar at their own fps: they cost the app no frame. Each ships in two identical copies (`_a`, `_b`) the app alternates, since the bar does not replay the path already shown; once sent, an animation stays in every frame as the same object, which the sender skips (sent again, it would restart).

## Openings

From Start to the count-in's "1", a song can open on a scene that tells its story on the full stage, then hands its comet over (`scripts/moments.mjs`, timed at build time on the song's first line `L` and count step `u`, 10 fps, z 1 between the stage and the text):

1. **Scene**, until the "2" (`L − 2u`). From the count-in on, the left 12 columns stay clear for the app's digit.
2. **Exit**, during the "2": the scene leaves its own way and fades (`(1 − e)^1.8`, eased), while a spark born in it, a white star with the comet's rainbow streak, flies to (4, 4) and lands there as the "1" starts: where and when the comet starts bouncing on the digit.
3. **Last frame empty**: the display's own count-in "1" and the lyrics take over.

| Opening | Song | Story | The spark |
|---|---|---|---|
| `moonrise` | Au clair de la lune | the full moon rises behind the roofs, stars come out, a window lights up | a star dropped by the moon |
| `sleigh` | Jingle Bells | a one-horse open sleigh gallops through falling snow | a bell's glint |
| `tree` | We Wish You a Merry Christmas | a fir lights up bulb by bulb, gifts at its foot, lights twinkling on the beat | the star on top shoots off |
| `candle` | Silent Night | a light falls from the stage's star and lights a candle whose halo warms the stage | a spark rising from the flame |
| `funicular` | Funiculì, Funiculà | Vesuvius fills the stage, the red car climbs to the summit | the crater throws an ember |
| `cucarachas` | La Cucaracha | a cockroach couple in sombreros hops in and dances with maracas | a maraca's glint |
| `kickline` | Can-Can | the red curtain opens on three dancers kicking on the beat | the last high kick |

Drawings use filled shapes with hue-shifted ramps (shadows lean violet, highlights cream), light from the top right, binary edges except glows and fades. `scripts/moments.test.mjs` checks that each opening ends empty, lands its spark on (4, 4) and keeps the digit's corner clear.

## BRAVO

3.2 s at 12 fps (z 10), transparent around so the song's stage shows through: the letters (2-px pixel art) drop in one by one with an ease-out bounce, each in its rainbow hue on a 3-tone ramp; confetti falls and fades above the bottom row; a soft white flash turns the letters gold; sparkles follow. The back keeps its own wave of light.

## Icon

Microphone held diagonally (🎤), lit from the top right: a round silver head with a highlight, a gold collar, a pink handle in three tones (8×8 colour front, `LAUNCHER` in `scripts/art.mjs`), plus an 11×11 grey back. On the bar the app is named **Karaoke** (manifest `name`), which fits on one line in the launcher.

## Sound

The speaker is small and weak in the bass ([04](04-platform.md)): synthesized tracks keep the melody high (octaves 4–5) on a bright 25 % square wave, over a light triangle-wave accompaniment, peak-normalized to 85 % ([03](03-songs.md#scores)).
