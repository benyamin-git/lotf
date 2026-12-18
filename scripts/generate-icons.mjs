import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

/* global Image, document */

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public', 'icons')
mkdirSync(outDir, { recursive: true })

const logo = readFileSync(join(root, 'public', 'logo.svg'), 'utf8')
const source = `data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}`

const targets = [
  { file: 'icon-192.png', size: 192, rounded: true, markRatio: 1 },
  { file: 'icon-512.png', size: 512, rounded: true, markRatio: 1 },
  { file: 'maskable-512.png', size: 512, rounded: false, markRatio: 0.8 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, markRatio: 1 },
]

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1 })

const markPng = await page.evaluate(async (src) => {
  const img = new Image(512, 512)
  img.src = src
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, 512, 512)
  // White mark on pure black: red channel is the coverage alpha.
  const image = ctx.getImageData(0, 0, 512, 512)
  for (let i = 0; i < image.data.length; i += 4) {
    const alpha = image.data[i]
    image.data[i] = image.data[i + 1] = image.data[i + 2] = 255
    image.data[i + 3] = alpha
  }
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL('image/png')
}, source)

for (const target of targets) {
  const radius = target.rounded ? Math.round(target.size * 0.22) : 0
  const mark = Math.round(target.size * target.markRatio)
  await page.setViewportSize({ width: target.size, height: target.size })
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}.tile{display:flex;align-items:center;justify-content:center;width:${target.size}px;height:${target.size}px;background:#000;border-radius:${radius}px}img{display:block;width:${mark}px;height:${mark}px}</style><div class="tile"><img src="${markPng}"></div>`,
  )
  writeFileSync(join(outDir, target.file), await page.screenshot({ omitBackground: true }))
  console.log(`generated ${target.file}`)
}

const foreground = Math.round(512 * 0.65)
await page.setViewportSize({ width: 512, height: 512 })
await page.setContent(
  `<style>html,body{margin:0;background:transparent}.tile{display:flex;align-items:center;justify-content:center;width:512px;height:512px}img{display:block;width:${foreground}px;height:${foreground}px}</style><div class="tile"><img src="${markPng}"></div>`,
)
writeFileSync(
  join(root, 'scripts', 'icon-foreground.png'),
  await page.screenshot({ omitBackground: true }),
)
console.log('generated scripts/icon-foreground.png')

await browser.close()
