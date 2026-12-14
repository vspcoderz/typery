import type { DrawingData, Note } from './types'
import { uid } from './utils'

const WELCOME = `# Welcome to Typery

Typery is a **local-first** markdown notebook for notes and flowcharts.
Everything lives in your browser's \`localStorage\` — no account, no server,
your notes never leave this device unless you export them.

## Things to try

- Write markdown on the left and watch it render live on the right.
- Draw flowcharts with \`\`\`mermaid code blocks — see the next note for examples.
- Organize with **tags**, find things with **search**, pin what matters.
- Hit **Export** in the sidebar to download a full JSON backup, a \`.md\`
  file, or a zip of everything. Import them back on any machine.
- Every edit auto-saves. **History** keeps snapshots you can restore anytime.

## Markdown does the usual stuff

- [x] Task lists
- [x] Tables, code blocks, blockquotes

| Feature | Where |
| --- | --- |
| Math | KaTeX, below |
| Diagrams | Mermaid |
| Code | Syntax highlighting |

\`\`\`ts
function greet(name: string): string {
  return \`Hello, \${name}!\`
}
console.log(greet('world'))
\`\`\`

## Math works too

Inline: $E = mc^2$, and display mode:

$$
\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}
$$

## Flowcharts are just code blocks

\`\`\`mermaid
flowchart TD
    A[Start] --> B{Note valid?}
    B -- yes --> C[Save to localStorage]
    B -- no --> D[Show error]
    C --> E[Done]
    D --> A
\`\`\`

## Keyboard shortcuts

- \`Ctrl + K\` — focus search
- \`Alt + N\` — new note

> Tip: rename this note, tag it, then export it as a \`.md\` file from the
> toolbar. It opens anywhere markdown does.
`

const PLAYGROUND = `# Flowchart playground

Every diagram below is a plain \`mermaid\` block in markdown — edit the code
and the picture updates instantly.

## Decision flowchart

\`\`\`mermaid
flowchart LR
    A[Trip idea] --> B{Within budget?}
    B -- yes --> C[Book flights]
    B -- no --> D[Save up]
    C --> E[Pack bags]
    D --> F[Revisit next month]
    F --> B
    E --> G[Enjoy]
\`\`\`

## Sequence diagram

\`\`\`mermaid
sequenceDiagram
    participant U as You
    participant T as Typery
    participant L as localStorage
    U->>T: Type markdown
    T->>L: Autosave (debounced)
    T-->>U: Live preview + diagram
    U->>T: Export backup
    T->>L: Read all notes
    T-->>U: typery-backup.json
\`\`\`

## Gantt (yes, mermaid does these too)

\`\`\`mermaid
gantt
    title Build Typery
    dateFormat YYYY-MM-DD
    section Core
    Markdown editor      :a1, 2026-01-01, 3d
    Preview + Mermaid    :after a1, 2d
    section Polish
    Import / export      :a2, after a1, 2d
    PWA + Vercel deploy  :a3, after a2, 1d
\`\`\`

## Cheatsheet starters

- \`flowchart TD\` — top-down flowchart
- \`flowchart LR\` — left-to-right flowchart
- \`sequenceDiagram\` — actors and messages
- \`stateDiagram-v2\` — states and transitions
- \`classDiagram\` / \`erDiagram\` — unsurprisingly, classes and entities
`

const DEMO_DRAWING: DrawingData = {
  elements: [
    { id: 'demo-title', opacity: 1, type: 'text', x: 56, y: 72, text: 'Release plan', fontSize: 30, fill: '#1e293b' },
    { id: 'demo-r1', opacity: 1, type: 'rect', x: 56, y: 110, w: 210, h: 84, fill: '#dbeafe', stroke: '#2563eb', strokeWidth: 2 },
    { id: 'demo-t1', opacity: 1, type: 'text', x: 114, y: 160, text: 'Sprint 1', fontSize: 19, fill: '#1e293b' },
    { id: 'demo-a1', opacity: 1, type: 'arrow', points: [{ x: 266, y: 152 }, { x: 348, y: 152 }], stroke: '#2563eb', strokeWidth: 2.5 },
    { id: 'demo-e1', opacity: 1, type: 'ellipse', x: 348, y: 110, w: 210, h: 84, fill: '#dcfce7', stroke: '#16a34a', strokeWidth: 2 },
    { id: 'demo-t2', opacity: 1, type: 'text', x: 406, y: 160, text: 'Sprint 2', fontSize: 19, fill: '#1e293b' },
    { id: 'demo-a2', opacity: 1, type: 'arrow', points: [{ x: 558, y: 152 }, { x: 640, y: 152 }], stroke: '#2563eb', strokeWidth: 2.5 },
    { id: 'demo-d1', opacity: 1, type: 'diamond', x: 640, y: 104, w: 170, h: 96, fill: '#fef9c3', stroke: '#ca8a04', strokeWidth: 2 },
    { id: 'demo-t3', opacity: 1, type: 'text', x: 702, y: 160, text: 'Ship it?', fontSize: 17, fill: '#1e293b' },
    { id: 'demo-tbl', opacity: 1, type: 'table', x: 56, y: 250, rows: [['Task', 'Owner', 'Status'], ['Editor + preview', 'Ada', 'Done'], ['Export .zip', 'Bo', 'In progress']], colW: 170, rowH: 38, fill: '#ffffff', stroke: '#64748b', strokeWidth: 1.5 },
    { id: 'demo-free', opacity: 1, type: 'freehand', points: [{ x: 640, y: 300 }, { x: 680, y: 268 }, { x: 720, y: 306 }, { x: 762, y: 272 }, { x: 800, y: 302 }], stroke: '#db2777', strokeWidth: 3 },
    { id: 'demo-note', opacity: 1, type: 'text', x: 56, y: 440, text: 'Tip: pick a shape tool above and drag on the canvas. Tables, arrows and freehand included.', fontSize: 16, fill: '#64748b' },
  ],
}

/** First-run notes so the app never opens empty. */
export function seedNotes(now = Date.now()): Note[] {
  return [
    {
      id: uid(),
      title: 'Welcome to Typery',
      kind: 'markdown',
      content: WELCOME,
      tags: ['guide'],
      pinned: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid(),
      title: 'Flowchart playground',
      kind: 'markdown',
      content: PLAYGROUND,
      tags: ['mermaid', 'examples'],
      pinned: false,
      createdAt: now - 60_000,
      updatedAt: now - 60_000,
    },
    {
      id: uid(),
      title: 'Drawing board demo',
      kind: 'drawing',
      content: '',
      drawing: DEMO_DRAWING,
      tags: ['drawing', 'examples'],
      pinned: false,
      createdAt: now - 120_000,
      updatedAt: now - 120_000,
    },
  ]
}
