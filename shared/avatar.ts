// Avatars are uploaded in small base64 chunks so flaky mobile networks can
// retry each request without re-sending the whole image.
export const AVATAR_CHUNK_CHARS = 2048
export const AVATAR_MAX_CHUNKS = 1024
