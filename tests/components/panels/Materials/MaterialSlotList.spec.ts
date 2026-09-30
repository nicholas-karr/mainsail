import { describe, expect, it, vi } from 'vitest'
import MaterialSlotList from '@/components/panels/Materials/MaterialSlotList.vue'
import type { MaterialSlot } from '@/types/moonraker/PrinterRPC'

const group = {
    id: 'sla',
    display_name: 'SLA',
    count: 1,
    params: {},
    uncovered_mode: 'off',
    active_slot: null,
    slots: [],
}

const createList = (emitAndWait: ReturnType<typeof vi.fn>, overrides: Record<string, unknown> = {}) => {
    // Constructing the class component with `new` gives it a `never` type,
    // so it is typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const list: any = new MaterialSlotList()

    Object.defineProperty(list, '$store', {
        value: { state: { printer: { materials: { materials: {}, slot_groups: { sla: group } } } } },
    })
    Object.defineProperty(list, '$socket', { value: { emitAndWait } })
    Object.defineProperty(list, '$t', { value: (key: string) => key })
    Object.defineProperty(list, 'group', { value: { ...group, ...overrides } })

    return list
}

const baseSlot = (overrides: Partial<MaterialSlot> = {}): MaterialSlot => ({
    index: 1,
    material: 'resin_a',
    amount: 40,
    container_height: null,
    comments: 'original comment',
    color: null,
    date_inserted: null,
    uncovered_since: null,
    last_used: null,
    ...overrides,
})

describe('MaterialSlotList saveEdit', () => {
    it('only sends fields the user actually changed, not a stale snapshot of every field', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const list = createList(emitAndWait)

        // The dialog opened at amount 40; a print has since reduced it.
        list.openEdit(baseSlot({ amount: 40 }))
        list.editForm.comments = 'updated comment'
        // the unchanged amount must not be sent

        await list.saveEdit(1)

        expect(emitAndWait).toHaveBeenCalledTimes(1)
        const [channel, payload] = emitAndWait.mock.calls[0]
        expect(channel).toBe('printer.materials.set_slot')
        expect(payload).toEqual({ group: 'sla', slot: 1, comments: 'updated comment' })
        expect(payload).not.toHaveProperty('amount')
    })

    it('sends amount when the user actually changes it', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const list = createList(emitAndWait)

        list.openEdit(baseSlot({ amount: 40 }))
        list.editForm.amount = '35'

        await list.saveEdit(1)

        expect(emitAndWait).toHaveBeenCalledWith('printer.materials.set_slot', {
            group: 'sla',
            slot: 1,
            amount: 35,
        })
    })

    it('sends no set_slot request at all when nothing changed', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const list = createList(emitAndWait)

        list.openEdit(baseSlot())
        await list.saveEdit(1)

        expect(emitAndWait).not.toHaveBeenCalled()
    })

    it('uses the group it was given, so the same list works for a toolhead group', async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const list = createList(emitAndWait, { id: 'syringe' })

        list.openEdit(baseSlot())
        list.editForm.comments = 'x'
        await list.saveEdit(1)

        expect(emitAndWait.mock.calls[0][1]).toMatchObject({ group: 'syringe' })
    })
})

describe('MaterialSlotList clearSlot', () => {
    it("clears the slot that was confirmed, in this list's group", async () => {
        const emitAndWait = vi.fn().mockResolvedValue({})
        const list = createList(emitAndWait, { id: 'syringe' })

        list.confirmClearSlot(1)
        expect(list.showClearConfirm).toBe(true)
        await list.clearSlot()

        expect(emitAndWait).toHaveBeenCalledWith('printer.materials.clear_slot', { group: 'syringe', slot: 1 })
    })
})

describe('MaterialSlotList cover status', () => {
    it('only lets the active slot of an auto group have its uncovered time edited', () => {
        const list = createList(vi.fn(), { uncovered_mode: 'auto', active_slot: 2 })
        expect(list.uncoveredMinutesEditable(2)).toBe(true)
        expect(list.uncoveredMinutesEditable(1)).toBe(false)
    })

    it('does not track cover status when the group says off', () => {
        expect(createList(vi.fn(), { uncovered_mode: 'off' }).tracksCoverStatus).toBe(false)
        expect(createList(vi.fn(), { uncovered_mode: 'always' }).tracksCoverStatus).toBe(true)
    })
})
