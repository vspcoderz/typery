import { createElement } from 'react'
import {
  debounce,
  extractText,
  formatBytes,
  formatRelative,
  slugify,
  uid,
  wordCount,
} from '@/lib/utils'

describe('slugify', () => {
  it('lowercases and hyphenates', () => {
    expect(slugify('Hello World!')).toBe('hello-world')
    expect(slugify('  multiple   spaces  ')).toBe('multiple-spaces')
  })

  it('strips accents', () => {
    expect(slugify('Crème brûlée')).toBe('creme-brulee')
  })

  it('falls back to untitled', () => {
    expect(slugify('')).toBe('untitled')
    expect(slugify('!!!')).toBe('untitled')
  })

  it('truncates long slugs', () => {
    expect(slugify('a'.repeat(200))).toHaveLength(80)
  })
})

describe('wordCount', () => {
  it('counts words and handles empty text', () => {
    expect(wordCount('')).toBe(0)
    expect(wordCount('   ')).toBe(0)
    expect(wordCount('one two\nthree')).toBe(3)
  })
})

describe('formatRelative', () => {
  const now = 1_700_000_000_000
  it('labels recent times', () => {
    expect(formatRelative(now, now)).toBe('just now')
    expect(formatRelative(now - 5 * 60_000, now)).toBe('5m ago')
    expect(formatRelative(now - 2 * 3_600_000, now)).toBe('2h ago')
    expect(formatRelative(now - 3 * 86_400_000, now)).toBe('3d ago')
  })

  it('falls back to a localized date', () => {
    const ts = now - 30 * 86_400_000
    expect(formatRelative(ts, now)).toBe(
      new Date(ts).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    )
  })
})

describe('formatBytes', () => {
  it('formats B/KB/MB', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(1_500_000)).toBe('1.43 MB')
  })
})

describe('extractText', () => {
  it('walks nested elements', () => {
    const tree = createElement(
      'div',
      null,
      'a',
      createElement('span', null, 'b', createElement('em', null, 'c')),
      42,
      null,
    )
    expect(extractText(tree)).toBe('abc42')
  })
})

describe('debounce', () => {
  it('coalesces calls', () => {
    vi.useFakeTimers()
    const fn = vi.fn()
    const debounced = debounce(fn, 100)
    debounced('first')
    debounced('second')
    vi.advanceTimersByTime(50)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(60)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith('second')
    vi.useRealTimers()
  })
})

describe('uid', () => {
  it('returns unique non-empty ids', () => {
    const a = uid()
    const b = uid()
    expect(a).toBeTruthy()
    expect(a).not.toBe(b)
  })
})
