# frontend-vite

React 19 + Vite 6 single-page app for CompareProjects (Render static site).

```bash
npm install
npm run dev      # Vite dev server; proxies /api to http://localhost:5000
npm run build
npm run lint     # ESLint + Stylelint (errors only)
npm run lint:css # all Stylelint warnings
npm test         # Vitest + jsdom + React Testing Library
```

Build and tests need `VITE_FIREBASE_*` env vars (dummy values are fine). Copy `.env.example` to `.env` and see the root `README.md` for what each variable does.

Structure, auth, and test setup: `../docs/ARCHITECTURE.md`. Frontend rules (performance, design tokens, security): `CLAUDE.md`.
