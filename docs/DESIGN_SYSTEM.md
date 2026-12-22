# Design System — KRIKBUZZ LIVE

## Brand Identity
Sports-broadcasting-inspired dark-first UI with crisp contrast, live emerald/lime telemetry accents, and accessible light theme support.

## Color Tokens (`globals.css`)
### Dark Theme (Default)
- `--bg`: `#080B12` (Midnight Canvas)
- `--bg-secondary`: `#0E1420` (App Shell / Header)
- `--surface`: `#141C29` (Card Surface)
- `--surface-elevated`: `#1B2636` (Hover / Elevated Surface)
- `--border`: `#263244` (Crisp Hairline Border)
- `--text`: `#F8FAFC` (Primary Text)
- `--text-muted`: `#94A3B8` (Secondary Text)
- `--accent`: `#B7F34A` (Electric Cricket Lime — primary CTAs & live highlights, paired with `#080B12` dark ink for WCAG AAA contrast)
- `--accent-emerald`: `#34D399` (Emerald — positive states & live indicators)
- `--danger`: `#F87171` (Wickets / Errors)
- `--warning`: `#FBBF24` (Warnings / Offline / Gold)
- `--info`: `#60A5FA` (AI & Informational accents)

### Light Theme
- `--bg`: `#F4F7F6`
- `--bg-secondary`: `#FFFFFF`
- `--surface`: `#FFFFFF`
- `--surface-elevated`: `#EEF2F6`
- `--border`: `#D8E1EB`
- `--text`: `#0B1120`
- `--text-muted`: `#475569`
- `--accent`: `#059669`
- `--accent-emerald`: `#10B981`

## Typography & Spacing
- Font: `Inter` (`tabular-nums` for all scores, overs, strike rates, economies, and leaderboards).
- Radius: `rounded-xl` (`12px`) for inputs/buttons, `rounded-2xl` (`16px`) for cards/panels.
- Motion: Framer Motion `150ms–220ms` ease-out transitions, wrapped in `<MotionConfig reducedMotion="user">`.
