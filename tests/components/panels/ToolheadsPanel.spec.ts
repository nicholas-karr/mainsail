import { describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import ToolheadsPanel from '@/components/panels/ToolheadsPanel.vue'

const head = (overrides: Record<string, unknown> = {}) => ({
    display_name: 'Head',
    state: 'unmounted',
    dock: null,
    can_swap: false,
    material_group: null,
    materials: [],
    mcu: null,
    follows_mcu: false,
    ...overrides,
})

const createPanel = (
    toolheads: Record<string, unknown> | null,
    options: { emitAndWait?: ReturnType<typeof vi.fn>; printing?: boolean; dispatch?: ReturnType<typeof vi.fn> } = {}
) => {
    // See MaterialsPanel.spec.ts for why this is constructed with `new` and typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const panel: any = new ToolheadsPanel()
    Object.defineProperty(panel, '$store', {
        value: {
            state: {
                printer: {
                    ...(toolheads ? { toolheads } : {}),
                    materials: {
                        materials: { pla: { display_name: 'PLA', source: 'config' } },
                        slot_groups: {
                            pla_head: {
                                display_name: 'pla_head',
                                count: 1,
                                params: {},
                                uncovered_mode: 'off',
                                active_slot: null,
                                slots: [],
                            },
                        },
                    },
                },
            },
            dispatch: options.dispatch ?? vi.fn(),
        },
    })
    Object.defineProperty(panel, '$socket', {
        value: { emitAndWait: options.emitAndWait ?? vi.fn().mockResolvedValue({}) },
    })
    Object.defineProperty(panel, '$t', {
        value: (key: string, args?: Record<string, unknown>) => (args ? `${key}${JSON.stringify(args)}` : key),
    })
    Object.defineProperty(panel, 'printerIsPrinting', { value: options.printing ?? false })
    return panel
}

const twoDocks = (overrides: Record<string, unknown> = {}) => ({
    dock_count: 2,
    docks: ['gel', null],
    order: ['pla', 'gel', 'syringe'],
    mounted: 'pla',
    toolheads: {
        pla: head({
            display_name: 'PLA head',
            state: 'mounted',
            can_swap: true,
            material_group: 'pla_head',
            materials: ['pla'],
        }),
        gel: head({ display_name: 'Gel head', state: 'docked', dock: 1, can_swap: true }),
        syringe: head({ display_name: 'Syringe' }),
    },
    selectors: {},
    awaiting_mount: null,
    busy: false,
    last_error: '',
    ...overrides,
})

describe('ToolheadsPanel view', () => {
    it('lists heads in config order with their materials and group', () => {
        const panel = createPanel(twoDocks())
        expect(panel.heads.map((h: { id: string }) => h.id)).toEqual(['pla', 'gel', 'syringe'])
        expect(panel.ownedText(panel.heads[0])).toBe('PLA')
        expect(panel.ownedText(panel.heads[1])).toBe('Panels.ToolheadsPanel.NoOwnedMaterials')
        expect(panel.groupFor(panel.heads[0])).toMatchObject({ id: 'pla_head' })
        expect(panel.groupFor(panel.heads[1])).toBeNull()
    })

    it('shows every dock with its occupant, empty docks included', () => {
        const panel = createPanel(twoDocks())
        expect(panel.dockRows).toEqual([
            { id: 'gel', name: 'Gel head', mounted: false },
            { id: null, name: 'Panels.ToolheadsPanel.EmptyDock', mounted: false },
        ])
    })

    it('marks the dock of the mounted head', () => {
        const panel = createPanel(twoDocks({ docks: ['pla', 'gel'] }))
        expect(panel.dockRows[0].mounted).toBe(true)
        expect(panel.dockRows[1].mounted).toBe(false)
    })

    it('copes with a missing toolheads object', () => {
        const panel = createPanel(null)
        expect(panel.heads).toEqual([])
        expect(panel.dockCount).toBe(0)
        expect(panel.editLocked).toBe(false)
    })

    it('offers a head only the docks that are free or its own', () => {
        const panel = createPanel(twoDocks({ docks: ['gel', null] }))
        expect(panel.dockItems(panel.heads[1]).map((i: { value: number }) => i.value)).toEqual([1, 2])
        expect(panel.dockItems(panel.heads[2]).map((i: { value: number }) => i.value)).toEqual([2])
    })

    it('only shows the dock select for docked or mounted heads, and only when docks exist', () => {
        const panel = createPanel(twoDocks())
        expect(panel.showDockSelect(panel.heads[0])).toBe(true)
        expect(panel.showDockSelect(panel.heads[1])).toBe(true)
        expect(panel.showDockSelect(panel.heads[2])).toBe(false)
        expect(createPanel(twoDocks({ dock_count: 0, docks: [] })).showDockSelect(panel.heads[0])).toBe(false)
    })

    it('disables docking without docks and disconnecting a head that follows an MCU', () => {
        const noDocks = createPanel(twoDocks({ dock_count: 0, docks: [] }))
        const items = noDocks.stateItems(noDocks.heads[2])
        expect(items.find((i: { value: string }) => i.value === 'docked').disabled).toBe(true)
        expect(items.find((i: { value: string }) => i.value === 'unmounted').disabled).toBe(false)

        const followed = createPanel(twoDocks())
        const followedItems = followed.stateItems(head({ follows_mcu: true, mcu: 'nhk' }))
        expect(followedItems.find((i: { value: string }) => i.value === 'disconnected').disabled).toBe(true)
    })

    it('only offers automatic mounting for a docked head that can swap', () => {
        const panel = createPanel(twoDocks())
        expect(panel.canMount(panel.heads[1])).toBe(true) // gel: docked, can swap
        expect(panel.canMount(panel.heads[0])).toBe(false) // pla: already mounted
        expect(panel.canMount(head({ state: 'docked', can_swap: false }))).toBe(false)
    })
})

describe('ToolheadsPanel editing lock', () => {
    it('locks while printing, busy, or waiting for a manual mount', () => {
        expect(createPanel(twoDocks(), { printing: true }).editLocked).toBe(true)
        expect(createPanel(twoDocks({ busy: true })).editLocked).toBe(true)
        expect(
            createPanel(
                twoDocks({ awaiting_mount: { toolhead: 'gel', material: null, reason: 'x', remove: null, since: 0 } })
            ).editLocked
        ).toBe(true)
        expect(createPanel(twoDocks()).editLocked).toBe(false)
    })
})

describe('ToolheadsPanel actions', () => {
    it('records a manual state change', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const panel = createPanel(twoDocks(), { emitAndWait })
        await panel.onStateChange(panel.heads[2], 'mounted')
        expect(emitAndWait).toHaveBeenCalledWith('printer.toolheads.set_state', {
            toolhead: 'syringe',
            state: 'mounted',
        })
    })

    it('moves a head to another dock, keeping a mounted head mounted', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const panel = createPanel(twoDocks(), { emitAndWait })
        await panel.onDockChange(panel.heads[1], 2)
        expect(emitAndWait).toHaveBeenCalledWith('printer.toolheads.set_state', {
            toolhead: 'gel',
            state: 'docked',
            dock: 2,
        })
        await panel.onDockChange(panel.heads[0], 2)
        expect(emitAndWait).toHaveBeenLastCalledWith('printer.toolheads.set_state', {
            toolhead: 'pla',
            state: 'mounted',
            dock: 2,
        })
    })

    it('reorders docks by swapping two neighbours', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const panel = createPanel(twoDocks({ docks: ['gel', 'pla'] }), { emitAndWait })
        await panel.moveDock(0, 1)
        expect(emitAndWait).toHaveBeenCalledWith('printer.toolheads.reorder_docks', { order: ['pla', 'gel'] })
    })

    it('can move a head into an empty dock', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const panel = createPanel(twoDocks({ docks: ['gel', null] }), { emitAndWait })
        await panel.moveDock(0, 1)
        expect(emitAndWait).toHaveBeenCalledWith('printer.toolheads.reorder_docks', { order: [null, 'gel'] })
    })

    it('never moves a dock off either end', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const panel = createPanel(twoDocks(), { emitAndWait })
        await panel.moveDock(0, -1)
        await panel.moveDock(1, 1)
        expect(emitAndWait).not.toHaveBeenCalled()
    })

    it('mounts a docked head with SELECT_TOOLHEAD', () => {
        const dispatch = vi.fn()
        const panel = createPanel(twoDocks(), { dispatch })
        panel.mount(panel.heads[1])
        expect(dispatch).toHaveBeenCalledWith('printer/sendGcode', 'SELECT_TOOLHEAD TOOLHEAD=gel')
    })

    it('shows the server error instead of swallowing it', async () => {
        const emitAndWait = vi.fn().mockRejectedValue({ message: 'Dock 2 is occupied by Gel head' })
        const toastError = vi.fn()
        const original = (Vue as unknown as { $toast?: unknown }).$toast
        ;(Vue as unknown as { $toast: { error: typeof toastError } }).$toast = { error: toastError }
        const panel = createPanel(twoDocks(), { emitAndWait })

        await panel.onStateChange(panel.heads[2], 'docked')

        expect(toastError).toHaveBeenCalledWith('Dock 2 is occupied by Gel head')
        ;(Vue as unknown as { $toast?: unknown }).$toast = original
    })
})
