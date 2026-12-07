import fs from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

const catalog = JSON.parse(await fs.readFile("public/maps/catalog.json", "utf8"))
for (const world of catalog.worlds) {
  const file = path.join("public", world.manifestPath)
  const manifest = JSON.parse(await fs.readFile(file, "utf8"))
  const { width, height, minX, minZ } = manifest.bounds
  const size = manifest.tileSize
  const cols = width / 16, rows = height / 16
  if (![cols, rows, size / 16].every(Number.isInteger)) throw Error("Expected chunk-aligned map")
  const grid = new Uint8Array(cols * rows)
  for (const tile of manifest.tiles) {
    const { data, info } = await sharp(path.join("public", tile.srcPng || tile.src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    if (info.width !== size || info.height !== size || info.channels !== 4) throw Error(tile.src)
    for (let z = 0; z < size; z += 16) for (let x = 0; x < size; x += 16) {
      const cell = (tile.z - minZ + z) / 16 * cols + (tile.x - minX + x) / 16
      scan: for (let dz = 0; dz < 16; dz++) for (let dx = 0; dx < 16; dx++) {
        const p = ((z + dz) * size + x + dx) * 4
        if (data[p + 3] && (data[p] || data[p + 1] || data[p + 2])) {
          grid[cell] = 1
          break scan
        }
      }
    }
  }
  // Empty chunks surrounded by terrain are not part of the outside border.
  const queue = []
  function visit(i) { if (!grid[i]) { grid[i] = 2; queue.push(i) } }
  for (let x = 0; x < cols; x++) { visit(x); visit((rows - 1) * cols + x) }
  for (let z = 0; z < rows; z++) { visit(z * cols); visit(z * cols + cols - 1) }
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]
    if (p % cols) visit(p - 1)
    if (p % cols < cols - 1) visit(p + 1)
    if (p >= cols) visit(p - cols)
    if (p + cols < grid.length) visit(p + cols)
  }
  let d = ""
  for (let z = 0; z < rows; z++) for (let x = 0; x < cols;) {
    if (grid[z * cols + x] === 2) { x++; continue }
    const start = x++
    while (x < cols && grid[z * cols + x] !== 2) x++
    d += `M${start*16} ${z*16}H${x*16}v16H${start*16}z`
  }
  await fs.writeFile(path.join(path.dirname(file), "edge-mask.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" shape-rendering="crispEdges"><path fill="white" d="${d}"/></svg>\n`)
  manifest.edgeMask = world.manifestPath.replace(/manifest\.json$/, "edge-mask.svg")
  await fs.writeFile(file, JSON.stringify(manifest, null, 2) + "\n")
  console.log(world.id, queue.length, "exterior chunks")
}
