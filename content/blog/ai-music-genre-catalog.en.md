> Updated 2026-12-07: removed the mismatched "87 descriptors" count, unsupported figures ("30% or more"), and untested first-person claims. BPM and instrument notes are typical traits of each genre, not guaranteed Suno behavior. Added a step-by-step prompt-building example.

## A genre name points the tone and instrumentation in a direction

The words you put in Suno's `Style of Music` field have a large influence on the direction of the track. Type "pop" and the result is one thing; type "synthwave 80s retro" and BPM, instrumentation, vocal timbre, and mix color tend to shift. The same lyric can come out very differently depending on the descriptor.

A genre descriptor is a word that brings a bundle of associations: BPM range, lead instruments, vocal treatment, mix tone. For example, `lo-fi hip hop` is generally associated with a slow tempo, warm keys, and vinyl noise. The BPM and instrument notes in this guide are typical traits of each genre, and Suno is not guaranteed to follow them (this is not behavior confirmed in official documentation). If you need a specific BPM or instrument, write it into the style field explicitly.

In everyday use, some descriptors resolve better than others. A niche compound like `neoclassical darkwave` is often reported to give inconsistent results, while standard genre names like `synthwave`, `trap`, or `bossa nova` tend to be more consistent. This guide organizes genre, instrument, mood, era, and region descriptors into five categories. Model versions change, so read the lists as candidates to try, not guarantees.

The basic strategy: start from one standard genre, narrow it with mood and instrument keywords, and if you don't like the result, change one thing at a time and compare. That is the author's working method, not an official recommendation.

## Five families of main genres and sub-genres

Start with five standard main-genre families and their sub-genres. The main genre alone sets a direction, and adding a sub-genre tends to narrow the tone. The BPM and instrument notes next to each entry are typical traits of the genre.

**Pop family (12)**

- `pop` — the most universal baseline. BPM 100 to 120, clean vocal, standard band arrangement
- `synth pop` — 80s synth bass, BPM 110 to 125
- `k-pop` — pairs well with Korean lyrics, fast BPM 120 to 135, lots of beat switches
- `j-pop` — brighter tone overall, more acoustic elements
- `dream pop` — heavy reverb, hazy vocals, BPM 80 to 100
- `hyperpop` — digital distortion, pitched-up vocals, BPM 140+
- `indie pop` — acoustic guitar plus simple drums, BPM 95 to 115
- `electropop` — synth leads plus EDM drums, BPM 120 to 128
- `bedroom pop` — lo-fi tone, small-mic feel, BPM 80 to 100
- `art pop` — unconventional structure, experimental sound design
- `dance pop` — 4-on-the-floor kick, strong hooks, BPM 120 to 128
- `power pop` — electric-guitar-driven, 80s rock influence

**Rock family (10)**

- `rock` — electric guitar plus drums as the default
- `indie rock` — rougher tone, live feel
- `alternative rock` — 90s influence, moderate distortion
- `hard rock` — heavy distortion, hard-hitting drums
- `punk rock` — fast BPM 150 to 180, short song forms
- `pop punk` — fast BPM plus melodic vocals
- `garage rock` — raw recording tone, simple progressions
- `progressive rock` — long-form, odd meters
- `classic rock` — 70s tone, organ plus electric guitar
- `shoegaze` — wall-of-guitar, vocals buried in the mix

**Hip-Hop / R&B family (10)**

- `hip hop` — standard trap drums, BPM 70 to 90
- `trap` — 808 bass forward, hi-hat triplets
- `lo-fi hip hop` — warm EP, vinyl noise, BPM 70 to 85
- `boom bap` — 90s sampling tone, swung drums
- `drill` — fast hi-hats, dark tone, BPM 140 to 150
- `cloud rap` — synth pads everywhere, hazy vocals
- `r&b` — smooth vocals, 7th chords, BPM 70 to 90
- `neo soul` — acoustic plus Rhodes, jazz influence
- `contemporary r&b` — modern pop-leaning R&B
- `alternative r&b` — experimental R&B, FKA twigs territory

**Electronic family (15)**

- `house` — 4-on-the-floor, BPM 120 to 128
- `deep house` — darker bass, BPM 120 to 124
- `tech house` — minimal synths, BPM 122 to 128
- `techno` — driving kick, BPM 125 to 135
- `trance` — build-and-drop structure, BPM 130 to 138
- `dnb` or `drum and bass` — fast breakbeats, BPM 170 to 180
- `dubstep` — wobble bass, BPM 140 (half-time 70)
- `future bass` — supersaw chords plus sidechain, BPM 140 to 160
- `synthwave` — 80s synths plus gated reverb snare, BPM 80 to 110
- `vaporwave` — slow BPM 60 to 80, pitched down, 8-bit noise
- `chillwave` — warm synth pads, BPM 80 to 100
- `ambient` — no fixed rhythm, synth drones
- `idm` — experimental beats, glitch sounds
- `breakbeat` — 90s influence, BPM 130 to 140
- `hardstyle` — heavily distorted kick, BPM 150

**Jazz / acoustic family (8)**

- `jazz` — standard combo, walking bass
- `bossa nova` — bossa guitar pattern, soft vocals, BPM 70 to 90
- `lounge` — 70s influence, vibraphone
- `swing` — 4-beat swing drums, big-band horns
- `bebop` — fast BPM 200+, complex harmony
- `acoustic folk` — acoustic guitar plus vocals, simple structure
- `indie folk` — acoustic with a touch of electric
- `country` — country guitar plus pedal steel

That's 55 descriptors. Pick the family closest to the track you want, add one sub-genre, and use that as your starting point.

![Suno Custom Mode Styles field — entering the descriptor `synthwave, nostalgic, dreamy, 110 bpm, female vocal, analog synths`](/blog/images/ai-music-genre-catalog/02-style-of-music-ui.png)
## Instrument descriptors — "live drums" vs "808 trap drums"

A genre descriptor pulls instrumentation along with it, but when you want to push a specific instrument into the foreground, add a dedicated descriptor. Fourteen instrument keywords that resolve well in Suno:

- `live drums` — acoustic drum kit, natural room tone
- `808 drums` or `808 trap drums` — heavy sub-bass kick
- `acoustic guitar` — steel-string acoustic
- `nylon guitar` — classical guitar, pairs with bossa nova and flamenco
- `electric guitar` — electric guitar (tone follows the genre)
- `distorted guitar` — distortion for rock and metal
- `piano` — acoustic grand
- `electric piano` or `rhodes` — 70s Fender Rhodes tone
- `synth bass` — synthetic bass for electronic genres
- `upright bass` — walking bass for jazz
- `strings` — string section for ballads and cinematic work
- `brass` — brass section for funk and jazz
- `saxophone` — sax solo
- `vinyl noise` — lo-fi noise floor, vintage tone

Keep it to one or two instrument descriptors (the author's rule of thumb). `synthwave with saxophone` — genre plus one instrument — has a clear intent. A long list like `synthwave with saxophone, electric guitar, piano, strings, choir` makes it easy for some to be ignored.

Write instrument names in English. Many users report `saxophone` responds more as intended than `색소폰` (not officially confirmed).

## Mood and energy keywords — slow / uptempo / dreamy / aggressive

Mood keywords tend to influence tempo and vocal treatment. The notes below describe the direction each word usually suggests, not guaranteed behavior.

- `slow` — pulls BPM down one step (pop 100 → slow pop 80)
- `uptempo` — pushes BPM up one step
- `dreamy` — more reverb, hazy vocals, heavier pad usage
- `energetic` — harder drums, faster BPM
- `aggressive` — more distortion, bigger dynamics
- `melancholic` — minor key, slower BPM
- `uplifting` — major key, bright harmony
- `nostalgic` — vintage tone, soft reverb
- `cinematic` — string section, full dynamic range
- `intimate` — small arrangement, close-mic tone
- `epic` — large arrangement, big dynamics, build-ups
- `chill` — slow BPM, soft tone
- `dark` — minor key, dark synths, low-end weight
- `bright` — major key, top-end emphasis, bright synths

A combo like `synthwave nostalgic dreamy` is typical. Keeping to two or three mood keywords is a sensible limit; past that they tend to contradict each other and blur.

<figure style="margin:28px 0;background:#111119;border:1px solid #242430;border-radius:10px;padding:22px 24px;">
<svg width="100%" viewBox="0 0 720 460" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mood and Energy matrix of Suno genres">
<defs><style>.ax{font-family:'Outfit',sans-serif;font-size:11px;fill:#6b6b80;letter-spacing:1.5px}.al{font-family:'DM Mono',monospace;font-size:11px;fill:#c0c0d0}.gl{font-family:'DM Mono',monospace;font-size:12px;font-weight:600}.cor{font-family:'Outfit',sans-serif;font-size:10px;fill:#6b6b80;font-style:italic}</style></defs>
<rect x="80" y="40" width="580" height="360" fill="none" stroke="#242430"/>
<line x1="370" y1="40" x2="370" y2="400" stroke="#242430" stroke-dasharray="3 4"/>
<line x1="80" y1="220" x2="660" y2="220" stroke="#242430" stroke-dasharray="3 4"/>
<text x="370" y="430" text-anchor="middle" class="ax">ENERGY →</text>
<text x="90" y="412" class="al">low</text>
<text x="650" y="412" text-anchor="end" class="al">high</text>
<text x="50" y="220" text-anchor="middle" class="ax" transform="rotate(-90 50 220)">MOOD →</text>
<text x="65" y="46" text-anchor="end" class="al">bright</text>
<text x="65" y="398" text-anchor="end" class="al">dark</text>
<text x="225" y="58" text-anchor="middle" class="cor">bright · low</text>
<text x="515" y="58" text-anchor="middle" class="cor">bright · high</text>
<text x="225" y="395" text-anchor="middle" class="cor">dark · low</text>
<text x="515" y="395" text-anchor="middle" class="cor">dark · high</text>
<circle cx="160" cy="115" r="5" fill="#c084fc"/><text x="170" y="119" class="gl" fill="#ededf5">dream pop</text>
<circle cx="240" cy="160" r="5" fill="#c084fc"/><text x="250" y="164" class="gl" fill="#ededf5">chillwave</text>
<circle cx="200" cy="195" r="5" fill="#c084fc"/><text x="210" y="199" class="gl" fill="#ededf5">bossa nova</text>
<circle cx="310" cy="135" r="5" fill="#c084fc"/><text x="320" y="139" class="gl" fill="#ededf5">indie pop</text>
<circle cx="460" cy="105" r="5" fill="#22d3ee"/><text x="470" y="109" class="gl" fill="#ededf5">k-pop dance</text>
<circle cx="555" cy="135" r="5" fill="#22d3ee"/><text x="565" y="139" class="gl" fill="#ededf5">future bass</text>
<circle cx="520" cy="175" r="5" fill="#22d3ee"/><text x="530" y="179" class="gl" fill="#ededf5">house</text>
<circle cx="610" cy="195" r="5" fill="#22d3ee"/><text x="500" y="210" class="gl" fill="#ededf5">trance</text>
<circle cx="170" cy="270" r="5" fill="#8b5cf6"/><text x="180" y="274" class="gl" fill="#ededf5">lo-fi hip hop</text>
<circle cx="120" cy="320" r="5" fill="#8b5cf6"/><text x="130" y="324" class="gl" fill="#ededf5">ambient</text>
<circle cx="260" cy="355" r="5" fill="#8b5cf6"/><text x="270" y="359" class="gl" fill="#ededf5">vaporwave</text>
<circle cx="225" cy="300" r="5" fill="#8b5cf6"/><text x="235" y="304" class="gl" fill="#ededf5">jazz</text>
<circle cx="465" cy="265" r="5" fill="#c084fc"/><text x="475" y="269" class="gl" fill="#ededf5">trap</text>
<circle cx="540" cy="305" r="5" fill="#c084fc"/><text x="550" y="309" class="gl" fill="#ededf5">drill</text>
<circle cx="600" cy="340" r="5" fill="#c084fc"/><text x="455" y="345" class="gl" fill="#ededf5">hardstyle</text>
<circle cx="425" cy="350" r="5" fill="#c084fc"/><text x="345" y="370" class="gl" fill="#ededf5">techno</text>
<circle cx="500" cy="380" r="5" fill="#c084fc"/><text x="510" y="384" class="gl" fill="#ededf5">synthwave</text>
</svg>
<figcaption style="margin-top:12px;color:#6b6b80;font-size:13px;text-align:center;">Figure: Mood × Energy matrix (the author's subjective placement, not measured data)</figcaption>
</figure>

## Era and region descriptors — 80s synthwave, lo-fi Korean indie

Era and region descriptors can also narrow the tone. `synthwave` and `80s synthwave` tend to go in different directions. 80s generally suggests gated reverb snare, FM synth tones, and analog chorus.

Eight era descriptors:

- `60s` — mono tone, vintage reverb, simple drums
- `70s` — analog synths arrive, funk and disco
- `80s` — gated reverb, FM synths, synth bass
- `90s` — the grunge / house / boom bap era
- `2000s` — digital tone forward, R&B and emo
- `2010s` — EDM, trap, hyperpop
- `retro` — undated vintage tone
- `modern` — current mix style, clean sound

Eleven region descriptors that also resolve well:

- `korean indie` — Korean indie tone
- `japanese city pop` — Japanese city pop, 80s Tokyo
- `latin` — Latin rhythms, percussion
- `afrobeats` — African BPM 100 to 115, polyrhythm
- `brazilian` — bossa nova and samba influence
- `flamenco` — flamenco guitar
- `celtic` — Celtic melodies and instruments
- `arabic` — maqam scales, oud
- `indian` or `bollywood` — Indian film music tone
- `caribbean` — reggae and soca influence
- `country americana` — American country

Region descriptors tend to be clearer when stacked with a main genre. `korean indie pop` has a clearer direction than `korean` alone, and `japanese city pop` suggests an 80s Japanese pop feel. Stack mood plus region plus genre, like `lo-fi korean indie`, to narrow the tone further, though results still vary run to run.

## Genres that don't resolve well — "neoclassical darkwave" and other niches

Not every label works as intended. These patterns are often reported to be inconsistent (partly the author's guess, not an official list):

- **Compound neologisms** — `neoclassical darkwave`, `solarpunk`, `weirdcore` — loosely defined
- **Hyper-narrow micro-genres** — `seapunk`, `witch house`, `vaporgrunge` — SoundCloud-era niches
- **Regional minor genres** — `enka` or `노라조`, locked to Korea or Japan
- **Classical sub-classifications** — `baroque counterpoint`, `serialism` — academic terms
- **Over-specific metal sub-genres** — `melodic death metal`, `progressive black metal`

Two approaches if you need a niche sound. First, decompose it into a nearby standard genre plus modifier keywords: `darkwave` becomes `synthwave dark cold 80s`. Second, use the official genre label shown for a reference track (on Spotify, Apple Music, and similar) as your starting word. Both are the author's approaches and carry no guarantee.

If the result feels off, fall back to a standard genre quickly. If the same niche descriptor still doesn't converge after several runs, that word may not be responding as intended in the current model.

## Combination rules — fewer descriptors, clearer intent

You can stack genres, but the more you add, the easier it is for some to be ignored. These are the author's rules of thumb:

- **1 genre** — simplest. Direction is clear
- **2 genres** — fine if they're close (`synth pop electropop`) or an established fusion (`jazz hip hop`)
- **3 genres** — one or two get ignored. Priority becomes murky
- **4+ genres** — output tends to blur

A reasonable upper bound: 1 genre + 1 sub-genre + 2 moods + 1 era + 1 instrument, under 7 descriptors total. The style field also has a character limit that varies by model version, so check the app.

The most common mistake when combining is pairing genres that fight each other. `country techno` mixes incompatible BPMs, instrumentation, and culture — the model picks one and drops the other. Stack genres that already live near each other: `country folk`, `techno house`.

When the sound you want is a fusion without a standard label, anchor on the nearest standard genre and let mood, era, and instrument descriptors do the narrowing. something like `synth pop nostalgic 80s with saxophone` has a clearer intent than listing many genres, as in `synthwave city pop 80s yacht rock`.

## A step-by-step way to pick descriptors (illustrative)

One way to build a prompt, shown as a made-up example. It is not a measured generation result.

1. Pick one main genre, for example `synth pop`
2. Add an era or region if needed, for example `80s`
3. Pick one or two moods, for example `nostalgic`, `dreamy`
4. Add at most one instrument to emphasize, for example `saxophone`
5. Generate and listen, then change only one element you dislike and compare again

Result: `synth pop, 80s, nostalgic, dreamy, saxophone`

| Problem you hear | What to change |
|---|---|
| Not the genre you wanted | Drop sub-genres; simplify to one main genre |
| Tempo is off | Use `slow` / `uptempo`, or write a BPM number |
| Instrument gets buried | Cut the instrument list to one or two |
| Mood feels muddled | Reduce mood keywords to two or fewer |

## Quick reference catalog

A quick summary of descriptors used often in this guide (a starting point, not a complete list).

| Category | Reliable descriptors |
|---|---|
| Pop | pop, synth pop, k-pop, j-pop, dream pop, hyperpop, indie pop, electropop, bedroom pop, dance pop |
| Rock | rock, indie rock, alternative rock, hard rock, punk rock, pop punk, classic rock, shoegaze |
| Hip-Hop / R&B | hip hop, trap, lo-fi hip hop, boom bap, drill, r&b, neo soul, alternative r&b |
| Electronic | house, deep house, techno, trance, dnb, dubstep, future bass, synthwave, vaporwave, chillwave, ambient |
| Jazz / acoustic | jazz, bossa nova, swing, acoustic folk, indie folk, country |
| Instruments | live drums, 808 drums, acoustic guitar, electric guitar, piano, rhodes, synth bass, strings, brass, saxophone |
| Moods | slow, uptempo, dreamy, energetic, melancholic, uplifting, nostalgic, cinematic, chill, dark, bright |
| Eras | 60s, 70s, 80s, 90s, 2000s, retro, modern |
| Regions | korean indie, japanese city pop, latin, afrobeats, brazilian, flamenco, celtic, americana |

If the concept is "a mellow K-pop track with 80s vibes", you can boil it down to four keywords: `k-pop 80s nostalgic dreamy`. Generate it a few times with the same lyric and compare.

This catalog is for designing your own style prompts. What you may do with a generated track (personal listening, commercial use, backups) depends on your plan and Suno's terms of service, and this post is not legal advice. Do not use it to redistribute or monetize someone else's track. Check Suno's official terms and pricing pages for current conditions.

Lyric writing is covered in [Suno AI Lyrics Prompting](/blog/suno-lyrics-prompt-tips), and EQ, compression, and loudness cleanup after you have the track are in [Post-Processing Suno Tracks in a DAW](/blog/daw-post-processing). To keep your own tracks as MP3/WAV files, [SunoDown](/) can download a playlist in one go.