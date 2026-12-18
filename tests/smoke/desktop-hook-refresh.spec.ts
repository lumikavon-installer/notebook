import { mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { createServer } from 'vite'

test('reloads the desktop page when a TypeScript hook changes order', async ({ page }) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'notebook-hook-refresh-')))
  const dependencies = resolve('node_modules')
  let server: Awaited<ReturnType<typeof createServer>> | undefined
  try {
    await symlink(dependencies, join(root, 'node_modules'), 'junction')
    await writeFile(join(root, 'index.html'), '<div id="root"></div><script type="module" src="/main.tsx"></script>')
    await writeFile(join(root, 'main.tsx'), `
      import { createRoot } from 'react-dom/client'
      import { Workspace } from './Workspace'
      createRoot(document.getElementById('root')).render(<Workspace />)
    `)
    await writeFile(join(root, 'Workspace.tsx'), `
      import { useCatalog } from './useCatalog'
      export function Workspace() {
        return <p>{useCatalog()}</p>
      }
    `)
    const catalogHook = join(root, 'useCatalog.ts')
    await writeFile(catalogHook, `
      import { useEffect } from 'react'
      export function useCatalog() {
        useEffect(() => {}, [])
        return 'Initial catalog'
      }
    `)

    server = await createServer({
      root,
      cacheDir: join(root, '.vite'),
      configFile: resolve('vite.config.ts'),
      server: { port: 0, strictPort: false, fs: { allow: [root, dependencies] } },
    })
    await server.listen()
    const [url] = server.resolvedUrls?.local ?? []
    if (!url) throw new Error('Missing Vite dev server URL')
    const renderErrors: string[] = []
    page.on('pageerror', (error) => renderErrors.push(error.message))
    await page.goto(url)
    await expect(page.getByText('Initial catalog')).toBeVisible()

    await writeFile(catalogHook, `
      import { useEffect, useState } from 'react'
      export function useCatalog() {
        const [catalog] = useState('Updated catalog')
        useEffect(() => {}, [])
        return catalog
      }
    `)
    await expect.poll(async () => renderErrors[0] ?? await page.locator('#root').textContent()).toBe('Updated catalog')
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
