<template>
    <v-dialog :value="showDialog" width="420" persistent :fullscreen="isMobile">
        <panel
            :title="$t('ToolheadMount.Headline').toString()"
            :icon="mdiPrinter3dNozzleOutline"
            card-class="toolhead-mount-dialog"
            :margin-bottom="false">
            <v-card-text>
                <p class="mb-2">{{ neededText }}</p>
                <p class="text-caption grey--text mb-3">{{ $t('ToolheadMount.NoMove') }}</p>
                <template v-if="removeName">
                    <v-alert dense text type="warning">
                        {{ $t('ToolheadMount.RemoveFirst', { name: removeName }) }}
                    </v-alert>
                    <div class="text-overline">{{ $t('ToolheadMount.WhereDidItGo', { name: removeName }) }}</div>
                    <v-radio-group v-model="removedChoice" hide-details class="mt-0">
                        <v-radio value="unmounted" :label="$t('ToolheadMount.Unmounted')" />
                        <v-radio
                            value="disconnected"
                            :disabled="removeFollowsMcu"
                            :label="$t('ToolheadMount.Disconnected')" />
                        <v-radio
                            v-for="dock in freeDocks"
                            :key="dock"
                            :value="'docked:' + dock"
                            :label="$t('ToolheadMount.DockedIn', { index: dock })" />
                    </v-radio-group>
                </template>
            </v-card-text>
            <v-card-actions>
                <span class="text-caption grey--text ml-2">{{ $t('ToolheadMount.CancelWarning') }}</span>
                <v-spacer />
                <v-btn text color="error" :loading="loadingCancel" :disabled="loadingConfirm" @click="cancel">
                    {{ $t('ToolheadMount.Cancel') }}
                </v-btn>
                <v-btn color="primary" text :loading="loadingConfirm" :disabled="loadingCancel" @click="confirm">
                    {{ $t('ToolheadMount.Confirm') }}
                </v-btn>
            </v-card-actions>
        </panel>
    </v-dialog>
</template>

<script lang="ts">
import Vue from 'vue'
import { Component, Mixins, Watch } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import type { AwaitingMount, ToolheadsObject } from '@/types/moonraker/PrinterRPC'
import { mdiPrinter3dNozzleOutline } from '@mdi/js'

/**
 * Asks the user to mount a toolhead by hand. It follows the toolheads
 * object's awaiting_mount field rather than console text, so it shows up on
 * every open dashboard, survives a reload, and closes itself once the
 * request is answered from anywhere.
 */
@Component({
    components: { Panel },
})
export default class TheToolheadMountDialog extends Mixins(BaseMixin) {
    mdiPrinter3dNozzleOutline = mdiPrinter3dNozzleOutline

    removedChoice = 'unmounted'
    loadingConfirm = false
    loadingCancel = false

    get toolheads(): ToolheadsObject | null {
        return (this.$store.state.printer.toolheads as ToolheadsObject) ?? null
    }

    get awaiting(): AwaitingMount | null {
        return this.toolheads?.awaiting_mount ?? null
    }

    get showDialog(): boolean {
        return this.awaiting !== null
    }

    headName(id: string | null): string {
        if (id === null) return ''
        return this.toolheads?.toolheads[id]?.display_name ?? id
    }

    get removeName(): string {
        return this.headName(this.awaiting?.remove ?? null)
    }

    get removeFollowsMcu(): boolean {
        const id = this.awaiting?.remove
        return !!id && !!this.toolheads?.toolheads[id]?.follows_mcu
    }

    get neededText(): string {
        const name = this.headName(this.awaiting?.toolhead ?? null)
        const material = this.awaiting?.material
        if (!material) return this.$t('ToolheadMount.Needed', { name }).toString()
        const definitions = this.$store.state.printer.materials?.materials ?? {}
        const materialName = definitions[material]?.display_name ?? material
        return this.$t('ToolheadMount.NeededFor', { name, material: materialName }).toString()
    }

    // The docks the removed head could go to.
    get freeDocks(): number[] {
        const docks = this.toolheads?.docks ?? []
        return docks.map((occupant, idx) => (occupant === null ? idx + 1 : 0)).filter((dock) => dock > 0)
    }

    // A new request starts from the safe default again.
    @Watch('awaiting')
    onAwaitingChanged(): void {
        this.removedChoice = 'unmounted'
    }

    async confirm(): Promise<void> {
        const payload: { removed_state?: 'unmounted' | 'disconnected' | 'docked'; removed_dock?: number } = {}
        if (this.removeName) {
            if (this.removedChoice.startsWith('docked:')) {
                payload.removed_state = 'docked'
                payload.removed_dock = Number(this.removedChoice.split(':')[1])
            } else {
                payload.removed_state = this.removedChoice as 'unmounted' | 'disconnected'
            }
        }
        this.loadingConfirm = true
        try {
            await this.$socket.emitAndWait('printer.toolheads.confirm_mount', payload)
        } catch (e) {
            this.reportError(e)
        } finally {
            this.loadingConfirm = false
        }
    }

    async cancel(): Promise<void> {
        this.loadingCancel = true
        try {
            await this.$socket.emitAndWait('printer.toolheads.cancel_mount')
        } catch (e) {
            this.reportError(e)
        } finally {
            this.loadingCancel = false
        }
    }

    reportError(e: unknown): void {
        const message = (e as { message?: string })?.message ?? this.$t('ToolheadMount.RequestFailed').toString()
        Vue.$toast.error(message)
    }
}
</script>
