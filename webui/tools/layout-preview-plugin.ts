import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { Plugin } from 'vite'

const exec = promisify(execFile)
const root = fileURLToPath(new URL('../../', import.meta.url))

/** Local dev only: a fixed, validated host-renderer command; no arbitrary paths. */
export function layoutPreviewPlugin(): Plugin {
  let queue: Promise<unknown> = Promise.resolve()
  const pending = new Map<string, Promise<string>>()
  return {
    name: 'inktag-layout-time-preview',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__layout-preview', (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        const fail = (code: number, error: string) => { res.statusCode = code; res.end(JSON.stringify({ error })) }
        const address = req.socket.remoteAddress
        const host = req.headers.host?.split(':')[0]
        if (req.method !== 'GET' || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address ?? '')
          || (!['127.0.0.1', 'localhost'].includes(host ?? '') && !req.headers.host?.startsWith('[::1]:'))
          || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)
          || (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(String(req.headers['sec-fetch-site'])))) {
          fail(403, 'C preview is available only to same-origin local development'); return
        }
        const params = new URL(req.url ?? '/', 'http://localhost').searchParams
        const args = ['revision', 'timestamp', 'weekStart', 'scale', 'variant'].map(key => params.get(key) ?? '')
        const [revision, timestamp, week, scale, variant] = args
        if (revision !== 'v1' || !/^\d{9,10}$/.test(timestamp!)
          || Number(timestamp) < 946684800 || Number(timestamp) > 4102444799
          || !['0', '1'].includes(week!) || !['auto', '100', '125', '150', '175', '200'].includes(scale!)
          || !['base', 'pro'].includes(variant!)) {
          fail(400, 'Invalid preview parameters'); return
        }
        const key = args.join(':')
        let job = pending.get(key)
        if (!job) {
          if (pending.size >= 8) { fail(429, 'C 预览队列已满，请稍后重试'); return }
          job = queue.then(async () => {
            const { stdout } = await exec('python', ['tools/emulator/render-preview-time.py', ...args],
              { cwd: root, timeout: 120_000, maxBuffer: 1024 * 1024, windowsHide: true })
            JSON.parse(stdout)
            return stdout
          })
          pending.set(key, job)
          queue = job.catch(() => undefined)
          void job.finally(() => pending.delete(key)).catch(() => undefined)
        }
        void job.then(result => res.end(result), error => {
          server.config.logger.error(`C preview failed: ${String(error)}`)
          fail(503, 'C 渲染失败，请检查本机 Python / Pillow / WSL GCC 及开发服务器日志；未使用旧快照替代。')
        })
      })
    },
  }
}
