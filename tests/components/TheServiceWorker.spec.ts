import { afterEach, describe, expect, it, vi } from 'vitest'
import TheServiceWorker from '@/components/TheServiceWorker.vue'

// The component watches klipperReadyForGui, and Vue evaluates watchers while the
// instance is being constructed, so $store must already be reachable then.
Object.defineProperty(TheServiceWorker.prototype, '$store', {
    get: () => ({ state: { socket: { isConnected: true }, server: { klippy_state: 'ready' } } }),
    configurable: true,
})

const createWorker = (ready: boolean) => {
    // See MaterialsPanel.spec.ts for why this is constructed with `new` and typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const worker: any = new TheServiceWorker()
    Object.defineProperty(worker, 'klipperReadyForGui', { value: ready, writable: true })
    Object.defineProperty(worker, '$t', { value: (key: string) => key })
    worker.updateSW = vi.fn().mockResolvedValue(undefined)
    return worker
}

describe('TheServiceWorker update handling', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('reloads silently when an update arrives while disconnected', () => {
        const confirm = vi.fn()
        vi.stubGlobal('window', { confirm })
        const worker = createWorker(false)

        worker.onNeedRefresh()

        expect(confirm).not.toHaveBeenCalled()
        expect(worker.updateSW).toHaveBeenCalledWith(true)
    })

    it('asks first when connected, and reloads on OK', () => {
        const confirm = vi.fn().mockReturnValue(true)
        vi.stubGlobal('window', { confirm })
        const worker = createWorker(true)

        worker.onNeedRefresh()

        expect(confirm).toHaveBeenCalledOnce()
        expect(worker.updateSW).toHaveBeenCalledWith(true)
    })

    it('keeps the update pending on Cancel and does not ask again', () => {
        const confirm = vi.fn().mockReturnValue(false)
        vi.stubGlobal('window', { confirm })
        const worker = createWorker(true)

        worker.onNeedRefresh()
        worker.maybeApply()

        expect(confirm).toHaveBeenCalledOnce()
        expect(worker.updateSW).not.toHaveBeenCalled()
        expect(worker.pendingUpdate).toBe(true)
    })

    it('applies a dismissed update when the connection drops', () => {
        vi.stubGlobal('window', { confirm: vi.fn().mockReturnValue(false) })
        const worker = createWorker(true)
        worker.onNeedRefresh()

        worker.onReadyChange(false)

        expect(worker.updateSW).toHaveBeenCalledWith(true)
    })

    it('does nothing on a disconnect when no update is pending', () => {
        const worker = createWorker(true)

        worker.onReadyChange(false)

        expect(worker.updateSW).not.toHaveBeenCalled()
    })

    it('re-applies a newer build silently once a reload is already under way', () => {
        const confirm = vi.fn()
        vi.stubGlobal('window', { confirm })
        const worker = createWorker(true)
        worker.reloadInFlight = true

        worker.onNeedRefresh()

        expect(confirm).not.toHaveBeenCalled()
        expect(worker.updateSW).toHaveBeenCalledWith(true)
    })
})
