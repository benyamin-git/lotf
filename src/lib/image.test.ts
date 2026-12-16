import { afterEach, describe, expect, it, vi } from 'vitest'
import { AVATAR_INPUT_MAX_BYTES, AVATAR_INPUT_TYPES, downscaleImage, fitWithin } from './image'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('fitWithin', () => {
  it('keeps images that already fit', () => {
    expect(fitWithin(512, 512, 512)).toEqual({ width: 512, height: 512 })
    expect(fitWithin(100, 200, 512)).toEqual({ width: 100, height: 200 })
  })

  it('scales landscape and portrait images to the max box', () => {
    expect(fitWithin(1024, 768, 512)).toEqual({ width: 512, height: 384 })
    expect(fitWithin(600, 1200, 400)).toEqual({ width: 200, height: 400 })
    expect(fitWithin(4000, 1, 512)).toEqual({ width: 512, height: 1 })
  })

  it('returns zeros for invalid dimensions and exposes the input limits', () => {
    expect(fitWithin(0, 100, 512)).toEqual({ width: 0, height: 0 })
    expect(AVATAR_INPUT_MAX_BYTES).toBe(1_000_000)
    expect([...AVATAR_INPUT_TYPES]).toEqual(['image/jpeg', 'image/png', 'image/webp'])
  })
})

describe('downscaleImage', () => {
  it('draws to a resized canvas and encodes the requested type', async () => {
    const drawImage = vi.fn()
    const toBlob = vi.fn((callback: BlobCallback, type?: string) => {
      callback(new Blob(['small'], { type: type ?? 'image/webp' }))
    })
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage })),
      toBlob,
    } as unknown as HTMLCanvasElement
    const originalCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((
      tag: string,
      options?: ElementCreationOptions,
    ) => {
      if (tag === 'canvas') return fakeCanvas
      return originalCreateElement(tag, options)
    }) as typeof document.createElement)
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 1024, height: 768, close }),
    )

    const result = await downscaleImage(new Blob(['img'], { type: 'image/png' }), {
      max: 512,
      type: 'image/webp',
      quality: 0.82,
    })

    expect(fakeCanvas.width).toBe(512)
    expect(fakeCanvas.height).toBe(384)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 512, 384)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.82)
    expect(result.type).toBe('image/webp')
    expect(close).toHaveBeenCalled()
  })

  it('does not upscale small images', async () => {
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage: vi.fn() })),
      toBlob: vi.fn((callback: BlobCallback) => callback(new Blob(['x']))),
    } as unknown as HTMLCanvasElement
    const originalCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((
      tag: string,
      options?: ElementCreationOptions,
    ) => {
      if (tag === 'canvas') return fakeCanvas
      return originalCreateElement(tag, options)
    }) as typeof document.createElement)
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 120, height: 90, close: vi.fn() }),
    )
    await downscaleImage(new Blob(['img'], { type: 'image/png' }))
    expect(fakeCanvas.width).toBe(120)
    expect(fakeCanvas.height).toBe(90)
  })
})
