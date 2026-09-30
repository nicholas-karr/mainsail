import { describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import TheToolheadMountDialog from '@/components/dialogs/TheToolheadMountDialog.vue'

const awaiting = (overrides: Record<string, unknown> = {}) => ({
    toolhead: 'syringe',
    material: 'bio',
    reason: 'unmounted',
    remove: 'pla',
    since: 0,
    ...overrides,
})

// The dialog watches awaiting_mount, and Vue evaluates watchers while the
// instance is being constructed, so $store must already be reachable then.
// It is therefore provided on the prototype and swapped per test.
let currentStore: unknown = null
let currentSocket: unknown = null
Object.defineProperty(TheToolheadMountDialog.prototype, '$store', { get: () => currentStore, configurable: true })
Object.defineProperty(TheToolheadMountDialog.prototype, '$socket', { get: () => currentSocket, configurable: true })
Object.defineProperty(TheToolheadMountDialog.prototype, '$t', {
    value: (key: string, args?: Record<string, unknown>) => (args ? `${key}${JSON.stringify(args)}` : key),
    configurable: true,
})

const createDialog = (
    awaitingMount: Record<string, unknown> | null,
    emitAndWait: ReturnType<typeof vi.fn> = vi.fn().mockResolvedValue({})
) => {
    currentStore = {
        state: {
            printer: {
                toolheads: {
                    docks: ['gel', null, null],
                    toolheads: {
                        pla: { display_name: 'PLA head', follows_mcu: false },
                        syringe: { display_name: 'Syringe', follows_mcu: false },
                        usb: { display_name: 'USB head', follows_mcu: true },
                    },
                    awaiting_mount: awaitingMount,
                },
                materials: { materials: { bio: { display_name: 'Bio ink' } } },
            },
        },
    }
    currentSocket = { emitAndWait }
    // See MaterialsPanel.spec.ts for why this is constructed with `new` and typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dialog: any = new TheToolheadMountDialog()
    return dialog
}

describe('TheToolheadMountDialog visibility and text', () => {
    it('shows only while a mount is awaited', () => {
        expect(createDialog(null).showDialog).toBe(false)
        expect(createDialog(awaiting()).showDialog).toBe(true)
    })

    it('names the head and the material it is needed for', () => {
        const dialog = createDialog(awaiting())
        expect(dialog.neededText).toBe('ToolheadMount.NeededFor{"name":"Syringe","material":"Bio ink"}')
        expect(createDialog(awaiting({ material: null })).neededText).toBe('ToolheadMount.Needed{"name":"Syringe"}')
    })

    it('asks about the head that has to come off, and only then', () => {
        expect(createDialog(awaiting()).removeName).toBe('PLA head')
        expect(createDialog(awaiting({ remove: null })).removeName).toBe('')
    })

    it('offers the free docks as places for the removed head', () => {
        expect(createDialog(awaiting()).freeDocks).toEqual([2, 3])
    })

    it('does not offer disconnected for a head that follows an MCU', () => {
        expect(createDialog(awaiting({ remove: 'usb' })).removeFollowsMcu).toBe(true)
        expect(createDialog(awaiting()).removeFollowsMcu).toBe(false)
    })
})

describe('TheToolheadMountDialog answers', () => {
    it('confirms with the default: the removed head is unmounted', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const dialog = createDialog(awaiting(), emitAndWait)
        await dialog.confirm()
        expect(emitAndWait).toHaveBeenCalledWith('printer.toolheads.confirm_mount', { removed_state: 'unmounted' })
        expect(dialog.loadingConfirm).toBe(false)
    })

    it('reports where the removed head went when it was docked', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const dialog = createDialog(awaiting(), emitAndWait)
        dialog.removedChoice = 'docked:3'
        await dialog.confirm()
        expect(emitAndWait).toHaveBeenCalledWith('printer.toolheads.confirm_mount', {
            removed_state: 'docked',
            removed_dock: 3,
        })
    })

    it('sends no removed head information when nothing had to come off', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const dialog = createDialog(awaiting({ remove: null }), emitAndWait)
        await dialog.confirm()
        expect(emitAndWait).toHaveBeenCalledWith('printer.toolheads.confirm_mount', {})
    })

    it('cancels through the cancel endpoint', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const dialog = createDialog(awaiting(), emitAndWait)
        await dialog.cancel()
        expect(emitAndWait).toHaveBeenCalledWith('printer.toolheads.cancel_mount')
    })

    it('shows the server error and stops the spinner when confirming is refused', async () => {
        const emitAndWait = vi.fn().mockRejectedValue({ message: 'Dock 2 is occupied by Gel head' })
        const toastError = vi.fn()
        const original = (Vue as unknown as { $toast?: unknown }).$toast
        ;(Vue as unknown as { $toast: { error: typeof toastError } }).$toast = { error: toastError }
        const dialog = createDialog(awaiting(), emitAndWait)
        dialog.removedChoice = 'docked:2'

        await dialog.confirm()

        expect(toastError).toHaveBeenCalledWith('Dock 2 is occupied by Gel head')
        expect(dialog.loadingConfirm).toBe(false)
        ;(Vue as unknown as { $toast?: unknown }).$toast = original
    })

    it('goes back to the safe default when a new request arrives', () => {
        const dialog = createDialog(awaiting())
        dialog.removedChoice = 'docked:2'
        dialog.onAwaitingChanged()
        expect(dialog.removedChoice).toBe('unmounted')
    })
})
