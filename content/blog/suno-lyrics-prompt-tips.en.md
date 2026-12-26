**Write lyrics that a person could sing in one breath per line, keep style instructions out of the Lyrics field, and change one thing at a time between generations.** Those three habits solve most problems you can fix from the text side. The rest of this guide shows how to apply them.

Suno publishes little about how its model reads lyrics. We mark which points come from Suno's help pages, checked December 26, 2026. The others are songwriting practice or community habits. We have not run a controlled test of them, so treat them as things to try.

## Put each instruction in the right field

Custom mode has separate places for the words and the sound. Per [Suno's help page](https://help.suno.com/en/articles/2415873), choosing Custom opens a field for your own lyrics.

![Suno Custom Mode (Advanced) Lyrics field with English lyrics and Verse, Pre-Chorus and Chorus section tags](/blog/images/suno-lyrics-prompt-tips/01-custom-mode-ui.png)

| You want to say | Where it goes |
|---|---|
| Words to be sung | Lyrics |
| Genre, instruments, mood, tempo, type of voice | Styles |
| Something you do not want, such as a choir | [Exclude, under Advanced Options](https://help.suno.com/en/articles/3161921) |
| How closely to follow the style text | [Style Influence slider](https://help.suno.com/en/articles/6141377) |
| How conventional the result should be | Weirdness slider (Suno calls 50% normal) |

A line like "K-pop, 120 BPM, female vocal" in the Lyrics field is text in the place meant for singing. Move it to Styles.

## Mark sections with simple tags

People commonly put section names in square brackets on their own line: `[Verse 1]`, `[Pre-Chorus]`, `[Chorus]`, `[Bridge]`, `[Outro]`. We found no Suno help page that specifies them, so they are a convention, not a guarantee. A plain starting layout:

```
[Verse 1]
[Chorus]
[Verse 2]
[Chorus]
[Bridge]
[Chorus]
```

Keep tags short. If a section comes out wrong, change its lyrics before inventing longer tags.

## Match line lengths by counting syllables

Lines that do the same job, such as the four lines of a verse, are easier to set to one tune when their lengths match. Count syllables aloud, not words. Here is a verse with eight in every line and an ABAB rhyme:

```
City lights are calling me out        (8, A)
I follow neon down the street         (8, B)
Echoes of the rain leave no doubt     (8, A)
My footsteps falling soft and sweet   (8, B)
```

Check the third line: Ech-oes-of-the-rain-leave-no-doubt. Without "leave" it has seven, and a singer would have to stretch a word or leave a gap. One syllable either way is normal in real songs. A line that is twice as long as its neighbours is the one to fix.

Counting works for Korean too, and it is simpler: one written block is one syllable.

## Rewrite words that are ambiguous on paper

Any singer who has never met you would stumble over these, so remove the guesswork:

- **Numbers:** write "twenty twenty-six" instead of "2026".
- **Abbreviations:** decide whether it is a word or letters. Write "N A S A" or "Nasa", or choose another word.
- **Words with two pronunciations:** "lead", "read", "live", "tear". Swap them if the wrong reading would ruin the line.
- **Consonant pile-ups:** "strengths" or "twelfths" on a short note. "Power" sings more easily.
- **Two languages in one line:** split them into separate lines first and see whether the result improves.

Before and after, as an illustration:

```
Before: In 2026 NASA's strengths lead us on
After:  Twenty twenty-six, the rockets call
```

## Give the chorus one line to remember

Keep the first two choruses word for word the same. Put the title or main image in the first or last line, and say it more than once. Save any change for the final chorus, where a new line feels like an ending. The bridge should bring something the verses have not said, not a fourth verse.

Read the whole lyric aloud at speaking pace. Wherever you run out of breath, split the line.

## Build the style line from a few clear parts

You do not need a catalogue of a hundred genres. Fill in five slots and leave out what does not matter:

| Slot | Examples |
|---|---|
| Genre, plus one sub-genre | synthwave; indie folk; boom bap hip-hop; bossa nova; drum and bass |
| Lead instruments | fingerpicked acoustic guitar; analog synth; upright bass; brushed drums |
| Mood | nostalgic; tense; warm; triumphant |
| Tempo or energy | 90 BPM; slow build; uptempo |
| Voice | soft male vocal; female duet; instrumental |

For example: `synthwave, analog synths, gated drums, nostalgic, 110 BPM, soft female vocal`

- **Describe instruments when a genre is broad.** "Pop" covers almost everything. "Piano ballad with strings" does not.
- **Avoid contradictions.** "Slow, relaxed, 170 BPM" asks for two different songs.
- **Describe the sound instead of naming an artist.** "Breathy vocal over sparse piano" says what you want without borrowing someone's name.

## Change one thing per attempt

Two generations from the same input will differ, so a single result proves little. This routine keeps you from chasing noise:

1. Generate from your first draft and keep the settings.
2. Write down the one problem that bothers you most, with its timestamp.
3. Change only the text that could cause it: the line, a tag or one style word.
4. Generate again and compare that same moment.
5. If two attempts do not help, undo the change and try a different cause.

| Problem | Look at first |
|---|---|
| A style word is sung | Text that belongs in Styles is in Lyrics |
| A line sounds rushed | More syllables than the lines around it |
| One word is mispronounced | Numbers, abbreviations, double readings |
| Chorus does not stand out | Same line length and wording style as the verse |
| Wrong instruments | Too many styles, or a missing Exclude entry |

If you like the song but not the words, use [Edit Lyrics](https://help.suno.com/en/articles/15021953). It uses the existing song as a starting point, creates two new versions and leaves the original alone. Suno warns that other musical elements may change as well.

## Keep your drafts

Suno says you [keep ownership of original lyrics](https://help.suno.com/en/articles/2415873) you enter. That makes your own words worth documenting, so save dated drafts. Whether the finished song can be published is a separate question, covered in the [rights and upload guide](/blog/youtube-content-with-ai-music).
