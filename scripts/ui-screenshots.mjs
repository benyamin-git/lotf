#!/usr/bin/env node
// Capture review screenshots of the real Lotf app (PWA) against an isolated
// local Worker/D1 + Vite stack. Usage:
//   node scripts/ui-screenshots.mjs [outDir]
// Output dir defaults to docs/ui-review/round-0 (or SHOT_DIR env var).
// Every state gets a fresh browser context with explicit preferences (language,
// font, glass, session), so glass-on / app-font defaults stay isolated. Covers
// wizard 01–07, app 08–23, glass-off 24–26 + 30 + 33, system-font 27–28 + 31–32,
// and open select menu 29, plus desktop-framed comparisons.
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

/* global document, getComputedStyle, window */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SERVER_URL = 'http://127.0.0.1:7414'
const API_URL = 'http://127.0.0.1:7415'
const GROUP_CODE = 'shots-group-code'
const STATE_DIR = path.join(ROOT, '.wrangler/shots-state')
const LOGS = {
  migrate: '/tmp/lotf-shots-migrate.log',
  worker: '/tmp/lotf-shots-worker.log',
  vite: '/tmp/lotf-shots-vite.log',
}

const OUT_ARG = process.argv[2] || process.env.SHOT_DIR
const OUT_DIR = OUT_ARG
  ? path.resolve(process.cwd(), OUT_ARG)
  : path.join(ROOT, 'docs/ui-review/round-0')

const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
  reducedMotion: 'reduce',
  timezoneId: 'UTC',
}
const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  colorScheme: 'dark',
  reducedMotion: 'reduce',
  timezoneId: 'UTC',
}

const STABILIZE_CSS =
  '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function tail(file, lines = 25) {
  try {
    return readFileSync(file, 'utf8').trim().split('\n').slice(-lines).join('\n')
  } catch {
    return '(no log)'
  }
}

function checkPort(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port })
    let settled = false
    const finish = (busy) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(busy)
    }
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
    socket.setTimeout(700)
  })
}

async function assertPortsFree() {
  for (const [port, label] of [
    [7414, 'Vite'],
    [7415, 'Worker'],
  ]) {
    if (await checkPort(port)) {
      throw new Error(
        `Port ${port} (${label}) is already in use. Stop the existing local stack and re-run.`,
      )
    }
  }
}

const children = []
let cleaningUp = false

function startProcess(command, args, logFile) {
  mkdirSync(path.dirname(logFile), { recursive: true })
  const fd = openSync(logFile, 'w')
  const child = spawn(command, args, {
    cwd: ROOT,
    detached: true,
    stdio: ['ignore', fd, fd],
  })
  closeSync(fd)
  children.push(child)
  return child
}

function signalGroup(child, signal) {
  if (!child?.pid) return
  try {
    process.kill(-child.pid, signal)
  } catch {
    try {
      child.kill(signal)
    } catch {
      // Already gone.
    }
  }
}

async function cleanup() {
  if (cleaningUp) return
  cleaningUp = true
  for (const child of [...children].reverse()) signalGroup(child, 'SIGTERM')
  await sleep(400)
  for (const child of children) signalGroup(child, 'SIGKILL')
}

async function waitForUrl(url, child, label, logFile, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `${label} exited early with code ${child.exitCode}\n--- ${logFile} ---\n${tail(logFile)}`,
      )
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) })
      if (response.ok) return
    } catch {
      // Not ready yet.
    }
    await sleep(300)
  }
  throw new Error(`${label} did not become ready at ${url}\n--- ${logFile} ---\n${tail(logFile)}`)
}

async function startStack() {
  await assertPortsFree()
  await rm(STATE_DIR, { recursive: true, force: true })
  await mkdir(path.dirname(STATE_DIR), { recursive: true })

  const migrated = spawnSync(
    'npx',
    ['wrangler', 'd1', 'migrations', 'apply', 'lotf-db', '--local', '--persist-to', STATE_DIR],
    { cwd: ROOT, encoding: 'utf8', timeout: 180_000 },
  )
  writeFileSync(LOGS.migrate, `${migrated.stdout ?? ''}\n${migrated.stderr ?? ''}`)
  if (migrated.error || migrated.status !== 0) {
    throw new Error(
      `D1 local migrations failed\n--- ${LOGS.migrate} ---\n${tail(LOGS.migrate)}\n${migrated.error?.message ?? ''}`,
    )
  }

  const worker = startProcess(
    'npx',
    [
      'wrangler',
      'dev',
      '--port',
      '7415',
      '--ip',
      '127.0.0.1',
      '--persist-to',
      STATE_DIR,
      '--var',
      `GROUP_CODE:${GROUP_CODE}`,
    ],
    LOGS.worker,
  )
  const vite = startProcess(
    'npm',
    ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '7414', '--strictPort'],
    LOGS.vite,
  )

  await waitForUrl(`${API_URL}/api/health`, worker, 'Worker', LOGS.worker)
  await waitForUrl(`${SERVER_URL}/`, vite, 'Vite', LOGS.vite)
  console.log('Local stack ready (Worker :7415, Vite :7414)')
}

async function api(pathname, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${API_URL}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let data = null
  try {
    data = JSON.parse(text)
  } catch {
    // keep null
  }
  if (!response.ok) {
    throw new Error(
      `API ${method} ${pathname} failed (${response.status}): ${data?.error?.message ?? text}`,
    )
  }
  return data
}

async function seedData() {
  const { deviceToken } = await api('/api/auth/unlock', {
    method: 'POST',
    body: { code: GROUP_CODE },
  })

  const config = {
    Sara: { pin: '1234', card: '6037991234567890' },
    Nima: { pin: '5678', card: '6104337712004821' },
    Kian: { pin: '9012', card: '5892101234567891' },
  }
  const profiles = {}
  for (const [name, cfg] of Object.entries(config)) {
    const created = await api('/api/profiles', {
      method: 'POST',
      token: deviceToken,
      body: { displayName: name, pin: cfg.pin, cardNumber: cfg.card },
    })
    const login = await api(`/api/profiles/${created.profile.id}/pin`, {
      method: 'POST',
      token: deviceToken,
      body: { pin: cfg.pin },
    })
    profiles[name] = {
      id: created.profile.id,
      token: login.profileToken,
      pin: cfg.pin,
    }
  }

  const transfer = (from, to, amount, note) =>
    api('/api/transactions', {
      method: 'POST',
      token: profiles[from].token,
      body: {
        fromProfileId: profiles[from].id,
        toProfileId: profiles[to].id,
        amount,
        note,
      },
    })

  // Confirmed transfers, oldest first (poster as the debtor => immediate confirm).
  await transfer('Nima', 'Sara', 100, 'Groceries')
  await transfer('Sara', 'Nima', 50, 'Lunch')
  await transfer('Kian', 'Sara', 200, 'Concert tickets')
  await transfer('Sara', 'Kian', 200, 'Cab share')
  await transfer('Nima', 'Kian', 150, 'Dinner')
  const coffee = await transfer('Kian', 'Nima', 30, 'Coffee')
  // Full reversal of Kian→Nima 30 'Coffee' (Nima is the reversal sender => confirmed).
  await api('/api/transactions', {
    method: 'POST',
    token: profiles.Nima.token,
    body: {
      fromProfileId: profiles.Nima.id,
      toProfileId: profiles.Kian.id,
      amount: 30,
      note: '',
      reversesTransactionId: coffee.transaction.id,
    },
  })

  // Pending items for Sara, seeded oldest→newest so Home lists them in mockup order:
  // incoming request, third-party confirmation, outgoing request.
  await api('/api/requests', {
    method: 'POST',
    token: profiles.Sara.token,
    body: { fromProfileId: profiles.Kian.id, amount: 100, note: 'Taxi split' },
  })
  await sleep(20)
  await api('/api/transactions', {
    method: 'POST',
    token: profiles.Kian.token,
    body: {
      fromProfileId: profiles.Sara.id,
      toProfileId: profiles.Nima.id,
      amount: 50,
      note: 'Lunch',
    },
  })
  await sleep(20)
  await api('/api/requests', {
    method: 'POST',
    token: profiles.Nima.token,
    body: { fromProfileId: profiles.Sara.id, amount: 100, note: 'Concert ticket' },
  })

  // Verify balances and pending state through the API.
  const expected = { Sara: 50, Nima: -200, Kian: 150 }
  for (const [name, balance] of Object.entries(expected)) {
    const home = await api('/api/home', { token: profiles[name].token })
    if (home.balance !== balance) {
      throw new Error(`Seed check failed: ${name} balance is ${home.balance}, expected ${balance}`)
    }
  }
  const saraHome = await api('/api/home', { token: profiles.Sara.token })
  const kinds = saraHome.pending.map((item) => item.kind).join(',')
  if (kinds !== 'request_received,transfer_confirm,request_sent') {
    throw new Error(`Seed check failed: unexpected Sara pending kinds ${kinds}`)
  }
  const people = await api('/api/people', { token: profiles.Sara.token })
  if (people.memberCount !== 3) {
    throw new Error(`Seed check failed: expected 3 members, got ${people.memberCount}`)
  }
  console.log('Seeded Sara (+50 T), Nima (−200 T), Kian (+150 T) and 3 pending items')
  return { deviceToken, profiles }
}

let browser = null
const pageErrors = []

async function makeContext(options, session = null) {
  const context = await browser.newContext(options)
  await context.addInitScript((css) => {
    const add = () => {
      if (document.getElementById('__shot_stabilizer')) return
      const style = document.createElement('style')
      style.id = '__shot_stabilizer'
      style.textContent = css
      ;(document.head ?? document.documentElement).appendChild(style)
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', add, { once: true })
    } else {
      add()
    }
  }, STABILIZE_CSS)
  if (session) {
    await context.addInitScript((state) => {
      if (localStorage.getItem('lotf.shotSeeded')) return
      localStorage.setItem('lotf.shotSeeded', '1')
      localStorage.setItem('lotf.language', state.language)
      localStorage.setItem('lotf.font', state.font)
      localStorage.setItem('lotf.glass', state.glass)
      localStorage.setItem('lotf.serverUrl', state.serverUrl)
      localStorage.setItem('lotf.deviceToken', state.deviceToken)
      localStorage.setItem('lotf.profileToken', state.profileToken)
      localStorage.setItem('lotf.activeProfileId', state.activeProfileId)
    }, session)
  }
  return context
}

async function makePage(context, label) {
  const page = await context.newPage()
  page.on('pageerror', (error) => pageErrors.push(`[${label}] ${error.message}`))
  return page
}

async function shoot(page, name, label) {
  if (pageErrors.length > 0) {
    throw new Error(`Uncaught page errors before ${name}:\n${pageErrors.join('\n')}`)
  }
  if (await page.locator('vite-error-overlay').count()) {
    throw new Error(`Vite error overlay visible before ${name}`)
  }
  await page.evaluate(() => {
    const main = document.querySelector('main.content')
    if (main) main.scrollTop = 0
    window.scrollTo(0, 0)
  })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  await page.screenshot({
    path: path.join(OUT_DIR, name),
    animations: 'disabled',
    caret: 'hide',
  })
  console.log(`  captured ${name}${label ? ` (${label})` : ''}`)
}

async function openLogged(options, seed, profileName, language, start = '/home', preferences = {}) {
  const profile = seed.profiles[profileName]
  const context = await makeContext(options, {
    language,
    font: preferences.font ?? 'app',
    glass: preferences.glass ?? 'on',
    serverUrl: SERVER_URL,
    deviceToken: seed.deviceToken,
    profileToken: profile.token,
    activeProfileId: profile.id,
  })
  const page = await makePage(context, `${profileName}-${language}`)
  await page.goto(`${SERVER_URL}${start}`)
  return { context, page }
}

async function assertGlassOff(page, label) {
  const state = await page.evaluate(() => {
    const root = document.documentElement
    const backdrops = Array.from(document.querySelectorAll('.glass-backdrop'))
    const shownBackdrops = backdrops.filter((element) => {
      const style = getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden'
    }).length
    return {
      glass: root.dataset.glass ?? null,
      backdropCount: backdrops.length,
      shownBackdrops,
    }
  })
  if (state.glass !== 'off') {
    throw new Error(`${label}: expected html[data-glass="off"], got ${state.glass}`)
  }
  if (state.shownBackdrops > 0) {
    throw new Error(
      `${label}: expected .glass-backdrop hidden, but ${state.shownBackdrops}/${state.backdropCount} visible`,
    )
  }
}

async function captureWizard() {
  // 01–05: English first-run wizard, no persisted session.
  {
    const context = await makeContext(PHONE)
    const page = await makePage(context, 'wizard-en')
    await page.goto(`${SERVER_URL}/`)
    await page.getByRole('heading', { name: 'Choose your language' }).waitFor()
    await shoot(page, '01-language.png')

    await page.getByRole('button', { name: 'English', exact: true }).click()
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByRole('heading', { name: 'Server address' }).waitFor()
    await page.getByLabel('Server URL').fill(SERVER_URL)
    await shoot(page, '02-server-url.png')

    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByRole('heading', { name: 'Group code' }).waitFor()
    await page.getByLabel('Group code').fill('wrong-code')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByText("That code isn't right. Check it and try again.").waitFor()
    await shoot(page, '03-group-code.png')

    await page.getByLabel('Group code').fill(GROUP_CODE)
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByRole('heading', { name: 'Who are you?' }).waitFor()
    await page.locator('button.row-btn', { hasText: 'Sara' }).waitFor()
    await shoot(page, '04-profile-picker.png')

    await page.locator('button.row-btn', { hasText: 'Sara' }).click()
    await page.getByRole('heading', { name: 'Enter your PIN' }).waitFor()
    const keypad = page.getByRole('group', { name: 'PIN keypad' })
    for (let index = 0; index < 5; index += 1) {
      await keypad.getByRole('button', { name: '1', exact: true }).click()
    }
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByText('Incorrect PIN. Try again.').waitFor()
    await shoot(page, '05-pin.png')
    await context.close()
  }

  // 06: Persian new-profile step, filled name + PIN (not submitted).
  {
    const context = await makeContext(PHONE)
    const page = await makePage(context, 'wizard-fa')
    await page.goto(`${SERVER_URL}/`)
    await page.getByRole('button', { name: 'فارسی', exact: true }).click()
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByRole('heading', { name: 'نشانی سرور' }).waitFor()
    await page.getByLabel('نشانی سرور').fill(SERVER_URL)
    await page.getByRole('button', { name: 'ادامه', exact: true }).click()
    await page.getByRole('heading', { name: 'کد گروه' }).waitFor()
    await page.getByLabel('کد گروه').fill(GROUP_CODE)
    await page.getByRole('button', { name: 'ادامه', exact: true }).click()
    await page.getByRole('heading', { name: 'تو کی هستی؟' }).waitFor()
    await page.locator('button.add-row').waitFor()
    await page.locator('button.add-row').click()
    await page.getByRole('heading', { name: 'پروفایل جدید' }).waitFor()
    await page.getByLabel('نام نمایشی').fill('Leila')
    await page.getByLabel('رمز پروفایل').fill('3456')
    await shoot(page, '06-new-profile-fa.png')
    await context.close()
  }
}

async function captureEnglishApp(seed) {
  const nimaId = seed.profiles.Nima.id
  {
    const { context, page } = await openLogged(PHONE, seed, 'Sara', 'en')
    await page.getByTestId('home-balance').waitFor()
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="home-balance"]')?.textContent?.includes('+50 T'),
    )
    await page.waitForFunction(() => document.querySelectorAll('article.pending-card').length === 3)
    await shoot(page, '08-home.png')

    // 17 Transfer sheet (From Sara → To Nima, 50 T, Lunch).
    await page.getByRole('button', { name: 'Transfer', exact: true }).click()
    let dialog = page.getByRole('dialog', { name: 'Transfer' })
    await dialog.waitFor()
    await dialog
      .getByRole('combobox', { name: /^From/ })
      .filter({ hasText: 'Sara (you)' })
      .waitFor()
    await dialog.getByRole('combobox', { name: /^To/ }).click()
    await page.getByRole('option', { name: 'Nima', exact: true }).click()
    await dialog.getByLabel('Amount').fill('50')
    await dialog.getByLabel('Note (optional)').fill('Lunch')
    await dialog.getByText('5/140').waitFor()
    await shoot(page, '17-transfer-sheet.png')
    await dialog.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })

    // 18 Transfer third-party (From Nima → To Sara, notice + Propose transfer).
    await page.getByRole('button', { name: 'Transfer', exact: true }).click()
    dialog = page.getByRole('dialog', { name: 'Transfer' })
    await dialog.waitFor()
    await dialog
      .getByRole('combobox', { name: /^From/ })
      .filter({ hasText: 'Sara (you)' })
      .waitFor()
    await dialog.getByRole('combobox', { name: /^From/ }).click()
    await page.getByRole('option', { name: 'Nima', exact: true }).click()
    await dialog.getByRole('combobox', { name: /^To/ }).click()
    await page.getByRole('option', { name: 'Sara (you)', exact: true }).click()
    await dialog.getByLabel('Amount').fill('50')
    await dialog.getByLabel('Note (optional)').fill('Lunch')
    await dialog.getByText(/Nima must confirm this transfer/).waitFor()
    await shoot(page, '18-transfer-thirdparty.png')
    await dialog.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })

    // 19 Request sheet (Request from Kian, 100 T, Taxi split).
    await page.getByRole('button', { name: 'Request', exact: true }).click()
    dialog = page.getByRole('dialog', { name: 'Request' })
    await dialog.waitFor()
    await dialog
      .getByRole('combobox', { name: /^Request from/ })
      .filter({ hasText: 'Kian' })
      .waitFor()
    await dialog.getByLabel('Amount').fill('100')
    await dialog.getByLabel('Note (optional)').fill('Taxi split')
    await dialog.getByText('10/140').waitFor()
    await shoot(page, '19-request-sheet.png')
    await dialog.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })

    // 29 Transfer sheet with the From select menu open (portal glass listbox).
    await page.getByRole('button', { name: 'Transfer', exact: true }).click()
    dialog = page.getByRole('dialog', { name: 'Transfer' })
    await dialog.waitFor()
    const fromCombobox = dialog.getByRole('combobox', { name: /^From/ })
    await fromCombobox.filter({ hasText: 'Sara (you)' }).waitFor()
    await fromCombobox.click()
    const listbox = page.getByRole('listbox')
    await listbox.waitFor()
    const listboxClass = (await listbox.getAttribute('class')) ?? ''
    if (!listboxClass.includes('glass-panel') || !listboxClass.includes('glass-menu')) {
      throw new Error(`29-select-menu-open: unexpected listbox class "${listboxClass}"`)
    }
    if ((await fromCombobox.getAttribute('aria-expanded')) !== 'true') {
      throw new Error('29-select-menu-open: From combobox did not report aria-expanded="true"')
    }
    if ((await dialog.locator('[role="listbox"]').count()) !== 0) {
      throw new Error(
        '29-select-menu-open: select menu should render in a portal outside the sheet',
      )
    }
    await page.getByRole('option', { name: 'Sara (you)', exact: true }).waitFor()
    await page.getByRole('option', { name: 'Nima', exact: true }).waitFor()
    await shoot(page, '29-select-menu-open.png')
    await page.keyboard.press('Escape')
    await listbox.waitFor({ state: 'detached' })
    await dialog.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })

    // 11 People (3 members incl. Sara).
    await page.getByRole('link', { name: 'People' }).click()
    await page.getByRole('heading', { name: 'People' }).waitFor()
    await page.getByText('2 others · relative to you').waitFor()
    await page.locator('a.row', { hasText: 'Nima' }).waitFor()
    await shoot(page, '11-people.png')

    // 12 Nima profile.
    await page.locator('a.row', { hasText: 'Nima' }).click()
    await page.getByRole('heading', { name: 'Nima' }).waitFor()
    await page.locator('.profile-hero').waitFor()
    await shoot(page, '12-profile-nima.png')

    // 14 History feed.
    await page.getByRole('link', { name: 'History' }).click()
    await page.getByRole('heading', { name: 'History' }).waitFor()
    await page.waitForFunction(() => document.querySelectorAll('button.feed-card').length === 7)
    await shoot(page, '14-history.png')

    // 15 Transaction detail for the confirmed 'Lunch' entry.
    await page.locator('button.feed-card', { hasText: 'Lunch' }).click()
    dialog = page.getByRole('dialog', { name: 'Transaction' })
    await dialog.waitFor()
    await dialog.getByText('Sara → Nima').waitFor()
    await dialog.getByText('Lunch', { exact: true }).waitFor()
    await shoot(page, '15-transaction-detail.png')
    await dialog.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })

    // 20 Settings.
    await page.getByRole('link', { name: 'Settings' }).click()
    await page.getByRole('heading', { name: 'Settings' }).waitFor()
    await shoot(page, '20-settings.png')

    // 21 Edit profile sheet.
    await page.locator('button.row-btn', { hasText: 'Edit profile' }).click()
    dialog = page.getByRole('dialog', { name: 'Edit profile' })
    await dialog.waitFor()
    await dialog.locator('#edit-profile-name').waitFor()
    await page.waitForFunction(
      () =>
        document.querySelector('#edit-profile-name')?.value === 'Sara' &&
        (document.querySelector('#edit-profile-card')?.value ?? '').length > 0,
    )
    await shoot(page, '21-edit-profile.png')
    await context.close()
  }

  // 10 Home offline (simulated after the initial load).
  {
    const { context, page } = await openLogged(PHONE, seed, 'Sara', 'en')
    await page.getByTestId('home-balance').waitFor()
    await page.waitForFunction(() => document.querySelectorAll('article.pending-card').length === 3)
    await context.setOffline(true)
    await page.locator('.offline-banner').waitFor()
    if (!(await page.getByRole('button', { name: 'Transfer', exact: true }).isDisabled())) {
      throw new Error('Transfer action was not disabled in offline state')
    }
    await shoot(page, '10-home-offline.png')
    await context.setOffline(false)
    await context.close()
  }

  // Desktop-framed comparison shots (EN Sara).
  {
    const { context, page } = await openLogged(DESKTOP, seed, 'Sara', 'en')
    await page.getByTestId('home-balance').waitFor()
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="home-balance"]')?.textContent?.includes('+50 T'),
    )
    await shoot(page, 'desktop-home.png')

    await page.goto(`${SERVER_URL}/settings`)
    await page.getByRole('heading', { name: 'Settings' }).waitFor()
    await shoot(page, 'desktop-settings.png')

    await page.goto(`${SERVER_URL}/people/${nimaId}`)
    await page.getByRole('heading', { name: 'Nima' }).waitFor()
    await page.locator('.profile-hero').waitFor()
    await shoot(page, 'desktop-profile.png')
    await context.close()
  }
}

async function capturePersianApp(seed) {
  const { context, page } = await openLogged(PHONE, seed, 'Sara', 'fa')
  await page.getByTestId('home-balance').waitFor()
  await page.waitForFunction(() => document.querySelectorAll('article.pending-card').length === 3)
  await shoot(page, '23-home-fa.png')

  await page.getByRole('link', { name: 'افراد' }).click()
  await page.getByRole('heading', { name: 'افراد' }).waitFor()
  await page.locator('a.row', { hasText: 'Nima' }).click()
  await page.getByRole('heading', { name: 'Nima' }).waitFor()
  await page.locator('.profile-hero').waitFor()
  await shoot(page, '13-profile-nima-fa.png')

  await page.getByRole('link', { name: 'تاریخچه' }).click()
  await page.getByRole('heading', { name: 'تاریخچه' }).waitFor()
  await page.waitForFunction(() => document.querySelectorAll('button.feed-card').length === 7)
  await page.locator('button.feed-card', { hasText: 'Lunch' }).click()
  let dialog = page.getByRole('dialog', { name: 'تراکنش' })
  await dialog.waitFor()
  await dialog.getByRole('button', { name: 'برگشت این تراکنش' }).click()
  dialog = page.getByRole('dialog', { name: 'برگشت تراکنش' })
  await dialog.waitFor()
  await dialog.locator('#reverse-note').waitFor()
  await dialog.getByText('۰/۱۴۰').waitFor()
  await shoot(page, '16-reverse-sheet-fa.png')

  await page.goto(`${SERVER_URL}/settings`)
  await page.getByRole('heading', { name: 'تنظیمات' }).waitFor()
  await shoot(page, '22-settings-fa.png')
  await context.close()
}

async function captureNewProfileAndQuietHome() {
  const context = await makeContext(PHONE)
  const page = await makePage(context, 'wizard-new-profile')

  await page.goto(`${SERVER_URL}/`)
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('heading', { name: 'Server address' }).waitFor()
  await page.getByLabel('Server URL').fill(SERVER_URL)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('heading', { name: 'Group code' }).waitFor()
  await page.getByLabel('Group code').fill(GROUP_CODE)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('heading', { name: 'Who are you?' }).waitFor()
  await page.locator('button.add-row').waitFor()
  await page.locator('button.add-row').click()
  await page.getByRole('heading', { name: 'New profile' }).waitFor()
  await page.getByLabel('Display name').fill('Leila')
  await page.getByLabel('Profile PIN').fill('3456')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('heading', { name: 'Photo and card' }).waitFor()
  await page.getByLabel('Bank card').fill('6037991234567890')
  await shoot(page, '07-photo-card.png')

  // Leila (4th profile, no transactions) finishes onboarding in English.
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await page.waitForURL('**/home')
  await page.getByTestId('home-balance').waitFor()
  await page.getByText('No requests or confirmations are waiting for you.').waitFor()

  // Switch to Persian for the quiet Home screenshot.
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('heading', { name: 'Settings' }).waitFor()
  await page.getByRole('button', { name: 'فارسی', exact: true }).click()
  await page.waitForFunction(() => document.documentElement.lang === 'fa')
  await page.getByRole('link', { name: 'خانه' }).click()
  await page.getByText('همه‌چیز مرتب است').waitFor()
  await shoot(page, '09-home-quiet-fa.png')
  await context.close()
}

async function captureGlassAndFontShots(seed) {
  // 24: fresh phone context with glass off in localStorage before first paint.
  {
    const { context, page } = await openLogged(PHONE, seed, 'Sara', 'en', '/home', { glass: 'off' })
    await page.getByTestId('home-balance').waitFor()
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="home-balance"]')?.textContent?.includes('+50 T'),
    )
    await page.waitForFunction(() => document.querySelectorAll('article.pending-card').length === 3)
    await assertGlassOff(page, '24-home-glass-off')
    await shoot(page, '24-home-glass-off.png')
    await context.close()
  }

  // 30: fresh FA RTL phone context with glass off in localStorage before first paint.
  {
    const { context, page } = await openLogged(PHONE, seed, 'Sara', 'fa', '/home', {
      glass: 'off',
    })
    await page.getByTestId('home-balance').waitFor()
    await page.waitForFunction(() => document.querySelectorAll('article.pending-card').length === 3)
    const state = await page.evaluate(() => ({
      glass: document.documentElement.dataset.glass ?? null,
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
    }))
    if (state.glass !== 'off' || state.lang !== 'fa' || state.dir !== 'rtl') {
      throw new Error(`30-home-fa-glass-off: unexpected state ${JSON.stringify(state)}`)
    }
    await assertGlassOff(page, '30-home-fa-glass-off')
    await shoot(page, '30-home-fa-glass-off.png')
    await context.close()
  }

  // 25: toggle Glass effects off via the Settings switch and verify persistence across reload.
  {
    const { context, page } = await openLogged(PHONE, seed, 'Sara', 'en', '/settings')
    await page.getByRole('heading', { name: 'Settings' }).waitFor()
    const glassSwitch = page.getByRole('switch', { name: 'Glass effects' })
    await glassSwitch.waitFor()
    await page.waitForFunction(() => document.documentElement.dataset.glass === 'on')
    if ((await glassSwitch.getAttribute('aria-checked')) !== 'true') {
      throw new Error('25-settings-glass-off: expected Glass effects switch initially checked')
    }
    await glassSwitch.click()
    await page.waitForFunction(() => document.documentElement.dataset.glass === 'off')
    if ((await glassSwitch.getAttribute('aria-checked')) !== 'false') {
      throw new Error('25-settings-glass-off: expected aria-checked="false" after toggle')
    }
    if ((await page.evaluate(() => localStorage.getItem('lotf.glass'))) !== 'off') {
      throw new Error('25-settings-glass-off: expected lotf.glass="off" in localStorage')
    }
    await page.reload()
    await page.getByRole('heading', { name: 'Settings' }).waitFor()
    const reloadedSwitch = page.getByRole('switch', { name: 'Glass effects' })
    await reloadedSwitch.waitFor()
    await page.waitForFunction(() => document.documentElement.dataset.glass === 'off')
    if ((await reloadedSwitch.getAttribute('aria-checked')) !== 'false') {
      throw new Error('25-settings-glass-off: expected switch to remain off after reload')
    }
    if ((await page.evaluate(() => localStorage.getItem('lotf.glass'))) !== 'off') {
      throw new Error('25-settings-glass-off: expected lotf.glass="off" to persist across reload')
    }
    await assertGlassOff(page, '25-settings-glass-off')
    await shoot(page, '25-settings-glass-off.png')
    await context.close()
  }

  // 26: desktop context with glass off in localStorage before first paint.
  {
    const { context, page } = await openLogged(DESKTOP, seed, 'Sara', 'en', '/home', {
      glass: 'off',
    })
    await page.getByTestId('home-balance').waitFor()
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="home-balance"]')?.textContent?.includes('+50 T'),
    )
    await assertGlassOff(page, '26-desktop-home-glass-off')
    await shoot(page, '26-desktop-home-glass-off.png')
    await context.close()
  }

  // 27–28: toggle System font in Settings, then reuse the context for FA Home.
  {
    const { context, page } = await openLogged(PHONE, seed, 'Sara', 'en', '/settings')
    await page.getByRole('heading', { name: 'Settings' }).waitFor()
    const systemFontButton = page.getByRole('button', { name: 'System font' })
    await systemFontButton.waitFor()
    await page.waitForFunction(() => document.documentElement.dataset.font === 'app')
    if ((await systemFontButton.getAttribute('aria-pressed')) !== 'false') {
      throw new Error('27-settings-system-font: expected System font initially unpressed')
    }
    await systemFontButton.click()
    await page.waitForFunction(() => document.documentElement.dataset.font === 'system')
    if ((await systemFontButton.getAttribute('aria-pressed')) !== 'true') {
      throw new Error('27-settings-system-font: expected System font aria-pressed="true"')
    }
    if ((await page.evaluate(() => localStorage.getItem('lotf.font'))) !== 'system') {
      throw new Error('27-settings-system-font: expected lotf.font="system" persisted')
    }
    await shoot(page, '27-settings-system-font.png')

    await page.getByRole('button', { name: 'فارسی', exact: true }).click()
    await page.waitForFunction(() => document.documentElement.lang === 'fa')
    await page.getByRole('link', { name: 'خانه' }).click()
    await page.getByTestId('home-balance').waitFor()
    await page.waitForFunction(() => document.querySelectorAll('article.pending-card').length === 3)
    const faState = await page.evaluate(() => ({
      font: document.documentElement.dataset.font ?? null,
      storedFont: localStorage.getItem('lotf.font'),
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
    }))
    if (
      faState.font !== 'system' ||
      faState.storedFont !== 'system' ||
      faState.lang !== 'fa' ||
      faState.dir !== 'rtl'
    ) {
      throw new Error(`28-home-system-font-fa: unexpected state ${JSON.stringify(faState)}`)
    }
    await shoot(page, '28-home-system-font-fa.png')

    // 31–32: back to EN with System font still on (3 members → People shows 2 rows).
    await page.getByRole('link', { name: 'تنظیمات' }).click()
    await page.getByRole('heading', { name: 'تنظیمات' }).waitFor()
    await page.getByRole('button', { name: 'English', exact: true }).click()
    await page.waitForFunction(() => document.documentElement.lang === 'en')
    await page.getByRole('link', { name: 'People' }).click()
    await page.getByRole('heading', { name: 'People' }).waitFor()
    await page.getByText('2 others · relative to you').waitFor()
    await page.locator('a.row', { hasText: 'Nima' }).waitFor()
    const peopleState = await page.evaluate(() => ({
      font: document.documentElement.dataset.font ?? null,
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      rows: document.querySelectorAll('a.row').length,
    }))
    if (
      peopleState.font !== 'system' ||
      peopleState.lang !== 'en' ||
      peopleState.dir !== 'ltr' ||
      peopleState.rows !== 2
    ) {
      throw new Error(`31-people-system-font: unexpected state ${JSON.stringify(peopleState)}`)
    }
    await shoot(page, '31-people-system-font.png')

    await page.getByRole('link', { name: 'History' }).click()
    await page.getByRole('heading', { name: 'History' }).waitFor()
    await page.waitForFunction(() => document.querySelectorAll('button.feed-card').length === 7)
    const historyState = await page.evaluate(() => ({
      font: document.documentElement.dataset.font ?? null,
      feeds: document.querySelectorAll('button.feed-card').length,
    }))
    if (historyState.font !== 'system' || historyState.feeds !== 7) {
      throw new Error(`32-history-system-font: unexpected state ${JSON.stringify(historyState)}`)
    }
    await shoot(page, '32-history-system-font.png')
    await context.close()
  }

  // 33: EN phone with glass off pre-paint; open Transfer + From select menu (opaque surfaces).
  {
    const { context, page } = await openLogged(PHONE, seed, 'Sara', 'en', '/home', {
      glass: 'off',
    })
    await page.getByTestId('home-balance').waitFor()
    await page.waitForFunction(() => document.querySelectorAll('article.pending-card').length === 3)
    await assertGlassOff(page, '33-transfer-menu-glass-off')
    await page.getByRole('button', { name: 'Transfer', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Transfer' })
    await dialog.waitFor()
    const fromCombobox = dialog.getByRole('combobox', { name: /^From/ })
    await fromCombobox.filter({ hasText: 'Sara (you)' }).waitFor()
    await fromCombobox.click()
    const listbox = page.getByRole('listbox')
    await listbox.waitFor()
    const listboxClass = (await listbox.getAttribute('class')) ?? ''
    if (!listboxClass.includes('glass-panel') || !listboxClass.includes('glass-menu')) {
      throw new Error(`33-transfer-menu-glass-off: unexpected listbox class "${listboxClass}"`)
    }
    if ((await fromCombobox.getAttribute('aria-expanded')) !== 'true') {
      throw new Error(
        '33-transfer-menu-glass-off: From combobox did not report aria-expanded="true"',
      )
    }
    if ((await dialog.locator('[role="listbox"]').count()) !== 0) {
      throw new Error(
        '33-transfer-menu-glass-off: select menu should render in a portal outside the sheet',
      )
    }
    await page.getByRole('option', { name: 'Kian', exact: true }).waitFor()
    await page.getByRole('option', { name: 'Nima', exact: true }).waitFor()
    await page.getByRole('option', { name: 'Sara (you)', exact: true }).waitFor()
    const surfaces = await page.evaluate(() => {
      const inspect = (element) => {
        if (!element) return null
        const style = getComputedStyle(element)
        return {
          background: style.backgroundColor,
          backgroundImage: style.backgroundImage,
          backdropFilter: style.backdropFilter,
          boxShadow: style.boxShadow,
        }
      }
      return {
        menu: inspect(document.querySelector('ul.glass-menu[role="listbox"]')),
        sheet: inspect(document.querySelector('.sheet')),
        header: inspect(document.querySelector('.app-head')),
      }
    })
    const alphaOf = (color) => {
      if (!color) return null
      if (color.startsWith('rgb(')) return 1
      const slash = color.indexOf('/')
      if (slash >= 0) {
        const value = Number(
          color
            .slice(slash + 1)
            .replace(')', '')
            .trim(),
        )
        return Number.isFinite(value) ? value : null
      }
      const parts = color.match(/[\d.]+/g)?.map(Number) ?? []
      if (parts.length >= 4) return parts[3]
      return parts.length === 3 ? 1 : null
    }
    for (const [name, surface] of Object.entries(surfaces)) {
      if (!surface) throw new Error(`33-transfer-menu-glass-off: missing ${name} surface`)
      if (alphaOf(surface.background) !== 1) {
        throw new Error(
          `33-transfer-menu-glass-off: ${name} background is not opaque (${surface.background})`,
        )
      }
      if (surface.backgroundImage !== 'none') {
        throw new Error(
          `33-transfer-menu-glass-off: ${name} still has a background image (${surface.backgroundImage})`,
        )
      }
      if (surface.backdropFilter !== 'none' && surface.backdropFilter !== '') {
        throw new Error(
          `33-transfer-menu-glass-off: ${name} still has backdrop-filter (${surface.backdropFilter})`,
        )
      }
      if (surface.boxShadow !== 'none') {
        throw new Error(
          `33-transfer-menu-glass-off: ${name} still has a box-shadow (${surface.boxShadow})`,
        )
      }
    }
    await shoot(page, '33-transfer-menu-glass-off.png')
    await context.close()
  }
}

async function main() {
  if (!existsSync(path.join(ROOT, 'node_modules/playwright'))) {
    throw new Error('Playwright is not installed. Run npm install first.')
  }
  await mkdir(OUT_DIR, { recursive: true })
  console.log(`Output: ${OUT_DIR}`)

  const startedAt = Date.now()
  await startStack()
  try {
    const seed = await seedData()
    browser = await chromium.launch({ headless: true })
    console.log('Capturing screenshots...')
    await captureWizard()
    await captureEnglishApp(seed)
    await capturePersianApp(seed)
    await captureGlassAndFontShots(seed)
    await captureNewProfileAndQuietHome()
    if (pageErrors.length > 0) {
      throw new Error(`Uncaught page errors during capture:\n${pageErrors.join('\n')}`)
    }
    console.log(`Done in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`)
  } finally {
    if (browser) await browser.close().catch(() => {})
    await cleanup()
  }
}

async function handleSignal(signal) {
  try {
    if (browser) await browser.close()
  } catch {
    // ignore
  }
  await cleanup()
  process.exit(signal === 'SIGINT' ? 130 : 143)
}
process.once('SIGINT', () => void handleSignal('SIGINT'))
process.once('SIGTERM', () => void handleSignal('SIGTERM'))

main().catch(async (error) => {
  console.error(
    `\nui-screenshots failed: ${error instanceof Error ? error.message : String(error)}`,
  )
  await cleanup()
  process.exitCode = 1
})
