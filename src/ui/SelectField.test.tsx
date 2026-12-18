import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SelectField } from '../ui/SelectField'

const OPTIONS = [
  { value: 'sara', label: 'Sara' },
  { value: 'nima', label: 'Nima', leading: <span data-testid="nima-lead">N</span> },
  { value: 'kian', label: 'Kian' },
]

function setup(overrides: Partial<ComponentProps<typeof SelectField>> = {}) {
  const onChange = vi.fn()
  const result = render(
    <SelectField
      id="to"
      label="To"
      value="sara"
      options={OPTIONS}
      onChange={onChange}
      {...overrides}
    />,
  )
  const trigger = screen.getByRole('combobox', { name: /To/ })
  return { onChange, trigger, ...result }
}

describe('SelectField', () => {
  it('renders a custom combobox trigger, not a native select', () => {
    const { container, trigger } = setup()
    expect(container.querySelector('select')).toBeNull()
    expect(trigger).toHaveAttribute('role', 'combobox')
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveAttribute('aria-labelledby', 'to-label to-value')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('opens a portal listbox, marks the selected option and selects by mouse', async () => {
    const user = userEvent.setup()
    const { onChange, trigger, container } = setup()
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(trigger).toHaveAttribute('aria-controls', 'to-listbox')
    const listbox = screen.getByRole('listbox')
    expect(listbox).toHaveAttribute('id', 'to-listbox')
    expect(listbox).toBeInTheDocument()
    expect(container.contains(listbox)).toBe(false)
    expect(document.body.contains(listbox)).toBe(true)
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(3)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(options[1]).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByTestId('nima-lead')).toBeInTheDocument()

    await user.click(options[1]!)
    expect(onChange).toHaveBeenCalledWith('nima')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()
  })

  it('supports keyboard navigation, selection, Escape and Tab', () => {
    const { onChange, trigger } = setup()
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-activedescendant', 'to-option-0')

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'to-option-1')
    fireEvent.keyDown(trigger, { key: 'End' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'to-option-2')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'to-option-0')
    fireEvent.keyDown(trigger, { key: 'ArrowUp' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'to-option-2')
    fireEvent.keyDown(trigger, { key: 'Home' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'to-option-0')

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('nima')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()

    onChange.mockClear()
    fireEvent.keyDown(trigger, { key: ' ' })
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    fireEvent.keyDown(trigger, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
    expect(trigger).toHaveFocus()

    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    fireEvent.keyDown(trigger, { key: 'Tab' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('closes when clicking outside', () => {
    const { trigger } = setup()
    fireEvent.click(trigger)
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('does not open when disabled', () => {
    const { trigger } = setup({ disabled: true })
    expect(trigger).toBeDisabled()
    fireEvent.click(trigger)
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})
