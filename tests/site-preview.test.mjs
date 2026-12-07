import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import sharp from "sharp"

test("static site preview points to a 1200 x 630 PNG", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8")
  const head = html.replace(/<!--[\s\S]*?-->/g, "").match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1]
  assert.ok(head, "index.html must have a static head")

  const meta = new Map()
  for (const [tag] of head.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const attrs = Object.fromEntries(Array.from(
      tag.matchAll(/\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g),
      ([, name, doubleQuoted, singleQuoted, unquoted]) => [name.toLowerCase(), doubleQuoted ?? singleQuoted ?? unquoted]
    ))
    if (attrs.property && !meta.has(attrs.property)) meta.set(attrs.property, attrs.content)
  }

  assert.match(meta.get("og:title") ?? "", /\bPepeMaps\b/i)
  const image = meta.get("og:image")
  assert.ok(image, "og:image must be present")
  const origin = "https://maps.foxes.my"
  const { origin: imageOrigin, pathname } = new URL(image, origin)
  assert.equal(imageOrigin, origin)
  assert.equal(pathname, "/social/pepemaps-season-11.png")
  assert.equal(meta.get("og:image:width"), "1200")
  assert.equal(meta.get("og:image:height"), "630")

  const png = await readFile(new URL(`../public${pathname}`, import.meta.url))
  const { format, width, height } = await sharp(png).metadata()
  assert.deepEqual({ format, width, height }, { format: "png", width: 1200, height: 630 })
})
