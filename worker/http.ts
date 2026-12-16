import type { Context, ErrorHandler } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { z } from 'zod'
import type { ApiErrorBody } from '../shared/types'
import type { AppEnv } from './context'
import { ApiError } from './errors'

export function errorResponse(
  c: Context,
  status: number,
  code: string,
  message?: string,
): Response {
  const body: ApiErrorBody = { error: { code, message: message ?? code } }
  return c.json(body, status as ContentfulStatusCode)
}

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof ApiError) {
    return errorResponse(c, err.status, err.code, err.message)
  }
  console.error('Unhandled worker error:', err)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Something went wrong')
}

export async function parseJson<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    throw new ApiError(400, 'INVALID_BODY', 'Request body must be JSON')
  }
  const result = schema.safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new ApiError(400, 'VALIDATION_ERROR', issue?.message ?? 'Invalid request body')
  }
  return result.data
}

export function clientIp(c: Context): string {
  return (
    c.req.header('cf-connecting-ip') ??
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    'local'
  )
}
