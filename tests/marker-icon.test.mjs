import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { spawnSync } from "node:child_process"
import test from "node:test"
import { getMarkerIconSource } from "../src/marker-icon.js"

test("the clipboard formatter makes a complete SVG a valid JSON marker field", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 16 16">\n<path fill="rgba(45, 45, 45, 255)" d="M1 2h1v1H1z"/>\n</svg>'
  const result = spawnSync(process.execPath, ["scripts/format-marker-icon.mjs"], {
    input: svg,
    encoding: "utf8"
  })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(JSON.parse(`{${result.stdout}}`).icon, svg)
})

test("empty and unsupported marker icon values fall back to the standard icon", () => {
  for (const value of [null, " ", "<div>Not an icon</div>", "https://example.com/icon.svg"]) {
    assert.equal(getMarkerIconSource(value, "#334455"), "")
  }
})

test("farm icons resolve to local SVGs and world farms stay visible at the maximum threshold", () => {
  const read = path => JSON.parse(readFileSync(path, "utf8"))
  const catalog = new Set(read("public/icons/minecraft/catalog.json").items.map(({ id }) => id))
  for (const path of ["public/maps/farms/season11/markers.json", "public/maps/build_2/season11/markers.json",
    "map-corrections/resources_1-season11/markers.json"]) {
    for (const marker of read(path).items.filter(marker => marker.type === "farm")) {
      if (marker.world === "farms") assert.equal(marker.weight, 10)
      const src = getMarkerIconSource(marker.icon)
      assert.match(src, /^\/icons\/minecraft\/[a-z0-9_]+\.svg$/)
      assert.ok(catalog.has(src.split("/").pop().slice(0, -4)))
      assert.match(readFileSync("public" + src, "utf8"), /<svg[^>]*>\s*<path /)
    }
  }
  for (const bad of ["/icons/minecraft/../outside.svg", "/icons/minecraft/a.svg?x", "//example.com/a.svg"]) {
    assert.equal(getMarkerIconSource(bad), "")
  }
})
