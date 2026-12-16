# 7.6.0 — content collection gate

Read-only production inventory taken 2026-12-16. Do not publish 7.6.0 until the complete reviewed bilingual bank is assembled and all acceptance tests in qa-content-expansion-760.md pass.

| Pool | Existing records | Approved target | Minimum shortfall before deduplication/review |
| --- | ---: | ---: | ---: |
| Quiz general | 112 | 1200 | 1088 |
| Quiz public themes (20) | 190 | 1200 | 1010 |
| Quiz true/false | 70 | 600 | 530 |
| Classic general including finale | 100 | 1000 | 900 |
| Classic public themes (20) | 1000 | 1000 | 0 |

Additional existing content to preserve: 12 Closest Guess questions, 50 bilingual private Classic theme prompts, 336 approved words. The 100 general Classic records consist of 80 regular and 20 triple-finale prompts. 384 current Quiz rows all have Norwegian question text. Counts are inventory, not verification of factual correctness, translation accuracy, semantic uniqueness, or category balance. Existing content must be reviewed as well. The target is 5,000 approved distinct conceptual question/prompt pairs across the five main pools, plus preserved special/private content; do not count translations as separate questions. Minimum new main-pool records: 3,528, before deduplication/review and any additional content required for balanced categories.

## Collection and approval
- Build the entire private staging catalog before deployment. A public source repository must contain only schemas, safe fixtures and aggregate inventory; no new live answer keys or private theme data. Keep staging question text/answers in private storage, with restricted admin access.
- First preserve and inventory all current content, including generated word prompts and specials. Use stable existing IDs or explicit legacy-to-new ID mappings.
- Quiz: classify into the approved 24 general categories, 20 public themes, true/false, closest and any existing special pools. Use reliable source URLs for every answer; independently validate the exact wording, distractors, explanation, translation and difficulty. Prefer stable facts; timestamp changing facts; avoid ambiguous questions and repetitive templates. Track human correctness separately from initial editorial difficulty.
- Source collection candidates: Open Trivia Database (https://opentdb.com/; check its current terms and verify facts independently); IUPAC (https://iupac.org/what-we-do/periodic-table-of-elements/), NASA (https://science.nasa.gov/), official national statistical/geographical sources, reputable museums and reference works, official franchise sources. Candidate sources are not blanket verification of generated questions. Record the actual consulted source per question, with review date.
- Classic: author original entertaining prompts across 16 approved humour categories; preserve all approved old prompts, minigames and round types. Balance general regular/finale and themed prompts, review semantic duplicates; make round-two themes work even for non-experts.
- Final Gamble: separate eligibility metadata, no easy questions, target 70% hard/30% medium, reveal category without leaking answer or question. Validate sufficiently large eligible pools for both languages.
- Export all reviewed content to the agreed editable Excel format for owner review before activation, and validate import round-trip, stable IDs, statuses, visibility, deletion preview and backup. No live content activation or schema migration in the collection stage.

## Release blocker
Status: inventory completed; collection, classification, source-by-source review, private staging export and all release tests outstanding. No production change made. Do not mark this gate passed on the basis of record counts alone.
