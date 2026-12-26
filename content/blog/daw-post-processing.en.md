**Most tracks need less work than a mastering chain suggests: trim the ends, fix one or two problems you can actually hear, then set a limiter with a true-peak ceiling of −1 dBTP, or −2 if the master is loud.** Everything else is optional. This checklist works in any DAW, using the EQ, compressor and limiter it came with.

Settings below are starting points from ordinary mixing practice, not rules tested on Suno output. The peak and loudness table is measured, and the platform figures link to their sources.

## 1. Start from the right file

Use WAV if your plan offers it. Encoding to MP3 removes detail that later EQ cannot restore, and the first encode does more damage than the next nine ([measurements](/guide/mp3-bitrate-test)). If an MP3 is all you have, import it, keep every working file as WAV, and make an MP3 only once, at the end.

Before you import:

1. Open the file in the [Audio Analyzer](/tools/audio-analyzer) and note the sample rate, bit depth and peak.
2. Set the project to the **same sample rate**, so nothing is resampled without you noticing.
3. Keep an untouched copy on a muted track. You will need it for step 6.

## 2. Decide between the stereo file and stems

One stereo file is enough for trimming, small tone changes and loudness. Use stems when the vocal needs different treatment from the band. On Suno, stems for a song [do not use another download](https://help.suno.com/en/articles/13926209).

After importing stems, play them all together at equal level against the full mix. Separation leaves artefacts, and they are easiest to hear in a solo vocal, so judge them inside the mix. If the sum already sounds worse than the stereo file, work on the stereo file.

## 3. EQ only what you hear

Loop the loudest chorus and name the problem before touching a knob.

| What you hear | Where to look | First move |
|---|---|---|
| Rumble, or a limiter reacting to nothing audible | Below 30 Hz | High-pass at 25–30 Hz |
| Boxy or crowded middle | 200–400 Hz | Cut 1–3 dB, medium width |
| Vocal hidden behind the band | 1–4 kHz | Cut the band stem 1–2 dB rather than boosting the voice |
| Harsh "s" and cymbals | 5–9 kHz | De-esser on the vocal, or a 1–2 dB dynamic cut |

On a finished stereo file, stay within about 2 dB. If you want more than that, the problem usually belongs to one stem.

A missing top end is a different matter. If the analyzer shows a cutoff, a high shelf has nothing to lift above that point except noise.

## 4. Compress for a reason

Generated tracks often arrive already dense, so check whether the level really moves too much. If the vocal jumps between lines, start on the vocal stem with a 3:1 ratio, 10 ms attack and 100 ms release, then lower the threshold until the loudest words lose 3–4 dB. Turn the make-up gain down until bypass sounds equally loud. If you cannot tell which one is better, leave the compressor out.

If you need a plugin, [TDR Kotelnikov](https://www.tokyodawn.net/tdr-kotelnikov/) has a free download. The similarly named [Kotelnikov GE](https://www.tokyodawn.net/tdr-kotelnikov-ge/) is a paid product (checked December 26, 2026).

Add reverb last and only to a dry stem. The stereo file normally has its own, and a second one blurs it.

## 5. Set loudness and the ceiling

Spotify [plays tracks at −14 LUFS](https://support.spotify.com/us/artists/article/loudness-normalization/) in its default mode. It asks for a true peak below −1 dBTP, and below −2 dBTP if the master is louder than −14 LUFS. A −8 LUFS master therefore gets turned down by about 6 dB, and only the squashing remains. You do not have to hit −14 exactly. Stop at the loudness where the chorus still feels bigger than the verse.

We encoded three versions of one synthetic song, each limited to −1.0 dBTP, to see what MP3 does to the ceiling:

| Master | Loudness | Sample peak | True peak after 128 kbps | after 192 kbps | after 320 kbps |
|---|---|---|---|---|---|
| Open | −16.9 LUFS | −1.3 dBFS | −2.0 dBTP | −1.8 dBTP | −1.0 dBTP |
| Dense | −11.2 LUFS | −2.4 dBFS | −1.0 dBTP | −1.3 dBTP | −1.2 dBTP |
| Crushed | −8.2 LUFS | −5.7 dBFS | −1.3 dBTP | −1.3 dBTP | −0.3 dBTP |

Two lessons:

- **The loudest master had the least margin.** It climbed from −1.0 to −0.3 dBTP at 320 kbps. That fits Spotify's advice to leave 2 dB on loud tracks.
- **Sample peak misleads.** The crushed master showed −5.7 dBFS on a sample-peak meter while its true peak was −1.0 dBTP. Use a meter that says "true peak" or "dBTP".

Part of the extra room at 128 and 192 kbps exists because LAME lowers the level there. The [bitrate test](/guide/mp3-bitrate-test) has the method and the raw results.

If your DAW has no loudness meter, FFmpeg reads both values from an exported file:

```
ffmpeg -i master.wav -af ebur128=peak=true -f null -
```

Look for `I:` (integrated loudness) and `Peak:` in the summary at the end.

## 6. Compare at equal loudness

Louder almost always sounds better for a few seconds, which hides mistakes. Lower the processed version until its LUFS matches the untouched copy, then switch between them in the same eight bars. Check the vocal first, then the low end, then the cymbals. If the original wins, bypass your processors one by one, starting with the last one you added.

Wait a day if you can, and listen once on a phone speaker.

## 7. Export and label

1. Export a **24-bit WAV** at the project's sample rate. This is your master. Spotify asks for [24-bit when the master is 24-bit](https://support.spotify.com/us/artists/article/audio-file-formats/), so do not reduce it to 16.
2. Add dither only if you must make a 16-bit copy, once, as the final step.
3. Make MP3s from that master, never from another MP3.
4. If you only need to cut the ends or add a fade and a 16-bit file is enough, the [Audio Trimmer](/tools/audio-trimmer) does it without a DAW. It saves 16-bit WAV, so make the cut in your DAW if you need to keep a 24-bit master. Add the title and cover with the [Tag Editor](/tools/metadata-editor).

Then open the exported file in the analyzer once more. Clipped samples, a wrong sample rate or an unexpected cutoff take seconds to find there, and are awkward to find after release.
