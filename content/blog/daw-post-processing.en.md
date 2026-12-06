> Updated 2026-12-07: removed unverified figures ("most Suno exports land between -16 and -19 LUFS"), untested first-person claims, and time-spent claims. EQ and compression numbers are now labeled as starting values, and platform LUFS figures are marked as needing a check against official pages. Added a before/after (A/B) procedure.

## Why Post-Processing Matters: Loudness and Balance Vary by Track

A track straight out of Suno can sound quieter or a bit muffled next to other tracks. Output loudness and frequency balance vary from track to track, and they may not match what streaming platforms normalize to. Many streaming services are commonly said to normalize around -14 LUFS, but where your track sits varies. Don't guess: measure it with a meter (see the tool link below).

The EQ, compression, and limiter numbers in this guide are starting values from general mixing practice. They are not values every Suno track needs, so adjust by ear.

Post-processing comes down to three goals. First, clean up the frequency clash between vocals and instrumentation. Second, even out the dynamics so there is headroom to raise average loudness. Third, hit the platform's loudness target on the master bus.

This guide walks through what to do once that WAV is on the timeline, in the order it actually happens: import, optional stem separation, EQ, compression, reverb, loudness matching, common problems, a free-plugin workflow, and a first-setup checklist for four DAWs. Ableton Live 12, Logic Pro 11, FL Studio 21, and REAPER 7 get equal time — the menu paths differ but the signal chain is the same.

## Importing the WAV and Stem Separation Options

Start with WAV, not MP3. Suno's MP3 export is already lossy, so when you push EQ or compression you start hearing the encoder artifacts. WAV download is generally described as a paid-plan feature, and conditions can change, so check Suno's official pricing page (as of December 2026). We cover the audible difference in the [MP3 vs WAV guide](/guide/suno-mp3-vs-wav).

Match your session sample rate to the file. Export sample rate and bit depth can vary by model, plan, and date, so check the specs of the file you actually downloaded (for example with the [audio analyzer](/tools/audio-analyzer)) and set the DAW project to match. If you import at a different rate, the DAW silently resamples and you can pick up subtle tonal smearing in the highs.

Stem separation gives you more room to work. Suno's own stems feature and external tools are both common, and availability can change:

- **Suno's native Stems** — Splits a track into vocals and instruments. Check Suno's official info for plan availability.
- **Spleeter (open source)** — Python-based, free. Supports 2-stem (vocal/accompaniment), 4-stem, and 5-stem splits.
- **LALAL.AI** — Web-based service. Check the service page for pricing.

If you only need a quick mastering pass, a single stereo WAV on one track is fine. If you want to EQ the vocal differently from the band, or push more compression onto the drums alone, you need stem separation. Separated stems can carry artifacts, so sum them back and compare against the original. After splitting, each stem lives on its own track, all routed to one submix bus where you place the master chain.

## EQ — Cleaning Low End, Boxy Mids, and Harsh Highs

EQ is the first move. The three problems below are common in AI and non-AI audio alike, not specific to Suno. The numbers are starting values; adjust by ear.

**Low-end cleanup.** Anything below 30 Hz adds no musical content and eats up headroom. Set a high-pass filter at 30–40 Hz with a 12 dB/oct slope. Channel EQ in Logic Pro, EQ Eight in Ableton, Fruity Parametric EQ 2 in FL Studio, and ReaEQ in REAPER all behave the same way here. On an isolated vocal stem you can push the high-pass up to 100–120 Hz without losing body.

**Boxy mids.** The 200–400 Hz region can pile up and make a mix feel stuffy. Pull that range down by 2–3 dB with a tight Q (1.5–2.0). Don't go past -3 dB or the song starts to sound hollow.

**Harsh highs.** Some tracks sound harsh between 6 and 9 kHz. Drop that band by 1.5–2.5 dB, then add a gentle +1 dB Air shelf above 12 kHz to bring back the openness without restoring the harshness. A dedicated de-esser on the vocal stem cleans it up further.

Keep master-bus EQ moves under 1.5 dB. Heavy EQ on the master pushes the whole tone into unnatural territory. Do the big cuts on the stems, and reserve the master EQ for tiny corrections.

<figure style="margin:28px 0;background:#111119;border:1px solid #242430;border-radius:10px;padding:22px 24px;">
<svg width="100%" viewBox="0 0 720 320" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recommended Suno post-processing EQ curve">
<defs><style>.ax{font-family:'DM Mono',monospace;font-size:10px;fill:#6b6b80}.ti{font-family:'Outfit',sans-serif;font-size:11px;fill:#c0c0d0;letter-spacing:.5px}.an{font-family:'Outfit',sans-serif;font-size:10px;font-weight:700;fill:#c084fc}</style></defs>
<rect x="80" y="40" width="600" height="220" fill="#08080f" stroke="#242430"/>
<line x1="80" y1="112" x2="680" y2="112" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="80" y1="160" x2="680" y2="160" stroke="#22d3ee" stroke-width="1" opacity="0.4"/>
<line x1="80" y1="208" x2="680" y2="208" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="80" y1="256" x2="680" y2="256" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="220" y1="40" x2="220" y2="260" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="420" y1="40" x2="420" y2="260" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="620" y1="40" x2="620" y2="260" stroke="#242430" stroke-dasharray="2 4"/>
<text x="72" y="115" text-anchor="end" class="ax">+3 dB</text>
<text x="72" y="163" text-anchor="end" class="ax">0 dB</text>
<text x="72" y="211" text-anchor="end" class="ax">-3 dB</text>
<text x="72" y="259" text-anchor="end" class="ax">-6 dB</text>
<text x="80" y="278" class="ax">20</text>
<text x="220" y="278" text-anchor="middle" class="ax">100</text>
<text x="420" y="278" text-anchor="middle" class="ax">1k</text>
<text x="620" y="278" text-anchor="middle" class="ax">10k</text>
<text x="680" y="278" text-anchor="end" class="ax">20k Hz</text>
<polyline points="80,260 100,232 115,208 130,196 160,176 200,164 220,160 280,171 315,192 360,176 420,160 480,160 540,160 575,184 595,192 615,184 640,152 660,144 680,144" fill="none" stroke="#22d3ee" stroke-width="2.5" stroke-linejoin="round"/>
<circle cx="115" cy="208" r="4" fill="#c084fc"/>
<text x="125" y="220" class="an">HPF 30 Hz</text>
<circle cx="315" cy="192" r="4" fill="#c084fc"/>
<text x="325" y="204" class="an">-2 dB · 300 Hz (boxy cut)</text>
<circle cx="595" cy="192" r="4" fill="#c084fc"/>
<text x="540" y="220" class="an">-2 dB · 7.5 kHz (tame harshness)</text>
<circle cx="660" cy="144" r="4" fill="#c084fc"/>
<text x="500" y="135" class="an">+1 dB · 12 kHz air shelf</text>
<text x="380" y="35" text-anchor="middle" class="ti">SUNO MASTER BUS — RECOMMENDED EQ CURVE</text>
</svg>
<figcaption style="margin-top:12px;color:#6b6b80;font-size:13px;text-align:center;">Figure: Four EQ correction points — 30 Hz HPF, 300 Hz boxy cut, 7.5 kHz harsh tame, 12 kHz air shelf</figcaption>
</figure>

## Compression — Taming Vocal Dynamics

Compression squashes the loud bits and lifts the quiet ones so the average loudness can climb. On a Suno track, the vocal is where this matters most. Vocals can swing in level from line to line, so the first note of a chorus jumps or the tail of a verse disappears.

Start vocal-stem compression with these values:

- **Threshold** — If the vocal averages around -18 dB, place the threshold near -16 dB.
- **Ratio** — 3:1 to 4:1.
- **Attack** — 5–10 ms (lets consonants through, catches sustained vowels).
- **Release** — 80–150 ms (breathes naturally between syllables).
- **Gain reduction target** — average of -3 to -5 dB.

The Compressor in Ableton Live, Logic Pro's Compressor in VCA mode, FL Studio's Fruity Limiter set to compressor mode, and REAPER's ReaComp will all sit comfortably at these numbers. As you get familiar, fine-tune the attack to the kind of consonants you're hearing.

For the instrumental bus, use a lighter glue compressor. Ableton's Glue Compressor is the classic option: threshold around -18 dB, ratio 2:1, attack 10 ms, release on auto. Aim for 2–3 dB of gain reduction. The Compressor in Logic Pro with "Platinum Digital" or "Classic VCA" character does roughly the same job.

On the master bus, keep it gentle — one glue compressor, threshold around -14 dB, ratio 1.5:1 to 2:1, gain reduction 1–2 dB max. Push the master compressor harder than that and you'll hear pumping artifacts.

## Reverb and Delay — Adding Space

Tracks often already have some reverb baked in, so layering more on top can smear the mix. Listen to the original first and decide. Apply post-processing reverb only on vocals or solo instruments, and keep it short.

For vocals, a plate or short hall does the job:

- **Decay time** — 1.0 to 1.5 seconds.
- **Pre-delay** — 20 to 40 ms (preserves vocal intelligibility).
- **Wet level** — -20 to -16 dB (just present, never obvious).
- **EQ on the reverb send** — high-pass under 200 Hz to stop low-end buildup.

ChromaVerb in Logic Pro, Hybrid Reverb in Ableton, Fruity Reeverb 2 in FL Studio, and ReaVerbate in REAPER all start well inside that range. Route them through a send/return so multiple stems share one reverb — the spatial feel stays consistent.

Use delay sparingly. A short ping-pong (dotted eighth) on the last word of a chorus or the end of a key line feels natural. Don't blanket the whole track in delay.

## Loudness Matching — Platform LUFS Targets

Many streaming platforms run their own loudness normalization. If your master is louder than the target, it may be turned down automatically; if it is quieter, it sits below neighboring tracks. Exact numbers and behavior (whether normalization is on, user settings) differ by platform and change over time, so check each platform's official guidance before uploading. The values below are widely cited as of December 2026, not figures I verified against official documentation.

- **Spotify** — about -14 LUFS integrated
- **YouTube** — commonly cited as about -14 LUFS
- **Apple Music** — widely reported as about -16 LUFS, but not a figure Apple has published
- **Tidal** — commonly cited as about -14 LUFS
- **Broadcast (EBU R128)** — -23 LUFS (broadcast standard)

Many people use around -14 LUFS as a starting point. If you need an Apple Music version, you can export a second file at a different target. Short-form platforms (Instagram, TikTok, and similar) don't clearly publish a target, so upload and listen.

Free meters get you all the way there. Youlean Loudness Meter 2 (free tier), TBProAudio dpMeter5 (free), and Waves WLM Plus (paid) all show integrated LUFS and true peak. Integrated LUFS near your target (for example -14 ± 0.5) with true peak at -1.0 dBTP or lower is a reasonable starting point.

Drop a limiter on the master output. Set the ceiling to -1.0 dBTP, threshold around -10 to -8 dB, and adjust input gain so average gain reduction stays under 3 dB. Adaptive Limiter in Logic Pro, Limiter in Ableton, Fruity Limiter in FL Studio, and ReaLimit in REAPER are all capable here. A dedicated suite like iZotope Ozone 11 (paid) makes automatic LUFS matching easier if you process a lot of tracks.

## Common Problems — Phase, Clipping, and Sidechain Pumping

Three issues come up over and over during post-processing. Here's how to handle each.

**Phase problems.** After stem separation, if certain bands disappear when vocals and instrumental play together, you've got a phase mismatch. Hit the phase invert button on the vocal stem and compare. Whichever version sounds fuller is the correct polarity. Use Logic's Gain plugin (Phase Invert L/R), Ableton's Utility (Phase button), or REAPER's track-header polarity switch.

**Clipping.** When true peak crosses 0 dBTP, some platforms render audible digital distortion. Lock your master limiter ceiling at -1.0 dBTP and don't push past it. Apply dither only on a 24-bit → 16-bit downconvert; if you're exporting at 24-bit, skip dither.

**Sidechain pumping.** If your master compressor's release is too short, the whole track breathes with every kick. Push release past 100 ms or switch to auto release. Reserve short releases (30–50 ms) for moments when you actually want that pumping effect.

## Light Workflow — Starting With Free Plugins

You can do basic post-processing without paid plugins. Examples of free plugins by category are below. Availability and pricing change, so check each vendor's page.

- **EQ** — TDR Nova, ReaPlugs ReaEQ, MEqualizer.
- **Compressor** — TDR Kotelnikov GE (free), Klanghelm MJUC jr, ReaComp.
- **Limiter** — LoudMax, ReaLimit, Youlean Loudness Meter (for metering).
- **Reverb** — Valhalla Supermassive (free), OrilRiver, ReaVerbate.
- **Delay** — Valhalla Freq Echo (free), ReaDelay.
- **De-esser** — TDR Nova used as a dynamic multiband.
- **Analysis meters** — Youlean Loudness Meter 2 (free), SPAN.

Those six or seven tools cover the full chain: vocal EQ → compression → reverb → master EQ → glue compression → limiter → LUFS metering. If you later feel the need, you can move to paid options like FabFilter Pro-Q 4, Pro-C 2, or iZotope Ozone 11. The Suno Pro subscription value side of this is covered in [Is Suno Pro Worth It?](/blog/suno-pro-value-analysis).

## Before/After (A/B) Comparison: Check the Work Actually Helped

Post-processing can make a track worse. This procedure filters out the "louder sounds better" illusion.

1. Match the original and the processed version to the same loudness (equal level reduces the illusion that louder is better)
2. Loop the same section (for example the first 8 bars of the chorus) and switch back and forth
3. Compare vocal clarity, low-end tightness, then high-end harshness, in that order
4. If the processed version is worse, bypass the most recently added processor first and work backward
5. If it works, save the chain as a preset for the next track

You can inspect file specs before and after with the [audio analyzer](/tools/audio-analyzer), and compare two files with the [audio compare tool](/tools/audio-compare).

Illustrative example (made up): if a vocal stem jumps in the chorus, lower the compressor threshold gradually until gain reduction sits around 3 dB, then A/B against the original to check it doesn't sound unnatural. This scenario shows the order of work, not a measured result.

## First Setup by DAW — Ableton, Logic, FL Studio, REAPER

The work is the same; the menu paths aren't. Here's a starter setup for each.

**Ableton Live 12**

1. New project → File → New Live Set → set sample rate to 44.1 kHz, 24-bit (Preferences → Audio).
2. Drag the Suno WAV in — it lands on a new audio track automatically.
3. EQ Eight → high-pass at 30 Hz, -2 dB at 300 Hz.
4. Compressor (VCA mode) → threshold -16, ratio 3:1.
5. Glue Compressor on the master → threshold -18, ratio 2:1.
6. Limiter at the end of the master → ceiling -1.0 dB.
7. Insert Youlean Loudness Meter 2 (free) on the master for LUFS reading.

**Logic Pro 11**

1. New project → File → New → Empty Project → 44.1 kHz (Project Settings → Audio).
2. Drag the Suno WAV onto a new audio track.
3. Channel EQ → Low Cut at 30 Hz, -2 dB at 300 Hz, +1 dB Air shelf at 12 kHz.
4. Compressor (VCA mode) → threshold -16, ratio 3:1.
5. Compressor on the Stereo Out → threshold -14, ratio 2:1.
6. Adaptive Limiter at the end → Output -1.0 dB.
7. Use Logic's built-in Multimeter for loudness.

**FL Studio 21**

1. New project → File → New → set sample rate in Options → Audio Settings.
2. Load the Suno WAV onto a Sampler / Audio Clip channel → route it into the Mixer.
3. Fruity Parametric EQ 2 → high-pass at 30 Hz, -2 dB at 300 Hz.
4. Fruity Limiter (compressor mode) → threshold -16, ratio 3:1.
5. Add Fruity Limiter (compressor mode) on the Master insert → threshold -14, ratio 2:1.
6. Fruity Limiter (limiter mode) at the end of the Master → ceiling -1.0 dB.
7. Drop Youlean Loudness Meter 2 (free) on the Master.

**REAPER 7**

1. New project → File → New project → set sample rate to 44.1 kHz in Project Settings.
2. Drag the Suno WAV in — REAPER creates a new track automatically.
3. ReaEQ → Band 1 high-pass at 30 Hz, Band 2 -2 dB at 300 Hz.
4. ReaComp → threshold -16, ratio 3:1.
5. On the Master track (View → Master Track), add ReaComp → threshold -14, ratio 2:1.
6. ReaLimit at the end of the master → ceiling -1.0 dB.
7. Insert Youlean Loudness Meter 2 (free) on the master.

All four DAWs implement the same signal chain. To start, you really only need to remember three dB values: threshold -16, threshold -14, ceiling -1.0. Once that's automatic, move on to stem separation and send-bus reverb.

## Quick Post-Processing Checklist

Nine things to scan before you call a mix done.

1. Did you import the WAV at 24-bit, 44.1 or 48 kHz?
2. Did you high-pass the master at 30 Hz to clear the sub?
3. Did the vocal EQ cut 200–400 Hz by 2–3 dB to kill boxiness?
4. Is the vocal compressor averaging 3–5 dB of gain reduction?
5. Is the master glue compressor sitting at 1–2 dB of gain reduction?
6. Is the reverb wet level buried at -20 to -16 dB?
7. Is integrated LUFS near your chosen target (for example -14 ± 0.5)?
8. Is true peak at -1.0 dBTP or lower?
9. Does your export format match the platform spec (24-bit or 16-bit WAV)?

Running through these checks each time reduces song-to-song variation. Save the chain as a preset and you can reuse the same starting point on other WAVs from [SunoDown](/).

This checklist is for polishing tracks you made yourself. What you may do with a generated track (personal listening, commercial use, platform uploads, backups) depends on your plan and Suno's terms of service, and this post is not legal advice. Do not use it to re-master someone else's track and redistribute or monetize it. Check Suno's official terms and pricing pages for current conditions.

Post-processing isn't finished in one pass. Finish a song, port the chain to the next, and tweak only what stands out.