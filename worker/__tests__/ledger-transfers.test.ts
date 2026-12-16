import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  AuthProfileResponse,
  HistoryResponse,
  HomeResponse,
  OkResponse,
  PeopleResponse,
  ProfileDetailResponse,
  TransactionDTO,
  TransactionResponse,
} from '../../shared/types'
import { api, createProfile, errorOf, jsonBody, resetDb, unlock } from './helpers'

beforeEach(async () => {
  await resetDb()
})

interface Group {
  deviceToken: string
  sara: AuthProfileResponse
  nima: AuthProfileResponse
  kian: AuthProfileResponse
  reza: AuthProfileResponse
}

async function setupGroup(): Promise<Group> {
  const deviceToken = await unlock()
  const sara = await createProfile(deviceToken, 'Sara', '1111')
  const nima = await createProfile(deviceToken, 'Nima', '2222')
  const kian = await createProfile(deviceToken, 'Kian', '3333')
  const reza = await createProfile(deviceToken, 'Reza', '4444')
  return { deviceToken, sara, nima, kian, reza }
}

async function recordTransfer(
  token: string,
  fromProfileId: string,
  toProfileId: string,
  amount: number,
  note = '',
): Promise<TransactionDTO> {
  const response = await api(
    '/api/transactions',
    {
      method: 'POST',
      body: JSON.stringify({ fromProfileId, toProfileId, amount, note }),
    },
    token,
  )
  expect(response.status).toBe(201)
  return (await jsonBody<TransactionResponse>(response)).transaction
}

async function home(token: string): Promise<HomeResponse> {
  const response = await api('/api/home', {}, token)
  expect(response.status).toBe(200)
  return jsonBody<HomeResponse>(response)
}

async function people(token: string): Promise<PeopleResponse> {
  const response = await api('/api/people', {}, token)
  expect(response.status).toBe(200)
  return jsonBody<PeopleResponse>(response)
}

async function profileDetail(token: string, id: string): Promise<ProfileDetailResponse> {
  const response = await api(`/api/profiles/${id}`, {}, token)
  expect(response.status).toBe(200)
  return jsonBody<ProfileDetailResponse>(response)
}

async function history(token: string): Promise<HistoryResponse> {
  const response = await api('/api/history', {}, token)
  expect(response.status).toBe(200)
  return jsonBody<HistoryResponse>(response)
}

describe('ledger auth', () => {
  it('rejects missing, device and invalid tokens on ledger routes', async () => {
    const { deviceToken } = await setupGroup()
    const paths: Array<[string, string]> = [
      ['GET', '/api/home'],
      ['GET', '/api/people'],
      ['GET', '/api/profiles/x'],
      ['GET', '/api/history'],
      ['POST', '/api/transactions'],
      ['POST', '/api/transactions/x/confirm'],
      ['POST', '/api/transactions/x/decline'],
      ['POST', '/api/transactions/x/cancel'],
    ]
    for (const [method, path] of paths) {
      const noToken = await api(path, { method })
      expect(noToken.status, `${method} ${path} no token`).toBe(401)
      const device = await api(path, { method }, deviceToken)
      expect(device.status, `${method} ${path} device token`).toBe(401)
    }
  })
})

describe('immediate transfers and balances', () => {
  it('confirms a self-initiated transfer immediately and moves balances', async () => {
    const { sara, nima } = await setupGroup()
    const tx = await recordTransfer(
      sara.profileToken,
      sara.profile.id,
      nima.profile.id,
      200,
      '  Coffee  ',
    )
    expect(tx).toMatchObject({
      amount: 200,
      note: 'Coffee',
      from: { id: sara.profile.id, displayName: 'Sara', removed: false },
      to: { id: nima.profile.id, displayName: 'Nima', removed: false },
    })
    expect(tx.confirmedAt).not.toBeNull()
    expect(tx.recordedBy.id).toBe(sara.profile.id)
    expect(tx.confirmedBy?.id).toBe(sara.profile.id)
    expect(tx.reversesTransactionId).toBeNull()
    expect(tx.reversedByTransactionId).toBeNull()
    expect(tx.reversible).toBe(true)

    expect((await home(sara.profileToken)).balance).toBe(-200)
    expect((await home(nima.profileToken)).balance).toBe(200)

    const saraPeople = await people(sara.profileToken)
    expect(saraPeople.memberCount).toBe(4)
    expect(saraPeople.members.find((m) => m.profile.id === sara.profile.id)).toMatchObject({
      balance: -200,
      viewerRelation: null,
    })
    expect(saraPeople.members.find((m) => m.profile.id === nima.profile.id)).toMatchObject({
      balance: 200,
      viewerRelation: { direction: 'owed', amount: 200 },
    })

    const nimaPeople = await people(nima.profileToken)
    expect(nimaPeople.members.find((m) => m.profile.id === sara.profile.id)).toMatchObject({
      balance: -200,
      viewerRelation: { direction: 'owes', amount: 200 },
    })

    const list = await history(nima.profileToken)
    expect(list.transactions).toHaveLength(1)
    expect(list.transactions[0]?.id).toBe(tx.id)
  })

  it('validates amounts, notes, profiles and self-transfers', async () => {
    const { sara, nima } = await setupGroup()
    const invalidBodies: unknown[] = [
      { fromProfileId: sara.profile.id, toProfileId: sara.profile.id, amount: 10 },
      { fromProfileId: sara.profile.id, toProfileId: nima.profile.id, amount: 0 },
      { fromProfileId: sara.profile.id, toProfileId: nima.profile.id, amount: -5 },
      { fromProfileId: sara.profile.id, toProfileId: nima.profile.id, amount: 1.5 },
      {
        fromProfileId: sara.profile.id,
        toProfileId: nima.profile.id,
        amount: Number.MAX_SAFE_INTEGER + 1,
      },
      {
        fromProfileId: sara.profile.id,
        toProfileId: nima.profile.id,
        amount: 10,
        note: 'x'.repeat(141),
      },
      { fromProfileId: 'missing', toProfileId: nima.profile.id, amount: 10 },
      { fromProfileId: sara.profile.id, toProfileId: 'missing', amount: 10 },
      { fromProfileId: sara.profile.id, toProfileId: nima.profile.id },
    ]
    for (const body of invalidBodies) {
      const response = await api(
        '/api/transactions',
        { method: 'POST', body: JSON.stringify(body) },
        sara.profileToken,
      )
      expect(response.status, JSON.stringify(body)).toBe(400)
    }

    await env.DB.prepare('UPDATE profiles SET removed_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), nima.profile.id)
      .run()
    const removedTarget = await api(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          fromProfileId: sara.profile.id,
          toProfileId: nima.profile.id,
          amount: 10,
        }),
      },
      sara.profileToken,
    )
    expect(removedTarget.status).toBe(400)
  })
})

describe('third-party transfers and pending inbox', () => {
  it('is pending until From confirms; remains private and does not move balances', async () => {
    const { sara, nima, kian, reza } = await setupGroup()
    const tx = await recordTransfer(
      sara.profileToken,
      nima.profile.id,
      kian.profile.id,
      50,
      'Lunch',
    )
    expect(tx.confirmedAt).toBeNull()
    expect(tx.confirmedBy).toBeNull()
    expect(tx.recordedBy.id).toBe(sara.profile.id)
    expect(tx.reversible).toBe(false)

    for (const member of [sara, nima, kian, reza]) {
      expect((await home(member.profileToken)).balance).toBe(0)
    }
    expect((await history(sara.profileToken)).transactions).toHaveLength(0)

    const saraPending = (await home(sara.profileToken)).pending
    expect(saraPending).toHaveLength(1)
    expect(saraPending[0]).toMatchObject({
      kind: 'transfer_sent',
      id: tx.id,
      amount: 50,
      note: 'Lunch',
      from: { id: nima.profile.id },
      to: { id: kian.profile.id },
    })
    const nimaPending = (await home(nima.profileToken)).pending
    expect(nimaPending).toHaveLength(1)
    expect(nimaPending[0]).toMatchObject({ kind: 'transfer_confirm', id: tx.id })
    expect((await home(kian.profileToken)).pending).toHaveLength(0)
    expect((await home(reza.profileToken)).pending).toHaveLength(0)

    const forbiddenDecline = await api(
      `/api/transactions/${tx.id}/decline`,
      { method: 'POST' },
      sara.profileToken,
    )
    expect(forbiddenDecline.status).toBe(403)
    const uninvolvedConfirm = await api(
      `/api/transactions/${tx.id}/confirm`,
      { method: 'POST' },
      reza.profileToken,
    )
    expect(uninvolvedConfirm.status).toBe(404)
    const toConfirm = await api(
      `/api/transactions/${tx.id}/confirm`,
      { method: 'POST' },
      kian.profileToken,
    )
    expect(toConfirm.status).toBe(403)

    const confirm = await api(
      `/api/transactions/${tx.id}/confirm`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(confirm.status).toBe(200)
    const confirmed = await jsonBody<TransactionResponse>(confirm)
    expect(confirmed.transaction.confirmedAt).not.toBeNull()
    expect(confirmed.transaction.confirmedBy?.id).toBe(nima.profile.id)
    expect(confirmed.transaction.reversible).toBe(true)

    expect((await home(nima.profileToken)).balance).toBe(-50)
    expect((await home(kian.profileToken)).balance).toBe(50)
    expect((await home(sara.profileToken)).balance).toBe(0)
    expect((await home(sara.profileToken)).pending).toHaveLength(0)
    expect((await home(nima.profileToken)).pending).toHaveLength(0)
    expect((await history(reza.profileToken)).transactions.map((t) => t.id)).toEqual([tx.id])

    const again = await api(
      `/api/transactions/${tx.id}/confirm`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(again.status).toBe(409)
    expect((await errorOf(again)).code).toBe('ALREADY_RESOLVED')
  })

  it('declines and cancels pending transfers without moving balances', async () => {
    const { sara, nima, kian, reza } = await setupGroup()

    const declined = await recordTransfer(sara.profileToken, nima.profile.id, kian.profile.id, 70)
    const creatorDecline = await api(
      `/api/transactions/${declined.id}/decline`,
      { method: 'POST' },
      sara.profileToken,
    )
    expect(creatorDecline.status).toBe(403)
    const decline = await api(
      `/api/transactions/${declined.id}/decline`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(decline.status).toBe(200)
    expect(await jsonBody<OkResponse>(decline)).toEqual({ ok: true })
    expect((await home(sara.profileToken)).pending).toHaveLength(0)
    expect((await home(nima.profileToken)).pending).toHaveLength(0)
    expect((await history(reza.profileToken)).transactions).toHaveLength(0)
    for (const member of [sara, nima, kian]) {
      expect((await home(member.profileToken)).balance).toBe(0)
    }
    const auditRow = await env.DB.prepare('SELECT status FROM transactions WHERE id = ?')
      .bind(declined.id)
      .first<{ status: string }>()
    expect(auditRow?.status).toBe('declined')
    const lateConfirm = await api(
      `/api/transactions/${declined.id}/confirm`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(lateConfirm.status).toBe(409)

    const cancelled = await recordTransfer(sara.profileToken, nima.profile.id, kian.profile.id, 30)
    const fromCancel = await api(
      `/api/transactions/${cancelled.id}/cancel`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(fromCancel.status).toBe(403)
    const cancel = await api(
      `/api/transactions/${cancelled.id}/cancel`,
      { method: 'POST' },
      sara.profileToken,
    )
    expect(cancel.status).toBe(200)
    expect(await jsonBody<OkResponse>(cancel)).toEqual({ ok: true })
    expect((await home(sara.profileToken)).pending).toHaveLength(0)
    expect((await home(nima.profileToken)).pending).toHaveLength(0)
    const cancelledRow = await env.DB.prepare('SELECT status FROM transactions WHERE id = ?')
      .bind(cancelled.id)
      .first<{ status: string }>()
    expect(cancelledRow?.status).toBe('cancelled')
  })

  it('prevents concurrent double resolution', async () => {
    const { sara, nima, kian } = await setupGroup()
    const tx = await recordTransfer(sara.profileToken, nima.profile.id, kian.profile.id, 40)
    const [first, second] = await Promise.all([
      api(`/api/transactions/${tx.id}/confirm`, { method: 'POST' }, nima.profileToken),
      api(`/api/transactions/${tx.id}/confirm`, { method: 'POST' }, nima.profileToken),
    ])
    expect([first.status, second.status].sort()).toEqual([200, 409])

    const other = await recordTransfer(sara.profileToken, nima.profile.id, kian.profile.id, 25)
    const [confirmRes, cancelRes] = await Promise.all([
      api(`/api/transactions/${other.id}/confirm`, { method: 'POST' }, nima.profileToken),
      api(`/api/transactions/${other.id}/cancel`, { method: 'POST' }, sara.profileToken),
    ])
    expect([confirmRes.status, cancelRes.status].sort()).toEqual([200, 409])
  })
})

describe('people, profile detail and history reads', () => {
  it('computes overall balances, pairwise viewer relations and profile relations', async () => {
    const { sara, nima, kian, reza } = await setupGroup()
    // Sara → Nima 200, Nima → Sara 50, Kian → Sara 30, Sara → Kian 10
    await recordTransfer(sara.profileToken, sara.profile.id, nima.profile.id, 200)
    await recordTransfer(nima.profileToken, nima.profile.id, sara.profile.id, 50)
    await recordTransfer(kian.profileToken, kian.profile.id, sara.profile.id, 30)
    await recordTransfer(sara.profileToken, sara.profile.id, kian.profile.id, 10)

    const saraPeople = await people(sara.profileToken)
    expect(saraPeople.memberCount).toBe(4)
    const byId = (response: PeopleResponse, id: string) =>
      response.members.find((member) => member.profile.id === id)
    expect(byId(saraPeople, sara.profile.id)).toMatchObject({
      balance: -130,
      viewerRelation: null,
    })
    expect(byId(saraPeople, nima.profile.id)).toMatchObject({
      balance: 150,
      viewerRelation: { direction: 'owed', amount: 150 },
    })
    expect(byId(saraPeople, kian.profile.id)).toMatchObject({
      balance: -20,
      viewerRelation: { direction: 'owes', amount: 20 },
    })
    expect(byId(saraPeople, reza.profile.id)).toMatchObject({
      balance: 0,
      viewerRelation: { direction: 'settled', amount: 0 },
    })
    expect(saraPeople.members.every((m) => m.profile.removed === false)).toBe(true)
    expect(saraPeople.members.every((m) => typeof m.profile.hasAvatar === 'boolean')).toBe(true)

    const nimaPeople = await people(nima.profileToken)
    expect(byId(nimaPeople, sara.profile.id)).toMatchObject({
      balance: -130,
      viewerRelation: { direction: 'owes', amount: 150 },
    })
    expect(byId(nimaPeople, kian.profile.id)).toMatchObject({
      balance: -20,
      viewerRelation: { direction: 'settled', amount: 0 },
    })

    const nimaDetail = await profileDetail(sara.profileToken, nima.profile.id)
    expect(nimaDetail.profile).toMatchObject({
      id: nima.profile.id,
      displayName: 'Nima',
      removed: false,
      balance: 150,
    })
    expect(nimaDetail.relations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          profile: expect.objectContaining({ id: sara.profile.id }),
          direction: 'owed',
          amount: 150,
        }),
        expect.objectContaining({
          profile: expect.objectContaining({ id: kian.profile.id }),
          direction: 'settled',
          amount: 0,
        }),
      ]),
    )
    expect(nimaDetail.relations).toHaveLength(3)
    expect(nimaDetail.history).toHaveLength(2)
    expect(nimaDetail.history.every((t) => t.confirmedAt !== null)).toBe(true)
    expect(nimaDetail.history.flatMap((t) => [t.from.id, t.to.id])).toEqual(
      expect.arrayContaining([sara.profile.id, nima.profile.id]),
    )

    const saraDetail = await profileDetail(nima.profileToken, sara.profile.id)
    const saraRelations = Object.fromEntries(
      saraDetail.relations.map((relation) => [relation.profile.id, relation]),
    )
    expect(saraRelations[nima.profile.id]).toMatchObject({ direction: 'owes', amount: 150 })
    expect(saraRelations[kian.profile.id]).toMatchObject({ direction: 'owed', amount: 20 })
    expect(saraDetail.history).toHaveLength(4)

    const allHistory = await history(reza.profileToken)
    expect(allHistory.transactions).toHaveLength(4)
    expect(allHistory.transactions[0]?.amount).toBe(10)
    expect(allHistory.transactions[3]?.amount).toBe(200)
    expect(allHistory.transactions.every((t) => t.confirmedAt !== null)).toBe(true)
  })

  it('returns 404 for unknown profile detail', async () => {
    const { sara } = await setupGroup()
    const response = await api('/api/profiles/unknown-id', {}, sara.profileToken)
    expect(response.status).toBe(404)
    expect((await errorOf(response)).code).toBe('NOT_FOUND')
  })

  it('rejects pending transfers involving a removed profile', async () => {
    const { sara, nima, kian, reza } = await setupGroup()
    const tx = await recordTransfer(sara.profileToken, nima.profile.id, kian.profile.id, 60)
    await env.DB.prepare(
      'UPDATE profiles SET removed_at = ?, card_number = NULL, avatar_key = NULL, pin_salt = ?, pin_hash = ? WHERE id = ?',
    )
      .bind(new Date().toISOString(), '', '', kian.profile.id)
      .run()
    expect((await home(sara.profileToken)).pending).toHaveLength(0)
    expect((await home(nima.profileToken)).pending).toHaveLength(0)
    const confirm = await api(
      `/api/transactions/${tx.id}/confirm`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(confirm.status).toBe(409)
    expect((await home(reza.profileToken)).balance).toBe(0)
  })
})
