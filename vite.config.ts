import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const base = process.env.WOLFGANG_BASE_PATH ?? '/'
if (base !== '/' && base !== '/play/wolfgang/') throw new Error('Unsupported Wolfgang base path')
const outDir = base === '/' ? 'dist' : 'dist-studio'
const canonical = base === '/' ? 'https://wolfgang.23moments.com/' : 'https://23moments.com/play/wolfgang/'

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const emulator = mode === 'emulator'
    const project = env.VITE_FIREBASE_PROJECT_ID
    const configured = !!(project && env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_APP_ID)
    const expected = process.env.WOLFGANG_EXPECTED_FIREBASE_PROJECT_ID
    if (!emulator && expected && (!configured || project !== expected)) {
        throw new Error('Wolfgang Firebase configuration must match the existing project')
    }
    const marker = emulator ? 'emulator' : configured ? 'release' : 'unconfigured'
    return {
        base,
        build: { outDir: emulator ? `${outDir}-emulator` : outDir },
        plugins: [react(), {
            name: 'wolfgang-release-canonical',
            transformIndexHtml: () => [
                { tag: 'link', attrs: { rel: 'canonical', href: canonical }, injectTo: 'head' },
                { tag: 'meta', attrs: { name: 'wolfgang-build', content: marker }, injectTo: 'head' },
                { tag: 'meta', attrs: { name: 'wolfgang-project', content: emulator ? 'demo-wolfgang' : project ?? '' }, injectTo: 'head' },
            ],
        }],
    }
})
