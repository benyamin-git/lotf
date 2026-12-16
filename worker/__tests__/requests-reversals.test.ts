import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  AcceptRequestResponse,
  AuthProfileResponse,
  HistoryResponse,
  HomeResponse,
  OkResponse,
  PeopleResponse,
  ProfileDetailResponse,
  RequestDTO,
  RequestResponse,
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

async function home(token: string): Promise<HomeResponse> {
  const response = await api('/api/home', {}, token)
  expect(response.status).toBe(200)
  return jsonBody<HomeResponse>(response)
}

async function history(token: string): Promise<HistoryResponse> {
  const response = await api('/api/history', {}, token)
  expect(response.status).toBe(200)
  return jsonBody<HistoryResponse>(response)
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

async function createRequest(
  token: string,
  fromProfileId: string,
  amount: number,
  note = '',
): Promise<RequestDTO> {
  const response = await api(
    '/api/requests',
    { method: 'POST', body: JSON.stringify({ fromProfileId, amount, note }) },
    token,
  )
  expect(response.status).toBe(201)
  return (await jsonBody<RequestResponse>(response)).request
}

async function markRemoved(id: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE profiles SET removed_at = ?, card_number = NULL, avatar_key = NULL,
       avatar_updated_at = NULL, pin_salt = '', pin_hash = '' WHERE id = ?`,
  )
    .bind(new Date().toISOString(), id)
    .run()
}

describe('request lifecycle', () => {
  it('creates pending requests visible only to requester and target', async () => {
    const { sara, nima, kian, reza } = await setupGroup()
    const request = await createRequest(
      kian.profileToken,
      sara.profile.id,
      100,
      '  Concert ticket ',
    )
    expect(request).toMatchObject({
      amount: 100,
      note: 'Concert ticket',
      status: 'pending',
      resolvedAt: null,
      requester: { id: kian.profile.id, displayName: 'Kian', removed: false },
      from: { id: sara.profile.id, displayName: 'Sara', removed: false },
    })
    expect(typeof request.createdAt).toBe('string')

    for (const member of [sara, nima, kian, reza]) {
      expect((await home(member.profileToken)).balance).toBe(0)
    }
    expect((await history(sara.profileToken)).transactions).toHaveLength(0)

    const saraPending = (await home(sara.profileToken)).pending
    expect(saraPending).toHaveLength(1)
    expect(saraPending[0]).toMatchObject({
      kind: 'request_received',
      id: request.id,
      amount: 100,
      note: 'Concert ticket',
      profile: { id: kian.profile.id },
    })
    const kianPending = (await home(kian.profileToken)).pending
    expect(kianPending).toHaveLength(1)
    expect(kianPending[0]).toMatchObject({
      kind: 'request_sent',
      id: request.id,
      amount: 100,
      note: 'Concert ticket',
      profile: { id: sara.profile.id },
    })
    expect((await home(nima.profileToken)).pending).toHaveLength(0)
    expect((await home(reza.profileToken)).pending).toHaveLength(0)

    const noToken = await api('/api/requests', {
      method: 'POST',
      body: JSON.stringify({ fromProfileId: sara.profile.id, amount: 10 }),
    })
    expect(noToken.status).toBe(401)
  })

  it('declines requests only by the target and cancels only by the requester', async () => {
    const { sara, nima, kian, reza } = await setupGroup()

    const declined = await createRequest(kian.profileToken, sara.profile.id, 100)
    const requesterDecline = await api(
      `/api/requests/${declined.id}/decline`,
      { method: 'POST' },
      kian.profileToken,
    )
    expect(requesterDecline.status).toBe(403)
    const outsiderDecline = await api(
      `/api/requests/${declined.id}/decline`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(outsiderDecline.status).toBe(404)
    const requesterAccept = await api(
      `/api/requests/${declined.id}/accept`,
      { method: 'POST' },
      kian.profileToken,
    )
    expect(requesterAccept.status).toBe(403)
    const outsiderAccept = await api(
      `/api/requests/${declined.id}/accept`,
      { method: 'POST' },
      reza.profileToken,
    )
    expect(outsiderAccept.status).toBe(404)
    const decline = await api(
      `/api/requests/${declined.id}/decline`,
      { method: 'POST' },
      sara.profileToken,
    )
    expect(decline.status).toBe(200)
    expect(await jsonBody<OkResponse>(decline)).toEqual({ ok: true })
    expect((await home(sara.profileToken)).pending).toHaveLength(0)
    expect((await home(kian.profileToken)).pending).toHaveLength(0)
    expect((await history(sara.profileToken)).transactions).toHaveLength(0)
    const audit = await env.DB.prepare('SELECT status FROM requests WHERE id = ?')
      .bind(declined.id)
      .first<{ status: string }>()
    expect(audit?.status).toBe('declined')
    const lateAccept = await api(
      `/api/requests/${declined.id}/accept`,
      { method: 'POST' },
      sara.profileToken,
    )
    expect(lateAccept.status).toBe(409)

    const cancelled = await createRequest(kian.profileToken, sara.profile.id, 30)
    const targetCancel = await api(
      `/api/requests/${cancelled.id}/cancel`,
      { method: 'POST' },
      sara.profileToken,
    )
    expect(targetCancel.status).toBe(403)
    const cancel = await api(
      `/api/requests/${cancelled.id}/cancel`,
      { method: 'POST' },
      kian.profileToken,
    )
    expect(cancel.status).toBe(200)
    expect((await home(sara.profileToken)).pending).toHaveLength(0)
    expect((await home(kian.profileToken)).pending).toHaveLength(0)
    const cancelledAudit = await env.DB.prepare('SELECT status FROM requests WHERE id = ?')
      .bind(cancelled.id)
      .first<{ status: string }>()
    expect(cancelledAudit?.status).toBe('cancelled')
  })

  it('accepts atomically, creates the confirmed transaction and moves balances once', async () => {
    const { sara, nima, kian } = await setupGroup()
    const request = await createRequest(kian.profileToken, nima.profile.id, 50, 'Taxi')

    const accept = await api(
      `/api/requests/${request.id}/accept`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(accept.status).toBe(200)
    const accepted = await jsonBody<AcceptRequestResponse>(accept)
    expect(accepted.request).toMatchObject({ id: request.id, status: 'accepted' })
    expect(typeof accepted.request.resolvedAt).toBe('string')
    expect(accepted.transaction).toMatchObject({
      from: { id: nima.profile.id },
      to: { id: kian.profile.id },
      amount: 50,
      note: 'Taxi',
      recordedBy: { id: nima.profile.id },
      confirmedBy: { id: nima.profile.id },
      reversesTransactionId: null,
      reversedByTransactionId: null,
      reversible: true,
    })
    expect(accepted.transaction.confirmedAt).not.toBeNull()

    const link = await env.DB.prepare('SELECT request_id FROM transactions WHERE id = ?')
      .bind(accepted.transaction.id)
      .first<{ request_id: string }>()
    expect(link?.request_id).toBe(request.id)

    expect((await home(sara.profileToken)).balance).toBe(0)
    expect((await home(nima.profileToken)).balance).toBe(-50)
    expect((await home(kian.profileToken)).balance).toBe(50)
    expect((await home(sara.profileToken)).pending).toHaveLength(0)
    expect((await home(nima.profileToken)).pending).toHaveLength(0)
    expect((await home(kian.profileToken)).pending).toHaveLength(0)
    expect((await history(sara.profileToken)).transactions.map((t) => t.id)).toEqual([
      accepted.transaction.id,
    ])

    for (const action of ['accept', 'decline']) {
      const again = await api(
        `/api/requests/${request.id}/${action}`,
        { method: 'POST' },
        nima.profileToken,
      )
      expect(again.status).toBe(409)
      expect((await errorOf(again)).code).toBe('ALREADY_RESOLVED')
    }
  })

  it('prevents a concurrent double accept', async () => {
    const { nima, kian } = await setupGroup()
    const request = await createRequest(kian.profileToken, nima.profile.id, 70)
    const [first, second] = await Promise.all([
      api(`/api/requests/${request.id}/accept`, { method: 'POST' }, nima.profileToken),
      api(`/api/requests/${request.id}/accept`, { method: 'POST' }, nima.profileToken),
    ])
    expect([first.status, second.status].sort()).toEqual([200, 409])
    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM transactions WHERE request_id = ? AND status = 'confirmed'",
    )
      .bind(request.id)
      .first<{ count: number }>()
    expect(count?.count).toBe(1)
    expect((await home(nima.profileToken)).balance).toBe(-70)
    expect((await home(kian.profileToken)).balance).toBe(70)
  })

  it('validates request bodies and hides requests involving removed profiles', async () => {
    const { sara, nima, kian } = await setupGroup()
    const invalidBodies = [
      { fromProfileId: kian.profile.id, amount: 10 },
      { fromProfileId: sara.profile.id, amount: 0 },
      { fromProfileId: sara.profile.id, amount: -5 },
      { fromProfileId: sara.profile.id, amount: 1.5 },
      { fromProfileId: sara.profile.id, amount: 10, note: 'x'.repeat(141) },
      { fromProfileId: 'missing', amount: 10 },
      { fromProfileId: '', amount: 10 },
    ]
    for (const body of invalidBodies) {
      const response = await api(
        '/api/requests',
        { method: 'POST', body: JSON.stringify(body) },
        kian.profileToken,
      )
      expect(response.status, JSON.stringify(body)).toBe(400)
    }

    const removedTarget = await createRequest(kian.profileToken, sara.profile.id, 20)
    await markRemoved(sara.profile.id)
    expect((await home(kian.profileToken)).pending).toHaveLength(0)
    const removal = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM requests WHERE id = ? AND status = ?',
    )
      .bind(removedTarget.id, 'pending')
      .first<{ count: number }>()
    expect(removal?.count).toBe(1)
    const acceptByRemoved = await api(
      `/api/requests/${removedTarget.id}/accept`,
      { method: 'POST' },
      sara.profileToken,
    )
    expect(acceptByRemoved.status).toBe(401)
    const acceptWithRemovedParty = await api(
      `/api/requests/${removedTarget.id}/accept`,
      { method: 'POST' },
      kian.profileToken,
    )
    expect(acceptWithRemovedParty.status).toBe(409)
    expect((await errorOf(acceptWithRemovedParty)).code).toBe('CONFLICT')
    expect((await home(nima.profileToken)).pending).toHaveLength(0)
  })
})

describe('reversal rules', () => {
  async function setupOriginal(group: Group): Promise<TransactionDTO> {
    // Sara → Nima 200: Sara -200, Nima +200
    return recordTransfer(
      group.sara.profileToken,
      group.sara.profile.id,
      group.nima.profile.id,
      200,
      'Coffee',
    )
  }

  function postReversal(token: string, body: Record<string, unknown>): Promise<Response> {
    return api('/api/transactions', { method: 'POST', body: JSON.stringify(body) }, token)
  }

  it('proposes a pending third-party reversal, locks the original, and reopens on decline', async () => {
    const group = await setupGroup()
    const { sara, nima, kian } = group
    const tx = await setupOriginal(group)
    expect(tx.reversible).toBe(true)

    const proposal = await postReversal(kian.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: sara.profile.id,
      amount: 200,
      reversesTransactionId: tx.id,
    })
    expect(proposal.status).toBe(201)
    const pending = (await jsonBody<TransactionResponse>(proposal)).transaction
    expect(pending).toMatchObject({
      from: { id: nima.profile.id },
      to: { id: sara.profile.id },
      amount: 200,
      note: '',
      confirmedAt: null,
      confirmedBy: null,
      recordedBy: { id: kian.profile.id },
      reversesTransactionId: tx.id,
      reversedByTransactionId: null,
      reversible: false,
    })

    // Locked original
    const nimaDetail = await profileDetail(sara.profileToken, nima.profile.id)
    const originalInDetail = nimaDetail.history.find((item) => item.id === tx.id)
    expect(originalInDetail).toMatchObject({
      reversedByTransactionId: pending.id,
      reversible: false,
    })
    expect((await home(nima.profileToken)).balance).toBe(200)

    // Inbox
    const nimaPending = (await home(nima.profileToken)).pending
    expect(nimaPending[0]).toMatchObject({
      kind: 'transfer_confirm',
      id: pending.id,
      reversesTransactionId: tx.id,
    })
    expect((await home(kian.profileToken)).pending[0]).toMatchObject({
      kind: 'transfer_sent',
      id: pending.id,
      reversesTransactionId: tx.id,
    })

    // One active reversal per original
    const duplicate = await postReversal(sara.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: sara.profile.id,
      amount: 200,
      reversesTransactionId: tx.id,
    })
    expect(duplicate.status).toBe(409)
    expect((await errorOf(duplicate)).code).toBe('ALREADY_REVERSED')

    // Reversal entries cannot be reversed
    const reverseReversal = await postReversal(sara.profileToken, {
      fromProfileId: sara.profile.id,
      toProfileId: nima.profile.id,
      amount: 200,
      reversesTransactionId: pending.id,
    })
    expect(reverseReversal.status).toBe(409)
    expect((await errorOf(reverseReversal)).code).toBe('NOT_REVERSIBLE')

    // Decline reopens the original
    const decline = await api(
      `/api/transactions/${pending.id}/decline`,
      { method: 'POST' },
      nima.profileToken,
    )
    expect(decline.status).toBe(200)
    const reopened = await profileDetail(sara.profileToken, nima.profile.id)
    expect(reopened.history.find((item) => item.id === tx.id)).toMatchObject({
      reversedByTransactionId: null,
      reversible: true,
    })
    expect((await home(nima.profileToken)).pending).toHaveLength(0)
    expect((await home(kian.profileToken)).pending).toHaveLength(0)
    expect((await history(sara.profileToken)).transactions.map((t) => t.id)).toEqual([tx.id])

    // Re-propose: active profile is reversal from (Nima), so it confirms immediately.
    const confirmedProposal = await postReversal(nima.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: sara.profile.id,
      amount: 200,
      note: '  Wrong person  ',
      reversesTransactionId: tx.id,
    })
    expect(confirmedProposal.status).toBe(201)
    const reversal = (await jsonBody<TransactionResponse>(confirmedProposal)).transaction
    expect(reversal).toMatchObject({
      note: 'Wrong person',
      confirmedBy: { id: nima.profile.id },
      reversesTransactionId: tx.id,
      reversible: false,
    })
    expect(reversal.confirmedAt).not.toBeNull()
    expect((await home(sara.profileToken)).balance).toBe(0)
    expect((await home(nima.profileToken)).balance).toBe(0)

    const all = await history(kian.profileToken)
    expect(all.transactions.map((t) => t.id)).toEqual([reversal.id, tx.id])
    const lockedOriginal = all.transactions[1]!
    expect(lockedOriginal).toMatchObject({
      reversedByTransactionId: reversal.id,
      reversible: false,
    })

    // Confirmed reversal locks both entries permanently
    const afterConfirm = await postReversal(nima.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: sara.profile.id,
      amount: 200,
      reversesTransactionId: tx.id,
    })
    expect(afterConfirm.status).toBe(409)
    expect((await errorOf(afterConfirm)).code).toBe('ALREADY_REVERSED')
    const reverseReversalAgain = await postReversal(sara.profileToken, {
      fromProfileId: sara.profile.id,
      toProfileId: nima.profile.id,
      amount: 200,
      reversesTransactionId: reversal.id,
    })
    expect(reverseReversalAgain.status).toBe(409)
    expect((await errorOf(reverseReversalAgain)).code).toBe('NOT_REVERSIBLE')
  })

  it('allows an empty optional note, cancel reopening, and rejects invalid reversal shapes', async () => {
    const group = await setupGroup()
    const { sara, nima, kian, reza } = group
    const tx = await setupOriginal(group)

    const wrongDirection = await postReversal(sara.profileToken, {
      fromProfileId: sara.profile.id,
      toProfileId: nima.profile.id,
      amount: 200,
      reversesTransactionId: tx.id,
    })
    expect(wrongDirection.status).toBe(400)
    expect((await errorOf(wrongDirection)).code).toBe('INVALID_REVERSAL')

    const partial = await postReversal(sara.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: sara.profile.id,
      amount: 100,
      reversesTransactionId: tx.id,
    })
    expect(partial.status).toBe(400)
    expect((await errorOf(partial)).code).toBe('INVALID_REVERSAL')

    const wrongEndpoints = await postReversal(sara.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: kian.profile.id,
      amount: 200,
      reversesTransactionId: tx.id,
    })
    expect(wrongEndpoints.status).toBe(400)

    const missingOriginal = await postReversal(sara.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: sara.profile.id,
      amount: 200,
      reversesTransactionId: 'does-not-exist',
    })
    expect(missingOriginal.status).toBe(404)

    // Pending originals cannot be reversed
    const pendingOriginal = await api(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          fromProfileId: kian.profile.id,
          toProfileId: reza.profile.id,
          amount: 40,
        }),
      },
      sara.profileToken,
    )
    const pendingTx = (await jsonBody<TransactionResponse>(pendingOriginal)).transaction
    const reversePending = await postReversal(sara.profileToken, {
      fromProfileId: reza.profile.id,
      toProfileId: kian.profile.id,
      amount: 40,
      reversesTransactionId: pendingTx.id,
    })
    expect(reversePending.status).toBe(409)
    expect((await errorOf(reversePending)).code).toBe('NOT_REVERSIBLE')

    // Cancel a pending third-party reversal reopens the original
    const cancellationProposal = await postReversal(reza.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: sara.profile.id,
      amount: 200,
      reversesTransactionId: tx.id,
    })
    expect(cancellationProposal.status).toBe(201)
    const pending = (await jsonBody<TransactionResponse>(cancellationProposal)).transaction
    const cancel = await api(
      `/api/transactions/${pending.id}/cancel`,
      { method: 'POST' },
      reza.profileToken,
    )
    expect(cancel.status).toBe(200)
    const reopened = await profileDetail(sara.profileToken, nima.profile.id)
    expect(reopened.history.find((item) => item.id === tx.id)).toMatchObject({
      reversible: true,
      reversedByTransactionId: null,
    })

    // Empty optional note is stored as empty string; immediate reversal by Nima
    const withEmptyNote = await postReversal(nima.profileToken, {
      fromProfileId: nima.profile.id,
      toProfileId: sara.profile.id,
      amount: 200,
      note: '',
      reversesTransactionId: tx.id,
    })
    expect(withEmptyNote.status).toBe(201)
    const reversal = (await jsonBody<TransactionResponse>(withEmptyNote)).transaction
    expect(reversal.note).toBe('')
    expect(reversal.reversible).toBe(false)

    // Removed party blocks reversal of a later transaction
    const later = await recordTransfer(sara.profileToken, sara.profile.id, kian.profile.id, 25)
    await markRemoved(kian.profile.id)
    const removedParty = await postReversal(sara.profileToken, {
      fromProfileId: kian.profile.id,
      toProfileId: sara.profile.id,
      amount: 25,
      reversesTransactionId: later.id,
    })
    expect(removedParty.status).toBe(400)
    expect((await errorOf(removedParty)).code).toBe('INVALID_PROFILE')
  })
})

describe('removed profile read behavior', () => {
  it('hides removed members from lists but keeps neutral history and accounting', async () => {
    const group = await setupGroup()
    const { sara, nima, kian } = group
    await recordTransfer(sara.profileToken, sara.profile.id, nima.profile.id, 100)
    await recordTransfer(kian.profileToken, kian.profile.id, nima.profile.id, 50)
    await recordTransfer(nima.profileToken, nima.profile.id, kian.profile.id, 20)

    // Nima +130, Sara -100, Kian -30
    await markRemoved(nima.profile.id)

    const profilesResponse = await api('/api/profiles', {}, group.deviceToken)
    const listed = await jsonBody<{ profiles: Array<{ id: string }> }>(profilesResponse)
    expect(listed.profiles.map((p) => p.id)).not.toContain(nima.profile.id)

    const removedDetail = await api(`/api/profiles/${nima.profile.id}`, {}, sara.profileToken)
    expect(removedDetail.status).toBe(404)

    const saraPeople = await people(sara.profileToken)
    expect(saraPeople.memberCount).toBe(3)
    expect(saraPeople.members.map((m) => m.profile.id)).not.toContain(nima.profile.id)
    expect(saraPeople.members.find((m) => m.profile.id === sara.profile.id)?.balance).toBe(-100)
    expect(saraPeople.members.find((m) => m.profile.id === kian.profile.id)?.balance).toBe(-30)

    const allHistory = await history(sara.profileToken)
    expect(allHistory.transactions).toHaveLength(3)
    for (const tx of allHistory.transactions) {
      if (tx.from.id === nima.profile.id) {
        expect(tx.from).toEqual({
          id: nima.profile.id,
          displayName: null,
          removed: true,
          hasAvatar: false,
        })
      }
      if (tx.to.id === nima.profile.id) {
        expect(tx.to).toEqual({
          id: nima.profile.id,
          displayName: null,
          removed: true,
          hasAvatar: false,
        })
      }
    }

    const kianDetail = await profileDetail(sara.profileToken, kian.profile.id)
    expect(kianDetail.profile.balance).toBe(-30)
    expect(kianDetail.relations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          profile: { id: nima.profile.id, displayName: null, removed: true, hasAvatar: false },
          direction: 'owes',
          amount: 30,
        }),
      ]),
    )
    expect(kianDetail.history).toHaveLength(2)
    expect(
      kianDetail.history.every((tx) =>
        [tx.from, tx.to].every((ref) => ref.id !== nima.profile.id || ref.removed),
      ),
    ).toBe(true)

    // Undo removal restores the name and list presence.
    await env.DB.prepare('UPDATE profiles SET removed_at = NULL WHERE id = ?')
      .bind(nima.profile.id)
      .run()
    const restored = await people(sara.profileToken)
    expect(restored.memberCount).toBe(4)
    expect(restored.members.find((m) => m.profile.id === nima.profile.id)).toMatchObject({
      profile: { displayName: 'Nima', removed: false },
      balance: 130,
      viewerRelation: { direction: 'owed', amount: 100 },
    })
  })
})
