# The nameplate eval set

The ten photographs behind the Sprint 6.1 read rate (`docs/ocr-accuracy.md`), committed so the
number can be reproduced against the exact images that produced it:

```
pnpm ocr:eval packages/proxy/fixtures/nameplates --transport cli
```

`expected.json` carries, per photograph, the golden code as a human read it off the plate, the
family it is scored through, the plate's condition, and a `source` locator.

## Where these came from, and what that means

**These are not our photographs.** They were found by web image search over listings for used and
surplus hydraulic components, and each `source` field records the image they were taken from. We
do not own them, and no licence has been cleared for them.

That is a deliberate exception to the project's standing rule that photographs are not committed —
taken knowingly, and recorded here rather than left for someone to discover. The reason for the
exception is reproducibility: the rate in `docs/ocr-accuracy.md` is a claim about ten specific
images, and a claim about images nobody can see is not checkable. The reason the rule exists is
that a repository is not a place to republish other people's pictures.

Consequences worth knowing before this directory grows:

- **Do not treat this as precedent for a public asset.** If the repository's visibility changes, or
  if any of this is republished — docs site, deck, marketing — the licensing question becomes real
  and should be settled first.
- **Do not add to this set the same way.** A bench set of our own photographs has no such problem
  and is the better long-term answer; see the re-measurement note in `docs/ocr-accuracy.md`.
- **The source locators decay.** Listings expire — several candidates were already gone during
  collection — so the locator records where an image came from, not somewhere it can be re-fetched.

## What the set is good for

Four families and four plate technologies: embossed steel with no ink, stamped aluminium, black
anodised, and laser-etched brushed aluminium. Between them they cover the failure modes that matter
to the read — `O` against `0` on a plate that stamps neither with a slash, an overstamped character
with a correction punched above the line, a code printed in spaced groups, a special code the
grammar has no position for, and a plate that is 30% of the frame.

It is a regression set, not a population: the photographs were selected by me for legibility, and
the rate they produce is an optimistic bound on bench performance. `docs/ocr-accuracy.md` says so at
more length, and that caveat travels with the number.
