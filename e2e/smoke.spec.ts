import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

const SERVER_URL = 'http://127.0.0.1:7414'
const GROUP_CODE = 'e2e-group-code'
const APP_VERSION = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    version: string
  }
).version

test.describe.configure({ mode: 'serial' })

async function tapPin(scope: Page | Locator, pin: string) {
  const keypad = scope.getByRole('group', { name: 'PIN keypad' })
  for (const digit of pin) {
    await keypad.getByRole('button', { name: digit, exact: true }).click()
  }
}

async function switchProfile(page: Page, name: string, pin: string) {
  await page.getByRole('button', { name: 'Your profile' }).click()
  const listDialog = page.getByRole('dialog', { name: 'Switch profile' })
  await expect(listDialog).toBeVisible()
  await listDialog.getByRole('button', { name }).click()
  const pinDialog = page.getByRole('dialog', { name: 'Enter your PIN' })
  await expect(pinDialog).toBeVisible()
  await tapPin(pinDialog, pin)
  await pinDialog.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

async function expectNoSeriousAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze()
  const serious = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  )
  expect(
    serious.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      targets: violation.nodes.map((node) => node.target),
    })),
  ).toEqual([])
}

test('onboarding, navigation and preferences', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Choose your language' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'English' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'فارسی' })).toBeVisible()
  expect(await page.locator('body').innerText()).not.toMatch(/LTR|RTL/)

  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Server address' })).toBeVisible()
  await page.getByLabel('Server URL').fill(SERVER_URL)
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page.getByRole('heading', { name: 'Group code' })).toBeVisible()
  await page.getByLabel('Group code').fill('wrong-code')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText("That code isn't right. Check it and try again.")).toBeVisible()
  await page.getByLabel('Group code').fill(GROUP_CODE)
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByRole('button', { name: 'New profile' }).click()
  await page.getByLabel('Display name').fill('Sara')
  await page.getByLabel('Profile PIN').fill('1234')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Photo and card' })).toBeVisible()
  await page.getByRole('button', { name: 'Skip for now' }).click()

  await page.waitForURL('**/home')
  await expect(page.getByTestId('home-balance')).toContainText('0 T')
  await expect(page.getByRole('button', { name: 'Transfer' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request' })).toBeVisible()

  await page.getByRole('link', { name: 'People' }).click()
  await expect(page.getByRole('heading', { name: 'People' })).toBeVisible()
  await expect(page.getByText('0 others · relative to you')).toBeVisible()

  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await expect(page.getByText('No confirmed transactions yet.')).toBeVisible()

  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.getByText(`Lotf · v${APP_VERSION}`)).toBeVisible()

  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa')
  await expect(page.getByRole('heading', { name: 'تنظیمات' })).toBeVisible()

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()

  await page.getByRole('button', { name: 'System font' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-font', 'system')

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-font', 'system')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByRole('link', { name: 'Home' }).click()
  await expect(page.getByTestId('home-balance')).toContainText('0 T')
  await expect(page.getByRole('heading', { name: 'Enter your PIN' })).toHaveCount(0)
  await expect(page.getByText('Sara').first()).toBeVisible()
})

test('ledger flows, third-party confirmations, reversals and axe checks', async ({ page }) => {
  // Sign in again as existing Sara on a fresh browser context.
  await page.goto('/')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Server URL').fill(SERVER_URL)
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Group code').fill(GROUP_CODE)
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByRole('button', { name: 'Sara' }).click()
  await expect(page.getByRole('heading', { name: 'Enter your PIN' })).toBeVisible()
  await tapPin(page, '1234')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByTestId('home-balance')).toContainText('0 T')

  // Create Nima through the profile switcher (switches to Nima).
  await page.getByRole('button', { name: 'Your profile' }).click()
  await page
    .getByRole('dialog', { name: 'Switch profile' })
    .getByRole('button', { name: 'New profile' })
    .click()
  const newProfileDialog = page.getByRole('dialog', { name: 'New profile' })
  await newProfileDialog.getByLabel('Display name').fill('Nima')
  await newProfileDialog.getByLabel('Profile PIN').fill('5678')
  await newProfileDialog.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('home-balance')).toContainText('0 T')

  await switchProfile(page, 'Sara', '1234')
  await expect(page.getByTestId('home-balance')).toContainText('0 T')

  // Sara sends 100 T to Nima: immediate transfer.
  await page.getByRole('button', { name: 'Transfer' }).click()
  const transferDialog = page.getByRole('dialog', { name: 'Transfer' })
  await expect(transferDialog.getByRole('combobox', { name: /^From/ })).toContainText('Sara (you)')
  await transferDialog.getByLabel('Amount').fill('100')
  await transferDialog.getByLabel('Note (optional)').fill('Concert ticket')
  await transferDialog.getByRole('combobox', { name: /^To/ }).click()
  await page.getByRole('option', { name: 'Nima' }).click()
  await transferDialog.getByRole('button', { name: 'Send transfer' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('home-balance')).toContainText('−100 T')

  // Nima requests 50 T from Sara.
  await switchProfile(page, 'Nima', '5678')
  await expect(page.getByTestId('home-balance')).toContainText('+100 T')
  await page.getByRole('button', { name: 'Request' }).click()
  const requestDialog = page.getByRole('dialog', { name: 'Request' })
  await expect(requestDialog.getByRole('combobox', { name: /^Request from/ })).toBeVisible()
  await requestDialog.getByLabel('Amount').fill('50')
  await requestDialog.getByLabel('Note (optional)').fill('Taxi split')
  await requestDialog.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.locator('article.pending-card', { hasText: 'You requested 50 T from Sara' }),
  ).toBeVisible()

  // Sara accepts the received request.
  await switchProfile(page, 'Sara', '1234')
  const requestCard = page.locator('article.pending-card', {
    hasText: 'Nima requests 50 T from you',
  })
  await expect(requestCard).toBeVisible()
  await requestCard.getByRole('button', { name: 'Accept' }).click()
  await expect(requestCard).toHaveCount(0)
  await expect(page.getByTestId('home-balance')).toContainText('−150 T')

  // Third-party proposal cancelled by its creator (Sara).
  await page.getByRole('button', { name: 'Transfer' }).click()
  const cancelDialog = page.getByRole('dialog', { name: 'Transfer' })
  await expect(cancelDialog.getByRole('combobox', { name: /^From/ })).toBeVisible()
  await cancelDialog.getByRole('combobox', { name: /^From/ }).click()
  await page.getByRole('option', { name: 'Nima' }).click()
  await expect(
    cancelDialog.getByText(
      'Nima must confirm this transfer before it is recorded and moves balances.',
    ),
  ).toBeVisible()
  await cancelDialog.getByLabel('Amount').fill('20')
  await cancelDialog.getByLabel('Note (optional)').fill('Cancel me')
  await cancelDialog.getByRole('button', { name: 'Propose transfer' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const sentCard = page.locator('article.pending-card', {
    hasText: 'Transfer from Nima to Sara is waiting for Nima to confirm',
  })
  await expect(sentCard).toBeVisible()
  await sentCard.getByRole('button', { name: 'Cancel' }).click()
  await expect(sentCard).toHaveCount(0)

  // Third-party proposal declined by From (Nima).
  await page.getByRole('button', { name: 'Transfer' }).click()
  const declineDialog = page.getByRole('dialog', { name: 'Transfer' })
  await expect(declineDialog.getByRole('combobox', { name: /^From/ })).toBeVisible()
  await declineDialog.getByRole('combobox', { name: /^From/ }).click()
  await page.getByRole('option', { name: 'Nima' }).click()
  await declineDialog.getByLabel('Amount').fill('15')
  await declineDialog.getByLabel('Note (optional)').fill('Decline me')
  await declineDialog.getByRole('button', { name: 'Propose transfer' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await switchProfile(page, 'Nima', '5678')
  const declineCard = page.locator('article.pending-card', {
    hasText: 'Sara recorded a transfer from you',
  })
  await expect(declineCard).toBeVisible()
  await expect(declineCard).toContainText('You → Sara · 15 T · “Decline me”')
  await declineCard.getByRole('button', { name: 'Decline' }).click()
  await expect(declineCard).toHaveCount(0)
  await expect(page.getByTestId('home-balance')).toContainText('+150 T')

  // Third-party proposal confirmed by From (Nima).
  await switchProfile(page, 'Sara', '1234')
  await page.getByRole('button', { name: 'Transfer' }).click()
  const confirmDialog = page.getByRole('dialog', { name: 'Transfer' })
  await expect(confirmDialog.getByRole('combobox', { name: /^From/ })).toBeVisible()
  await confirmDialog.getByRole('combobox', { name: /^From/ }).click()
  await page.getByRole('option', { name: 'Nima' }).click()
  await confirmDialog.getByLabel('Amount').fill('25')
  await confirmDialog.getByLabel('Note (optional)').fill('Dinner')
  await confirmDialog.getByRole('button', { name: 'Propose transfer' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await switchProfile(page, 'Nima', '5678')
  const confirmCard = page.locator('article.pending-card', {
    hasText: 'Sara recorded a transfer from you',
  })
  await expect(confirmCard).toBeVisible()
  await confirmCard.getByRole('button', { name: 'Confirm' }).click()
  await expect(confirmCard).toHaveCount(0)
  await expect(page.getByTestId('home-balance')).toContainText('+125 T')

  // History detail -> Reverse with empty optional note -> linked entries and lock.
  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  const concertCard = page.locator('button.feed-card', { hasText: 'Concert ticket' })
  await expect(concertCard).toBeVisible()
  await concertCard.click()
  const detail = page.getByRole('dialog', { name: 'Transaction' })
  await expect(detail).toBeVisible()
  await expect(detail).toContainText('Sara → Nima')
  await expect(detail).toContainText('100 T')
  await detail.getByRole('button', { name: 'Reverse this transaction' }).click()

  const reverse = page.getByRole('dialog', { name: 'Reverse transaction' })
  await expect(reverse).toBeVisible()
  await expect(reverse).toContainText('Nima → Sara')
  await expect(reverse).toContainText('0/140')
  await reverse.getByRole('button', { name: 'Record reversal' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const reversalCard = page.locator('button.feed-card', { hasText: 'of Sara → Nima' })
  await expect(reversalCard).toBeVisible()
  const reversedOriginal = page
    .locator('button.feed-card', { hasText: 'Concert ticket' })
    .filter({ hasText: 'Reversed' })
  await expect(reversedOriginal).toBeVisible()

  await reversedOriginal.click()
  const lockedDetail = page.getByRole('dialog', { name: 'Transaction' })
  await expect(lockedDetail).toBeVisible()
  await expect(lockedDetail.getByRole('button', { name: 'Reverse this transaction' })).toHaveCount(
    0,
  )
  await lockedDetail.getByRole('button', { name: 'Close' }).click()
  await expect(lockedDetail).toHaveCount(0)

  await reversalCard.click()
  const reversalDetail = page.getByRole('dialog', { name: 'Transaction' })
  await expect(reversalDetail).toBeVisible()
  await expect(
    reversalDetail.getByRole('button', { name: 'Reverse this transaction' }),
  ).toHaveCount(0)
  await reversalDetail.getByRole('button', { name: 'Close' }).click()
  await expect(reversalDetail).toHaveCount(0)

  // Accessibility checks on the four main tabs.
  await expectNoSeriousAxeViolations(page)

  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expectNoSeriousAxeViolations(page)

  await page.getByRole('link', { name: 'People' }).click()
  await expect(page.getByRole('heading', { name: 'People' })).toBeVisible()
  await expectNoSeriousAxeViolations(page)

  await page.getByRole('link', { name: 'Home' }).click()
  await expect(page.getByTestId('home-balance')).toBeVisible()
  await expectNoSeriousAxeViolations(page)
})
