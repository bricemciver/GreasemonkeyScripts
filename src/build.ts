import { build } from 'vite'
import monkey from 'vite-plugin-monkey'
import type { MonkeyUserScript } from 'vite-plugin-monkey'
import { version } from '../package.json'
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { styleText } from 'node:util'
import chokidar from 'chokidar'

const isWatchMode = process.argv.includes('--watch') || process.argv.includes('-w')
const pluginsDir = path.resolve('./src/plugins')

// Manifests only contain type imports, so tsx can load them directly. The query string
// busts Node's module cache so edited manifests are picked up on watch-mode rebuilds.
async function loadManifest(pluginDir: string): Promise<MonkeyUserScript> {
  const url = pathToFileURL(path.join(pluginDir, 'manifest.ts'))
  url.searchParams.set('t', Date.now().toString())
  const mod: { manifest: () => MonkeyUserScript } = await import(url.href)
  return mod.manifest()
}

async function buildScripts() {
  const entries = await fs.readdir(pluginsDir, { withFileTypes: true })
  const plugins = entries.filter((entry) => entry.isDirectory()).map((entry) => path.join(pluginsDir, entry.name))
  await fs.rm(path.resolve('./dist'), { recursive: true, force: true })
  for (const plugin of plugins) {
    const name = path.basename(plugin)
    console.log(`Building plugin: ${name}`)
    const manifest = await loadManifest(plugin)
    await build({
      plugins: [
        monkey({
          entry: path.resolve(plugin, 'userscript.ts'),
          build: {
            fileName: `${name}.user.js`,
          },
          userscript: {
            ...manifest,
            version,
          },
        }) as any,
      ],
      build: {
        emptyOutDir: false,
      },
      logLevel: 'error',
    })
  }
}

await buildScripts()
if (isWatchMode) {
  console.log(styleText('blue', 'Watching for file changes...'))
  chokidar.watch(path.resolve('./src')).on('change', async () => {
    console.log(styleText('blue', 'File change detected. Rebuilding...'))
    await buildScripts()
  })
}
