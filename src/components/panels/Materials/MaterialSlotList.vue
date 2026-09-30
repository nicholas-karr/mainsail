<template>
    <div>
        <div v-if="hasParams(group.params)" class="mb-3">
            <div class="text-overline">{{ $t('Panels.MaterialsPanel.Properties') }}</div>
            <div v-for="(value, key) in group.params" :key="key" class="d-flex text-caption">
                <span class="grey--text">{{ key }}</span>
                <span class="ml-auto">{{ value }}</span>
            </div>
        </div>
        <div v-for="slot in group.slots" :key="slot.index" class="material-slot mb-2">
            <template v-if="isEditing(slot.index)">
                <div class="text-caption grey--text mb-1">#{{ slot.index }}</div>
                <v-select
                    v-model="editForm.material"
                    :items="materialItems"
                    :label="$t('Panels.MaterialsPanel.Material')"
                    dense
                    outlined
                    hide-details
                    class="mb-2" />
                <v-text-field
                    v-model="editForm.amount"
                    :label="amountLabel"
                    :placeholder="$t('Panels.MaterialsPanel.Unknown')"
                    persistent-placeholder
                    type="number"
                    dense
                    outlined
                    hide-details
                    class="mb-2" />
                <v-text-field
                    v-model="editForm.container_height"
                    :label="$t('Panels.MaterialsPanel.ContainerHeight')"
                    type="number"
                    dense
                    outlined
                    hide-details
                    class="mb-2" />
                <v-text-field
                    v-model="editForm.date_inserted"
                    :label="$t('Panels.MaterialsPanel.DateInserted')"
                    type="datetime-local"
                    dense
                    outlined
                    hide-details
                    class="mb-2" />
                <v-text-field
                    v-if="uncoveredMinutesEditable(slot.index)"
                    v-model="editForm.uncovered_minutes"
                    :label="$t('Panels.MaterialsPanel.UncoveredMinutes')"
                    type="number"
                    min="0"
                    dense
                    outlined
                    hide-details
                    class="mb-2" />
                <v-textarea
                    v-model="editForm.comments"
                    :label="$t('Panels.MaterialsPanel.Comments')"
                    rows="2"
                    dense
                    outlined
                    hide-details
                    class="mb-2" />
                <div class="d-flex">
                    <v-btn small text @click="cancelEdit">
                        {{ $t('Panels.MaterialsPanel.Cancel') }}
                    </v-btn>
                    <v-spacer />
                    <v-btn small color="primary" @click="saveEdit(slot.index)">
                        {{ $t('Panels.MaterialsPanel.Save') }}
                    </v-btn>
                </div>
            </template>
            <template v-else-if="slot.material === null">
                <div class="d-flex align-center">
                    <span class="grey--text">#{{ slot.index }} · {{ $t('Panels.MaterialsPanel.Empty') }}</span>
                    <v-spacer />
                    <v-btn x-small outlined @click="openEdit(slot)">
                        {{ $t('Panels.MaterialsPanel.Assign') }}
                    </v-btn>
                </div>
            </template>
            <template v-else>
                <div class="d-flex align-center">
                    <input
                        type="color"
                        class="material-color-swatch"
                        :value="effectiveColor(slot)"
                        :title="$t('Panels.MaterialsPanel.Color')"
                        @change="onColorChange(group.id, slot, $event)" />
                    <span class="font-weight-medium">#{{ slot.index }} · {{ materialName(slot.material) }}</span>
                    <v-spacer />
                    <v-btn icon x-small :title="$t('Panels.MaterialsPanel.Edit')" @click="openEdit(slot)">
                        <v-icon small>{{ mdiPencil }}</v-icon>
                    </v-btn>
                    <v-btn
                        icon
                        x-small
                        :title="$t('Panels.MaterialsPanel.Clear')"
                        @click="confirmClearSlot(slot.index)">
                        <v-icon small>{{ mdiDelete }}</v-icon>
                    </v-btn>
                </div>
                <div class="d-flex align-center text-caption mt-1">
                    <span class="grey--text mr-2">{{ $t('Panels.MaterialsPanel.Amount') }}</span>
                    <span :class="{ 'grey--text font-italic': slot.amount === null }">
                        {{ amountDisplay(slot) }}
                    </span>
                    <span v-if="slot.container_height !== null" class="ml-4 grey--text">
                        {{ $t('Panels.MaterialsPanel.ContainerHeight') }}: {{ slot.container_height }}
                    </span>
                </div>
                <div v-if="slot.comments" class="text-caption mt-1">{{ slot.comments }}</div>
                <div class="text-caption grey--text mt-1">
                    <span v-if="slot.date_inserted">
                        {{ $t('Panels.MaterialsPanel.DateInserted') }}:
                        {{ formatDate(slot.date_inserted) }}
                    </span>
                </div>
                <div v-if="tracksCoverStatus" class="d-flex align-center text-caption mt-1">
                    <template v-if="slot.uncovered_since">
                        <v-icon x-small class="warning--text mr-1">{{ mdiEyeOutline }}</v-icon>
                        <span class="warning--text">
                            {{ $t('Panels.MaterialsPanel.UncoveredFor', { duration: uncoveredDuration(slot) }) }}
                        </span>
                    </template>
                    <template v-else>
                        <v-icon x-small class="grey--text mr-1">{{ mdiEyeOffOutline }}</v-icon>
                        <span class="grey--text">{{ $t('Panels.MaterialsPanel.Covered') }}</span>
                    </template>
                </div>
            </template>
        </div>
        <confirmation-dialog
            v-model="showClearConfirm"
            :title="$t('Panels.MaterialsPanel.Clear')"
            :text="$t('Panels.MaterialsPanel.ClearSlotQuestion')"
            :action-button-text="$t('Buttons.Delete')"
            @action="clearSlot" />
    </div>
</template>

<script lang="ts">
import { Component, Mixins, Prop } from 'vue-property-decorator'
import ConfirmationDialog from '@/components/dialogs/ConfirmationDialog.vue'
import MaterialsMixin from '@/components/mixins/materials'
import { formatPrintTime } from '@/plugins/helpers'
import type { MaterialSlot, MaterialSlotGroupView } from '@/types/moonraker/PrinterRPC'
import { mdiDelete, mdiEyeOffOutline, mdiEyeOutline, mdiPencil } from '@mdi/js'

interface SlotEditForm {
    material: string
    amount: string
    container_height: string
    comments: string
    date_inserted: string
    /** Only used when uncoveredMinutesEditable. */
    uncovered_minutes: string
}

const emptyForm = (): SlotEditForm => ({
    material: '',
    amount: '',
    container_height: '',
    comments: '',
    date_inserted: '',
    uncovered_minutes: '',
})

// "Uncovered for" is rounded down to 10-minute steps.
const UNCOVERED_BUCKET_SECONDS = 10 * 60
// How often "uncovered for" is recalculated.
const UNCOVERED_TICK_MS = 30 * 1000

/**
 * The slots of one material slot group, with inline editing. Shared by the
 * Materials card and the Toolheads card, which shows the group a toolhead
 * owns.
 */
@Component({
    components: { ConfirmationDialog },
})
export default class MaterialSlotList extends Mixins(MaterialsMixin) {
    mdiDelete = mdiDelete
    mdiEyeOffOutline = mdiEyeOffOutline
    mdiEyeOutline = mdiEyeOutline
    mdiPencil = mdiPencil

    @Prop({ type: Object, required: true }) readonly group!: MaterialSlotGroupView & { id: string }

    editingIndex: number | null = null
    showClearConfirm = false
    pendingClearIndex: number | null = null
    editForm: SlotEditForm = emptyForm()
    // editForm as opened, so saveEdit() can send only changed fields.
    editFormSnapshot: SlotEditForm = emptyForm()

    // Updated on a timer so "uncovered for" keeps counting.
    now = Date.now()
    nowTimer: number | null = null

    get materialItems(): { value: string; text: string }[] {
        const items = [{ value: '', text: this.$t('Panels.MaterialsPanel.None').toString() }]
        for (const def of this.definitionList) items.push({ value: def.id, text: def.display_name })
        return items
    }

    get amountLabel(): string {
        const unit = this.unitFor(this.editForm.material || null)
        const base = this.$t('Panels.MaterialsPanel.Amount').toString()
        return unit ? `${base} (${unit})` : base
    }

    get tracksCoverStatus(): boolean {
        return this.group.uncovered_mode !== 'off'
    }

    mounted(): void {
        this.nowTimer = window.setInterval(() => {
            this.now = Date.now()
        }, UNCOVERED_TICK_MS)
    }

    beforeDestroy(): void {
        if (this.nowTimer !== null) window.clearInterval(this.nowTimer)
    }

    amountDisplay(slot: MaterialSlot): string {
        if (slot.amount === null) return this.$t('Panels.MaterialsPanel.Unknown').toString()
        const unit = this.unitFor(slot.material)
        return unit ? `${slot.amount} ${unit}` : String(slot.amount)
    }

    hasParams(params: Record<string, string>): boolean {
        return Object.keys(params ?? {}).length > 0
    }

    // 'always' groups use date_inserted instead.
    uncoveredMinutesEditable(index: number): boolean {
        return this.group.uncovered_mode === 'auto' && this.group.active_slot === index
    }

    // <input type="datetime-local"> wants "YYYY-MM-DDTHH:mm" in local time.
    toDatetimeLocal(unixSeconds: number): string {
        const d = new Date(unixSeconds * 1000)
        const pad = (n: number) => String(n).padStart(2, '0')
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    }

    fromDatetimeLocal(value: string): number | null {
        if (value === '') return null
        const ms = new Date(value).getTime()
        return Number.isNaN(ms) ? null : Math.floor(ms / 1000)
    }

    isEditing(index: number): boolean {
        return this.editingIndex === index
    }

    formatDate(unixTime: number): string {
        return new Date(unixTime * 1000).toLocaleString()
    }

    uncoveredDuration(slot: MaterialSlot): string {
        if (!slot.uncovered_since) return ''
        const elapsed = Math.max(0, this.now / 1000 - slot.uncovered_since)
        if (elapsed < UNCOVERED_BUCKET_SECONDS) return '<10m'
        const bucketed = Math.floor(elapsed / UNCOVERED_BUCKET_SECONDS) * UNCOVERED_BUCKET_SECONDS
        return formatPrintTime(bucketed, false)
    }

    openEdit(slot: MaterialSlot): void {
        this.editingIndex = slot.index
        this.editForm = {
            material: slot.material ?? '',
            amount: slot.amount === null ? '' : String(slot.amount),
            container_height: slot.container_height === null ? '' : String(slot.container_height),
            comments: slot.comments ?? '',
            date_inserted: slot.date_inserted === null ? '' : this.toDatetimeLocal(slot.date_inserted),
            uncovered_minutes: slot.uncovered_since
                ? String(Math.round((this.now / 1000 - slot.uncovered_since) / 60))
                : '',
        }
        this.editFormSnapshot = { ...this.editForm }
    }

    cancelEdit(): void {
        this.editingIndex = null
    }

    async saveEdit(index: number): Promise<void> {
        // Send only changed fields, so an amount that changed during a print
        // while the form was open isn't overwritten.
        const payload: Record<string, unknown> = { group: this.group.id, slot: index }
        if (this.editForm.material !== this.editFormSnapshot.material) {
            payload.material = this.editForm.material === '' ? null : this.editForm.material
        }
        if (this.editForm.amount !== this.editFormSnapshot.amount) {
            payload.amount = this.editForm.amount === '' ? null : Number(this.editForm.amount)
        }
        if (this.editForm.container_height !== this.editFormSnapshot.container_height) {
            payload.container_height =
                this.editForm.container_height === '' ? null : Number(this.editForm.container_height)
        }
        if (this.editForm.comments !== this.editFormSnapshot.comments) {
            payload.comments = this.editForm.comments
        }
        if (this.editForm.date_inserted !== this.editFormSnapshot.date_inserted) {
            payload.date_inserted = this.fromDatetimeLocal(this.editForm.date_inserted)
        }
        try {
            if (Object.keys(payload).length > 2) {
                await this.$socket.emitAndWait('printer.materials.set_slot', payload)
            }
            if (
                this.uncoveredMinutesEditable(index) &&
                this.editForm.uncovered_minutes !== '' &&
                this.editForm.uncovered_minutes !== this.editFormSnapshot.uncovered_minutes
            ) {
                const minutes = Math.max(0, Number(this.editForm.uncovered_minutes))
                await this.$socket.emitAndWait('printer.materials.set_uncovered_duration', {
                    group: this.group.id,
                    slot: index,
                    seconds: minutes * 60,
                })
            }
            this.editingIndex = null
        } catch (e) {
            this.reportError(e)
        }
    }

    confirmClearSlot(index: number): void {
        this.pendingClearIndex = index
        this.showClearConfirm = true
    }

    async clearSlot(): Promise<void> {
        if (this.pendingClearIndex === null) return
        const index = this.pendingClearIndex
        this.pendingClearIndex = null
        try {
            await this.$socket.emitAndWait('printer.materials.clear_slot', { group: this.group.id, slot: index })
        } catch (e) {
            this.reportError(e)
        }
    }
}
</script>
