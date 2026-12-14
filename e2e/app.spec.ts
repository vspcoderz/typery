import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

/** The sidebar auto-hides on the dashboard route; the ribbon tab reopens it. */
async function openSidebar(page: import('@playwright/test').Page) {
  const btn = page.getByRole('button', { name: 'Expand sidebar' })
  if (await btn.count()) await btn.click()
}

test('dashboard loads with seeded sidebar workspace', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Edit widgets' })).toBeVisible()
  await expect(page.getByTestId('sidebar')).toBeVisible()
  await expect(page.getByRole('button', { name: /Welcome to Typery/ }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /Tasks/ }).first()).toBeVisible()
  const pages = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('typery.pages.v2') ?? '[]'),
  )
  expect(pages.length).toBeGreaterThanOrEqual(5)
})

test('legacy v1 notes migrate to pages on first load', async ({ page }) => {
  // beforeEach already seeded a v2 workspace — clear it so migration runs.
  await page.evaluate(() => localStorage.clear())
  await page.addInitScript(() => {
    localStorage.setItem(
      'typery.notes.v1',
      JSON.stringify([
        {
          id: 'legacy-1',
          title: 'Legacy treasure',
          kind: 'markdown',
          content: '# Legacy heading\n\nLegacy body text',
          tags: ['old'],
          pinned: true,
          createdAt: 1,
          updatedAt: 2,
        },
      ]),
    )
  })
  await page.goto('/')
  await openSidebar(page)
  // Pinned legacy note appears in both Favorites and the tree.
  const legacyBtn = page.getByTestId('sidebar').getByRole('button', { name: '📄 Legacy treasure' }).first()
  await expect(legacyBtn).toBeVisible()
  await legacyBtn.click()
  await expect(page.getByLabel('Page title')).toHaveValue('Legacy treasure')
  await expect(page.locator('.bn-editor')).toContainText('Legacy heading')
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('typery.pages.v2') ?? ''))
    .toContain('Legacy treasure')
})

test('create a page, type blocks, and persist across reload', async ({ page }) => {
  await page.getByRole('button', { name: 'New page options' }).click()
  await page.getByRole('menuitem', { name: /New page/ }).click()
  await page.getByLabel('Page title').fill('E2E trip plan')
  await page.locator('.bn-editor').first().click()
  await page.keyboard.type('Packing list: passport and charger')
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('typery.pages.v2') ?? ''))
    .toContain('Packing list')
  await page.reload()
  await expect(page.getByLabel('Page title')).toHaveValue('E2E trip plan')
  await expect(page.locator('.bn-editor')).toContainText('Packing list')
})

test('slash menu inserts a heading block', async ({ page }) => {
  await page.getByRole('button', { name: 'New page options' }).click()
  await page.getByRole('menuitem', { name: /New page/ }).click()
  await page.locator('.bn-editor').first().click()
  await page.keyboard.type('/Heading')
  await expect(
    page.locator('.bn-suggestion-menu-item').filter({ hasText: 'Heading 1' }).first(),
  ).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.type('Big E2E Heading')
  await expect(page.locator('.bn-editor')).toContainText('Big E2E Heading')
})

test('slash menu inserts a mermaid block that renders and persists', async ({ page }) => {
  await page.getByRole('button', { name: 'New page options' }).click()
  await page.getByRole('menuitem', { name: /New page/ }).click()
  await page.locator('.bn-editor').first().click()
  await page.keyboard.type('/Mer')
  await expect(
    page.locator('.bn-suggestion-menu-item').filter({ hasText: 'Mermaid diagram' }).first(),
  ).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('mermaid-block')).toBeVisible()
  await expect(page.getByTestId('mermaid-diagram').locator('svg').first()).toBeVisible({
    timeout: 15_000,
  })
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('typery.pages.v2') ?? ''))
    .toContain('"mermaid"')
})

test('tasks database: table, board and calendar views', async ({ page }) => {
  await openSidebar(page)
  await page.getByRole('button', { name: /Tasks/ }).first().click()
  await expect(page.getByRole('tab', { name: 'All tasks' })).toBeVisible()
  await expect(page.getByText('Write the weekly plan').first()).toBeVisible()

  await page.getByRole('tab', { name: 'Board' }).click()
  await expect(page.getByText('In progress').first()).toBeVisible()

  await page.getByRole('tab', { name: 'Calendar' }).click()
  await expect(page.getByText(/\d{4}/).first()).toBeVisible()
  await expect(page.getByText('Write the weekly plan').first()).toBeVisible()
})

test('command palette opens a page by search', async ({ page }) => {
  await page.keyboard.press('Control+k')
  await page.getByLabel('Search pages and commands').fill('Welcome')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Page title')).toHaveValue('Welcome to Typery')
})

test('habit check-in toggles and persists', async ({ page }) => {
  const btn = page.getByRole('button', { name: /habit Morning workout today/ })
  await expect(btn).toBeVisible()
  await expect(btn).toHaveAttribute('aria-pressed', 'false')
  await btn.click()
  await expect
    .poll(() => btn.getAttribute('aria-pressed'), { timeout: 10_000 })
    .toBe('true')
  // Wait until the debounced autosave actually persisted a checked log.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const p = JSON.parse(localStorage.getItem('typery.productivity.v2') ?? '{}') as {
          habits?: { name: string; logs: Record<string, boolean> }[]
        }
        const h = p.habits?.find((x) => x.name === 'Morning workout')
        return h && Object.values(h.logs).includes(true) ? 'yes' : 'no'
      }),
    )
    .toBe('yes')
  await page.reload()
  await expect(
    page.getByRole('button', { name: /habit Morning workout today/ }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('pomodoro starts and pauses', async ({ page }) => {
  await page.getByRole('button', { name: /^Start$/ }).click()
  await expect(page.getByRole('button', { name: /^Pause$/ })).toBeVisible()
  await page.waitForTimeout(1300)
  await expect(page.locator('[data-widget="pomodoro"]')).toContainText('24:')
  await page.getByRole('button', { name: /^Pause$/ }).click()
  await expect(page.getByRole('button', { name: /^Start$/ })).toBeVisible()
})

test('export full backup downloads v2 JSON', async ({ page }) => {
  await openSidebar(page)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('button', { name: /Backup & restore/ }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /Export full backup/ }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/typery-backup-.*\.json$/)
  const path = await download.path()
  expect(path).toBeTruthy()
  const data = JSON.parse(readFileSync(path as string, 'utf8')) as {
    app: string
    version: number
    pages: unknown[]
  }
  expect(data.app).toBe('typery')
  expect(data.version).toBe(2)
  expect(data.pages.length).toBeGreaterThanOrEqual(5)
})

test('import v1 backup migrates its notes to pages', async ({ page }) => {
  const backup = {
    app: 'typery',
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: [
      {
        id: 'e2e-imported-1',
        title: 'Imported treasure',
        kind: 'markdown',
        content: '# Ahoy\n\nImported body',
        tags: [],
        pinned: false,
        createdAt: 1,
        updatedAt: 2,
      },
    ],
  }
  await page.locator('#typery-backup-input').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  })
  await expect(page.getByLabel('Page title')).toHaveValue('Imported treasure')
  await expect(page.locator('.bn-editor')).toContainText('Imported body')
})

test('dark mode applies and persists', async ({ page }) => {
  await openSidebar(page)
  const toggle = page.getByRole('button', { name: 'Toggle dark mode' })
  await toggle.click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('typery.settings.v1') ?? ''),
    )
    .toContain('"dark"')
})

test('trash: move page to trash and restore it', async ({ page }) => {
  await page.getByRole('button', { name: 'New page options' }).click()
  await page.getByRole('menuitem', { name: /New page/ }).click()
  await page.getByLabel('Page title').fill('TrashMe123')
  await page.getByRole('button', { name: 'Move page to trash' }).click()
  await page.getByRole('button', { name: 'Move to trash' }).click()
  await openSidebar(page)
  await page.getByRole('button', { name: /Trash/ }).click()
  await expect(page.getByTestId('trash-item').filter({ hasText: 'TrashMe123' })).toBeVisible()
  await page.getByTestId('trash-item').filter({ hasText: 'TrashMe123' }).getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByTestId('trash-item').filter({ hasText: 'TrashMe123' })).toHaveCount(0)
})

test('settings modal: two-pane layout with appearance pane', async ({ page }) => {
  await openSidebar(page)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('button', { name: /Appearance/ }).click()
  await expect(page.getByRole('radio', { name: /Dark/ })).toBeVisible()
})

test('custom HTML widget: create via drawer, resize, persist across reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Edit widgets' }).click()
  await expect(page.getByRole('button', { name: 'Edit widgets' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /HTML embed/ }).click()
  await page.getByLabel('Widget title').fill('Hello Widget')
  await page.getByLabel('HTML code').fill('<p>Widget works</p><script>document.body.innerHTML += "<span>JSOK</span>";</script>')
  await page.getByRole('button', { name: 'Save widget' }).click()
  const frame = page.frameLocator('iframe[title="Hello Widget"]')
  await expect(frame.locator('text=JSOK')).toBeVisible({ timeout: 10_000 })

  // Resize to 2:2 via the size menu (edit mode is on)
  await page.getByRole('button', { name: /Resize Hello Widget widget/ }).click()
  await page.getByRole('menuitem', { name: /2:2 Large/ }).click()
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('typery.productivity.v2') ?? ''))
    .toContain('"2:2"')

  await page.reload()
  await expect(page.frameLocator('iframe[title="Hello Widget"]').locator('text=JSOK')).toBeVisible({ timeout: 10_000 })
})

test('habits page: section in sidebar, check-in persists', async ({ page }) => {
  await openSidebar(page)
  await page.getByRole('button', { name: 'Habits', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Habits', level: 1 })).toBeVisible()
  const today = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  // The label gains a ' (done)' suffix once checked, so match both states.
  const todayBtn = page.getByRole('button', {
    name: new RegExp(`^Morning workout on ${today}( \\(done\\))?$`),
  })
  await expect(todayBtn).toBeVisible()
  await expect(todayBtn).toHaveAttribute('aria-pressed', 'false')
  await todayBtn.click()
  await expect
    .poll(() => todayBtn.getAttribute('aria-pressed'), { timeout: 10_000 })
    .toBe('true')
})

test('calendar page: add an event on the selected day', async ({ page }) => {
  await openSidebar(page)
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible()
  await page.getByLabel('Event title').fill('Dentist E2E')
  await page.getByRole('button', { name: /Add event/ }).click()
  await expect(page.getByText('Dentist E2E').first()).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('typery.productivity.v2') ?? ''))
    .toContain('Dentist E2E')
})

test('context menu: right-click a page in the sidebar', async ({ page }) => {
  await openSidebar(page)
  await page.getByRole('button', { name: /Welcome to Typery/ }).first().click({ button: 'right' })
  await expect(page.getByTestId('context-menu')).toBeVisible()
  await page.getByRole('menuitem', { name: /Duplicate page/ }).click()
  await expect(page.getByRole('button', { name: /Welcome to Typery copy/ }).first()).toBeVisible()
})

test('widgets drawer only shows while editing widgets', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Toggle widgets drawer' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit widgets' }).click()
  await page.getByRole('button', { name: 'Toggle widgets drawer' }).click()
  await expect(page.getByRole('button', { name: /Drag widget goals/i }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Edit widgets' }).click()
  await expect(page.getByRole('button', { name: 'Toggle widgets drawer' })).toHaveCount(0)
})
