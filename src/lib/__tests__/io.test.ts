import JSZip from 'jszip'
import {
  buildBackup,
  exportAllAsZip,
  formatNoteAsMarkdown,
  noteFromMarkdown,
  notesFromMarkdownFiles,
  parseBackupFile,
  titleFromMarkdown,
} from '@/lib/io'
import { makeNote } from '@/test/factories'

function fakeFile(name: string, text: string): File {
  return { name, text: async () => text } as unknown as File
}

describe('buildBackup', () => {
  it('stamps app/version/timestamp', () => {
    const notes = [makeNote()]
    const backup = buildBackup(notes)
    expect(backup.app).toBe('typery')
    expect(backup.version).toBe(1)
    expect(backup.notes).toEqual(notes)
    expect(Number.isNaN(Date.parse(backup.exportedAt))).toBe(false)
  })
})

describe('formatNoteAsMarkdown', () => {
  it('prefixes the title when content lacks it', () => {
    const note = makeNote({ title: 'My Note', content: 'body text' })
    expect(formatNoteAsMarkdown(note)).toBe('# My Note\n\nbody text')
  })

  it('leaves content alone when it already starts with the title', () => {
    const note = makeNote({ title: 'My Note', content: '# My Note\n\nbody' })
    expect(formatNoteAsMarkdown(note)).toBe('# My Note\n\nbody')
  })

  it('renders a stub for drawings', () => {
    const note = makeNote({ kind: 'drawing', title: 'Board', drawing: { elements: [] } })
    const md = formatNoteAsMarkdown(note)
    expect(md).toContain('# Board')
    expect(md).toContain('drawing board')
  })
})

describe('titleFromMarkdown', () => {
  it('extracts an H1', () => {
    expect(titleFromMarkdown('# Hello world\n\nbody')).toBe('Hello world')
    expect(titleFromMarkdown('intro\n\n# Later\n')).toBe('Later')
  })

  it('ignores H2 and missing headings', () => {
    expect(titleFromMarkdown('## Sub only')).toBeNull()
    expect(titleFromMarkdown('no heading')).toBeNull()
  })
})

describe('noteFromMarkdown', () => {
  it('prefers the H1, falls back to a cleaned filename', () => {
    expect(noteFromMarkdown('# Title\nbody', 'file.md').title).toBe('Title')
    expect(noteFromMarkdown('body', 'my-trip_plan.md').title).toBe('my trip plan')
    const note = noteFromMarkdown('body', 'x.md', 1234)
    expect(note.kind).toBe('markdown')
    expect(note.createdAt).toBe(1234)
  })
})

describe('parseBackupFile', () => {
  it('parses a valid backup', async () => {
    const backup = buildBackup([makeNote({ title: 'Kept' })])
    const notes = await parseBackupFile(fakeFile('b.json', JSON.stringify(backup)))
    expect(notes).toHaveLength(1)
    expect(notes[0].title).toBe('Kept')
  })

  it('rejects invalid JSON and foreign files', async () => {
    await expect(parseBackupFile(fakeFile('b.json', '{oops'))).rejects.toThrow(/not valid JSON/)
    await expect(
      parseBackupFile(fakeFile('b.json', JSON.stringify({ app: 'other', notes: [] }))),
    ).rejects.toThrow(/not a Typery backup/)
  })
})

describe('notesFromMarkdownFiles', () => {
  it('imports .md/.txt and skips the rest', async () => {
    const notes = await notesFromMarkdownFiles(
      [
        fakeFile('a.md', '# Alpha\nbody'),
        fakeFile('b.txt', 'plain body'),
        fakeFile('c.png', 'binary'),
      ],
      5000,
    )
    expect(notes).toHaveLength(2)
    expect(notes[0].title).toBe('Alpha')
    expect(notes[1].title).toBe('b')
    expect(notes[1].createdAt).toBe(5000)
  })
})

describe('exportAllAsZip', () => {
  const originalCreate = URL.createObjectURL
  const originalRevoke = URL.revokeObjectURL
  let capturedBlob: Blob | null = null

  beforeEach(() => {
    capturedBlob = null
    URL.createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob
      return 'blob:mock'
    }) as typeof URL.createObjectURL
    URL.revokeObjectURL = vi.fn() as typeof URL.revokeObjectURL
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  })

  afterEach(() => {
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
    vi.restoreAllMocks()
  })

  it('zips markdown notes, drawing stubs and the JSON backup', async () => {
    const notes = [
      makeNote({ title: 'Alpha note', content: '# Alpha' }),
      makeNote({ title: 'Alpha note', content: 'duplicate title' }),
      makeNote({ kind: 'drawing', title: 'Board', drawing: { elements: [] } }),
    ]
    await exportAllAsZip(notes)
    expect(capturedBlob).not.toBeNull()
    const zip = await JSZip.loadAsync(capturedBlob as Blob)
    expect(Object.keys(zip.files).sort()).toEqual([
      'alpha-note-2.md',
      'alpha-note.md',
      'board.md',
      'typery-backup.json',
    ])
    const boardMd = await zip.file('board.md')?.async('string')
    expect(boardMd).toContain('drawing board')
    const backupJson = await zip.file('typery-backup.json')?.async('string')
    expect(JSON.parse(backupJson ?? '{}').app).toBe('typery')
  })
})
