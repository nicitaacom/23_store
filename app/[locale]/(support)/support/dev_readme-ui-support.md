# dev_readme-ui-support — the support design language

## 0. Why this exists

The support area used to mix two looks: token-based theme-aware surfaces (sidebars, empty states)
and hardcoded dark-only hex with off-brand violet/slate (the message thread). That read as "half
loaded". This doc is the single place that writes down the ONE look every support surface now shares,
with a copy-paste class string per pattern so a new support component matches without guessing.

The support dashboard uses the AdminPanel header and status styles. The customer chat uses a flat
header, a neutral surface, and `info` for focus outlines and the sender's message tint.

## 1. Where each surface lives

| Surface | File |
| --- | --- |
| Chat window (customer) | `app/components/SupportButton/components/SupportButtonDropdown.tsx` |
| Shared bubble | `app/components/SupportButton/components/MessageBox.tsx` |
| Shared composer | `app/components/ui/Inputs/MessageInput.tsx` |
| Dashboard sidebar row | `app/[locale]/(support)/support/tickets/components/SidebarTicketRow.tsx` |
| Thread header | `app/[locale]/(support)/support/tickets/[ticketId]/components/MessagesHeader.tsx` |
| Contact page | `app/[locale]/(site)/support/page.tsx` |

## 2. Terminology

- **support** — a real human who replies to customers. Never "agent".
- **support dashboard** — the staff view at `/support/tickets` (sidebar of tickets + open thread). Not "inbox".
- **chat window** — the bottom-right dropdown a customer opens (`SupportButtonDropdown`).
- **eyebrow** — the tiny uppercase label above a title (e.g. `SUPPORT`, `CUSTOMER • #id`).

## 3. Recipes (repeat these inline — we never export a className const, rule 9)

### Panel surfaces

- Customer chat uses `bg-background` on the panel and `border-border-color/25`
  on its dividers. The header and composer keep their height while the transcript fills the middle
  and scrolls independently. On short phones the panel fills the viewport and respects safe areas.
- Modal-like panels use `bg-modal-surface`.
- Dashboard sidebar shell: `bg-foreground/5` inside `rounded-lg border border-border-color/35`.
- Full-screen states + contact cards: `bg-foreground/35`.

### Dashboard thread header

Wrap the header in `OrganicCanvasBackground` (find it at `app/components/OrganicCanvasBackground.tsx`):

```tsx
<OrganicCanvasBackground
  className="overflow-hidden border-b border-border-color/30 bg-[radial-gradient(circle_at_top_left,rgba(63,224,107,0.12),transparent_30%),linear-gradient(135deg,rgba(17,20,26,0.98),rgba(23,29,38,0.96))]"
  parentClassName="relative flex items-center justify-between gap-3 px-3 py-3 tablet:px-4"
  particleCount={3}
  brandHsl="137, 82%, 52%"
  verticalOverflow={18}>
```

The gradient is a fixed dark radial — text/icons on it use white / `text-success-accent` tokens, not
theme tokens. Check contrast on it in both light and dark themes.

### Eyebrow / micro-label

```
text-[10px] font-semibold uppercase tracking-[0.18em] text-success/85
```

### Badge (status, unread count)

Same shape, swap the color: `border-<color>/20-30 bg-<color>/10-12 text-<color>`.

```tsx
// open status / unread count (green)
"rounded border border-success-accent/30 bg-success-accent/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-success-accent"
// closed status (danger)
"rounded border border-danger/30 bg-danger/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-danger"
```

### Chat actions

The send button uses `bg-title text-background` when enabled and `bg-foreground/50 text-subTitle`
when disabled. Close actions use `text-subTitle hover:bg-foreground/40 hover:text-title`.
Both use 44px targets and visible focus outlines. Enter starts a new line and Ctrl+Enter or Cmd+Enter sends.

### Message bubbles (`MessageBox`)

```tsx
// own
"rounded-br-sm border-info/20 bg-info/10 text-title"
// foreign
"rounded-bl-sm border-border-color/20 bg-foreground/30 text-title"
```

### Scroll area

Long lists / threads use the shared `.panel-scroll` utility (defined in `globals.css`).
The customer transcript follows new messages when the reader is near the bottom. Sending a message
also scrolls to the latest entry.

## 4. Motion (framer-motion)

Small elements 75–150ms; bigger surfaces need longer — a larger surface takes more duration.

| Element | Pattern | Timing |
| --- | --- | --- |
| Chat window panel | `motion.div` moves 4px on open | duration 150ms |
| New-message pop-in | `MessageBox` root `motion.li` animates new arrivals | duration 0.12s easeOut |
| Ticket-row re-sort | `SidebarTicketRow` `motion.li layout="position"` inside `AnimatePresence mode="popLayout"` | layout spring stiffness 420, damping 34 (~150ms) |

The customer panel and new-message animation respect reduced-motion preferences.
