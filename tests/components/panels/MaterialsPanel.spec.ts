import { describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import MaterialsPanel from '@/components/panels/MaterialsPanel.vue'

const createPanel = (
    emitAndWait: ReturnType<typeof vi.fn>,
    materials: Record<string, unknown> = {},
    extraPrinter: Record<string, unknown> = {},
    slotGroupIds: string[] = ['sla']
) => {
    // Constructing the class component with `new` gives it a `never` type,
    // so it is typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const panel: any = new MaterialsPanel()

    Object.defineProperty(panel, '$store', {
        value: {
            state: {
                printer: {
                    ...extraPrinter,
                    materials: {
                        materials,
                        slot_groups: Object.fromEntries(
                            slotGroupIds.map((id) => [
                                id,
                                {
                                    display_name: id,
                                    count: 1,
                                    params: {},
                                    uncovered_mode: 'off',
                                    active_slot: null,
                                    slots: [],
                                },
                            ])
                        ),
                    },
                },
            },
        },
    })
    Object.defineProperty(panel, '$socket', {
        value: { emitAndWait },
    })
    Object.defineProperty(panel, '$t', {
        value: (key: string) => key,
    })

    return panel
}

describe('MaterialsPanel saveDefinition', () => {
    it('refuses to create a new definition whose id collides with an existing one', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const panel = createPanel(emitAndWait, {
            resin_a: { display_name: 'Resin A', source: 'config' },
        })
        // Vue.$toast isn't installed in tests.
        const toastError = vi.fn()
        const originalToast = (Vue as unknown as { $toast?: unknown }).$toast
        ;(Vue as unknown as { $toast: { error: typeof toastError } }).$toast = { error: toastError }

        panel.addDefinition()
        panel.defForm.id = 'resin_a'
        panel.defForm.display_name = 'A different resin entirely'

        await panel.saveDefinition()

        expect(emitAndWait).not.toHaveBeenCalled()
        expect(toastError).toHaveBeenCalled()
        expect(panel.defEditing).toBe(true) // dialog stays open, nothing was saved

        ;(Vue as unknown as { $toast?: unknown }).$toast = originalToast
    })

    it('allows editing the existing definition with that same id (isNew=false)', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const panel = createPanel(emitAndWait, {
            resin_a: { display_name: 'Resin A', source: 'user', params: {} },
        })

        panel.editDefinition('resin_a')
        panel.defForm.display_name = 'Resin A (updated)'

        await panel.saveDefinition()

        expect(emitAndWait).toHaveBeenCalledWith(
            'printer.materials.set_definition',
            expect.objectContaining({ id: 'resin_a', display_name: 'Resin A (updated)' })
        )
    })

    it('allows a new definition with a genuinely unused id', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const panel = createPanel(emitAndWait, {
            resin_a: { display_name: 'Resin A', source: 'config' },
        })

        panel.addDefinition()
        panel.defForm.id = 'brand_new_material'
        panel.defForm.display_name = 'Brand New Material'

        await panel.saveDefinition()

        expect(emitAndWait).toHaveBeenCalledWith(
            'printer.materials.set_definition',
            expect.objectContaining({ id: 'brand_new_material' })
        )
    })
})

describe('MaterialsPanel groups', () => {
    it('shows every group when there is no toolheads object', () => {
        const panel = createPanel(vi.fn(), {}, {}, ['sla', 'toolhead1'])
        expect(panel.groups.map((g: { id: string }) => g.id)).toEqual(['sla', 'toolhead1'])
    })

    it('hides the groups a toolhead owns, leaving the rest', () => {
        const panel = createPanel(
            vi.fn(),
            {},
            {
                toolheads: {
                    toolheads: {
                        nhk: { material_group: 'toolhead1' },
                        solenoid: { material_group: null },
                    },
                },
            },
            ['sla', 'toolhead1', 'syringe']
        )
        expect(panel.groups.map((g: { id: string }) => g.id)).toEqual(['sla', 'syringe'])
    })
})
