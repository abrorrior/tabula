# Backlog

Known issues and candidate features. Remove an item once done; record the decision behind it in `decisions/` if there is one.

## Known issues

- **Flaky end-to-end test:** `panorama.spec.ts` "the held tile glides to a quick pointer move within 50 ms" failed once in a full run on 2026-12-11 and passed 3 of 3 alone. The 50 ms limit is likely too tight when the whole suite runs.

## Candidate features

- **Suggest archiving unused tiles:** offer to archive tiles not opened in, say, 90 days. Needs Tabula to count tile clicks, locally only. Builds on the archive (decision 0006). Proposed 2026-12-11.
