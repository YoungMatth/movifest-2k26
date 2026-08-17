# MOVIFEST 2K26 — Working Agreement

## Product standard

- Build for a real, crowded, mobile-first live event on September 3, 2026. The primary viewports are 375, 390, 430, 768 px, desktop, and Arena displays.
- Protect the product character: street basketball × underground festival poster × professional sports broadcast × modern editorial design.
- Never ship generic SaaS cards, glassmorphism, stock imagery, default component-library styling, gratuitous gradients, emoji-led UI, or repetitive dashboard grids.
- Use the palette consistently: asphalt `#101010`, warm white `#F4F0E8`, orange `#FF6500`, and lime `#DFFF32`. Lime is a scarce signal color.
- Favor massive condensed display type, sharp edges, strong rules, asymmetric composition, court geometry, and subtle print texture. Motion must clarify state and respect `prefers-reduced-motion`.

## Engineering rules

- Use Next.js App Router, strict TypeScript, React Server Components by default, and client components only for interaction or live browser state.
- Keep domain models and repository interfaces independent from Supabase. UI reads through `src/lib/data`; the demo repository remains a supported development mode.
- Treat server-authoritative scoring actions as transactions. Never calculate official standings or bracket advancement only in the browser.
- Preserve accessibility: semantic landmarks, visible focus, 44 px minimum targets, useful labels, live-region restraint, high contrast, and keyboard-complete controls.
- Optimize the event-day critical path: render useful HTML on the server, minimize client JavaScript, self-host fonts, avoid decorative image payloads, and reserve stable layout space.
- Validate all external inputs at the boundary. Keep service-role credentials server-only. Apply Row Level Security to every public Supabase table.
- Add loading, empty, error, and offline/degraded states for data-driven surfaces.

## Quality gate

- Before handoff run `pnpm lint`, `pnpm typecheck`, and `pnpm build`.
- Visually review at 375, 390, 430, 768, desktop, and at least one 16:9 Arena viewport when relevant.
- Check changed UI against the anti-generic design rules above and polish any section that could belong to another event.
- Update the architecture, database design, or roadmap when a change affects those contracts.

## Naming and content

- Product name: **MOVIFEST 2K26 — 3v3 OPEN**. Event date: **September 3, 2026**.
- Code and technical documentation use English. Public-facing copy may use concise Italian event language.
- Demo content must be realistic, clearly isolated in the demo repository, and easy to replace without component changes.


<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
