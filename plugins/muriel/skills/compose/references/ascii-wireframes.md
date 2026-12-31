---
summary: "Sketch competing layouts or methods as text wireframes, each with its method written underneath, before any pixels."
read_when:
  - "Sketching ASCII wireframes or low-fidelity layout options before a mockup"
  - "Comparing layout directions or methods for one screen in text"
---
# ASCII wireframes — compare methods before pixels

Use when [task analysis](task-analysis.md) has left more than one method or
layout direction open and a drawing would settle which to build. A text sketch
costs a minute, diffs in git, and pastes into a chat or a commit. Skip it when
the structure is settled; a wireframe of a decided layout is a slower mockup.

The legend, the size envelope and the hand-off notes are adapted from
[humbleteam/ascii-wireframes](https://github.com/humbleteam/ascii-wireframes)
(MIT). Writing the method under each sketch, and the rules for recommending
one, are muriel's.

## Contents

- [What counts as a variant](#what-counts-as-a-variant)
- [Legend](#legend)
- [Size](#size)
- [Write the method under each sketch](#write-the-method-under-each-sketch)
- [Recommending one](#recommending-one)
- [Hand off](#hand-off)

## What counts as a variant

Fix the screen and the task instance first, as in
[frame the activity](task-analysis.md#frame-the-activity). Without a task
there is nothing to tell two layouts apart.

A variant is a different method for that task, or a different thing the screen
leads with. Two sketches that differ only in colour, spacing, type or
component style are one variant; the sketch carries none of those, so the
drawings come out identical.

- Draw three unless asked for another number, and stay between two and five.
- If the screen supports more directions than you are drawing, draw the ones
  furthest apart. Neighbouring directions make the choice look narrower than
  it is.
- If it supports fewer, draw fewer and say so. Do not pad the set.
- If it supports one (a confirmation, a 404, a single-field form), draw it
  unnumbered and say the screen has one shape.

Label each `V<n> — <what it leads with>`.

## Legend

One legend per set. Frames use box-drawing characters, per the
[terminal channel](../channels/terminal.md#anti-patterns); fall back to `+`,
`-` and `|` only where the host font lacks them.

| Element | Mark |
|---|---|
| Frame, section divider | `┌─┐ │ └─┘`, `├───┤` |
| Overlay, modal or sheet | nested frame in `╔═╗ ║ ╚═╝` |
| Primary action | `[[ Label ]]` |
| Secondary button | `[ Label ]` |
| Text link | `_Label_` |
| Text input | `[..............]` |
| Checkbox, radio | `[ ]` `[x]`, `( )` `(o)` |
| Dropdown | `[ Label v ]` |
| Toggle off, on | `[o--]`, `[--o]` |
| Icon | `(name)`, always named |
| Image region | a frame holding `[IMG: description]` |
| Active tab or nav item | `*Label*` |
| Repeating rows | two real rows, then a row of `...` |
| Continues below the fold | last row is `v v v` |

For a control the legend lacks, borrow the nearest mark and let the label
carry the meaning: a date picker is `[ 12 Mar 2026 v ]`, a stepper is
`[ - ] 3 [ + ]`. Do not invent a mark mid-set, and do not drop the control;
a missing control changes the layout being judged.

## Size

- Phone, and the default when no platform is named: 55–65 columns. A layout
  that fits 60 columns usually fits 80; the reverse does not hold.
- Desktop or tablet: 66–80 columns.
- 8–20 lines tall. Detail that does not fit belongs in the mockup.
- One width for the whole set, so variants compare down a column. For two
  platforms, draw the set at one width and redraw only the chosen variant at
  the other.

Pad every row to the frame width. A ragged right edge reads as a layout
difference.

## Write the method under each sketch

Under each sketch, give one line saying what it leads with, then the method
for the fixed task instance. This is where a wireframe meets
[GOMS](goms.md): the drawing shows where things are, the method line shows
what the person does with them.

```text
V1 — source list first
┌──────────────────────────────────────────────────────────┐
│ (back)  Claim 14                                  (menu) │
├──────────────────────────────────────────────────────────┤
│ Median latency fell 18% after the cache change.          │
│                                                          │
│ [ Sources (1) v ]                                        │
│                                                          │
│ [[ Accept claim ]]   [ Flag ]                            │
└──────────────────────────────────────────────────────────┘
Leads with how many sources there are.
Open the one source: M + P(list) + K + R(reveal) + [M] + P(source) + K

V2 — direct link when there is one source
┌──────────────────────────────────────────────────────────┐
│ (back)  Claim 14                                  (menu) │
├──────────────────────────────────────────────────────────┤
│ Median latency fell 18% after the cache change.          │
│                                                          │
│ Source: _cache-rollout.md, section 3_                    │
│                                                          │
│ [[ Accept claim ]]   [ Flag ]                            │
└──────────────────────────────────────────────────────────┘
Leads with the source itself.
Open the one source: M + P(source) + K
Selection rule: two or more sources fall back to V1's list.
```

Rules for the method line:

- Same task instance, same start and same end for every variant.
- Name targets by the labels in the drawing, so the line can be checked
  against the sketch.
- An operator string is symbolic until parameters are supplied. Follow the
  [KLM ledger rules](goms.md#klm-comparison): say where each M goes and
  whether each response blocks. Do not print seconds from a sketch.
- KLM describes practiced, error-free use. Where first use decides the
  design, replace the operator string with the first
  [walkthrough](task-analysis.md#walk-first-use) question the variant fails,
  or "none found".
- When a variant only applies under a condition, write its selection rule and
  check the person can see that condition in the drawing.
- A flow gets one frame per state where the methods differ, left to right or
  top to bottom, never a frame per click.

## Recommending one

After the set, ask which variants go forward. A recommendation is allowed when
it names its basis: the task model, the operator comparison, or a walkthrough
failure. Say what that basis does not establish. A sketch and an operator
string say nothing about findability, comprehension or preference; those need
people.

With no basis beyond how the drawings look, do not rank them. Restate what each
variant leads with and ask the one question whose answer would decide.

## Hand off

Next is a mockup in [polish](../channels/polish.md), [web](../channels/web.md)
or [interactive](../channels/interactive.md). Three marks are abbreviations
and get misread as measurements if they travel unlabelled:

- `...` means the list repeats, not that it has two rows. Send the real count.
- `v v v` means content continues. Say which item the frame cuts and how much
  of it shows.
- `[IMG: …]` is a label. Send the region's size and shape.

The sketch never carried palette, type, spacing or real copy, so muriel's
floors for contrast, text size and target size are unchecked at this stage.
They are measured on the mockup.
