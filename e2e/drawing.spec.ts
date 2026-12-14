import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test('drawing: create board, add rect + table + text, export SVG, persist', async ({
  page,
}) => {
  page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  const expand = page.getByRole('button', { name: 'Expand sidebar' })
  if (await expand.count()) await expand.click()
  await page.getByRole('button', { name: /^Drawing$/ }).click()

  const canvas = page.getByTestId('drawing-canvas')
  await expect(canvas).toBeVisible()
  const box = await canvas.boundingBox()
  if (!box) throw new Error('drawing canvas has no bounding box')
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const svgText = canvas.locator('svg')

  // Rectangle via drag
  await page.getByRole('button', { name: 'Rectangle' }).click()
  await page.mouse.move(cx - 160, cy - 60)
  await page.mouse.down()
  await page.mouse.move(cx - 20, cy + 10, { steps: 8 })
  await page.mouse.up()
  await expect(canvas.locator('rect[fill="#bfdbfe"]')).toBeVisible()

  // Table via click, then edit a cell in the inspector
  await page.getByRole('button', { name: 'Table' }).click()
  await page.mouse.click(cx - 180, cy + 90)
  await expect(svgText.getByText('Column 1')).toBeVisible()
  await page.getByLabel('Cell row 2, column 1').fill('Passport')
  await expect(svgText.getByText('Passport', { exact: true })).toBeVisible()

  // Text via click, edited in the inspector
  await page.getByRole('button', { name: 'Text' }).click()
  await page.mouse.click(cx - 180, cy + 210)
  await expect(svgText.getByText('Text', { exact: true })).toBeVisible()
  await page.getByLabel('Text content').fill('Remember the passports')
  await expect(svgText.getByText('Remember the passports')).toBeVisible()

  // Export SVG from the panel
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export as SVG' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.svg$/)
  const svg = readFileSync((await download.path()) as string, 'utf8')
  expect(svg).toContain('<rect')
  expect(svg).toContain('Passport')

  // Everything persisted in localStorage across reload (hash route is kept)
  await page.reload()
  await expect(page.getByTestId('drawing-canvas')).toBeVisible()
  await expect(
    page.getByTestId('drawing-canvas').locator('svg').getByText('Passport', { exact: true }),
  ).toBeVisible()
})

test('migrated legacy drawing demo renders shapes and table', async ({ page }) => {
  page.setViewportSize({ width: 1400, height: 900 })
  await page.addInitScript(() => {
    localStorage.setItem(
      'typery.notes.v1',
      JSON.stringify([
        {
          id: 'demo-drawing',
          title: 'Drawing board demo',
          kind: 'drawing',
          content: '',
          drawing: {
            elements: [
              { id: 't1', opacity: 1, type: 'text', x: 56, y: 72, text: 'Release plan', fontSize: 30, fill: '#1e293b' },
              { id: 'r1', opacity: 1, type: 'rect', x: 56, y: 110, w: 210, h: 84, fill: '#dbeafe', stroke: '#2563eb', strokeWidth: 2 },
              { id: 'tbl', opacity: 1, type: 'table', x: 56, y: 250, rows: [['Task', 'Owner', 'Status'], ['Editor + preview', 'Ada', 'Done']], colW: 170, rowH: 38, fill: '#ffffff', stroke: '#64748b', strokeWidth: 1.5 },
            ],
          },
          tags: [],
          pinned: false,
          createdAt: 1,
          updatedAt: 2,
        },
      ]),
    )
  })
  await page.goto('/')
  const expand = page.getByRole('button', { name: 'Expand sidebar' })
  if (await expand.count()) await expand.click()
  await page
    .getByTestId('sidebar')
    .getByRole('button', { name: '✏️ Drawing board demo' })
    .click()
  const canvas = page.getByTestId('drawing-canvas')
  await expect(canvas).toBeVisible()
  const svgText = canvas.locator('svg')
  await expect(svgText.getByText('Release plan')).toBeVisible()
  await expect(svgText.getByText('Editor + preview')).toBeVisible()
  await expect(canvas.locator('rect[fill="#dbeafe"]')).toBeVisible()
})
