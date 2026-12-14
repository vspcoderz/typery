# Typery — Plan

## Goal
Local-first Notion-style workspace (React + Vite + TypeScript), evolved from
the original markdown Typery: BlockNote block pages with slash menu, nested
page tree, favorites/trash, databases (Table/Board/Calendar/Gallery/List
views, rows-as-pages), and a full productivity dashboard (Tasks database,
Today agenda, Calendar, Habits, Pomodoro, Goals, Analytics) — all data in
`localStorage`, import/export (v2 JSON backup + ZIP + Markdown, v1 backup
migration), PWA/offline, Vercel-ready.

## Approach
- v2 keys (`typery.pages.v2`, `typery.databases.v2`,
  `typery.productivity.v2`, `typery.workspace.v2`, `typery.pageHistory.v2`);
  v1 keys untouched until one-time migration succeeds. Tasks = seeded
  database (`isTasks`), read by Dashboard/Calendar via the DB engine.
- BlockNote (`typerySchema` = default blocks + mermaid/databaseView/
  drawingEmbed custom blocks), Mantine provider forced to app theme.
  `EditorErrorBoundary` so a corrupt doc never blanks the app.
- Hash routing (`#/page/:id`, `#/db/:id`, `#/dashboard`, `#/calendar`,
  `#/trash`), Ctrl+K command palette, Alt+N new page.
- Pure engines unit-tested: `database.ts` (query/filter/sort/group),
  `productivity.ts` (streaks, focus buckets, goal progress),
  `migration.ts` (v1→v2 with injected converter), `blocksText.ts`
  (blocks→Markdown export), sanitizers for all untrusted storage/imports.

## Files touched
- New libs: `src/lib/{workspaceTypes,workspaceStorage,database,productivity,migration,seedWorkspace,blocksText,workspaceIo}.ts`
- New hook: `src/hooks/useWorkspace.ts` (pages/DBs/productivity/history/import)
- New components: `src/components/{AppSidebar,CommandPalette}.tsx`,
  `src/components/blocks/{PageEditor,customBlocks,EditorErrorBoundary}.tsx`,
  `src/components/database/CellEditor.tsx`
- New views: `src/views/{PageView,DatabaseView,DashboardView,CalendarPage}.tsx`
- Rewritten: `src/App.tsx`; updated `index.html`, `vite.config.ts` manifest,
  `README.md`; E2E rewritten for the new UI (`e2e/app.spec.ts`, `drawing.spec.ts`)
- Kept for reuse/compat: legacy `storage/useNotes/Sidebar/EditorPane/
  PreviewPane/DrawingCanvas/MermaidBlock` (v1 migration source + drawing/mermaid)

## Verification steps
1. `npm run lint` — clean (Biome, 0 errors)
2. `npx tsc -b` — clean
3. `npm run build` — PWA build passes (main chunk ~1.65MB, known BlockNote size)
4. `npm test` — 106 unit/component tests pass
5. `npm run test:e2e` — 15 Playwright tests pass (dashboard, migration,
   page+slash+mermaid persistence, DB views, palette, habits, pomodoro,
   backup v2 export, v1 import, dark mode, trash, drawing create/persist + legacy)

## Status
Done — all checks pass. Known limits: localStorage ~5MB cap (URL images only),
no sync/collab/comments, no formula/relation properties (post-v1 candidates).
