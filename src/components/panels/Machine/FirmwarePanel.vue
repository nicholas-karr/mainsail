<template>
    <panel
        :icon="mdiExpansionCard"
        :title="$t('Machine.FirmwarePanel.Firmware')"
        card-class="machine-firmware-panel"
        :collapsible="true">
        <v-card-text>
            <div class="d-flex align-center flex-wrap mb-3">
                <v-chip small label :color="statusChipColor" class="mr-3 mb-2">{{ statusChipText }}</v-chip>
                <v-spacer />
                <v-btn small outlined color="primary" class="mr-2 mb-2" :loading="buildingAll" @click="buildAll">
                    {{ $t('Machine.FirmwarePanel.BuildAll') }}
                </v-btn>
                <v-btn
                    small
                    outlined
                    color="warning"
                    class="mr-2 mb-2"
                    :loading="flashingAll"
                    @click="confirmBuildAndFlashAll">
                    {{ $t('Machine.FirmwarePanel.BuildAndFlashAll') }}
                </v-btn>
                <v-btn v-if="status.active" small outlined color="error" class="mb-2" @click="cancel">
                    <v-icon left small>{{ mdiCancel }}</v-icon>
                    {{ $t('Machine.FirmwarePanel.Cancel') }}
                </v-btn>
            </div>
            <v-simple-table dense>
                <thead>
                    <tr>
                        <th>{{ $t('Machine.FirmwarePanel.Target') }}</th>
                        <th>{{ $t('Machine.FirmwarePanel.Preset') }}</th>
                        <th>{{ $t('Machine.FirmwarePanel.Device') }}</th>
                        <th>{{ $t('Machine.FirmwarePanel.Status') }}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="target in targetRows" :key="target.name">
                        <td>{{ target.name }}</td>
                        <td>{{ target.preset }}</td>
                        <td>{{ target.device }}</td>
                        <td :class="target.statusColor + '--text'">{{ target.statusText }}</td>
                    </tr>
                    <tr v-if="targetRows.length === 0">
                        <td colspan="4" class="text-center text--disabled">
                            {{ $t('Machine.FirmwarePanel.NoTargets') }}
                        </td>
                    </tr>
                </tbody>
            </v-simple-table>
            <pre v-if="showLog" class="machine-firmware-panel__log mt-3">{{ logText }}</pre>
        </v-card-text>
        <confirmation-dialog
            v-model="showBuildAndFlashConfirm"
            :title="$t('Machine.FirmwarePanel.BuildAndFlashAll')"
            :text="buildAndFlashConfirmText"
            :action-button-text="$t('Machine.FirmwarePanel.BuildAndFlashAll')"
            @action="buildAndFlashAll" />
    </panel>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import ConfirmationDialog from '@/components/dialogs/ConfirmationDialog.vue'
import httpClient from '@/plugins/httpClient'
import { mdiCancel, mdiExpansionCard } from '@mdi/js'
import { AxiosError } from 'axios'

const TARGETS_POLL_INTERVAL_MS = 10000
const STATUS_POLL_INTERVAL_IDLE_MS = 10000
const STATUS_POLL_INTERVAL_ACTIVE_MS = 1000

interface FirmwareTarget {
    preset: string
    mcu: string
    device: string
    mcu_version: string | null
    last_flashed: string | null
    mismatch: string | null
}

interface FirmwareStatus {
    active: boolean
    action: 'build' | 'build_and_flash' | null
    targets: string[]
    error: string | null
    status: Record<string, { phase: string; log: string[] }>
}

@Component({
    components: { Panel, ConfirmationDialog },
})
export default class FirmwarePanel extends Mixins(BaseMixin) {
    mdiExpansionCard = mdiExpansionCard
    mdiCancel = mdiCancel

    targets: Record<string, FirmwareTarget> = {}
    status: FirmwareStatus = { active: false, action: null, targets: [], error: null, status: {} }
    hasEverRun = false
    buildingAll = false
    flashingAll = false
    showBuildAndFlashConfirm = false

    targetsTimer: number | null = null
    statusTimer: number | null = null

    get targetRows() {
        return Object.entries(this.targets).map(([name, target]) => {
            let statusText = this.$t('Machine.FirmwarePanel.Unknown').toString()
            let statusColor = 'grey'

            if (target.mismatch) {
                statusText = target.mismatch
                statusColor = 'warning'
            } else if (target.mcu_version) {
                statusText = this.$t('Machine.FirmwarePanel.UpToDate').toString()
                statusColor = 'success'
            }

            return { name, preset: target.preset, device: target.device, statusText, statusColor }
        })
    }

    get statusChipColor() {
        if (this.status.active) return 'info'
        if (this.status.error) return 'error'
        if (this.hasEverRun) return 'success'

        return 'grey'
    }

    get statusChipText() {
        if (this.status.active)
            return this.$t(
                this.status.action === 'build_and_flash'
                    ? 'Machine.FirmwarePanel.StatusBuildingAndFlashing'
                    : 'Machine.FirmwarePanel.StatusBuilding'
            ).toString()
        if (this.status.error) return this.$t('Machine.FirmwarePanel.StatusError').toString()
        if (this.hasEverRun) return this.$t('Machine.FirmwarePanel.StatusDone').toString()

        return this.$t('Machine.FirmwarePanel.StatusIdle').toString()
    }

    // the log stays visible until the next job starts, even once a fast build
    // has already flipped `active` back to false
    get showLog() {
        return this.hasEverRun || this.status.active || this.status.error !== null
    }

    get logText() {
        return Object.entries(this.status.status)
            .map(([name, target]) => `[${name}] (${target.phase})\n${(target.log ?? []).join('\n')}`)
            .join('\n\n')
    }

    get buildAndFlashConfirmText() {
        return this.$t('Machine.FirmwarePanel.BuildAndFlashConfirm', {
            targets: Object.keys(this.targets).join(', '),
        }).toString()
    }

    mounted(): void {
        this.fetchTargets()
        this.targetsTimer = window.setInterval(() => this.fetchTargets(), TARGETS_POLL_INTERVAL_MS)
        this.scheduleStatusFetch(0)
    }

    beforeDestroy(): void {
        if (this.targetsTimer) clearInterval(this.targetsTimer)
        if (this.statusTimer) clearTimeout(this.statusTimer)
    }

    scheduleStatusFetch(delay: number): void {
        if (this.statusTimer) clearTimeout(this.statusTimer)
        this.statusTimer = window.setTimeout(() => this.fetchStatus(), delay)
    }

    async fetchTargets(): Promise<void> {
        try {
            const response = await httpClient.get(this.apiUrl + '/server/firmware/targets')
            this.targets = response.data.result.targets ?? {}
        } catch {
            // transient - the next poll retries
        }
    }

    async fetchStatus(): Promise<void> {
        try {
            const response = await httpClient.get(this.apiUrl + '/server/firmware/status')
            this.status = response.data.result
            if (Object.keys(this.status.status ?? {}).length > 0) this.hasEverRun = true
        } catch {
            // transient - the next poll retries
        } finally {
            this.scheduleStatusFetch(this.status.active ? STATUS_POLL_INTERVAL_ACTIVE_MS : STATUS_POLL_INTERVAL_IDLE_MS)
        }
    }

    async buildAll(): Promise<void> {
        this.buildingAll = true
        try {
            await httpClient.post(this.apiUrl + '/server/firmware/build', { targets: 'all' })
            this.scheduleStatusFetch(0)
        } catch (error) {
            this.$toast.error(this.errorMessage(error))
        } finally {
            this.buildingAll = false
        }
    }

    // there is deliberately no flash-only action: flashing stale firmware
    // built against an outdated source tree is a worse failure mode than the
    // extra build time, so flashing always rebuilds first
    confirmBuildAndFlashAll(): void {
        this.showBuildAndFlashConfirm = true
    }

    async buildAndFlashAll(): Promise<void> {
        this.flashingAll = true
        try {
            await httpClient.post(this.apiUrl + '/server/firmware/build_and_flash', { targets: 'all' })
            this.scheduleStatusFetch(0)
        } catch (error) {
            this.$toast.error(this.errorMessage(error))
        } finally {
            this.flashingAll = false
        }
    }

    async cancel(): Promise<void> {
        try {
            await httpClient.post(this.apiUrl + '/server/firmware/cancel', {})
            this.scheduleStatusFetch(0)
        } catch (error) {
            this.$toast.error(this.errorMessage(error))
        }
    }

    errorMessage(error: unknown): string {
        if (error instanceof AxiosError) return error.response?.data?.error?.message ?? error.message

        return String(error)
    }
}
</script>

<style scoped>
.machine-firmware-panel__log {
    max-height: 240px;
    overflow-y: auto;
    background: rgba(0, 0, 0, 0.2);
    padding: 8px;
    font-size: 0.8em;
}
</style>
