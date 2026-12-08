# Design System — TAB

Source of truth: `brand-assets/design-tokens.css`, `brand-assets/design-tokens.json`, and the
Tailwind v4 `@theme` block in `src/app/styles.css`. The 2026-11-27 refresh replaces the old
navy/cyan/emerald mix with one warm, Arabic-first system.

## 1. Idea

**A warm classroom desk, not a cold dashboard.** Paper surfaces, deep ink, teal for action,
saffron for the agent's light. The board itself stays quiet so the lesson is the hero.

- Arabic first, RTL by default; English is a second voice.
- One accent per action. Teal = primary action and save. Saffron = agent / attention.
- No purple gradients, no neon glows, no icon font.

## 2. Colour

| Token | Hex | Use |
| :--- | :--- | :--- |
| `--sb-cosmic-dark` | `#0B1220` | Landing and studio chrome |
| `--sb-deep-navy` | `#101A2B` | Elevated dark surfaces |
| `--sb-teal` / `--sb-primary` | `#0F766E` | Primary buttons, links, focus |
| `--sb-secondary` | `#2F9284` | Hover / supporting action |
| `--sb-saffron` / `--sb-starlight-amber` | `#E8B45A` | Agent, highlights, active chips |
| `--sb-board` | `#FBF8F1` | Board and app canvas |
| `--sb-surface` | `#FFFFFF` | Cards, sheets |
| `--sb-surface-variant` | `#F3EFE6` | Page background, secondary panels |
| `--sb-on-surface` | `#17202B` | Primary text |
| `--sb-tonal` | `#D8EFEA` | Selected rows and chips |
| `--sb-electric-coral` | `#FF5252` | Destructive only |

`--sb-orbital-cyan` is kept as a **legacy alias** pointing at saffron so old assets do not
break. New code uses `--sb-saffron`.

### Tailwind compatibility

`src/app/styles.css` remaps the legacy `cyan-*` and `emerald-*` scales: `cyan` → saffron and
`emerald` → teal. It also replaces the cool `slate-*` scale with warm neutrals. On paper,
`slate-500` is `#75685A` (AA for body copy); on dark chrome, use `slate-400` (`#A99A88`).
Do not put `text-slate-400` on a white or paper card.

This lets the existing account/admin markup inherit the new brand without a risky
class-by-class rewrite. New components should use the semantic tokens above.

## 3. Typography

| Role | Arabic | Latin |
| :--- | :--- | :--- |
| Body | IBM Plex Sans Arabic / Cairo | IBM Plex Sans Arabic / system |
| Display | El Messiri / Cairo | Space Grotesk |
| Handwriting | Playpen Sans Arabic | Kalam |

Arabic body line-height ≥ 1.75. Never all-caps Arabic. Numbers use tabular figures in admin.

## 4. Shape, spacing, motion

- 4px base; card padding 16–24px; section padding 24–32px.
- Radius: 10px controls, 16px cards, 24px modals, 999px pills.
- Shadows: `--sb-elev-1` cards, `--sb-elev-3` popovers, `--sb-elev-12` modals.
- Motion: 150ms fast / 250ms base, `--sb-ease-out-expo`; respect `prefers-reduced-motion`.

## 5. Icons

- **Lucide** (`lucide-react`, ISC) is the only icon set for new UI.
- The original engine's Material names are translated by `components/Icon.tsx`; there is no
  Material Symbols font dependency in the new shell.
- Use `1em` sizing and inherit colour. Icon-only controls need an Arabic `aria-label` and a
  visible tooltip/title on hover.
- Do not mix emoji with icons in product chrome; emoji are allowed inside lesson content.

## 6. Components

- **Primary button:** teal fill, white text, 12px radius, 44px minimum height on touch.
- **Agent button:** saffron fill with ink text; never place body text directly on saffron.
- **Cards:** white, 1px warm border, 16px radius, elevation 1; selected uses teal ring.
- **Inputs:** white, 1px border, teal focus ring; labels always visible.
- **Empty states:** one sentence + one action; never a blank white page.
- **Studio:** the original React Flow board is hosted at `/studio` (guest) and `/app/studio`
  (account) in an isolated iframe; its chrome uses the same saffron/teal tokens.
- **Desktop shell nav:** six primary destinations (Studio, Projects, Library, Files,
  Knowledge, Organisation) plus a «المزيد» disclosure for secondary/admin links. Do not
  grow the primary row past six; at 1024px the five-tab mobile bar is the navigation.

## 7. Accessibility

- Minimum 44×44px touch targets in the studio and mobile shell.
- Focus-visible ring is teal at 2px with 2px offset.
- Colour is never the only signal: add text or an icon.
- `prefers-reduced-motion` disables entrance animations.

## 8. Rules for changes

1. Add a token before adding a raw hex value.
2. One new icon family per PR is enough; do not mix sets.
3. Run `pnpm verify` and inspect `/`, `/login`, `/signup`, `/app/onboarding`, `/app/projects`,
   and `/app/studio` on phone (390px) and desktop.
4. If a screen cannot use the tokens yet, document the exception in `docs/STATE.md`.
