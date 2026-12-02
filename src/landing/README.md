# SwiftHisab landing page

Vue 3 + Tailwind CSS 4, Motion for Vue (`motion-v`) for UI motion, GSAP ScrollTrigger for the one
pinned sequence. Pre-rendered to static HTML at build time. Design plan: [PLAN.md](PLAN.md).

```bash
npm run dev:landing              # http://localhost:5174
npm run build:landing            # type-check, build, pre-render into src/landing/dist
npm test -w @pos/landing
npm run deploy -w @pos/landing   # Cloudflare Pages project "getswifthisab"
```

## Before launch

Set these at build time (defaults live in `src/config.ts`):

| Variable | Purpose | Default |
|---|---|---|
| `VITE_CONTACT_WHATSAPP` | Number that receives demo requests, with country code | empty (the visitor is asked to pick a chat) |
| `VITE_APP_URL` | "Sign in" link | `https://swifthisab.pages.dev/login` |

Also: set `og:image` in `index.html` to an absolute URL once the domain is known.

Demos compute bills with `@pos/shared`, so a change to the tax engine shows up here too.
Product claims on the page cover built features only; update `FaqSection.vue` as the roadmap ships.
