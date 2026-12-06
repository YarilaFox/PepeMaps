import fs from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

const [pngDir, registryFile, languageFile, version] = process.argv.slice(2)
if (!version || !languageFile || !registryFile || !pngDir) {
  throw new Error("Usage: node scripts/generate-minecraft-icons.mjs <rendered PNG dir> <registries.json> <ru_ru.json> <game version>")
}
const readJson = async file => JSON.parse(await fs.readFile(file, "utf8"))
const registry = await readJson(registryFile)
const language = await readJson(languageFile)
const blocks = new Set(Object.keys(registry["minecraft:block"].entries))
const ids = new Set([...Object.keys(registry["minecraft:item"].entries), ...blocks])
const output = "public/icons/minecraft"
await fs.mkdir(output, { recursive: true })
const items = []
const missing = []

for (const key of [...ids].sort()) {
  const id = key.replace(/^minecraft:/, "")
  if (!/^[a-z0-9_]+$/.test(id)) throw new Error("Invalid registry ID: " + key)
  const source = path.join(pngDir, id + ".png")
  try { await fs.access(source) } catch (error) {
    if (error.code !== "ENOENT") throw error
    missing.push(id)
    continue
  }
  const { data, info: { width, height } } = await sharp(source).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  // Merge horizontal pixel runs by RGBA without flattening transparent edges.
  const shapes = new Map()
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width;) {
      const start = x
      const color = data.readUInt32BE(4 * (y * width + x++))
      while (x < width && data.readUInt32BE(4 * (y * width + x)) === color) x++
      if (!(color & 255)) continue
      if (!shapes.has(color)) shapes.set(color, [])
      shapes.get(color).push(`M${start} ${y}h${x-start}v1H${start}z`)
    }
  }
  if (!shapes.size) { missing.push(id); continue }
  const paths = [...shapes].map(([color, runs]) => {
    const hex = color.toString(16).padStart(8, "0")
    return `<path fill="#${hex.endsWith("ff") ? hex.slice(0, 6) : hex}" d="${runs.join("")}"/>`
  })
  await fs.writeFile(path.join(output, id + ".svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">${paths.join("")}</svg>\n`)
  const name = language["item.minecraft." + id] || language["block.minecraft." + id] || id
  items.push({ id, name, kind: blocks.has(key) ? "block" : "item" })
}
await fs.writeFile(path.join(output, "catalog.json"), JSON.stringify({ version, items }, null, 2) + "\n")
console.log(`Wrote ${items.length} icons; no visible render for ${missing.length} registry entries: ${missing.join(", ")}`)
