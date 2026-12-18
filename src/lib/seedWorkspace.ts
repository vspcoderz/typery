import { makeProperty, makeView } from './database'
import { addDaysKey, dateKey } from './productivity'
import type {
  Database,
  Page,
  Productivity,
  WorkspaceSettings,
} from './workspaceTypes'
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from './workspaceTypes'
import { uid } from './utils'

function para(text: string): unknown {
  return { type: 'paragraph', content: [{ type: 'text', text }] }
}
function heading(level: number, text: string): unknown {
  return {
    type: 'heading',
    props: { level },
    content: [{ type: 'text', text }],
  }
}
function bullet(text: string): unknown {
  return { type: 'bulletListItem', content: [{ type: 'text', text }] }
}
function check(text: string, checked: boolean): unknown {
  return {
    type: 'checkListItem',
    props: { checked },
    content: [{ type: 'text', text }],
  }
}

export interface SeedWorkspace {
  pages: Page[]
  databases: Database[]
  productivity: Productivity
  settings: WorkspaceSettings
}

/** First-run v2 workspace: welcome page + Tasks database + starter productivity data. */
export function seedWorkspace(now = Date.now()): SeedWorkspace {
  const welcomeId = uid()
  const tasksDbId = uid()
  const statusProp = makeProperty('Status', 'status', [...STATUS_OPTIONS])
  const priorityProp = makeProperty('Priority', 'select', [...PRIORITY_OPTIONS])
  const dueProp = makeProperty('Due date', 'date')
  const projectProp = makeProperty('Project', 'select', ['Personal', 'Work', 'Learning'])
  const estProp = makeProperty('Estimate (min)', 'number')

  const boardView = makeView('Board', 'board')
  boardView.groupByPropertyId = statusProp.id
  const tableView = makeView('All tasks', 'table')
  const calView = makeView('Calendar', 'calendar')
  calView.datePropertyId = dueProp.id

  const tasksDb: Database = {
    id: tasksDbId,
    title: 'Tasks',
    icon: '✅',
    parentId: null,
    isTasks: true,
    schema: [statusProp, priorityProp, dueProp, projectProp, estProp],
    views: [tableView, boardView, calView],
    createdAt: now,
    updatedAt: now,
  }

  const today = dateKey(now)
  const tomorrow = dateKey(now + 86_400_000)
  const sample = (
    title: string,
    status: string,
    priority: string,
    due: string,
    project: string,
    minutes: number,
    done = false,
  ): Page => ({
    id: uid(),
    title,
    icon: '✅',
    cover: null,
    parentId: null,
    blocks: [para('')],
    kind: 'page',
    tags: [],
    favorite: false,
    archived: false,
    databaseId: tasksDbId,
    properties: {
      [statusProp.id]: status,
      [priorityProp.id]: priority,
      [dueProp.id]: due,
      [projectProp.id]: project,
      [estProp.id]: minutes,
    },
    completedAt: done ? now - 3_600_000 : null,
    createdAt: now,
    updatedAt: now,
  })

  const welcome: Page = {
    id: welcomeId,
    title: 'Welcome to Typery',
    icon: '👋',
    cover: null,
    parentId: null,
    blocks: [
      heading(1, 'Welcome to Typery'),
      para(
        'Your local-first Notion-style workspace. Everything lives in this browser’s localStorage — no account, no server.',
      ),
      heading(2, 'Try things'),
      bullet('Type / to open the slash menu — headings, lists, tables, callouts and more.'),
      bullet('Open the Tasks database in the sidebar, drag cards on the Board, check the Calendar view.'),
      bullet('Hit Dashboard for today’s agenda, habits, focus timer and goals.'),
      check('Create your first page from the sidebar', false),
      check('Add a task with a due date', false),
      check('Start a 25-minute focus session', false),
      heading(2, 'Your old notes'),
      para(
        'Markdown notes and drawing boards from the previous Typery are still here — they migrated into pages automatically.',
      ),
    ],
    kind: 'page',
    tags: ['guide'],
    favorite: true,
    archived: false,
    databaseId: null,
    properties: {},
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  }

  const pages: Page[] = [
    welcome,
    sample('Write the weekly plan', 'In progress', 'High', today, 'Work', 45),
    sample('Review pull requests', 'Not started', 'Medium', today, 'Work', 30),
    sample('Book dentist appointment', 'Not started', 'Low', tomorrow, 'Personal', 10),
    sample('Read 20 pages', 'Done', 'Medium', today, 'Learning', 25, true),
  ]

  const productivity: Productivity = {
    events: [
      {
        id: uid(),
        title: 'Team standup',
        date: today,
        time: '10:00',
        createdAt: now,
      },
    ],
    habits: [
      {
        id: uid(),
        name: 'Morning workout',
        icon: '🏃',
        targetPerWeek: 5,
        logs: { [addDaysKey(today, -1)]: true },
        createdAt: now,
      },
      {
        id: uid(),
        name: 'Read before bed',
        icon: '📚',
        targetPerWeek: 7,
        logs: { [today]: true },
        createdAt: now,
      },
    ],
    focusSessions: [
      {
        id: uid(),
        taskPageId: null,
        minutes: 25,
        mode: 'focus',
        startedAt: now - 7_200_000,
        endedAt: now - 5_700_000,
      },
    ],
    goals: [
      {
        id: uid(),
        title: 'Ship portfolio project',
        icon: '🚀',
        target: 10,
        current: 3,
        unit: 'sessions',
        deadline: null,
        createdAt: now,
      },
    ],
    widgets: ['today', 'calendar', 'habits', 'pomodoro', 'goals', 'analytics', 'recent'],
    customWidgets: [],
    widgetOrder: ['today', 'calendar', 'habits', 'pomodoro', 'goals', 'analytics', 'recent'],
    widgetSizes: { today: '2:1', calendar: '2:2', habits: '1:2', pomodoro: '2:1', goals: '2:1', analytics: '2:1', recent: '1:1' },
  }

  return {
    pages,
    databases: [tasksDb],
    productivity,
    settings: { workspaceName: 'Typery', pomodoroMinutes: 25, breakMinutes: 5 },
  }
}
