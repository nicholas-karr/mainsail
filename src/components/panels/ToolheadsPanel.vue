<template>
    <panel
        :icon="mdiPrinter3dNozzleOutline"
        :title="$t('Panels.ToolheadsPanel.Headline')"
        :collapsible="true"
        card-class="toolheads-panel">
        <v-card-text v-if="toolheads && toolheads.last_error" class="pb-0">
            <v-alert dense text type="warning" class="mb-0">{{ toolheads.last_error }}</v-alert>
        </v-card-text>
        <v-card-text v-if="editLocked" class="pb-0 text-caption grey--text">
            {{ $t('Panels.ToolheadsPanel.EditLocked') }}
        </v-card-text>
        <v-card-text v-if="dockCount > 0" class="pb-2">
            <div class="text-overline">{{ $t('Panels.ToolheadsPanel.Docks') }}</div>
            <div v-for="(row, idx) in dockRows" :key="idx" class="d-flex align-center toolhead-dock">
                <span class="text-caption grey--text mr-3">
                    {{ $t('Panels.ToolheadsPanel.Dock', { index: idx + 1 }) }}
                </span>
                <span :class="{ 'grey--text font-italic': row.id === null }">{{ row.name }}</span>
                <v-chip v-if="row.mounted" x-small label class="ml-2" color="primary">
                    {{ $t('Panels.ToolheadsPanel.States.mounted') }}
                </v-chip>
                <v-spacer />
                <v-btn
                    icon
                    x-small
                    :disabled="editLocked || idx === 0"
                    :title="$t('Panels.ToolheadsPanel.MoveDockUp')"
                    @click="moveDock(idx, -1)">
                    <v-icon small>{{ mdiArrowUp }}</v-icon>
                </v-btn>
                <v-btn
                    icon
                    x-small
                    :disabled="editLocked || idx === dockCount - 1"
                    :title="$t('Panels.ToolheadsPanel.MoveDockDown')"
                    @click="moveDock(idx, 1)">
                    <v-icon small>{{ mdiArrowDown }}</v-icon>
                </v-btn>
            </div>
        </v-card-text>
        <v-card-text class="pa-0">
            <v-expansion-panels accordion multiple flat tile>
                <v-expansion-panel v-for="head in heads" :key="head.id">
                    <v-expansion-panel-header>
                        <div>
                            <div class="d-flex align-center">
                                <span class="font-weight-medium">{{ head.display_name }}</span>
                                <v-chip x-small label class="ml-3" :color="stateColor(head.state)">
                                    {{ $t('Panels.ToolheadsPanel.States.' + head.state) }}
                                </v-chip>
                                <v-chip v-if="head.dock !== null" x-small label outlined class="ml-1">
                                    {{ $t('Panels.ToolheadsPanel.Dock', { index: head.dock }) }}
                                </v-chip>
                            </div>
                            <div class="text-caption grey--text">{{ ownedText(head) }}</div>
                        </div>
                    </v-expansion-panel-header>
                    <v-expansion-panel-content>
                        <div class="px-4 pt-2">
                            <v-select
                                :value="head.state"
                                :items="stateItems(head)"
                                :label="$t('Panels.ToolheadsPanel.State')"
                                :disabled="editLocked || (head.follows_mcu && head.state === 'disconnected')"
                                :hint="
                                    head.follows_mcu ? $t('Panels.ToolheadsPanel.FollowsMcu', { mcu: head.mcu }) : ''
                                "
                                :persistent-hint="head.follows_mcu"
                                dense
                                outlined
                                class="mb-2"
                                @change="onStateChange(head, $event)">
                                <template #selection="{ item }">
                                    <div class="py-1">
                                        <div>{{ item.text }}</div>
                                        <div class="text-caption grey--text">{{ item.description }}</div>
                                    </div>
                                </template>
                                <template #item="{ item }">
                                    <v-list-item-content>
                                        <v-list-item-title>{{ item.text }}</v-list-item-title>
                                        <v-list-item-subtitle>{{ item.description }}</v-list-item-subtitle>
                                    </v-list-item-content>
                                </template>
                            </v-select>
                            <v-select
                                v-if="showDockSelect(head)"
                                :value="head.dock"
                                :items="dockItems(head)"
                                :label="$t('Panels.ToolheadsPanel.DockLabel')"
                                :disabled="editLocked"
                                dense
                                outlined
                                hide-details
                                class="mb-2"
                                @change="onDockChange(head, $event)" />
                            <v-btn
                                v-if="canMount(head)"
                                small
                                color="primary"
                                class="mb-2"
                                :disabled="editLocked"
                                :title="$t('Panels.ToolheadsPanel.MountTooltip')"
                                @click="mount(head)">
                                {{ $t('Panels.ToolheadsPanel.Mount') }}
                            </v-btn>
                        </div>
                        <material-slot-list v-if="groupFor(head)" :group="groupFor(head)" />
                        <div v-else class="text-caption grey--text px-4 pb-2">
                            {{ $t('Panels.ToolheadsPanel.NoMaterials') }}
                        </div>
                    </v-expansion-panel-content>
                </v-expansion-panel>
            </v-expansion-panels>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import MaterialsMixin from '@/components/mixins/materials'
import MaterialSlotList from '@/components/panels/Materials/MaterialSlotList.vue'
import Panel from '@/components/ui/Panel.vue'
import type { MaterialSlotGroupView, ToolheadState, ToolheadView, ToolheadsObject } from '@/types/moonraker/PrinterRPC'
import { mdiArrowDown, mdiArrowUp, mdiPrinter3dNozzleOutline } from '@mdi/js'

const STATES: ToolheadState[] = ['disconnected', 'unmounted', 'docked', 'mounted']

@Component({
    components: { Panel, MaterialSlotList },
})
export default class ToolheadsPanel extends Mixins(BaseMixin, MaterialsMixin) {
    mdiArrowDown = mdiArrowDown
    mdiArrowUp = mdiArrowUp
    mdiPrinter3dNozzleOutline = mdiPrinter3dNozzleOutline

    // toolheads is a Klipper printer object, so its state arrives through the
    // generic printer.objects subscription like every other panel's.
    get toolheads(): ToolheadsObject | null {
        return (this.$store.state.printer.toolheads as ToolheadsObject) ?? null
    }

    get dockCount(): number {
        return this.toolheads?.dock_count ?? 0
    }

    get heads(): (ToolheadView & { id: string })[] {
        const heads = this.toolheads?.toolheads ?? {}
        return (this.toolheads?.order ?? []).filter((id) => id in heads).map((id) => ({ id, ...heads[id] }))
    }

    get dockRows(): { id: string | null; name: string; mounted: boolean }[] {
        const docks = this.toolheads?.docks ?? []
        return docks.map((id) => ({
            id,
            name: id === null ? this.$t('Panels.ToolheadsPanel.EmptyDock').toString() : this.headName(id),
            mounted: id !== null && this.toolheads?.mounted === id,
        }))
    }

    // Nothing can be edited while a print runs, a change is under way, or the
    // printer waits for a toolhead to be mounted by hand (the dialog handles that).
    get editLocked(): boolean {
        return this.printerIsPrinting || !!this.toolheads?.busy || !!this.toolheads?.awaiting_mount
    }

    headName(id: string): string {
        return this.toolheads?.toolheads[id]?.display_name ?? id
    }

    stateColor(state: ToolheadState): string {
        switch (state) {
            case 'mounted':
                return 'primary'
            case 'docked':
                return 'success'
            case 'unmounted':
                return 'warning'
            default:
                return ''
        }
    }

    ownedText(head: ToolheadView): string {
        if (head.materials.length === 0) return this.$t('Panels.ToolheadsPanel.NoOwnedMaterials').toString()
        return head.materials.map((id) => this.materialName(id)).join(', ')
    }

    groupFor(head: ToolheadView): (MaterialSlotGroupView & { id: string }) | null {
        if (head.material_group === null) return null
        const group = this.materialsObject?.slot_groups[head.material_group]
        return group ? { id: head.material_group, ...group } : null
    }

    stateItems(head: ToolheadView): { value: ToolheadState; text: string; description: string; disabled: boolean }[] {
        return STATES.map((state) => ({
            value: state,
            text: this.$t('Panels.ToolheadsPanel.States.' + state).toString(),
            description: this.$t('Panels.ToolheadsPanel.StateDescriptions.' + state).toString(),
            // A head that follows an MCU is disconnected by unplugging it, and
            // docking needs a dock to exist.
            disabled: (state === 'disconnected' && head.follows_mcu) || (state === 'docked' && this.dockCount === 0),
        }))
    }

    showDockSelect(head: ToolheadView): boolean {
        return this.dockCount > 0 && (head.state === 'docked' || head.state === 'mounted')
    }

    // The docks this head could sit in: every free one, plus its own.
    dockItems(head: ToolheadView): { value: number; text: string }[] {
        const items: { value: number; text: string }[] = []
        for (let dock = 1; dock <= this.dockCount; dock++) {
            const occupant = this.toolheads?.docks[dock - 1] ?? null
            const own = head.dock === dock
            if (occupant === null || own) {
                items.push({ value: dock, text: this.$t('Panels.ToolheadsPanel.Dock', { index: dock }).toString() })
            }
        }
        return items
    }

    // Only a docked head with motion macros can be exchanged automatically;
    // anything else is mounted by hand and recorded through the state select.
    canMount(head: ToolheadView): boolean {
        return head.state === 'docked' && head.can_swap
    }

    async onStateChange(head: ToolheadView & { id: string }, state: ToolheadState): Promise<void> {
        await this.setState(head.id, state)
    }

    async onDockChange(head: ToolheadView & { id: string }, dock: number): Promise<void> {
        await this.setState(head.id, head.state === 'mounted' ? 'mounted' : 'docked', dock)
    }

    async setState(toolhead: string, state: ToolheadState, dock?: number): Promise<void> {
        try {
            await this.$socket.emitAndWait('printer.toolheads.set_state', {
                toolhead,
                state,
                ...(dock !== undefined ? { dock } : {}),
            })
        } catch (e) {
            this.reportError(e)
        }
    }

    // Swap the two docks' occupants (an empty dock counts), which is always a
    // permutation of the heads that already hold a dock.
    async moveDock(index: number, delta: number): Promise<void> {
        const order = [...(this.toolheads?.docks ?? [])]
        const target = index + delta
        if (target < 0 || target >= order.length) return
        ;[order[index], order[target]] = [order[target], order[index]]
        try {
            await this.$socket.emitAndWait('printer.toolheads.reorder_docks', { order })
        } catch (e) {
            this.reportError(e)
        }
    }

    mount(head: ToolheadView & { id: string }): void {
        this.$store.dispatch('printer/sendGcode', `SELECT_TOOLHEAD TOOLHEAD=${head.id}`)
    }
}
</script>
