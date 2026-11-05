<template>
    <panel
        :icon="mdiMicroscope"
        :title="$t('Panels.ScancamPanel.Headline')"
        :collapsible="true"
        card-class="scancam-panel">
        <template #buttons>
            <v-chip small label :color="running ? 'primary' : 'success'" class="mr-2">
                {{ running ? $t('Panels.ScancamPanel.Running', { op: currentOp }) : $t('Panels.ScancamPanel.Idle') }}
            </v-chip>
        </template>

        <v-card-text class="pa-0">
            <!-- live preview (crowsnest cam 3 = the scope); stops for the scan's duration -->
            <div v-if="streamUrl" class="scancam-preview">
                <img :src="streamUrl" alt="microscope" />
                <div v-if="running" class="scancam-preview__overlay">
                    {{ $t('Panels.ScancamPanel.PreviewPaused') }}
                </div>
            </div>
            <v-alert v-else dense text type="info" class="ma-4">
                {{ $t('Panels.ScancamPanel.NoWebcam') }}
            </v-alert>

            <v-divider />

            <!-- firmware (RAM hot code over USB) -->
            <div class="px-4 pt-3 pb-1">
                <div class="text-subtitle-2 mb-2">{{ $t('Panels.ScancamPanel.Firmware') }}</div>
                <v-btn
                    small
                    outlined
                    class="mr-2 mb-2"
                    :disabled="!isConnected || running"
                    @click="send('SCAN_CAM_FIRMWARE ACTION=load')">
                    {{ $t('Panels.ScancamPanel.FirmwareOn') }}
                </v-btn>
                <v-btn
                    small
                    outlined
                    class="mr-2 mb-2"
                    :disabled="!isConnected || running"
                    @click="send('SCAN_CAM_FIRMWARE ACTION=off')">
                    {{ $t('Panels.ScancamPanel.FirmwareOff') }}
                </v-btn>
                <v-btn
                    small
                    outlined
                    class="mb-2"
                    :disabled="!isConnected"
                    @click="send('SCAN_CAM_FIRMWARE ACTION=status')">
                    {{ $t('Panels.ScancamPanel.FirmwareStatus') }}
                </v-btn>
            </div>

            <v-divider />

            <!-- imaging profile -->
            <div class="px-4 pt-3 pb-1">
                <div class="text-subtitle-2 mb-2">{{ $t('Panels.ScancamPanel.Profile') }}</div>
                <div class="d-flex flex-wrap align-center">
                    <v-text-field
                        v-model.number="expt"
                        type="number"
                        dense
                        outlined
                        hide-details
                        class="mr-2 mb-2 scancam-field"
                        :label="$t('Panels.ScancamPanel.ExposureUs')" />
                    <v-text-field
                        v-model.number="iso"
                        type="number"
                        dense
                        outlined
                        hide-details
                        class="mr-2 mb-2 scancam-field"
                        :label="$t('Panels.ScancamPanel.Iso')" />
                    <v-text-field
                        v-model.number="quality"
                        type="number"
                        dense
                        outlined
                        hide-details
                        class="mr-2 mb-2 scancam-field"
                        :label="$t('Panels.ScancamPanel.Quality')" />
                    <v-btn
                        small
                        color="primary"
                        class="mb-2"
                        :disabled="!isConnected || running"
                        @click="applyProfile">
                        {{ $t('Panels.ScancamPanel.Apply') }}
                    </v-btn>
                </div>
            </div>

            <v-divider />

            <!-- scan actions -->
            <div class="px-4 pt-3 pb-3">
                <div class="text-subtitle-2 mb-2">{{ $t('Panels.ScancamPanel.Scan') }}</div>
                <div class="d-flex flex-wrap align-center mb-1">
                    <v-text-field
                        v-model.number="seconds"
                        type="number"
                        dense
                        outlined
                        hide-details
                        class="mr-2 mb-2 scancam-field"
                        :label="$t('Panels.ScancamPanel.Seconds')" />
                    <v-btn
                        small
                        outlined
                        class="mr-4 mb-2"
                        :disabled="!isConnected || running"
                        @click="record">
                        {{ $t('Panels.ScancamPanel.Record') }}
                    </v-btn>
                    <v-text-field
                        v-model.number="focusRange"
                        type="number"
                        dense
                        outlined
                        hide-details
                        class="mr-2 mb-2 scancam-field"
                        :label="$t('Panels.ScancamPanel.FocusRange')" />
                    <v-btn
                        small
                        outlined
                        class="mb-2"
                        :disabled="!isConnected || running"
                        @click="focusHere">
                        {{ $t('Panels.ScancamPanel.FocusHere') }}
                    </v-btn>
                </div>
                <v-btn
                    v-if="running"
                    small
                    color="error"
                    outlined
                    class="mt-1"
                    @click="send('SCAN_CAM_ABORT')">
                    {{ $t('Panels.ScancamPanel.Abort') }}
                </v-btn>
            </div>

            <v-divider />

            <!-- tiles (advanced) -->
            <v-expansion-panels accordion flat>
                <v-expansion-panel>
                    <v-expansion-panel-header class="px-4">
                        {{ $t('Panels.ScancamPanel.Tiles') }}
                    </v-expansion-panel-header>
                    <v-expansion-panel-content>
                        <div class="d-flex flex-wrap align-center">
                            <v-text-field
                                v-for="f in tileFields"
                                :key="f.key"
                                v-model.number="tiles[f.key]"
                                type="number"
                                dense
                                outlined
                                hide-details
                                class="mr-2 mb-2 scancam-field"
                                :label="f.label" />
                        </div>
                        <div class="d-flex flex-wrap align-center mt-1">
                            <v-text-field
                                v-model.number="tileAvg"
                                type="number"
                                dense outlined hide-details
                                class="mr-2 mb-2 scancam-field"
                                :label="$t('Panels.ScancamPanel.Avg')"
                                :title="$t('Panels.ScancamPanel.AvgHint')" />
                            <v-text-field
                                v-model.number="zstack"
                                type="number"
                                dense outlined hide-details
                                class="mr-2 mb-2 scancam-field"
                                :label="$t('Panels.ScancamPanel.ZStack')"
                                :title="$t('Panels.ScancamPanel.ZStackHint')" />
                            <v-text-field
                                v-model.number="dz"
                                type="number"
                                step="0.005"
                                dense outlined hide-details
                                class="mr-2 mb-2 scancam-field"
                                :label="$t('Panels.ScancamPanel.Dz')" />
                            <v-checkbox
                                v-model="raw"
                                dense hide-details
                                class="mr-4 mb-2 mt-0"
                                :label="$t('Panels.ScancamPanel.Raw')"
                                :title="$t('Panels.ScancamPanel.RawHint')" />
                            <v-btn
                                small
                                color="primary"
                                class="mb-2"
                                :disabled="!isConnected || running"
                                @click="runTiles">
                                {{ $t('Panels.ScancamPanel.RunTiles') }}
                            </v-btn>
                        </div>
                    </v-expansion-panel-content>
                </v-expansion-panel>

                <v-expansion-panel>
                    <v-expansion-panel-header class="px-4">
                        {{ $t('Panels.ScancamPanel.Calibration') }}
                    </v-expansion-panel-header>
                    <v-expansion-panel-content>
                        <div class="d-flex flex-wrap align-center">
                            <v-text-field
                                v-model.number="flatFrames"
                                type="number"
                                dense outlined hide-details
                                class="mr-2 mb-2 scancam-field"
                                :label="$t('Panels.ScancamPanel.FlatFrames')" />
                            <v-btn
                                small
                                outlined
                                class="mr-4 mb-2"
                                :disabled="!isConnected || running"
                                :title="$t('Panels.ScancamPanel.FlatFieldHint')"
                                @click="captureFlat">
                                {{ $t('Panels.ScancamPanel.CaptureFlat') }}
                            </v-btn>
                            <v-text-field
                                v-model.number="k1"
                                type="number"
                                step="0.01"
                                dense outlined hide-details
                                class="mr-2 mb-2 scancam-field"
                                label="K1" />
                            <v-text-field
                                v-model.number="k2"
                                type="number"
                                step="0.01"
                                dense outlined hide-details
                                class="mr-2 mb-2 scancam-field"
                                label="K2" />
                            <v-btn
                                small
                                outlined
                                class="mb-2"
                                :disabled="!isConnected || running"
                                :title="$t('Panels.ScancamPanel.DistortionHint')"
                                @click="setDistortion">
                                {{ $t('Panels.ScancamPanel.SetDistortion') }}
                            </v-btn>
                        </div>
                    </v-expansion-panel-content>
                </v-expansion-panel>
            </v-expansion-panels>

            <v-divider />

            <!-- worker log -->
            <div class="px-4 pt-3 pb-3">
                <div class="d-flex align-center mb-2">
                    <div class="text-subtitle-2">{{ $t('Panels.ScancamPanel.Log') }}</div>
                    <v-spacer />
                    <v-btn x-small text @click="refreshLog">{{ $t('Panels.ScancamPanel.Refresh') }}</v-btn>
                </div>
                <pre class="scancam-log">{{ logTail || $t('Panels.ScancamPanel.NoLog') }}</pre>
            </div>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { mdiMicroscope } from '@mdi/js'

@Component({
    components: { Panel },
})
export default class ScancamPanel extends Mixins(BaseMixin) {
    mdiMicroscope = mdiMicroscope

    expt = 20000
    iso = 100
    quality = 85
    seconds = 5
    focusRange = 0.5
    logTail = ''
    tiles: { [key: string]: number } = { X0: 0, Y0: 0, NX: 3, NY: 3, STEP: 1, Z: 0 }
    tileAvg = 4
    zstack = 1
    dz = 0.02
    raw = false
    flatFrames = 64
    k1 = 0
    k2 = 0

    get tileFields() {
        return [
            { key: 'X0', label: 'X0' },
            { key: 'Y0', label: 'Y0' },
            { key: 'NX', label: 'NX' },
            { key: 'NY', label: 'NY' },
            { key: 'STEP', label: this.$t('Panels.ScancamPanel.Step') },
            { key: 'Z', label: 'Z' },
        ]
    }

    // Klipper [scan_camera] object, delivered through the generic printer subscription.
    get scanObj(): { running?: boolean; op?: string } | null {
        return this.$store.state.printer.scan_camera ?? null
    }

    get running(): boolean {
        return this.scanObj?.running === true
    }

    get currentOp(): string {
        return this.scanObj?.op ?? '?'
    }

    // The scope is crowsnest [cam 3], registered as the "Microscope" webcam.
    get streamUrl(): string | null {
        const webcams = this.$store.getters['gui/webcams/getWebcams'] ?? []
        const cam =
            webcams.find((w: { name: string }) => w.name === 'Microscope') ??
            webcams.find((w: { stream_url: string }) => (w.stream_url ?? '').includes('webcam3'))
        return cam?.stream_url ?? null
    }

    send(script: string): void {
        this.$store.dispatch('server/addEvent', { message: script, type: 'command' })
        this.$socket.emit('printer.gcode.script', { script })
    }

    applyProfile(): void {
        this.send(`SCAN_CAM_SETUP EXPT=${this.int(this.expt, 20000)} ISO=${this.int(this.iso, 100)} Q=${this.int(this.quality, 85)}`)
    }

    record(): void {
        this.send(`SCAN_HERE SECONDS=${this.num(this.seconds, 5)}`)
    }

    focusHere(): void {
        this.send(`SCAN_FOCUS_HERE RANGE=${this.num(this.focusRange, 0.5)}`)
    }

    runTiles(): void {
        const t = this.tiles
        this.send(
            `SCAN_TILES X0=${this.num(t.X0, 0)} Y0=${this.num(t.Y0, 0)} NX=${this.int(t.NX, 1)} ` +
                `NY=${this.int(t.NY, 1)} STEP=${this.num(t.STEP, 1)} Z=${this.num(t.Z, 0)} ` +
                `AVG=${this.int(this.tileAvg, 1)} ZSTACK=${this.int(this.zstack, 1)} ` +
                `DZ=${this.num(this.dz, 0.02)} RAW=${this.raw ? 1 : 0}`
        )
    }

    captureFlat(): void {
        this.send(`SCAN_CAM_FLATFIELD FRAMES=${this.int(this.flatFrames, 64)}`)
    }

    setDistortion(): void {
        this.send(`SCAN_CAM_DISTORTION K1=${this.num(this.k1, 0)} K2=${this.num(this.k2, 0)}`)
    }

    int(v: number, dflt: number): number {
        return Number.isFinite(v) ? Math.round(v) : dflt
    }

    num(v: number, dflt: number): number {
        return Number.isFinite(v) ? v : dflt
    }

    async refreshLog(): Promise<void> {
        try {
            const res = await fetch('/server/scan_camera/status')
            const data = await res.json()
            this.logTail = data?.result?.log_tail ?? ''
        } catch (e) {
            this.logTail = String(e)
        }
    }

    mounted(): void {
        this.refreshLog()
    }
}
</script>

<style scoped>
.scancam-preview {
    position: relative;
    background: #000;
    text-align: center;
}
.scancam-preview img {
    max-width: 100%;
    max-height: 320px;
    display: inline-block;
}
.scancam-preview__overlay {
    position: absolute;
    top: 8px;
    left: 8px;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 12px;
}
.scancam-field {
    max-width: 120px;
}
.scancam-log {
    max-height: 200px;
    overflow: auto;
    font-size: 11px;
    white-space: pre-wrap;
    margin: 0;
    opacity: 0.85;
}
</style>
