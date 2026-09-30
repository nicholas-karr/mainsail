<template>
    <panel
        :icon="mdiFlaskOutline"
        :title="$t('Panels.MaterialsPanel.Headline')"
        :collapsible="true"
        card-class="materials-panel">
        <template #buttons>
            <v-btn icon tile :title="$t('Panels.MaterialsPanel.ManageMaterials')" @click="openManage">
                <v-icon>{{ mdiPlaylistEdit }}</v-icon>
            </v-btn>
        </template>
        <v-card-text class="pa-0">
            <v-expansion-panels accordion multiple flat tile>
                <v-expansion-panel v-for="group in groups" :key="group.id">
                    <v-expansion-panel-header>
                        <div class="d-flex align-center">
                            <span class="font-weight-medium">{{ group.display_name }}</span>
                            <v-chip x-small label class="ml-3 d-flex align-center">
                                <input
                                    v-if="activeSlot(group)"
                                    type="color"
                                    class="material-color-swatch material-color-swatch--chip mr-1"
                                    :value="activeSlotColor(group)"
                                    :title="$t('Panels.MaterialsPanel.Color')"
                                    @click.stop
                                    @change="onHeaderColorChange(group, $event)" />
                                {{ headerChip(group) }}
                            </v-chip>
                        </div>
                    </v-expansion-panel-header>
                    <v-expansion-panel-content>
                        <material-slot-list :group="group" />
                    </v-expansion-panel-content>
                </v-expansion-panel>
            </v-expansion-panels>
        </v-card-text>

        <v-dialog v-model="manageDialog" max-width="500">
            <panel
                :title="$t('Panels.MaterialsPanel.ManageMaterials')"
                :margin-bottom="false"
                card-class="materials-manage-dialog">
                <template #buttons>
                    <v-btn icon tile @click="manageDialog = false">
                        <v-icon>{{ mdiCloseThick }}</v-icon>
                    </v-btn>
                </template>
                <v-card-text class="pa-4">
                    <template v-if="defEditing">
                        <v-text-field
                            v-model="defForm.id"
                            :label="$t('Panels.MaterialsPanel.Id')"
                            :disabled="!defForm.isNew"
                            dense
                            outlined
                            hide-details
                            class="mb-2" />
                        <v-text-field
                            v-model="defForm.display_name"
                            :label="$t('Panels.MaterialsPanel.DisplayName')"
                            dense
                            outlined
                            hide-details
                            class="mb-2" />
                        <div class="d-flex align-center mb-3">
                            <input v-model="defForm.color" type="color" class="material-color-swatch" />
                            <span class="text-caption grey--text ml-1">{{ $t('Panels.MaterialsPanel.Color') }}</span>
                        </div>
                        <div class="text-overline">{{ $t('Panels.MaterialsPanel.Properties') }}</div>
                        <div v-for="(row, idx) in defForm.params" :key="idx" class="d-flex align-center mb-2">
                            <v-text-field
                                v-model="row.key"
                                :label="$t('Panels.MaterialsPanel.Key')"
                                dense
                                outlined
                                hide-details
                                class="mr-2" />
                            <v-text-field
                                v-model="row.value"
                                :label="$t('Panels.MaterialsPanel.Value')"
                                dense
                                outlined
                                hide-details />
                            <v-btn icon small @click="defForm.params.splice(idx, 1)">
                                <v-icon small>{{ mdiMinus }}</v-icon>
                            </v-btn>
                        </div>
                        <v-btn x-small text @click="defForm.params.push({ key: '', value: '' })">
                            <v-icon x-small class="mr-1">{{ mdiPlus }}</v-icon>
                            {{ $t('Panels.MaterialsPanel.Properties') }}
                        </v-btn>
                        <div class="d-flex mt-4">
                            <v-btn small text @click="defEditing = false">
                                {{ $t('Panels.MaterialsPanel.Cancel') }}
                            </v-btn>
                            <v-spacer />
                            <v-btn small color="primary" @click="saveDefinition">
                                {{ $t('Panels.MaterialsPanel.Save') }}
                            </v-btn>
                        </div>
                    </template>
                    <template v-else>
                        <div v-if="!hasDefinitions" class="text-caption grey--text mb-2">
                            {{ $t('Panels.MaterialsPanel.NoMaterials') }}
                        </div>
                        <div v-for="def in definitionList" :key="def.id" class="d-flex align-center mb-1">
                            <input
                                type="color"
                                class="material-color-swatch"
                                :value="def.color || defaultSwatchColor"
                                :title="$t('Panels.MaterialsPanel.Color')"
                                @change="quickSetDefinitionColor(def.id, $event)" />
                            <div>
                                <div>{{ def.display_name }}</div>
                                <div class="text-caption grey--text">{{ def.id }}</div>
                            </div>
                            <v-spacer />
                            <v-btn icon small :title="$t('Panels.MaterialsPanel.Edit')" @click="editDefinition(def.id)">
                                <v-icon small>{{ mdiPencil }}</v-icon>
                            </v-btn>
                            <v-btn
                                icon
                                small
                                :disabled="def.source !== 'user'"
                                :title="$t('Panels.MaterialsPanel.Delete')"
                                @click="confirmDeleteDefinition(def.id)">
                                <v-icon small>{{ mdiDelete }}</v-icon>
                            </v-btn>
                        </div>
                        <v-btn small color="primary" class="mt-3" @click="addDefinition">
                            <v-icon small class="mr-1">{{ mdiPlus }}</v-icon>
                            {{ $t('Panels.MaterialsPanel.AddMaterial') }}
                        </v-btn>
                    </template>
                </v-card-text>
            </panel>
        </v-dialog>
        <confirmation-dialog
            v-model="showDeleteDefinitionConfirm"
            :title="$t('Panels.MaterialsPanel.Delete')"
            :text="$t('Panels.MaterialsPanel.DeleteDefinitionQuestion', { name: pendingDeleteDefinitionId })"
            :action-button-text="$t('Buttons.Delete')"
            @action="deleteDefinition" />
    </panel>
</template>

<script lang="ts">
import Vue from 'vue'
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import MaterialsMixin, { DEFAULT_SWATCH_COLOR } from '@/components/mixins/materials'
import ConfirmationDialog from '@/components/dialogs/ConfirmationDialog.vue'
import MaterialSlotList from '@/components/panels/Materials/MaterialSlotList.vue'
import Panel from '@/components/ui/Panel.vue'
import type { MaterialSlot, MaterialSlotGroupView, ToolheadsObject } from '@/types/moonraker/PrinterRPC'
import { mdiCloseThick, mdiDelete, mdiFlaskOutline, mdiMinus, mdiPencil, mdiPlaylistEdit, mdiPlus } from '@mdi/js'

interface DefinitionParamRow {
    key: string
    value: string
}

interface DefinitionForm {
    id: string
    display_name: string
    color: string
    params: DefinitionParamRow[]
    isNew: boolean
}

@Component({
    components: { Panel, ConfirmationDialog, MaterialSlotList },
})
export default class MaterialsPanel extends Mixins(BaseMixin, MaterialsMixin) {
    mdiCloseThick = mdiCloseThick
    mdiDelete = mdiDelete
    mdiFlaskOutline = mdiFlaskOutline
    mdiMinus = mdiMinus
    mdiPencil = mdiPencil
    mdiPlaylistEdit = mdiPlaylistEdit
    mdiPlus = mdiPlus

    showDeleteDefinitionConfirm = false
    pendingDeleteDefinitionId: string | null = null

    manageDialog = false
    defEditing = false
    defForm: DefinitionForm = { id: '', display_name: '', color: DEFAULT_SWATCH_COLOR, params: [], isNew: true }

    // Groups a toolhead owns are shown on the Toolheads card instead.
    get claimedGroupIds(): string[] {
        const toolheads = (this.$store.state.printer.toolheads as ToolheadsObject | undefined)?.toolheads ?? {}
        return Object.values(toolheads)
            .map((head) => head.material_group)
            .filter((gid): gid is string => gid !== null)
    }

    get groups(): (MaterialSlotGroupView & { id: string })[] {
        const groups = this.materialsObject?.slot_groups ?? {}
        return Object.keys(groups)
            .filter((id) => !this.claimedGroupIds.includes(id))
            .map((id) => ({ id, ...groups[id] }))
    }

    get hasDefinitions(): boolean {
        return this.definitionList.length > 0
    }

    filledCount(group: MaterialSlotGroupView): number {
        return group.slots.filter((slot) => slot.material !== null).length
    }

    // The active slot, if it has a material.
    activeSlot(group: MaterialSlotGroupView): MaterialSlot | null {
        const active = group.active_slot ?? null
        if (active === null) return null
        const slot = group.slots.find((s) => s.index === active)
        return slot && slot.material ? slot : null
    }

    activeSlotColor(group: MaterialSlotGroupView): string {
        const slot = this.activeSlot(group)
        return slot ? this.effectiveColor(slot) : DEFAULT_SWATCH_COLOR
    }

    async onHeaderColorChange(group: MaterialSlotGroupView & { id: string }, event: Event): Promise<void> {
        const slot = this.activeSlot(group)
        if (!slot) return
        await this.onColorChange(group.id, slot, event)
    }

    // The active slot's material if known, otherwise the filled count.
    headerChip(group: MaterialSlotGroupView): string {
        const active = group.active_slot ?? null
        if (active !== null) {
            const slot = group.slots.find((s) => s.index === active)
            if (slot && slot.material) return this.materialName(slot.material)
            return this.$t('Panels.MaterialsPanel.Channel', { index: active }).toString()
        }
        return this.$t('Panels.MaterialsPanel.Filled', {
            filled: this.filledCount(group),
            total: group.count,
        }).toString()
    }

    openManage(): void {
        this.defEditing = false
        this.manageDialog = true
    }

    // Left out of the "Properties" rows: display_name and color have their
    // own fields, and source isn't a param. unit stays in, because it can be
    // set with params_unit and would otherwise be lost on save.
    static readonly NON_PARAM_KEYS = ['display_name', 'source', 'color']

    addDefinition(): void {
        this.defForm = { id: '', display_name: '', color: DEFAULT_SWATCH_COLOR, params: [], isNew: true }
        this.defEditing = true
    }

    editDefinition(id: string): void {
        const def = this.definitions[id]
        if (!def) return
        const params: DefinitionParamRow[] = Object.keys(def)
            .filter((key) => !MaterialsPanel.NON_PARAM_KEYS.includes(key))
            .map((key) => ({ key, value: String(def[key]) }))
        this.defForm = {
            id,
            display_name: def.display_name,
            color: def.color ?? DEFAULT_SWATCH_COLOR,
            params,
            isNew: false,
        }
        this.defEditing = true
    }

    async saveDefinition(): Promise<void> {
        const id = this.defForm.id.trim()
        if (id === '') return
        // set_definition would overwrite an existing material with this id.
        if (this.defForm.isNew && id in this.definitions) {
            Vue.$toast.error(this.$t('Panels.MaterialsPanel.DuplicateMaterialId', { id }).toString())
            return
        }
        const params: Record<string, string> = { color: this.defForm.color }
        for (const row of this.defForm.params) {
            const key = row.key.trim()
            if (key !== '' && !MaterialsPanel.NON_PARAM_KEYS.includes(key)) params[key] = row.value
        }
        try {
            await this.$socket.emitAndWait('printer.materials.set_definition', {
                id,
                display_name: this.defForm.display_name || id,
                params,
            })
            this.defEditing = false
        } catch (e) {
            this.reportError(e)
        }
    }

    confirmDeleteDefinition(id: string): void {
        this.pendingDeleteDefinitionId = id
        this.showDeleteDefinitionConfirm = true
    }

    async deleteDefinition(): Promise<void> {
        if (!this.pendingDeleteDefinitionId) return
        const id = this.pendingDeleteDefinitionId
        this.pendingDeleteDefinitionId = null
        try {
            await this.$socket.emitAndWait('printer.materials.delete_definition', { id })
        } catch (e) {
            this.reportError(e)
        }
    }

    // set_definition replaces all params, so resend the others unchanged.
    async quickSetDefinitionColor(id: string, event: Event): Promise<void> {
        const def = this.definitions[id]
        if (!def) return
        const color = (event.target as HTMLInputElement).value
        const params: Record<string, string> = { color }
        for (const key of Object.keys(def)) {
            if (!MaterialsPanel.NON_PARAM_KEYS.includes(key)) params[key] = String(def[key])
        }
        try {
            await this.$socket.emitAndWait('printer.materials.set_definition', {
                id,
                display_name: def.display_name,
                params,
            })
        } catch (e) {
            this.reportError(e)
        }
    }
}
</script>
