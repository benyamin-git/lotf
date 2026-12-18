import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Field } from './Field'

describe('Field', () => {
  it('links helper text to the control via aria-describedby', () => {
    render(
      <Field htmlFor="amount" label="Amount" helper="1 T = 1,000 toman">
        {({ describedBy, invalid }) => (
          <input id="amount" aria-describedby={describedBy} aria-invalid={invalid || undefined} />
        )}
      </Field>,
    )
    const input = screen.getByLabelText('Amount')
    expect(input).toHaveAccessibleDescription('1 T = 1,000 toman')
    expect(input).not.toHaveAttribute('aria-invalid')
  })

  it('replaces helper text with an alert and marks the control invalid', () => {
    render(
      <Field
        htmlFor="amount"
        label="Amount"
        helper="1 T = 1,000 toman"
        error="Enter a whole number."
      >
        {({ describedBy, invalid }) => (
          <input id="amount" aria-describedby={describedBy} aria-invalid={invalid || undefined} />
        )}
      </Field>,
    )
    const input = screen.getByLabelText('Amount')
    expect(screen.queryByText('1 T = 1,000 toman')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole number.')
    expect(input).toHaveAccessibleDescription('Enter a whole number.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
  })
})
