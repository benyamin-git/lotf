import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ToggleField } from './ToggleField'

function ControlledToggle({ initial = false }: { initial?: boolean }) {
  const [checked, setChecked] = useState(initial)
  return (
    <ToggleField
      label="Glass effects"
      hint="Translucent panels over a soft backdrop."
      checked={checked}
      onChange={setChecked}
    />
  )
}

describe('ToggleField', () => {
  it('exposes the label, hint and state as a switch', () => {
    render(
      <ToggleField
        label="Glass effects"
        hint="Translucent panels over a soft backdrop."
        checked={false}
        onChange={() => {}}
      />,
    )
    const toggle = screen.getByRole('switch', { name: 'Glass effects' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(toggle).toHaveAccessibleDescription('Translucent panels over a soft backdrop.')
  })

  it('toggles from the whole row', async () => {
    const user = userEvent.setup()
    render(<ControlledToggle />)
    const toggle = screen.getByRole('switch', { name: 'Glass effects' })
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })

  it('reports the next value and does nothing when disabled', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(
      <ToggleField label="Glass effects" checked={false} onChange={onChange} />,
    )
    await user.click(screen.getByRole('switch', { name: 'Glass effects' }))
    expect(onChange).toHaveBeenCalledWith(true)

    rerender(<ToggleField label="Glass effects" checked={false} onChange={onChange} disabled />)
    await user.click(screen.getByRole('switch', { name: 'Glass effects' }))
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
