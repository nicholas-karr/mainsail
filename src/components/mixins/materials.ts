import Vue from 'vue'
import Component from 'vue-class-component'
import type { MaterialDefinitionView, MaterialSlot, MaterialsObject } from '@/types/moonraker/PrinterRPC'

export const DEFAULT_SWATCH_COLOR = '#9e9e9e'

@Component
export default class MaterialsMixin extends Vue {
    defaultSwatchColor = DEFAULT_SWATCH_COLOR

    get materialsObject(): MaterialsObject | null {
        return (this.$store.state.printer.materials as MaterialsObject) ?? null
    }

    get definitions(): Record<string, MaterialDefinitionView> {
        return this.materialsObject?.materials ?? {}
    }

    get definitionList(): (MaterialDefinitionView & { id: string })[] {
        return Object.keys(this.definitions).map((id) => ({ id, ...this.definitions[id] }))
    }

    materialName(id: string | null): string {
        if (id === null) return this.$t('Panels.MaterialsPanel.None').toString()
        return this.definitions[id]?.display_name ?? id
    }

    // g for filament, mL for fluids, or the material's params_unit.
    unitFor(id: string | null): string {
        if (!id) return ''
        return (this.definitions[id]?.unit as string) ?? ''
    }

    // Used for slots that have no color of their own.
    defaultColorFor(id: string | null): string | null {
        if (!id) return null
        return this.definitions[id]?.color ?? null
    }

    effectiveColor(slot: MaterialSlot): string {
        return slot.color ?? this.defaultColorFor(slot.material) ?? DEFAULT_SWATCH_COLOR
    }

    async onColorChange(gid: string, slot: MaterialSlot, event: Event): Promise<void> {
        const color = (event.target as HTMLInputElement).value
        try {
            await this.$socket.emitAndWait('printer.materials.set_slot', { group: gid, slot: slot.index, color })
        } catch (e) {
            this.reportError(e)
        }
    }

    reportError(e: unknown): void {
        const message =
            (e as { message?: string })?.message ?? this.$t('Panels.MaterialsPanel.RequestFailed').toString()
        Vue.$toast.error(message)
    }
}
