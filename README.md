# EG Comfort monorepo

Two independent projects live side by side in this repository:

| Folder | What it is | Stack | Vercel project |
| --- | --- | --- | --- |
| [`app/`](app/) | EG Comfort sales / assessment tool | Create React App + serverless `api/` | `eg-comfort-app` |
| [`website/`](website/) | Public marketing site at egcomfort.com | Vite + React | `eg-comfort-website` |

Each folder has its own `package.json`, so install and run commands from inside it:

```bash
cd app && npm install && npm start        # sales tool
cd website && npm install && npm run dev  # website
```

On Vercel, set each project's **Root Directory** to its folder (`app` or `website`).
