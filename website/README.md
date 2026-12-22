# egcomfort.com

`npm run dev`, `npm test`, `npm run lint`, `npm run build`.

## Savings estimate (`/savings-estimate`)

Visitors describe their system and enter their bills; the page shows a likely range of yearly savings from duct sealing. The math is in `src/lib/savings.js` and runs in the browser. Reading uploaded bills and photos uses `api/read-bill.js` and `api/review-photos.js`.

File reading is off until both variables are set on the `eg-comfort-website` Vercel project. Until then visitors type their numbers in.

- `ANTHROPIC_API_KEY` (mark as Sensitive)
- `ANTHROPIC_MODEL`

The readers are public, so before turning them on set a monthly spend limit in the Claude Console and a Vercel Firewall rate limit on both routes.

The page and `public/privacy.html` promise that files aren't saved. If that changes, change both first.

---

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
