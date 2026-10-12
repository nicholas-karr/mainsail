<template>
    <panel
        :icon="mdiProjector"
        :title="$t('Panels.ProjectorPanel.Headline')"
        :collapsible="true"
        card-class="projector-panel">
        <v-card-text class="pa-0">
            <div class="d-flex align-center flex-wrap px-4 pt-3 pb-1">
                <v-chip small label :color="statusChipColor" class="mr-3 mb-2">{{ statusChipText }}</v-chip>
                <v-spacer />
                <v-btn
                    small
                    outlined
                    class="mr-2 mb-2"
                    :disabled="!isConnected"
                    :loading="loadings.includes('projectorPower')"
                    @click="sendCommand(projectorOn ? 'PROJECTOR_OFF' : 'PROJECTOR_ON', 'projectorPower')">
                    {{ powerLabel }}
                </v-btn>
                <v-btn
                    small
                    outlined
                    class="mr-2 mb-2"
                    :disabled="!isConnected"
                    :loading="loadings.includes('projectorClear')"
                    :title="$t('Panels.ProjectorPanel.BlackScreenHint')"
                    @click="sendCommand('CLEAR_DISPLAY', 'projectorClear')">
                    {{ $t('Panels.ProjectorPanel.BlackScreen') }}
                </v-btn>
                <v-btn
                    small
                    outlined
                    class="mb-2"
                    :disabled="!isConnected"
                    :loading="loadings.includes('projectorStandby')"
                    :title="$t('Panels.ProjectorPanel.StandbyHint')"
                    @click="sendCommand('PROJECTOR_STANDBY', 'projectorStandby')">
                    {{ $t('Panels.ProjectorPanel.Standby') }}
                </v-btn>
                <v-btn
                    v-if="plateCalibration"
                    small
                    outlined
                    class="ml-2 mb-2"
                    :disabled="!isConnected"
                    :title="$t('Panels.ProjectorPanel.CalibrateHint')"
                    @click="showCalibration = true">
                    {{ $t('Panels.ProjectorPanel.Calibrate') }}
                </v-btn>
            </div>
            <v-alert v-if="pauseReason" dense text type="error" class="mx-4 mb-3">
                <div>{{ $t('Panels.ProjectorPanel.PausedExplanation') }}</div>
                <div class="text-caption mt-1">{{ pauseReason }}</div>
                <v-btn small color="error" class="mt-2" @click="resumePrint">
                    {{ $t('Panels.ProjectorPanel.ResumePrint') }}
                </v-btn>
            </v-alert>
            <v-alert v-else-if="linkError" dense text type="warning" class="mx-4 mb-3">
                <div>{{ $t('Panels.ProjectorPanel.LinkErrorExplanation') }}</div>
                <div class="text-caption mt-1">{{ linkError }}</div>
            </v-alert>
            <v-alert v-if="isStale" dense text type="warning" class="mx-4 mb-3">
                {{ $t('Panels.ProjectorPanel.StaleExplanation') }}
            </v-alert>
            <v-simple-table dense>
                <tbody>
                    <tr v-for="row in rows" :key="row.label">
                        <td>{{ row.label }}</td>
                        <td class="text-right">{{ row.value }}</td>
                    </tr>
                </tbody>
            </v-simple-table>
        </v-card-text>
        <plate-calibration-dialog v-if="plateCalibration" v-model="showCalibration" />
    </panel>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import PlateCalibrationDialog from '@/components/dialogs/PlateCalibrationDialog.vue'
import { formatPrintTime } from '@/plugins/helpers'
import { mdiProjector } from '@mdi/js'

interface ImageDisplayObject {
    window_display_name?: string
    window_width?: number
    window_height?: number
    display_ready?: boolean
    has_content?: boolean
    displays?: unknown[]
    display_count?: number
    idle_seconds?: number
    standby_armed?: boolean
    standby_in_seconds?: number
    last_activity_unix_time?: number
    projector_on?: boolean
    projector_available?: boolean
    // projector_link_error is a communication failure. projector_declined
    // means the projector refused a command (e.g. already off) and is not
    // an error.
    projector_link_error?: string
    projector_declined?: string
    // Why a PROJECTOR_ON timeout paused the print; null once ready.
    pause_reason?: string
    status_stale?: boolean
}

@Component({
    components: { Panel, PlateCalibrationDialog },
})
export default class ProjectorPanel extends Mixins(BaseMixin) {
    mdiProjector = mdiProjector

    showCalibration = false

    // Only present when the printer has a [plate_calibration] section
    get plateCalibration(): { calibrated?: boolean; screen_mismatch?: boolean } | null {
        return this.$store.state.printer.plate_calibration ?? null
    }

    get calibrationText(): string {
        if (this.plateCalibration?.screen_mismatch) {
            return this.$t('Panels.ProjectorPanel.CalibrationScreenChanged').toString()
        }

        return this.$t(
            this.plateCalibration?.calibrated
                ? 'Panels.ProjectorPanel.CalibrationDone'
                : 'Panels.ProjectorPanel.CalibrationNone'
        ).toString()
    }

    // image_display is a Klipper printer object, not a Moonraker component,
    // so its state arrives for free through the same generic printer.objects
    // subscription every other dashboard panel already relies on
    get imageDisplay(): ImageDisplayObject | null {
        return this.$store.state.printer.image_display ?? null
    }

    get displayCount(): number {
        return this.imageDisplay?.display_count ?? this.imageDisplay?.displays?.length ?? 0
    }

    get linkError(): string | null {
        return this.imageDisplay?.projector_link_error ?? null
    }

    get pauseReason(): string | null {
        return this.imageDisplay?.pause_reason ?? null
    }

    get isStale(): boolean {
        return this.imageDisplay?.status_stale === true
    }

    // The display server answers and the projector's serial link, if it has
    // one, works. The controls are grayed out otherwise.
    get isConnected(): boolean {
        return this.imageDisplay !== null && !this.isStale && !this.linkError
    }

    get projectorOn(): boolean {
        return this.imageDisplay?.projector_on === true
    }

    get powerLabel(): string {
        if (this.projectorOn) return this.$t('Panels.ProjectorPanel.TurnOff').toString()

        return this.$t('Panels.ProjectorPanel.TurnOn').toString()
    }

    sendCommand(script: string, loading: string): void {
        this.$store.dispatch('server/addEvent', { message: script, type: 'command' })
        this.$socket.emit('printer.gcode.script', { script }, { loading })
    }

    get statusChipColor(): string {
        if (this.imageDisplay === null) return 'error'
        if (this.pauseReason) return 'error'
        if (this.linkError) return 'error'
        if (this.isStale) return 'warning'
        if (this.imageDisplay.display_ready) return 'success'
        if (this.imageDisplay.projector_on) return 'warning'
        if (this.imageDisplay.projector_available) return 'warning'

        return 'error'
    }

    get statusChipText(): string {
        if (this.imageDisplay === null) return this.$t('Panels.ProjectorPanel.Offline').toString()
        if (this.pauseReason) return this.$t('Panels.ProjectorPanel.PrintPaused').toString()
        if (this.linkError) return this.$t('Panels.ProjectorPanel.LinkError').toString()
        if (this.isStale) return this.$t('Panels.ProjectorPanel.Stale').toString()
        if (this.imageDisplay.display_ready) return this.$t('Panels.ProjectorPanel.Ready').toString()
        if (this.imageDisplay.projector_on) return this.$t('Panels.ProjectorPanel.OnNoDisplay').toString()
        if (this.imageDisplay.projector_available) return this.$t('Panels.ProjectorPanel.Available').toString()

        return this.$t('Panels.ProjectorPanel.Off').toString()
    }

    resumePrint(): void {
        this.$store.dispatch('printer/sendGcode', 'RESUME')
    }

    get standbyText(): string {
        if (!this.imageDisplay?.standby_armed) return this.$t('Panels.ProjectorPanel.NotArmed').toString()

        return this.$t('Panels.ProjectorPanel.OffIn', {
            duration: formatPrintTime(this.imageDisplay.standby_in_seconds ?? 0, false),
        }).toString()
    }

    formatLastActive(unixTime?: number): string {
        if (unixTime == null) return '—'

        return new Date(unixTime * 1000).toLocaleString()
    }

    get rows(): { label: string; value: string }[] {
        const display = this.imageDisplay
        const dash = '—'

        const rows = [
            { label: this.$t('Panels.ProjectorPanel.Display').toString(), value: display?.window_display_name ?? dash },
            {
                label: this.$t('Panels.ProjectorPanel.Resolution').toString(),
                value:
                    display?.window_width && display?.window_height
                        ? `${display.window_width}x${display.window_height}`
                        : dash,
            },
            {
                label: this.$t('Panels.ProjectorPanel.Ready').toString(),
                value: display ? this.$t(display.display_ready ? 'Buttons.Yes' : 'Buttons.No').toString() : dash,
            },
            {
                label: this.$t('Panels.ProjectorPanel.Content').toString(),
                value: display
                    ? this.$t(
                          display.has_content ? 'Panels.ProjectorPanel.Showing' : 'Panels.ProjectorPanel.Black'
                      ).toString()
                    : dash,
            },
            {
                label: this.$t('Panels.ProjectorPanel.Displays').toString(),
                value: display ? String(this.displayCount) : dash,
            },
            {
                label: this.$t('Panels.ProjectorPanel.Idle').toString(),
                value: display ? formatPrintTime(display.idle_seconds ?? 0, false) : dash,
            },
            { label: this.$t('Panels.ProjectorPanel.Standby').toString(), value: display ? this.standbyText : dash },
            {
                label: this.$t('Panels.ProjectorPanel.LastActive').toString(),
                value: this.formatLastActive(display?.last_activity_unix_time),
            },
        ]
        if (this.plateCalibration) {
            rows.push({ label: this.$t('Panels.ProjectorPanel.Calibration').toString(), value: this.calibrationText })
        }

        return rows
    }
}
</script>
