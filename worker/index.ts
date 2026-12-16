import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { requireAny, requireDevice, requireProfile } from './authz'
import type { AppEnv } from './context'
import { errorHandler, errorResponse } from './http'
import {
  handleCancelTransaction,
  handleConfirmTransaction,
  handleCreateTransaction,
  handleDeclineTransaction,
  handleHistory,
  handleHome,
  handlePeople,
  handleProfileDetail,
} from './routes/ledger'
import {
  handleAcceptRequest,
  handleCancelRequest,
  handleCreateRequest,
  handleDeclineRequest,
} from './requests'
import {
  handleChangePin,
  handleCompleteAvatarUpload,
  handleCreateProfile,
  handleGetAvatar,
  handleListProfiles,
  handlePatchMe,
  handleUnlock,
  handleUnlockProfilePin,
  handleUploadAvatar,
  handleUploadAvatarChunk,
  handleUploadAvatarJson,
} from './routes/profiles'

const app = new Hono<AppEnv>()

app.use(
  '/api/*',
  cors({
    origin: '*',
    allowHeaders: ['Authorization', 'Content-Type', 'Accept'],
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  }),
)

app.get('/api/health', (c) => c.json({ ok: true }))
app.post('/api/health', async (c) => {
  const maxBytes = 2_000_000
  const declared = Number(c.req.header('content-length') ?? '0')
  if (declared > maxBytes) return c.json({ ok: false, error: 'TOO_LARGE' }, 413)
  const body = await c.req.text()
  if (body.length > maxBytes) return c.json({ ok: false, error: 'TOO_LARGE' }, 413)
  return c.json({ ok: true, bytes: body.length })
})

app.post('/api/auth/unlock', handleUnlock)

app.get('/api/profiles', requireDevice, handleListProfiles)
app.post('/api/profiles', requireDevice, handleCreateProfile)
app.post('/api/profiles/:id/pin', requireDevice, handleUnlockProfilePin)
app.get('/api/profiles/:id/avatar', requireAny, handleGetAvatar)

app.put('/api/me/avatar', requireProfile, handleUploadAvatar)
app.post('/api/me/avatar', requireProfile, handleUploadAvatarJson)
app.post('/api/me/avatar/chunk', requireProfile, handleUploadAvatarChunk)
app.post('/api/me/avatar/complete', requireProfile, handleCompleteAvatarUpload)
app.patch('/api/me', requireProfile, handlePatchMe)
app.post('/api/me/pin', requireProfile, handleChangePin)

app.get('/api/home', requireProfile, handleHome)
app.get('/api/people', requireProfile, handlePeople)
app.get('/api/profiles/:id', requireProfile, handleProfileDetail)
app.get('/api/history', requireProfile, handleHistory)
app.post('/api/transactions', requireProfile, handleCreateTransaction)
app.post('/api/transactions/:id/confirm', requireProfile, handleConfirmTransaction)
app.post('/api/transactions/:id/decline', requireProfile, handleDeclineTransaction)
app.post('/api/transactions/:id/cancel', requireProfile, handleCancelTransaction)

app.post('/api/requests', requireProfile, handleCreateRequest)
app.post('/api/requests/:id/accept', requireProfile, handleAcceptRequest)
app.post('/api/requests/:id/decline', requireProfile, handleDeclineRequest)
app.post('/api/requests/:id/cancel', requireProfile, handleCancelRequest)

app.notFound((c) => errorResponse(c, 404, 'NOT_FOUND', 'Not found'))
app.onError(errorHandler)

export default app
