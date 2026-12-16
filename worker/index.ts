import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { requireAny, requireDevice, requireProfile } from './authz'
import type { AppEnv } from './context'
import { errorHandler, errorResponse } from './http'
import {
  handleChangePin,
  handleCreateProfile,
  handleGetAvatar,
  handleListProfiles,
  handlePatchMe,
  handleUnlock,
  handleUnlockProfilePin,
  handleUploadAvatar,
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

app.post('/api/auth/unlock', handleUnlock)

app.get('/api/profiles', requireDevice, handleListProfiles)
app.post('/api/profiles', requireDevice, handleCreateProfile)
app.post('/api/profiles/:id/pin', requireDevice, handleUnlockProfilePin)
app.get('/api/profiles/:id/avatar', requireAny, handleGetAvatar)

app.put('/api/me/avatar', requireProfile, handleUploadAvatar)
app.patch('/api/me', requireProfile, handlePatchMe)
app.post('/api/me/pin', requireProfile, handleChangePin)

app.notFound((c) => errorResponse(c, 404, 'NOT_FOUND', 'Not found'))
app.onError(errorHandler)

export default app
