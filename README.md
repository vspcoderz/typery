# Typery

A local-first, Notion-style workspace that runs entirely in your browser: block pages, databases, tasks, calendar events, habits, a focus timer and goals. No account, no server, no sync daemon: everything is stored in `localStorage` and you can export a full backup whenever you want.

**[Live app](https://typery.vspcoderz.tech)** · Deploy your own with Vercel in one click.

---

## Features

- **Block pages**: slash menu (`/`), drag-to-reorder, headings, lists, checklists, toggles, quotes, code, tables and images. Emoji icons, gradient or URL covers, nested sub-pages, favorites, tags, version-history snapshots and Trash (restore or delete permanently).
- **Custom blocks**: live Mermaid diagrams with editable source, linked database views, and drawing boards (a canvas with shapes, arrows, tables, freehand and text, exportable as SVG).
- **Databases**: text, number, select, multi-select, status, date, checkbox and URL properties, with Table, Board (drag cards between groups), Calendar, Gallery and List views. Every row is a page: open it to write inside.
- **Productivity dashboard**: Today agenda with quick add, mini calendar, habits with streaks, Pomodoro focus timer tied to tasks, goals with progress bars and 7-day analytics.
- **Custom dashboard widgets**: image, HTML, JavaScript and web page embeds. HTML/JS run in sandboxed iframes that cannot touch your data. Widgets can be resized (`1:1`, `2:1`, `1:2`, `2:2`), reordered by drag and dropped anywhere on the grid.
- **Calendar & habits pages**: month calendar with tasks and events, a full habits tracker grid.
- **Command palette**: `Ctrl+K` searches pages, tasks and databases, or runs actions. `Alt+N` creates a page.
- **Right-click context menus** on sidebar pages, tasks and databases.
- **Dark mode**, resizable sidebar, keyboard-friendly UI, PWA/offline-ready.
- **Migration**: the original Typery markdown notes (v1) are converted into pages on first load, and old v1 backups still import.

## Tech stack

React 19 · TypeScript · Vite · Tailwind CSS 4 · shadcn/ui (Radix) · BlockNote · Mantine (for BlockNote's UI) · HugeIcons · Mermaid · KaTeX · Sonner

## Getting started

```bash
git clone https://github.com/vspcoderz/typery.git
cd typery
npm install
npm run dev        # http://localhost:5173
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview the production build |
| `npm run lint` | Lint with Biome |
| `npm test` | Unit/component tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright) |

## Deployment

The app is a static SPA. `vercel.json` already configures the Vite framework, SPA rewrites and caching headers, so importing this repo into Vercel is enough. Any static host works if it rewrites unknown paths to `index.html`.

## Data & storage

All data is local to the browser under versioned `typery.*` localStorage keys. Browser storage is limited to roughly 5 MB, so prefer image URLs over uploads and export backups regularly: **Settings → Backup & restore**.

- Full backup: `.json` (pages, databases, productivity data and settings).
- All pages as Markdown plus a JSON backup inside a `.zip`.
- Old v1 Typery backups still import and migrate automatically.

## Analytics

The deployment at [typery.vspcoderz.tech](https://typery.vspcoderz.tech) measures usage with
[Vercel Web Analytics](https://vercel.com/docs/analytics): cookieless, no fingerprinting, no
cross-site tracking, aggregate counts only. Enable it once per project in the Vercel dashboard
(Project -> Analytics), then metrics appear under Visitors / Page Views / Top Pages / Referrers.

Custom events are sent from the app (names and coarse counts only, never content or ids):

| Event | When it fires |
| --- | --- |
| `route_view` | a route is opened (dashboard, page, database, calendar, habits, trash) |
| `favorite_added` | a page is starred (the in-app proxy for "bookmarked this") |
| `page_created` / `database_created` / `task_created` | content creation |
| `task_completed` | a task's status flips to Done |
| `habit_check` | a habit is checked in |
| `focus_logged` | a Pomodoro focus session is recorded (with minutes) |
| `widget_added` | a custom dashboard widget is created (with kind) |
| `backup_exported` / `backup_imported` | JSON/Markdown backup flows |
| `pwa_installed` | the app is installed as a PWA |

Browser bookmarks cannot be measured (no web API exposes them) - `favorite_added`,
returning visitors and `pwa_installed` are the honest proxies. Analytics is skipped in tests and
can be disabled entirely by removing `<Analytics />` from `src/App.tsx`.

## Project structure

```
src/
  App.tsx                 shell: routing, topbar, palette, context menu
  components/
    AppSidebar.tsx        resizable sidebar, page tree, footer
    SettingsDialog.tsx    two-pane settings modal
    CommandPalette.tsx    Ctrl+K search
    ContextMenu.tsx       global right-click menu
    DashboardPanel.tsx    always-available quick panel beside pages
    CustomWidget.tsx      sandboxed image/HTML/JS/URL widgets
    blocks/               BlockNote editor, custom blocks, error boundary
    database/             cell editors
    ui/                   shadcn-style primitives
  views/                  Dashboard, Database, Page, Calendar, Habits, 404
  hooks/useWorkspace.ts    the single workspace store (pages, DBs, productivity)
  lib/
    workspaceTypes.ts     data model
    workspaceStorage.ts   versioned localStorage persistence + backups
    database.ts           query/filter/sort/group engine (pure)
    productivity.ts       streaks, focus buckets, goals (pure)
    migration.ts          v1 notes -> v2 pages
```

## License

[MIT](./LICENSE)

UI/UX by [lavenv0](https://vspcoderz.tech).
