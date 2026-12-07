# UI Design Standard — Zhuoziqiang WhatsApp Aggregator

## Direction

Use `dickwu/apple-design-skill` as the project's design-review and implementation standard, grounded in Apple's Human Interface Guidelines (HIG). This is a Windows-first Electron application, so translate macOS guidance into native-feeling desktop behavior rather than copying macOS-only chrome or pretending the app is a native Apple app.

Reference: https://github.com/dickwu/apple-design-skill
License of the reference project: MIT. This project uses its published guidance as a reference; it does not vendor or copy its implementation.

## Product thesis

A quiet, dependable command center for up to 20 independent WhatsApp accounts. Account switching, unread state, session identity, and destructive actions must be immediately understandable. WhatsApp itself remains the primary content; the manager UI should stay out of its way.

## Non-negotiable design principles

Apply the eight principles described by the reference skill:
- **Purpose:** every screen and control has one clear job.
- **Agency:** users can switch, reorder, inspect, and recover without hidden automation.
- **Responsibility:** session deletion, proxy settings, and data handling are explicit.
- **Familiarity:** desktop navigation, menus, keyboard and pointer conventions behave predictably.
- **Flexibility:** resizing, text scaling, keyboard-only operation, and light/dark appearances remain usable.
- **Simplicity:** progressive disclosure; avoid decorative density.
- **Craft:** consistent alignment, spacing, typography, state feedback, and copy.
- **Delight:** restrained product character, not decoration for its own sake.

## Electron / Windows translation

Follow the reference skill's `references/cross-platform.md` guidance:
- Resizable desktop window; preserve familiar Windows title-bar/window controls.
- All commands reachable from an application menu; use standard shortcuts and avoid inventing replacements.
- Sidebar is hideable/collapsible where practical, with no more than two navigation levels.
- Every interactive control has pointer hover, visible keyboard focus, and an accessible name.
- Context menus support account-specific secondary actions; destructive commands are visually distinct and confirmed.
- Dialogs are focused, dismissible, and have clear Cancel/Save actions.
- Use CSS semantic design tokens for role-based colors, not scattered hard-coded colors.

## Visual system

- Keep the established brand identity: Zhuoziqiang dragon mark, Chinese product naming, and restrained WhatsApp-green accent.
- Dark appearance remains the default, with the existing explicit light/dark preference retained as a product requirement.
- Use one consistent icon family. Avoid mixing emoji, text glyphs, and unrelated icon styles for functional controls.
- Use the system UI font stack for navigation and controls; reserve brand expression for a small number of display moments.
- Use spacing, alignment, and grouping before adding borders, shadows, gradients, or extra containers.
- Reserve green for primary actions, active account state, and positive WhatsApp status. Never use color alone to communicate unread, error, or connection state.
- Keep translucent/blur materials limited to floating functional surfaces such as menus; do not blur the WhatsApp content area.
- Motion is brief and purposeful; honor `prefers-reduced-motion`.

## Accessibility and interaction acceptance criteria

Based on the reference skill's Accessibility, Layout, Typography, and Color guidance:
- Desktop text should normally be at least 13 pt-equivalent; avoid thin weights and tiny metadata.
- Normal text contrast target: WCAG AA 4.5:1; large/bold text: 3:1. Verify actual token pairs in both themes.
- Keyboard-only users can reach every control; focus indicators remain visible in both themes.
- Icon-only controls have accessible labels. Status uses text/icon/shape in addition to color.
- Layout reflows at narrow window widths; no clipped controls or inaccessible bottom actions.
- Reduced-motion preference is respected.
- Loading, empty, error, success, and destructive states are explicit and consistent.
- Destructive session deletion states exactly what data will be removed and whether re-login is required.
- Saving proxy or account settings reports validation errors next to the relevant field where possible.

## Product-specific screen rules

### Account sidebar
- Show account identity, optional note, unread indicator, and active state without crowding.
- Support up to 20 accounts and clear count/capacity feedback.
- Account reordering must have an accessible non-drag alternative.
- Right-click menu may contain Refresh, Open in separate window, Edit, Delete account, and Clear login data.
- Keep Add account and appearance controls discoverable; never bury primary account actions in a context menu.

### Workspace
- WhatsApp Web is the content layer and must retain the largest available area.
- Empty state explains the next action and offers Add account.
- Loading and failure states must not cover or obscure account navigation.
- Do not add dashboards or decorative metrics that compete with messaging.

### Quick replies
- Clearly distinguish local saved text from messages actually sent.
- Copy is explicit; sending remains a deliberate action inside WhatsApp.
- Empty, copied, edited, and deleted states receive concise feedback.

### Settings and destructive actions
- Keep infrequently changed settings in a dedicated settings surface as the application grows.
- Confirm irreversible account/session deletion; distinguish deleting an account from clearing its login data.
- Never imply a cleanup succeeded until the underlying operation reports success.

## Review workflow for every UI change

1. State the screen's purpose and the user task it serves.
2. Review accessibility first, then Windows/Electron conventions, visual craft, interaction feedback, and copy.
3. Check both themes and at least narrow, normal, and wide window sizes.
4. Check keyboard navigation, focus visibility, screen-reader labels, and reduced motion.
5. Verify actual contrast ratios from the color tokens; do not estimate from screenshots.
6. Run `npm run check` and `npm test`; build and inspect the Windows installer before release.
7. Record any HIG deviation with a product-specific reason rather than silently ignoring it.

## Reference pages used

- `SKILL.md` — principles, review process, and audit lenses.
- `references/cross-platform.md` — Electron desktop translation.
- `references/hig/accessibility.md`
- `references/hig/layout.md`
- `references/hig/typography.md`
- `references/hig/color.md`
- `references/hig/designing-for-macos.md` — desktop conventions adapted to Windows/Electron.
- `references/hig/sidebars.md`
- `references/hig/windows.md`
- `references/hig/dark-mode.md`
- `references/hig/context-menus.md`
- `references/hig/buttons.md`

The reference skill instructs reviewers to read the relevant HIG pages before citing or applying a specific guideline. Re-open the relevant page whenever a UI change touches an area not covered by this initial review set.
