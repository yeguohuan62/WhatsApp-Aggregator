# Desktop UI design system

This project uses an Apple HIG-informed visual and interaction system, translated to Electron/CSS. It is not a native macOS clone: Windows remains a first-class target, and existing account/session workflows take precedence over platform-specific decoration.

## Product thesis

A focused WhatsApp account workbench: make up to 20 isolated accounts easy to scan and switch between, while keeping WhatsApp Web as the primary content. The dragon emblem is the product signature; the rest of the interface stays quiet.

## Design tokens

### Dark appearance (default)

| Role | Value |
| --- | --- |
| Window background | `#171A1D` |
| Sidebar | `#202428` |
| Panel | `#292E32` |
| Elevated panel | `#30363A` |
| Divider | `#3B4246` |
| Primary text | `#F1F4F1` |
| Secondary text | `#B2BBB6` |
| WhatsApp/product accent | `#279B62` |
| Active-account surface | `#293B32` |
| Destructive action | `#E16B70` |

### Light appearance

| Role | Value |
| --- | --- |
| Window background | `#F3F5F2` |
| Sidebar | `#E9EDE8` |
| Panel | `#FFFFFF` |
| Divider | `#D5DDD5` |
| Primary text | `#202923` |
| Secondary text | `#58665D` |
| WhatsApp/product accent | `#187A49` |
| Active-account surface | `#DCE9DF` |

Accent green is reserved for the primary action, active account, and meaningful status. Red is reserved for unread/destructive/error states. Avoid using accent color as decoration.

## Typography and spacing

- Use the platform system font stack; do not bundle a display font for navigation or controls.
- Body and account labels: 13 CSS px; secondary labels: 11 CSS px; dialog titles: 17 CSS px.
- Account rows: 54 px minimum height; primary sidebar controls: 40–42 px minimum height.
- Use consistent 8/10/12/16/22 px spacing increments and 8–10 px control radii.
- Preserve text wrapping and window resizing; do not clip essential labels.

## Layout

- Persistent leading sidebar for account navigation and secondary app actions.
- Main workspace remains dedicated to the selected WhatsApp Web session.
- Account context menu keeps contextual commands close to the account; destructive actions remain visually distinct and at the end.
- Keep the user's dark/light appearance switch because it is an explicit product requirement, even though native macOS apps often defer appearance selection to the system.
- Independent account windows remain an optional workflow, not the default.

## Signature and restraint

The dragon emblem and brand lockup provide the distinctive product identity. Do not repeat the logo as decoration. Remove the former neon grid, cyan glow, and gradient-heavy surfaces: they compete with the actual WhatsApp content and resemble generic sci-fi dashboards.

## Accessibility and interaction floor

- Keyboard focus is visible on buttons, inputs, and text areas.
- Hover, active, disabled, and destructive states are distinct.
- Reduced-motion preferences suppress nonessential animation.
- Increased-contrast preferences strengthen dividers and focus rings.
- Dark and light themes share semantic roles and readable contrast.
- The CSS-only account manager adapts at narrower window widths; verify the embedded WhatsApp view separately at the smallest supported window size.

## HIG source mapping

The design is grounded in the checked-in source pages from `dickwu/apple-design-skill`:

- `references/hig/accessibility.md`: legibility, contrast, keyboard and non-color status cues.
- `references/hig/layout.md`: hierarchy, grouping, progressive disclosure and adaptable layout.
- `references/hig/typography.md`: readable type scale and restrained system typography.
- `references/hig/color.md`: semantic color roles across appearances.
- `references/hig/designing-for-macos.md`: desktop productivity, keyboard and resizable-window expectations.
- `references/hig/sidebars.md`: succinct navigation hierarchy and customizable account ordering.
- `references/hig/context-menus.md`: short, relevant contextual actions.
- `references/hig/buttons.md`: clear labels, hit regions and interaction states.
- `references/hig/windows.md`: preserve system window behavior and use separate windows intentionally.

The app is Electron on Windows/macOS, so these are translated design principles rather than a claim that the renderer is using native AppKit controls.
