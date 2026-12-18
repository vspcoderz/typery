import { useState } from 'react'
import type { CellValue, PropertyDef } from '@/lib/workspaceTypes'
import { cn } from '@/lib/utils'

interface CellEditorProps {
  property: PropertyDef
  value: CellValue
  onChange: (value: CellValue) => void
}

const inputCls =
  'w-full bg-transparent px-1 py-0.5 text-sm outline-none focus:bg-accent/60 rounded-sm'

export function statusColor(value: string): string {
  if (value === 'Done') return 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
  if (value === 'In progress') return 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
  if (value === 'Urgent' || value === 'High') return 'bg-red-500/20 text-red-700 dark:text-red-300'
  return 'bg-muted text-muted-foreground'
}

/**
 * Edits a comma-separated draft and only parses on blur/Enter, so the
 * separator survives long enough to enter a second option.
 */
function MultiSelectInput({ property, value, onChange }: CellEditorProps) {
  const committed = Array.isArray(value) ? value.join(', ') : ''
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    setDraft(null)
    const next = draft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (next.join(', ') !== committed) onChange(next)
  }
  return (
    <input
      aria-label={property.name}
      className={inputCls}
      placeholder="Comma separated…"
      value={draft ?? committed}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commit()
        }
      }}
    />
  )
}

export function CellEditor({ property, value, onChange }: CellEditorProps) {
  switch (property.type) {
    case 'number':
      return (
        <input
          type="number"
          aria-label={property.name}
          className={inputCls}
          value={typeof value === 'number' ? value : ''}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      )
    case 'date':
      return (
        <input
          type="date"
          aria-label={property.name}
          className={inputCls}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value || null)}
        />
      )
    case 'checkbox':
      return (
        <input
          type="checkbox"
          aria-label={property.name}
          className="size-4 accent-primary"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
      )
    case 'select':
    case 'status':
      return (
        <select
          aria-label={property.name}
          className={cn(
            'max-w-full rounded-full px-2 py-0.5 text-xs font-medium outline-none',
            statusColor(typeof value === 'string' ? value : ''),
          )}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">—</option>
          {property.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )
    case 'multi-select':
      return <MultiSelectInput property={property} value={value} onChange={onChange} />
    case 'url':
      return value && typeof value === 'string' ? (
        <span className="flex items-center gap-1 px-1">
          <input
            aria-label={property.name}
            className={cn(inputCls, 'min-w-0')}
            value={value}
            onChange={(e) => onChange(e.target.value || null)}
          />
          <a
            href={value}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 text-xs text-primary hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            ↗
          </a>
        </span>
      ) : (
        <input
          aria-label={property.name}
          className={inputCls}
          placeholder="https://…"
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value || null)}
        />
      )
    default:
      return (
        <input
          aria-label={property.name}
          className={inputCls}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value || null)}
        />
      )
  }
}
