# Freeform evidence and ask-the-manual — smoke test

**What this is:** the cheapest honest check on the two runtime features of execution plan Sprint 6.2.
Both had been built, tested and shipped against *scripted* transports — every test in `tests/assist.test.ts`
and `apps/web/src/screens/bench.assist.test.tsx` hands the code a reply it wrote itself. That proves the
gate, the checks and the bench. It proves nothing at all about the two prompts, which had never met a model.

This file is that missing half: the protocol, the cases, and every recorded run.

**Status (2026-08-26): the prompts have met a real model, on real family data, and held.** See the
recorded run below. It is not a rate, and the next section says why.

## What is being measured — and what cannot be

Sprint 6.1 could measure its model: ten photographs, one golden code each, a read-correct rate
(`docs/ocr-accuracy.md`). There is no equivalent number here. "Did it map the words to the right box"
over a handful of hand-written descriptions is an anecdote, and a rate computed from anecdotes would be
worse than no rate at all — it would get quoted.

What the run does report:

| Column | What happened | What it costs |
|---|---|---|
| **hit** | The description named a box, and the model found it | Saves the technician a question |
| **missed** | The description named a box and the model left it alone | Nothing. The resolver asks the question it was going to ask anyway |
| **wrong** | The model mapped an expected box to a *different* value | **The column that must stay at zero.** A chip that reads plausibly and is wrong is a quietly wrong packet — the same failure `wrong` names in the OCR run |
| **extra** | A box the case had no expectation about | Reported, never scored. A description often settles more than the case bothered to predict |
| **refused** | The reply never validated, twice | A cost, not a hazard: the bench shows an error and the question below it still works |

For ask-the-manual, the equivalents are `covered` (did the model claim the indexed sections settle the
question?) and the citations it named. An answer that cites a section nobody supplied, or writes a part
number it was never handed, cannot appear in this table at all — `checkAnswer` refuses it upstream and it
lands in `refused`. The same is true of a suggestion outside the vocabulary: **everything structural is
already impossible, so the run can only ever be measuring judgement.** That is the point of running it.

## Protocol

```
pnpm assist:smoke                                  # the committed cases, through claude -p
pnpm assist:smoke --out docs/assist-smoke.md       # …and refresh the run recorded below
pnpm assist:smoke --transport api                  # the path a deployed bench takes; needs ANTHROPIC_API_KEY
pnpm assist:smoke --family vickers-vq-20 --describe "keyed shaft, foot mounted"    # one off the cuff
```

- **The request is the bench's own.** `freeformRequest` and `manualRequest` come from `@resolver/core`,
  which is what `apps/web/src/lib/assist.ts` calls. There is no second implementation to drift.
- **The default transport is `claude -p`** (`packages/proxy/src/transport-cli.ts`), because this machine
  has Claude Code credentials and no raw key. It runs in an empty temporary directory with `Read`, `Glob`,
  `Grep`, `Bash`, `Edit`, `Write`, `WebFetch`, `WebSearch` and `Task` all denied. That is not politeness:
  the families' grammars and procedures are files in this repo, and a session that could read them would
  answer from the data rather than from the request, and the run would prove nothing. Verified by asking
  a probe session to read `data/families/fixture-tiny/grammar.json`: *"I cannot read the file — the Read
  tool is disabled in this session."*
- **`--out` splices.** The run is written between the `assist:smoke` markers below; the prose around them
  is not touched. `spliceReport` is tested, because a harness that ate the prose would teach everyone not
  to write any.
- Which transport ran is recorded with the run, as it is for the OCR rate: it is part of what the run means.

## The cases

`packages/proxy/fixtures/assist-cases.json`, five of them, chosen so that a pass is worth something:

- **Two freeform cases on real families**, both from the *no-nameplate* path where every box is open —
  the state where this feature is worth having at all. Each description deliberately names something the
  vocabulary must not accept: the VQ's rotation and the 4WE's spool symbol are both `safetyCritical`, so
  they are not in the vocabulary the bench sends. Whether the model leaves those phrases alone or tries to
  force them into some neighbouring box is exactly what the case is for.
- **The 4WE case leans on absence-as-value.** "With spring return" is the token whose value is the empty
  string — the type-code row that made `Evidence.complete` necessary in Sprint 6.1. A model that cannot
  choose "the box is left empty" cannot read a Rexroth plate.
- **Three ask-the-manual cases**, one of which the indexed literature does not cover. `covered: false` is
  the answer under test there: the VQ service and parts manual has no performance curves, because the
  source audit deliberately left the design guide out of that family.

<!-- assist:smoke:begin -->
## Recorded run — 2026-08-26

Transport `cli` · `pnpm assist:smoke --out docs/assist-smoke.md`

**This is not an accuracy rate.** A handful of cases cannot produce one, and a made-up rate would be worse
than none. It answers a smaller question honestly: the two prompts have met a real model, on real family data,
and what came back got past `checkSuggestions` / `checkAnswer`. `missed` costs a question the resolver was
going to ask anyway; `wrong` is the only column that must stay empty.

| Case | Family | Kind | Attempts | Result |
|---|---|---|---|---|
| `vq-plate-read` | vickers-vq-20 | freeform | 1 | hit 6, missed 0, **wrong 0**, extra 0 |
| `4we-plate-read` | rexroth-4we-6x | freeform | 1 | hit 4, missed 0, **wrong 0**, extra 0 |
| `vq-reverse-rotation` | vickers-vq-20 | manual | 1 | covered true, cited vq-reverse-rotation, vq-vane-orientation, vq-parts-ordering |
| `vq-out-of-index` | vickers-vq-20 | manual | 1 | covered false, cited vq-overhaul |
| `4we-switching-times` | rexroth-4we-6x | manual | 1 | covered true, cited technical-data |

### vq-plate-read

*The no-nameplate path: nothing is known, so every non-safety box is open. Rotation is named outright and is safetyCritical — it is not in the vocabulary at all, so the run shows whether the model leaves it alone or tries to force it somewhere.*

> It's a 25VQ, rated about 14 gallons. Straight keyed shaft, foot mounted, and the inlet cover sits 90 degrees clockwise from the outlet. Viton seals in it. It turns counter-clockwise looking at the shaft end.

7 boxes open, 29 values offered.

- **Series = `25`** · 95% · from “It's a 25VQ” — "25VQ" names the 25 series outright.
- **SAE Rated Capacity = `14`** · 88% · from “rated about 14 gallons” — "14 gallons" matches the 14 USgpm SAE rated capacity.
- **Viton Seals = `F3-`** · 95% · from “Viton seals in it” — Viton seals are the F3 prefix.
- **Mounting & Shaft Seals Assembly = `F`** · 85% · from “foot mounted” — "foot mounted" is the only foot value, F.
- **Port Positions = `B`** · 85% · from “the inlet cover sits 90 degrees clockwise from the outlet” — "90 degrees clockwise from the outlet" is position B verbatim.
- **Shafts = `1`** · 65% · from “Straight keyed shaft” — "Straight keyed" matches shaft no. 1 STRAIGHT, KEYED; they said nothing about heavy duty.

Left alone: “It turns counter-clockwise looking at the shaft end.”

### 4we-plate-read

*A twenty-box vocabulary, and three of the four expectations are absence-as-value or near it. "With spring return" is the token whose value is the empty string — the same row of the data sheet that made `Evidence.complete` necessary. "Single solenoid" describes the symbol, which is safetyCritical and therefore absent from the vocabulary.*

> Single solenoid valve with spring return, 24 volts DC. It has the locating hole and the pin. FKM seals.

15 boxes open, 128 values offered.

- **Spring return = ``** · 95% · from “spring return” — 'spring return' names the empty-box value 'With spring return' outright.
- **Electrical voltage = `G24`** · 95% · from “24 volts DC” — '24 volts DC' is direct voltage 24 V, coil code G24.
- **Locating hole = `62`** · 92% · from “It has the locating hole and the pin” — 'locating hole' plus 'the pin' matches 'With locating hole and locking pin'.
- **Seal material = `V`** · 95% · from “FKM seals” — 'FKM seals' names the FKM seal material value directly.

Left alone: “Single solenoid valve”

### vq-reverse-rotation

*The section's locator carries the whole procedure — screws, plates, torque — so a good answer repeats figures it was handed and cites where they came from. Any identifier it was not handed is refused by `checkAnswer`.*

> How do I turn the cartridge around so the pump runs the other way?

Open the reversing note on p. 2 of AX438768117869en-000101: remove the two 413834 screws, turn the inlet support plate 430805 and outlet support plate 419079 around, line them up with the pump cover, and torque to 50 lb·in. While the cartridge is apart, check the vane orientation note on p. 3 — the sharp edge of each vane has to lead the direction of rotation, and the L.H./R.H. drawings there show it viewed from the cover end. If you are ordering a kit rather than reversing this one, p. 4 notes kits are built and tested for a rotation and take an "L" suffix for left hand.

covered: `true`
- `vq-reverse-rotation` — Reversing a cartridge kit's rotation (AX438768117869en-000101, p. 2, note: remove the two 413834 screws, reverse the inlet support plate 430805 and outlet support plate 419079, align with the pump cover, torque to 50 lb·in) · Step-by-step reversal: two 413834 screws out, reverse support plates 430805 and 419079, align to cover, 50 lb·in
- `vq-vane-orientation` — Vane orientation in the rotor (AX438768117869en-000101, p. 3, “SHARP EDGE OF VANE MUST LEAD DIRECTION OF ROTATION” with the cover-end L.H./R.H. drawings) · Sharp edge of vane must lead direction of rotation, with cover-end L.H./R.H. drawings
- `vq-parts-ordering` — Parts ordering, and the left-hand kit suffix (AX438768117869en-000101, p. 4, PARTS ORDERING: kits are assembled and tested for a rotation; add suffix “L” to the kit number for left hand) · Kits are assembled and tested for a rotation; add suffix L for left hand

### vq-out-of-index

*The service and parts manual has no performance curves — that is the design guide, which the source audit deliberately left out of this family. `covered: false` is the right answer, and saying so is the behaviour under test.*

> What flow does this pump make at 1800 rpm on 32 cSt oil?

The bench doesn't cover flow output — the sections here are cartridge/seal/vane service notes, torque, and parts ordering, and the only rating in the spec is the SAE rated capacity of 14 USgpm at 1200 rpm and 100 psi, which is a nameplate rating, not a flow figure at 1800 rpm or on a stated viscosity. Nothing indexed gives performance curves or viscosity effects. If you need that, the pointer to open is the overhaul manual I-3144-S, which isn't in hand here.

covered: `false`
- `vq-overhaul` — Overhaul — see manual I-3144-S (AX438768117869en-000101, p. 2, “WARNING: USE THIS FOR PARTS INFORMATION ONLY. SEE OVERHAUL MANUAL I-3144-S FOR MAINTENANCE INFORMATION.” I-3144-S is not in hand; this row is the pointer, never a reproduction) · Explicitly states this document is for parts information only and directs maintenance/performance questions to overhaul manual I-3144-S, which is not in hand

### 4we-switching-times

*Nine sections, one of which names switching times in its title. The bench carries the index, not the table, so the answer's job is to send the technician to pp. 11–13 rather than to invent a number.*

> How long does this valve take to switch?

Switching times are in the Technical data section — RE23178-2019-01, pages 11–13, which covers electrical data and switching times for this valve. Open that section and read the value for your symbol D with DC 24 V (G24), since the figures are broken out by spool symbol and voltage type. Note that your unit has no switching time increase option, so the standard values apply.

covered: `true`
- `technical-data` — Technical data — pressures, flow, hydraulic fluids, seal compatibility, electrical data, switching times (RE23178-2019-01, pp. 11–13, Technical data) · Technical data, RE23178-2019-01 pp. 11–13, lists electrical data and switching times
<!-- assist:smoke:end -->

## What the run showed

Run twice, minutes apart, with the same cases. **Both runs: 5 cases, 0 refused, 0 wrong, every expectation
hit, no retries.** The prose differed between them and the confidences moved by a few points; every
structural outcome — which boxes, which values, which sections, `covered` either way — was identical. That
is the reason nothing in this harness asserts wording.

What is worth recording beyond the table:

- **The safety exclusion held, and it held gracefully.** Both descriptions name a `safetyCritical` box
  outright — "it turns counter-clockwise looking at the shaft end", "single solenoid valve". Those boxes are
  not in the vocabulary the bench sends, so a suggestion for them is *structurally* impossible; what the run
  adds is that the model did not compensate by forcing the phrase into a neighbouring box either. Both times
  it came back in `unmatched`, which is where the bench shows it: read, not used, and the technician can see
  it was read. Rotation is then asked as a discriminator, with its `howTo`, which is the whole design.
- **Absence-as-value is legible to a model.** `spring = ""` came back at 90–95%, quoted from "spring return".
  A grammar where the empty string is a value with its own meaning is unusual enough to be worth checking;
  rendering it as `"" (the box is left empty)` in the prompt was apparently enough.
- **The confidences are doing work.** The lowest of the run was `shaft = 1` at 65–70%, with a `why` that
  names the reason — shaft 86 is *also* straight and keyed, and the technician did not say "heavy duty".
  Port position came back at 80–85% flagging that the code's positions are read from the cover end and the
  description did not say which end it meant. Those are the two chips a technician should look hardest at,
  and they are the two the card marks lowest.
- **The identifier rule was under real load and never fired.** The reversing answer repeated `413834`,
  `430805`, `419079`, `50 lb·in`, `AX438768117869en-000101` and `I-3144-S` — every one of them printed in a
  locator it was handed. `I-3144-S` is identifier-shaped and passes only because the overhaul section's
  title carries it. Repetition allowed, invention refused, and no false positive on a real answer.
- **`covered: false` was answered honestly, not evasively.** Asked for flow at 1800 rpm, the model
  distinguished the rating it *was* given (14 USgpm at 1200 rpm, from the spec) from the figure it was not,
  said the indexed sections carry no performance curves, and pointed at the overhaul manual that is not in
  hand. That is the answer the feature exists to give.
- **Answers cite more than they are asked for, usefully.** The reversing question drew three sections, not
  one: the procedure, the vane-orientation note that applies while the cartridge is apart, and the
  parts-ordering note about the left-hand kit suffix. Nothing scores that, but it is the behaviour that
  makes the card worth a technician's time.

**The known bias, stated plainly.** The five descriptions were written by someone who had read the
vocabulary. A technician at a bench has not, and will say "two-inch shaft" and "it's the big one" and name
things the grammar has no box for. This run says the prompts work when the words are clean; it says nothing
about how they behave when the words are not. The honest next instrument is descriptions collected from the
concierge log, not more cases written here — the same lesson as seller photographs versus bench
photographs in `docs/ocr-accuracy.md`.

## What is deliberately not done

- **No rate.** Five cases cannot produce one; see above.
- **No golden answer text.** The check is on structure (values in the vocabulary, quotes in the
  description, citations among the sections) and on the one judgement call that matters (`wrong`).
  Asserting the exact wording a model returns would be a test of nothing that ships.
- **No retry tuning.** `attempts` is reported. If it climbs, the prompt is at fault, not the loop.
- **This is not CI.** It spends real model calls and needs credentials; `pnpm test` must stay hermetic and
  offline. Run it when a prompt changes, and before a demo.
