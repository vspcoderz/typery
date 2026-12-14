import { useState } from 'react'
import { X } from '@/lib/icons'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface TagInputProps {
  tags: string[]
  onChange: (tags: string[]) => void
  /** Existing tags across the library, offered as autocomplete. */
  suggestions?: string[]
  className?: string
  id?: string
}

/** Chip-style tag editor: type + Enter/comma to add, Backspace to undo. */
export function TagInput({ tags, onChange, suggestions = [], className, id }: TagInputProps) {
  const [draft, setDraft] = useState('')

  const commit = (raw: string) => {
    const value = raw.trim().replace(/^#+/, '').slice(0, 32)
    if (!value) return
    if (tags.some((t) => t.toLowerCase() === value.toLowerCase())) return
    onChange([...tags, value])
  }

  const remove = (tag: string) => onChange(tags.filter((t) => t !== tag))

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {tags.map((tag) => (
        <Badge key={tag} variant="secondary" className="gap-1 pr-1">
          #{tag}
          <button
            type="button"
            aria-label={`Remove tag ${tag}`}
            onClick={() => remove(tag)}
            className="rounded-full p-px transition-colors hover:bg-foreground/15"
          >
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      <Input
        id={id}
        value={draft}
        list={suggestions.length > 0 ? 'typery-tag-suggestions' : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            commit(draft)
            setDraft('')
          } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
            remove(tags[tags.length - 1])
          }
        }}
        onBlur={() => {
          if (draft.trim()) {
            commit(draft)
            setDraft('')
          }
        }}
        placeholder={tags.length > 0 ? '' : 'Add tags…'}
        aria-label="Add tag"
        className="h-7 w-36 border-transparent px-1 shadow-none focus-visible:border-input"
      />
      {suggestions.length > 0 && (
        <datalist id="typery-tag-suggestions">
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  )
}
