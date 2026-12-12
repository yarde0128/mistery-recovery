// Bundle the production entry and its local assets so the game also works on file://.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'

const read = path => readFileSync(path, 'utf8')
const mime = { '.woff': 'font/woff', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
function inline(path) {
  const type = mime[extname(path)]
  if (!type) throw new Error(`不支持的资源格式 ${path}`)
  return `data:${type};base64,${readFileSync(path).toString('base64')}`
}

const licenses = [
  'dist/fonts/noto-cjk-LICENSE.txt', 'node_modules/react/LICENSE',
  'node_modules/react-dom/LICENSE', 'node_modules/scheduler/LICENSE',
].map(read).join('\n')
const html = read('dist/index.html')
  .replace(/<link rel="icon"[^>]*href="([^"]+)"[^>]*>/, (_, src) =>
    `<link rel="icon" href="${inline(join('dist', src))}">`)
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, href) => {
    const file = join('dist', href)
    const css = read(file).replace(/url\(["']?(\.\.\/[^"')]+)["']?\)/g,
      (_, path) => `url(${inline(join(dirname(file), path))})`)
    return `<style>${css}</style>`
  })
  .replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, src) =>
    `<script type="module">${read(join('dist', src)).replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace('</body>', () => `<script type="text/plain" id="licenses">${licenses}</script>\n  </body>`)

if (/\b(?:src|href)="\.\.?\/|url\(\s*["']?\.\.?\//.test(html)) throw new Error('仍有未嵌入的本地资源')
const output = 'dist/ghost-domain-v1.3.html'
writeFileSync(output, html)
console.log(`已生成离线版 ${output}`)
