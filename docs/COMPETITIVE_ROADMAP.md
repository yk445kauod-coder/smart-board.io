# Competitive roadmap — Miro, Claude Whiteboard, LearnHarness

This is a product-gap document, not a claim of parity. The goal is a focused education
whiteboard that beats generic canvases at *teaching*, not a clone of every Miro feature.

## References studied (read-only, outside this repository)

| Project | License | What we take | What we do **not** copy |
|---|---|---|---|
| [molly554/whiteboard-ai-tutor](https://github.com/molly554/whiteboard-ai-tutor) | MIT | step protocol `{title, say, ops}`, 1600×900 drawing ops, replay and interruption ideas | no code copied |
| [kamiazya/whiteboard](https://github.com/kamiazya/whiteboard) | Apache-2.0 | node/edge vocabulary, `tidy`, scene snapshot loop, agent-edits-the-same-canvas model | no Rust/MCP code copied |
| [amosblomqvist/learnharness](https://github.com/amosblomqvist/learnharness) | **AGPL-3.0** | pedagogy: measure → plan → teach → practice, knowledge carried across sessions | **no code copied**; AGPL is incompatible with a closed SaaS distribution, so only concepts and independently written code are used |
| Miro (product) | proprietary | infinite-canvas expectations, frames, templates, presentation, comments | no assets or code |

## Gap matrix

| Capability | Miro | Claude Whiteboard | LearnHarness | SmartBoard now | Next slice |
|---|---|---|---|---|---|
| AI draws real diagrams | — | yes (agent + nodes/edges) | visual explanations | **yes for matched topics** (fractions, water cycle, photosynthesis, cell, geometry, solar system, states of matter) | generic diagram fallback + more curriculum templates |
| Agent edits / continues board | — | yes | — | yes (`BoardCommand`, board summary, continue) | scene snapshot back to model after each step |
| Pedagogical loop | — | — | measure/plan/teach/practice | lesson steps + exercise step in templates | diagnostic question + mastery record |
| Infinite canvas | yes | spatial canvas | — | fixed 1600×900 lesson canvas | pan/zoom already; add frames and section navigation |
| Templates | yes | skills | — | visual templates server-side | user-facing template gallery in Library |
| Real-time collaboration | yes | yes | — | Live read-only + realtime foundation | multi-cursor editing, presence, comments |
| Mobile one-hand | good | desktop-first | desktop | bottom-sheet agent + pinch zoom (this PR) | thumb-zone toolbar, focus mode, landscape lesson |
| Export / presentation | yes | SVG/PNG | — | PDF Lab/board | PNG/SVG/PDF export, presentation mode |
| Knowledge graph | — | — | yes | not yet | concept graph per student/class |

## This slice (quality reset)

1. **Removed forced card layout.** The old `flowLayout` converted every lesson into
   rectangles + text and discarded the model's real drawing ops. That was the direct cause
   of the “cards and scribbles” output.
2. **Diagram-first prompt.** The model is now told to draw the concept, not decorate text.
3. **Deterministic visual templates** for seven common Arabic/English topics. They produce
   shapes, arrows, labels, and a practice step even when the model returns weak ops.
4. **Mobile agent sheet + pinch zoom.** The agent is a bottom sheet, not a floating card
   covering the canvas; two-finger zoom works on touch devices.

## Next slices (not in this PR)

- **P2-VIS-01** Generic concept-map fallback for unmatched topics, with a quality gate that
  rejects card-only output.
- **P2-VIS-02** Curriculum template packs (Arabic, science, math) with source citations.
- **P2-LRN-01** Diagnostic → teach → practice loop and a per-student concept graph
  (independently implemented; LearnHarness is AGPL reference only).
- **P2-COL-01** Multi-user editing and comments on top of the existing realtime channel.
- **P2-EXP-01** PNG/SVG/PDF export and presentation mode.
