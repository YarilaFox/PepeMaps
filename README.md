# PepeMaps
<img width="2243" height="1173" alt="К3арта" src="https://github.com/user-attachments/assets/485d6b09-bbc0-42fa-a87d-b6a16cf8d8b9" />

An interactive Minecraft world map viewer with raster tiles, markers, and share previews.

This repository is a standalone extraction of PepeMaps. It includes original map tiles, not synthetic demo maps. The source-code license does not automatically cover map imagery or other third-party assets; see [ASSETS.md](ASSETS.md).

Design in Figma: https://www.figma.com/design/hZs9Gun9dYuosSadFUANpj/Design-PepeMaps-and-PepeGuessr?node-id=0-1&t=vAPk6Gn9ELMzfDq2-1

## Run locally

Requires Node.js 20 or newer.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. `npm test` runs the data and share-preview checks; `npm run build` creates the static site in `dist/`.

## Project layout

- `src/pepe-maps-site.jsx`: 2D map, layer selection, markers, controls, and share links.
- `public/maps/catalog.json`: available worlds and dimensions.
- `public/maps/<world>/manifest.json`: raster tile bounds and file references.
- `api/share.js` and `lib/share-preview.js`: share-page metadata and preview images on Vercel.
- `scripts/`: manifest and overview generators.

Raster tile URLs are taken from manifests. Keep the coordinate system and tile size consistent when replacing a map.
Season 11 overworld exports for MP1, MP2, Farms, and TZ live in the `season11/` directories of their respective worlds under `public/maps/`. Earlier assets remain untouched. Nether and End entries are disabled in the catalog until new exports are available.

## Map data and generation

The committed map assets reproduce the current PepeMaps data. The Minecraft world save is not included. See [assets and attribution](ASSETS.md) before reusing or publicly distributing any map image.

Regenerate an overview from the existing manifests with `npm run maps:overview`. To create a new manifest, pass explicit paths:

```sh
npm run maps:manifest -- --tiles-dir public/maps/<world>/tiles/overworld --out public/maps/<world>/manifest.json
```

Use `npm run maps:overview -- --world build_1 --world trade` to refresh only those worlds.

### Custom marker icons

Open `/icons/minecraft/index.html` on the running site to search the Java 26.3 inventory by Russian name or item ID and copy a marker field, for example `"icon": "/icons/minecraft/iron_ingot.svg"`. These files load on demand; the map does not download the catalog. Blocks without inventory renders are not listed.

The `icon` field in a marker's JSON accepts a complete SVG as a string. To copy a ready-to-paste JSON field from an SVG already in the Windows clipboard, run this from the project directory:

```powershell
Get-Clipboard -Raw | npm.cmd run --silent markers:icon | Set-Clipboard
```

Replace the existing `"icon": ""` field with the result, keeping any trailing comma. For an SVG file, run `npm run --silent markers:icon -- icon.svg` to print the field instead. Custom SVGs render as images, so use self-contained graphics.

## Deployment

The static viewer builds with Vite. `vercel.json` configures the optional `/s/...` share pages and `/api/share-image` preview endpoint. For preview links on another host, set the variables shown in `.env.example`. Do not commit real secrets or a private world save.

## From me

Честно, работая за PepeMaps я явно получил много опыта в работе с дизайном, и разработкой сайтов, было очень много проблем которых я в итоге решил, но почему я публикую его? Потому что считаю что я устал заниматься им. И не вижу смысла держать его закрытым. Если вы хотите что-то делать то делайте! Я не против, на самом деле это было бы классно, я не получил с этого проекта ни гроша, что кстати и было одной из причин этого.

## License

The PepeMaps application source code is offered under [Apache License 2.0](LICENSE). Copies and modified distributions must retain the license and relevant attribution from [NOTICE](NOTICE). This does not automatically license the map imagery, Minecraft worlds, player builds, server branding, or third-party content. See [ASSETS.md](ASSETS.md).
