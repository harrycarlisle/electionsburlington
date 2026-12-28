# Burlington News publication checklist

The writer completes this list. A second pass—human or automated—must be able to reproduce every answer from the story file and reporting notes.

## Pitch gate

- [ ] The story has one clear narrative question.
- [ ] A neighbour who has never followed this topic can see why the answer is worth knowing. If a score, phase or count needs explaining first, try the human story, local consequence or surprise.
- [ ] A service headline makes the task or decision obvious. Prices, deadlines and safety instructions are easy to find.
- [ ] Burlington is essential to the story.
- [ ] The reveal is surprising because of evidence, not phrasing.
- [ ] The archive does not already contain the same story.
- [ ] The reporting can support the intended length.

## Reporting gate

- [ ] Every date, number, name, title, place and superlative has a source.
- [ ] Primary records were used where available.
- [ ] Community posts were treated as leads, not evidence.
- [ ] Crime, misconduct and allegations meet the two-source rule, including a primary or public record where one exists.
- [ ] Quotes are verbatim, attributable and in context.
- [ ] Inference is labelled as inference.
- [ ] Unknowns remain unknown; the draft does not fill gaps with plausible detail.

## Writing pass

- [ ] Cover the headline and deck. The opening names the subject, the place and what happened without relying on the card above it.
- [ ] The first few paragraphs deliver the promised answer or explain the apparent contradiction. Practical advice comes first when someone needs to act.
- [ ] Read without subheadings. Each paragraph follows from the last. Cut repeated setup, side trips and endings that merely restate the question.
- [ ] The opening contains a documented scene or fact and introduces the question quickly.
- [ ] The chronology is clear.
- [ ] Every paragraph adds evidence, scene, consequence or movement.
- [ ] Abstract phrases such as “shaped,” “underscores,” “speaks to” and “deeper challenge” were replaced where a fact can do the work.
- [ ] Contractions sound natural rather than artificially formal.
- [ ] Repeated conclusions and five-part template sections were removed.
- [ ] The ending answers the opening rather than announcing a lesson.
- [ ] The ending is a concrete payoff (unanswered question, next measurable thing, practical consequence, or new conflict), not generic “what happens next” filler.
- [ ] The article-ending check was run: the final paragraph answers at least one of the interesting consequence, unresolved question, next measurable event, or changed reader understanding.

## Headline pass

- [ ] Five different candidates were written.
- [ ] The chosen headline scored at least 10/14 on `headline-rubric.md`.
- [ ] The deck is one sentence (or two very short sentences), 12–22 words, and never over 30.
- [ ] Run `python scripts/deck_review.py` and resolve each flag by reading the headline and deck together. Software can miss a reveal.
- [ ] A newcomer can identify the local subject and the question. The deck adds one concrete observation and leaves the explanation for the opening paragraphs.
- [ ] For service information, closures, safety and urgent notices, give readers the answer or action up front.
- [ ] Both headline and deck remain accurate when read without the article.
- [ ] The mobile line breaks were reviewed.

## Visual and rights pass

- [ ] Looked for a verified photograph of the subject. If unavailable, considered a relevant file photo of the place or a specific detail.
- [ ] The photo, caption, thumbnail and social preview identify the right subject. A reader can tell when an image shows a different location, date or event.
- [ ] The photo adds information and the mobile crop preserves the important detail.
- [ ] Copyright status, creator, source URL and required credit are recorded.
- [ ] No Google Maps, Street View, social-media or website image was copied without an applicable licence or permission.
- [ ] Generated or reconstructed visuals are source-anchored and prominently labelled.
- [ ] Alt text describes the useful content without repeating the caption.
- [ ] Image dimensions, modern format and file size are appropriate.

## Harm, privacy and fairness pass

- [ ] Living people were given a fair opportunity to respond to significant criticism.
- [ ] The story distinguishes allegation, charge, finding and conviction.
- [ ] Private details are necessary to the public-interest purpose.
- [ ] The language does not imply motive without evidence.
- [ ] The story is not more confident than its sources.

## Technical publication pass

- [ ] Internal and external links return successfully.
- [ ] Canonical URL, title, description, social image and structured data match the story.
- [ ] Search index, homepage/Latest, sitemap, RSS feed and editorial archive are updated. Rebuild the feed with `python scripts/search_indexing_hygiene.py --feed-only` if the full index pass was skipped.
- [ ] Desktop light, mobile light and mobile dark were visually reviewed.
- [ ] Keyboard focus, headings, landmarks and contrast were checked.
- [ ] The page was tested at 375 px, 768 px and desktop width.
- [ ] No render-blocking third-party font or unnecessary asset was added.
- [ ] The live URL was checked after deployment.

If a required box cannot be checked, save the work as a pitch or draft. Do not publish it to fill a schedule.
