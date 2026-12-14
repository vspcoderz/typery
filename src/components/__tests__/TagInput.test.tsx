import { fireEvent, render, screen } from '@testing-library/react'
import { TagInput } from '@/components/TagInput'

describe('TagInput', () => {
  it('renders existing chips and removes them', () => {
    const onChange = vi.fn()
    render(<TagInput tags={['alpha', 'beta']} onChange={onChange} />)
    expect(screen.getByText('#alpha')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag alpha' }))
    expect(onChange).toHaveBeenCalledWith(['beta'])
  })

  it('commits on Enter', () => {
    const onChange = vi.fn()
    render(<TagInput tags={[]} onChange={onChange} />)
    const input = screen.getByLabelText('Add tag')
    fireEvent.change(input, { target: { value: 'surf' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith(['surf'])
  })

  it('commits on comma and strips leading hashes', () => {
    const onChange = vi.fn()
    render(<TagInput tags={[]} onChange={onChange} />)
    const input = screen.getByLabelText('Add tag')
    // In a real browser the comma keydown fires before the comma is inserted.
    fireEvent.change(input, { target: { value: '#idea' } })
    fireEvent.keyDown(input, { key: ',' })
    expect(onChange).toHaveBeenCalledWith(['idea'])
  })

  it('ignores duplicates case-insensitively', () => {
    const onChange = vi.fn()
    render(<TagInput tags={['Surf']} onChange={onChange} />)
    const input = screen.getByLabelText('Add tag')
    fireEvent.change(input, { target: { value: 'surf' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('Backspace on an empty draft removes the last tag', () => {
    const onChange = vi.fn()
    render(<TagInput tags={['one', 'two']} onChange={onChange} />)
    fireEvent.keyDown(screen.getByLabelText('Add tag'), { key: 'Backspace' })
    expect(onChange).toHaveBeenCalledWith(['one'])
  })
})
