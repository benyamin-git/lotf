import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { I18nProvider } from '../i18n'
import { Sheet } from './Sheet'

function Harness({ labelledBy, onCloseSpy }: { labelledBy?: string; onCloseSpy?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <I18nProvider>
      <button type="button" onClick={() => setOpen(true)}>
        Open sheet
      </button>
      <Sheet
        open={open}
        title="Transfer"
        labelledBy={labelledBy}
        onClose={() => {
          setOpen(false)
          onCloseSpy?.()
        }}
        footer={
          <button type="button" onClick={() => setOpen(false)}>
            Submit
          </button>
        }
      >
        <label htmlFor="amount">Amount</label>
        <input id="amount" />
      </Sheet>
    </I18nProvider>
  )
}

describe('Sheet', () => {
  it('renders nothing when closed', () => {
    render(<Harness />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('makes the background inert while open and restores it on close', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Open sheet' })
    await user.click(trigger)
    expect(trigger.parentElement).toHaveAttribute('aria-hidden', 'true')
    expect(trigger.parentElement).toHaveAttribute('inert')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(trigger.parentElement).not.toHaveAttribute('aria-hidden')
    expect(trigger.parentElement).not.toHaveAttribute('inert')
  })

  it('opens a modal dialog labelled by its title and focuses the first field', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Open sheet' })
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Transfer' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    const title = dialog.querySelector('h2')
    expect(title?.id).toBe(dialog.getAttribute('aria-labelledby'))
    expect(title).toHaveClass('t-title')
    expect(screen.getByLabelText('Amount')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveClass('btn-text')
  })

  it('closes on Escape, restores focus and calls onClose', () => {
    let closed = 0
    render(<Harness onCloseSpy={() => (closed += 1)} />)
    const trigger = screen.getByRole('button', { name: 'Open sheet' })
    trigger.focus()
    fireEvent.click(trigger)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(closed).toBe(1)
    expect(trigger).toHaveFocus()
  })

  it('closes from the Close button and from the scrim', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Open sheet' })
    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()

    await user.click(trigger)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    const scrim = document.querySelector('.scrim')
    expect(scrim).not.toBeNull()
    fireEvent.click(scrim!)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('traps focus inside the dialog', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Open sheet' }))
    const close = screen.getByRole('button', { name: 'Close' })
    const submit = screen.getByRole('button', { name: 'Submit' })
    const input = screen.getByLabelText('Amount')

    close.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(submit).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(close).toHaveFocus()

    input.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(input).toHaveFocus()
  })

  it('uses a custom labelledBy id when provided', () => {
    render(<Harness labelledBy="custom-title" />)
    fireEvent.click(screen.getByRole('button', { name: 'Open sheet' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-labelledby', 'custom-title')
    expect(dialog.querySelector('#custom-title')?.textContent).toBe('Transfer')
  })
})
