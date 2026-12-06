import assert from "node:assert/strict"
import test from "node:test"
import sharp from "sharp"
import { getPreviewBucket, loadShareContext, parseShareRequest, renderShareHtml, renderShareImage } from "../lib/share-preview.js"

test("nearby coordinates reuse the same preview bucket", () => {
  assert.deepEqual(getPreviewBucket(80, -620), { x: 128, z: -640 })
  assert.deepEqual(getPreviewBucket(90, -600), { x: 128, z: -640 })
  assert.notDeepEqual(getPreviewBucket(260, -620), getPreviewBucket(80, -620))
})

test("share route rejects invalid coordinates and ids", () => {
  assert.deepEqual(parseShareRequest({ world: "build_1", dimension: "end", x: "0", z: "-5" }), {
    worldId: "build_1", dimensionId: "end", x: 0, z: -5
  })
  assert.equal(parseShareRequest({ world: "../admin", dimension: "end", x: "0", z: "0" }), null)
  assert.equal(parseShareRequest({ world: "build_1", dimension: "end", x: "NaN", z: "0" }), null)
})

test("Vercel loads manifests from the public host, not its deployment alias", async () => {
  const previousFetch = globalThis.fetch
  const previousVercelUrl = process.env.VERCEL_URL
  const fetched = []
  process.env.VERCEL_URL = "protected-preview.vercel.app"
  globalThis.fetch = async (url) => {
    fetched.push(String(url))
    const payload = String(url).endsWith("catalog.json")
      ? { worlds: [{ id: "build_1", status: "active", manifestPath: "/maps/build_1/manifest.json", dimensions: [{ id: "overworld", enabled: true }] }] }
      : { bounds: { minX: 0, minZ: 0, width: 1024, height: 1024 }, tileSize: 1024, tiles: [] }
    return new Response(JSON.stringify(payload), { headers: { "content-type": "application/json" } })
  }

  try {
    const context = await loadShareContext(
      { world: "build_1", dimension: "overworld", x: "0", z: "0" },
      { headers: { host: "maps.foxes.my" } }
    )
    assert.equal(context.assetOrigin, "https://maps.foxes.my")
    assert.deepEqual(fetched, [
      "https://maps.foxes.my/maps/catalog.json",
      "https://maps.foxes.my/maps/build_1/manifest.json"
    ])
  } finally {
    globalThis.fetch = previousFetch
    if (previousVercelUrl === undefined) delete process.env.VERCEL_URL
    else process.env.VERCEL_URL = previousVercelUrl
  }
})

test("share context rejects an HTML response instead of parsing it as JSON", async () => {
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => new Response("<!doctype html>", {
    headers: { "content-type": "text/html" }
  })

  try {
    await assert.rejects(
      loadShareContext(
        { world: "build_1", dimension: "overworld", x: "-69", z: "12" },
        { headers: { host: "maps.foxes.my" } }
      ),
      /did not return JSON/
    )
  } finally {
    globalThis.fetch = previousFetch
  }
})

test("HTML exposes Discord JSON and rectangular image before browser redirect", () => {
  const context = {
    worldId: "build_1", dimensionId: "overworld", x: 80, z: -620,
    world: { shortLabel: "МП1" }, dimension: { label: "Верхний" },
    manifest: { generatedAt: "2026-10-05T12:00:00Z" }
  }
  const html = renderShareHtml({ headers: { host: "maps.foxes.my" }, query: {} }, context)
  const match = html.match(/<script id="discord:component-embed" type="application\/json">(.*?)<\/script>/)
  assert.ok(match)
  const embed = JSON.parse(match[1])
  assert.equal(embed.component.type, 17)
  assert.match(embed.component.components[0].content, /^### \[PepeMaps/)
  assert.equal(embed.component.components[1].items[0].media.url.includes("x=128&z=-640"), true)
  assert.match(embed.component.components[1].items[0].media.url, /v=2026-10-05T12%3A00%3A00Z-3/)
  assert.match(embed.component.components[0].content, /PepeLand/)
  assert.match(embed.component.components[2].content, /YarilaFox/)
  assert.match(html, /og:image:type" content="image\/webp"/)
  assert.match(html, /og:image:width" content="1600"/)
  assert.match(html, /og:image:height" content="840"/)
  assert.match(html, /window.location.replace\("https:\/\/maps.foxes.my\/build_1\?dimension=overworld&x=80&z=-620"\)/)
})

test("Discord heading accepts only a valid custom emoji token", (t) => {
  const configured = process.env.SHARE_DISCORD_EMOJI
  t.after(() => {
    if (configured === undefined) delete process.env.SHARE_DISCORD_EMOJI
    else process.env.SHARE_DISCORD_EMOJI = configured
  })
  const context = {
    worldId: "build_1", dimensionId: "overworld", x: 80, z: -620,
    world: { shortLabel: "МП1" }, dimension: { label: "Верхний" }, manifest: {}
  }
  const getHeading = () => {
    const html = renderShareHtml({ headers: { host: "maps.foxes.my" }, query: {} }, context)
    const payload = html.match(/<script id="discord:component-embed"[^>]*>(.*?)<\/script>/)[1]
    assert.ok(!payload.includes("<"))
    return JSON.parse(payload).component.components[0].content
  }
  for (const emoji of ["<:pepemaps:123456789012345678>", "<a:pepemaps:123456789012345678>"]) {
    process.env.SHARE_DISCORD_EMOJI = emoji
    assert.ok(getHeading().startsWith(`### ${emoji} [PepeMaps`))
  }
  process.env.SHARE_DISCORD_EMOJI = "not an emoji"
  assert.ok(getHeading().startsWith("### [PepeMaps"))
})

test("share preview doubles source pixels without changing their colors", async () => {
  const red = [224, 8, 17]
  const blue = [10, 21, 230]
  const pixels = Buffer.alloc(1024 * 1024 * 3)
  for (let z = 0; z < 1024; z++) {
    for (let x = 0; x < 1024; x++) {
      pixels.set((x + z) % 2 ? blue : red, (z * 1024 + x) * 3)
    }
  }
  const tile = await sharp(pixels, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toBuffer()
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(tile, { headers: { "content-type": "image/png" } })

  try {
    const image = await renderShareImage({
      worldId: "build_1", dimensionId: "overworld", x: 100, z: 100,
      manifest: {
        tileSize: 1024,
        bounds: { minX: 0, minZ: 0, width: 1024, height: 1024 },
        tiles: [{ x: 0, z: 0, src: "/maps/build_1/tiles/overworld/test.png" }]
      }
    })
    assert.equal((await sharp(image).metadata()).format, "webp")
    const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    assert.equal(info.width, 1600)
    assert.equal(info.height, 840)
    const pixel = (x, z) => [...data.subarray((z * info.width + x) * 3, (z * info.width + x + 1) * 3)]
    assert.deepEqual(pixel(0, 0), red)
    assert.deepEqual(pixel(1, 1), red)
    assert.deepEqual(pixel(2, 1), blue)
    assert.deepEqual(pixel(1, 2), blue)
    assert.deepEqual(pixel(1599, 839), red)
  } finally {
    globalThis.fetch = previousFetch
  }
})

test("season 11 share image loads tiles from its versioned map directory", async () => {
  const tile = await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "#e00000" }
  }).png().toBuffer()
  const previousFetch = globalThis.fetch
  const expectedPath = "https://maps.foxes.my/maps/build_1/season11/tiles/overworld/0_0_x0_z0.png"
  const fetched = []
  globalThis.fetch = async (url) => {
    fetched.push(String(url))
    if (String(url) !== expectedPath) return new Response("Not found", { status: 404 })
    return new Response(tile, { headers: { "content-type": "image/png" } })
  }

  try {
    const image = await renderShareImage({
      worldId: "build_1", dimensionId: "overworld", x: 100, z: 100,
      assetOrigin: "https://maps.foxes.my",
      manifest: {
        tileSize: 1024,
        bounds: { minX: 0, minZ: 0, width: 1024, height: 1024 },
        tiles: [{ x: 0, z: 0, src: "/maps/build_1/season11/tiles/overworld/0_0_x0_z0.png" }]
      }
    })
    const pixel = await sharp(image).extract({ left: 800, top: 420, width: 1, height: 1 }).raw().toBuffer()
    assert.deepEqual(fetched, [expectedPath])
    assert.ok(pixel[0] > 190 && pixel[1] < 40 && pixel[2] < 40)
  } finally {
    globalThis.fetch = previousFetch
  }
})
