<template>
    <v-dialog v-model="showDialog" persistent :max-width="720" scrollable @keydown.esc="closeDialog">
        <panel
            :title="$t('Panels.PlateCalibration.Headline')"
            :icon="mdiVectorSquare"
            card-class="plate-calibration-dialog"
            :margin-bottom="false">
            <template #buttons>
                <v-btn icon tile :disabled="homing" @click="closeDialog">
                    <v-icon>{{ mdiCloseThick }}</v-icon>
                </v-btn>
            </template>
            <v-alert v-if="step <= 2" dense text :type="projectorAlert.type" class="mx-4 mt-4 mb-0">
                <div>{{ projectorAlert.text }}</div>
                <v-progress-linear v-if="projectorAlert.busy" indeterminate height="3" class="mt-2" />
            </v-alert>
            <v-stepper v-model="step" flat class="plate-calibration-stepper">
                <v-overlay absolute :value="homing" opacity="0.85">
                    <div class="text-center">
                        <v-progress-circular indeterminate size="40" />
                        <div class="mt-3">{{ $t('Panels.PlateCalibration.Homing') }}</div>
                    </div>
                </v-overlay>
                <v-stepper-header class="elevation-0">
                    <v-stepper-step :complete="step > 1" step="1">
                        {{ $t('Panels.PlateCalibration.StepFocus') }}
                    </v-stepper-step>
                    <v-divider />
                    <v-stepper-step :complete="step > 2" step="2">
                        {{ $t('Panels.PlateCalibration.StepPlate') }}
                    </v-stepper-step>
                    <v-divider />
                    <v-stepper-step :complete="step > 3" step="3">
                        {{ $t('Panels.PlateCalibration.StepNozzle') }}
                    </v-stepper-step>
                    <v-divider />
                    <v-stepper-step step="4">{{ $t('Panels.PlateCalibration.StepDone') }}</v-stepper-step>
                </v-stepper-header>
                <v-stepper-items>
                    <v-stepper-content step="1">
                        <p>{{ $t('Panels.PlateCalibration.FocusHelp') }}</p>
                        <div class="d-flex align-center flex-wrap mb-3">
                            <v-btn-toggle v-model="zStep" mandatory dense class="mr-4 mb-2">
                                <v-btn v-for="size in zSteps" :key="size" :value="size" small>{{ size }}</v-btn>
                            </v-btn-toggle>
                            <v-btn small outlined class="mr-2 mb-2" :disabled="!zHomed" @click="jog('Z', -1)">Z−</v-btn>
                            <v-btn small outlined class="mb-2" :disabled="!zHomed" @click="jog('Z', 1)">Z+</v-btn>
                        </div>
                        <v-alert v-if="!zHomed" dense text type="warning" class="mb-3">
                            <div>{{ $t('Panels.PlateCalibration.HomeFirst') }}</div>
                            <v-btn
                                small
                                color="warning"
                                class="mt-2"
                                :loading="loadings.includes('plateHomeZ')"
                                @click="send('G28 Z', 'plateHomeZ')">
                                {{ $t('Panels.PlateCalibration.HomeZ') }}
                            </v-btn>
                        </v-alert>
                        <div class="d-flex">
                            <v-spacer />
                            <v-btn text class="mr-2" @click="step = 2">{{ $t('Panels.PlateCalibration.Skip') }}</v-btn>
                            <v-btn color="primary" :disabled="!zHomed || !patternShowing" @click="saveFocus">
                                {{ $t('Panels.PlateCalibration.SaveFocus') }}
                            </v-btn>
                        </div>
                    </v-stepper-content>

                    <v-stepper-content step="2">
                        <p>{{ $t('Panels.PlateCalibration.PlateHelp') }}</p>
                        <div ref="stage" class="plate-stage mb-3" :style="stageStyle">
                            <div
                                class="plate-rect"
                                :style="rectStyle"
                                @pointerdown="startDrag($event, 'move')"
                                @pointermove="onDrag"
                                @pointerup="endDrag"
                                @pointercancel="endDrag">
                                <div
                                    class="plate-handle"
                                    @pointerdown.stop="startDrag($event, 'resize')"
                                    @pointermove="onDrag"
                                    @pointerup="endDrag"
                                    @pointercancel="endDrag" />
                            </div>
                        </div>
                        <v-row dense class="mb-2">
                            <v-col v-for="edge in edges" :key="edge.key" cols="6" sm="3">
                                <div class="text-caption">{{ edge.label }}</div>
                                <div class="d-flex align-center">
                                    <v-btn x-small icon @click="nudge(edge.key, -1)">
                                        <v-icon>{{ mdiMinus }}</v-icon>
                                    </v-btn>
                                    <span class="px-2 text-body-2">{{ edge.value }}</span>
                                    <v-btn x-small icon @click="nudge(edge.key, 1)">
                                        <v-icon>{{ mdiPlus }}</v-icon>
                                    </v-btn>
                                </div>
                            </v-col>
                        </v-row>
                        <v-btn-toggle v-model="pxStep" mandatory dense class="mb-3">
                            <v-btn v-for="size in pxSteps" :key="size" :value="size" small>{{ size }} px</v-btn>
                        </v-btn-toggle>
                        <div class="d-flex">
                            <v-btn text @click="step = 1">{{ $t('Panels.PlateCalibration.Back') }}</v-btn>
                            <v-spacer />
                            <v-btn text class="mr-2" @click="step = 3">{{ $t('Panels.PlateCalibration.Skip') }}</v-btn>
                            <v-btn color="primary" :disabled="!patternShowing" @click="saveRect">
                                {{ $t('Panels.PlateCalibration.SavePlate') }}
                            </v-btn>
                        </div>
                    </v-stepper-content>

                    <v-stepper-content step="3">
                        <p>{{ $t('Panels.PlateCalibration.NozzleHelp') }}</p>
                        <v-select
                            v-model="tool"
                            :items="toolNames"
                            :label="$t('Panels.PlateCalibration.Nozzle')"
                            dense
                            outlined
                            hide-details
                            class="mb-3" />
                        <div class="d-flex align-center flex-wrap mb-3">
                            <v-btn-toggle v-model="xyStep" mandatory dense class="mr-4 mb-2">
                                <v-btn v-for="size in xySteps" :key="size" :value="size" small>{{ size }}</v-btn>
                            </v-btn-toggle>
                        </div>
                        <div class="d-flex flex-wrap mb-3">
                            <v-btn
                                v-for="move in moves"
                                :key="move.label"
                                small
                                outlined
                                class="mr-2 mb-2"
                                :disabled="!allHomed"
                                @click="jog(move.axis, move.dir)">
                                {{ move.label }}
                            </v-btn>
                        </div>
                        <v-alert v-if="!allHomed" dense text type="warning" class="mb-3">
                            <div>{{ $t('Panels.PlateCalibration.HomeAllFirst') }}</div>
                            <v-btn
                                small
                                color="warning"
                                class="mt-2"
                                :loading="loadings.includes('plateHomeAll')"
                                @click="send('G28', 'plateHomeAll')">
                                {{ $t('Panels.PlateCalibration.HomeAll') }}
                            </v-btn>
                        </v-alert>
                        <div class="d-flex">
                            <v-btn text @click="step = 2">{{ $t('Panels.PlateCalibration.Back') }}</v-btn>
                            <v-spacer />
                            <v-btn text class="mr-2" @click="step = 4">{{ $t('Panels.PlateCalibration.Skip') }}</v-btn>
                            <v-btn color="primary" :disabled="!allHomed || !tool" @click="saveTool">
                                {{ $t('Panels.PlateCalibration.SaveNozzle') }}
                            </v-btn>
                        </div>
                    </v-stepper-content>

                    <v-stepper-content step="4">
                        <v-simple-table dense class="mb-3">
                            <tbody>
                                <tr v-for="row in summary" :key="row.label">
                                    <td>{{ row.label }}</td>
                                    <td class="text-right">{{ row.value }}</td>
                                </tr>
                            </tbody>
                        </v-simple-table>
                        <div class="d-flex flex-wrap">
                            <v-btn text color="error" @click="resetAll">
                                {{ $t('Panels.PlateCalibration.Reset') }}
                            </v-btn>
                            <v-spacer />
                            <v-btn text class="mr-2" @click="step = 1">
                                {{ $t('Panels.PlateCalibration.Again') }}
                            </v-btn>
                            <v-btn color="primary" @click="closeDialog">{{ $t('Buttons.Close') }}</v-btn>
                        </div>
                    </v-stepper-content>
                </v-stepper-items>
            </v-stepper>
        </panel>
    </v-dialog>
</template>

<script lang="ts">
import { Component, Mixins, Ref, VModel, Watch } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import ControlMixin from '@/components/mixins/control'
import Panel from '@/components/ui/Panel.vue'
import { mdiCloseThick, mdiMinus, mdiPlus, mdiVectorSquare } from '@mdi/js'

interface Rect {
    x: number
    y: number
    w: number
    h: number
}

interface PlateCalibrationObject {
    calibrated?: boolean
    rect?: number[] | null
    screen_mismatch?: boolean
    calibrated_at?: string | null
    sla_tool?: string
    offsets?: Record<string, { x?: number; y?: number; z?: number }>
}

const DEFAULT_SCREEN = { w: 1920, h: 1080 }
const PREVIEW_DEBOUNCE_MS = 150

@Component({
    components: { Panel },
})
export default class PlateCalibrationDialog extends Mixins(BaseMixin, ControlMixin) {
    mdiCloseThick = mdiCloseThick
    mdiMinus = mdiMinus
    mdiPlus = mdiPlus
    mdiVectorSquare = mdiVectorSquare

    @VModel({ type: Boolean }) showDialog!: boolean
    @Ref() readonly stage!: HTMLElement

    step = 1
    zSteps = [0.01, 0.05, 0.1, 0.5, 1, 5]
    zStep = 0.1
    xySteps = [0.1, 0.5, 1, 5, 10]
    xyStep = 1
    pxSteps = [1, 5, 20]
    pxStep = 5
    tool = ''
    rect: Rect = { x: 0, y: 0, w: DEFAULT_SCREEN.w, h: DEFAULT_SCREEN.h }
    previewTimer: ReturnType<typeof setTimeout> | null = null
    clockTimer: ReturnType<typeof setInterval> | null = null
    openedAt = 0
    now = 0
    // True once this wizard has asked for the projector to start, so the
    // many rectangle previews of one session do not each queue a start.
    startRequested = false
    drag: { mode: 'move' | 'resize'; startX: number; startY: number; origin: Rect } | null = null

    get calibration(): PlateCalibrationObject {
        return this.$store.state.printer.plate_calibration ?? {}
    }

    get screen(): { w: number; h: number } {
        const display = this.$store.state.printer.image_display
        const w = display?.window_width
        const h = display?.window_height

        return w && h ? { w, h } : DEFAULT_SCREEN
    }

    // Homing moves the printer and holds the gcode queue, so nothing else in
    // the wizard may be used until it is done.
    get homing(): boolean {
        return this.loadings.includes('plateHomeZ') || this.loadings.includes('plateHomeAll')
    }

    get displayReady(): boolean {
        return this.$store.state.printer.image_display?.display_ready === true
    }

    // The focus pattern on step 1 and the rectangle on step 2 are shown by the
    // projector itself; plate_calibration only reports one once it is up.
    get patternShowing(): boolean {
        const expected = this.step === 1 ? 'focus' : 'rect'

        return this.displayReady && this.calibration.preview === expected
    }

    get elapsedText(): string {
        const seconds = Math.max(0, Math.floor((this.now - this.openedAt) / 1000))

        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    }

    get projectorAlert(): { type: string; text: string; busy: boolean } {
        if (this.patternShowing) {
            return { type: 'success', text: this.$t('Panels.PlateCalibration.ProjectorReady').toString(), busy: false }
        }
        if (this.displayReady) {
            return { type: 'info', text: this.$t('Panels.PlateCalibration.ProjectorShowing').toString(), busy: true }
        }

        return {
            type: 'info',
            text: this.$t('Panels.PlateCalibration.ProjectorStarting', { time: this.elapsedText }).toString(),
            busy: true,
        }
    }

    get homedAxes(): string {
        return this.$store.state.printer.toolhead?.homed_axes ?? ''
    }

    get zHomed(): boolean {
        return this.homedAxes.includes('z')
    }

    get allHomed(): boolean {
        return this.homedAxes.includes('x') && this.homedAxes.includes('y') && this.zHomed
    }

    get toolNames(): string[] {
        const heads = this.$store.state.printer.toolheads?.toolheads ?? {}
        const names = Object.keys(heads)

        return names.length ? names : ['nozzle']
    }

    get moves() {
        return [
            { label: 'X−', axis: 'X', dir: -1 },
            { label: 'X+', axis: 'X', dir: 1 },
            { label: 'Y−', axis: 'Y', dir: -1 },
            { label: 'Y+', axis: 'Y', dir: 1 },
            { label: 'Z−', axis: 'Z', dir: -1 },
            { label: 'Z+', axis: 'Z', dir: 1 },
        ]
    }

    get stageStyle() {
        return { aspectRatio: `${this.screen.w} / ${this.screen.h}` }
    }

    get rectStyle() {
        const { w, h } = this.screen
        const pct = (value: number, total: number) => `${(value / total) * 100}%`

        return {
            left: pct(this.rect.x, w),
            top: pct(this.rect.y, h),
            width: pct(this.rect.w, w),
            height: pct(this.rect.h, h),
        }
    }

    get edges() {
        const r = this.rect

        return [
            { key: 'left', label: this.$t('Panels.PlateCalibration.Left').toString(), value: r.x },
            { key: 'right', label: this.$t('Panels.PlateCalibration.Right').toString(), value: r.x + r.w },
            { key: 'top', label: this.$t('Panels.PlateCalibration.Top').toString(), value: r.y },
            { key: 'bottom', label: this.$t('Panels.PlateCalibration.Bottom').toString(), value: r.y + r.h },
        ]
    }

    get summary(): { label: string; value: string }[] {
        const dash = '—'
        const c = this.calibration
        const rows = [
            {
                label: this.$t('Panels.PlateCalibration.Plate').toString(),
                value: c.rect ? `${c.rect[0]}, ${c.rect[1]}  ${c.rect[2]}×${c.rect[3]} px` : dash,
            },
        ]
        const slaZ = c.offsets?.[c.sla_tool ?? 'sla']?.z
        rows.push({
            label: this.$t('Panels.PlateCalibration.FocusHeight').toString(),
            value: slaZ != null ? `Z ${slaZ.toFixed(3)}` : dash,
        })
        for (const [name, o] of Object.entries(c.offsets ?? {})) {
            if (name === (c.sla_tool ?? 'sla')) continue
            rows.push({
                label: name,
                value: `X ${(o.x ?? 0).toFixed(3)}  Y ${(o.y ?? 0).toFixed(3)}  Z ${(o.z ?? 0).toFixed(3)}`,
            })
        }

        return rows
    }

    // Starts the projector in the background, so Z can be homed while it
    // warms up. The pattern is shown once display_ready turns true.
    ensureProjector(): void {
        if (this.displayReady || this.startRequested) return
        this.startRequested = true
        this.send('PROJECTOR_ON WAIT=0')
    }

    showPattern(): void {
        if (!this.displayReady) return
        if (this.step === 1) this.send('CAL_PROJECTOR_FOCUS_START')
        else if (this.step === 2) this.sendPreview()
    }

    send(script: string, loading?: string): void {
        this.$store.dispatch('server/addEvent', { message: script, type: 'command' })
        this.$socket.emit('printer.gcode.script', { script }, loading ? { loading } : undefined)
    }

    jog(axis: string, dir: number): void {
        const size = axis === 'Z' ? this.zStep : this.xyStep
        const feedrate = axis === 'Z' ? this.feedrateZ : this.feedrateXY
        this.doSendMove(`${axis}${dir < 0 ? '-' : '+'}${size}`, feedrate)
    }

    // Preview

    sendPreview(): void {
        if (this.step !== 2 || !this.displayReady) return
        const r = this.rect
        this.send(`CAL_PLATE_RECT X=${r.x} Y=${r.y} W=${r.w} H=${r.h}`)
    }

    schedulePreview(): void {
        if (this.previewTimer) clearTimeout(this.previewTimer)
        this.previewTimer = setTimeout(this.sendPreview, PREVIEW_DEBOUNCE_MS)
    }

    clamp(rect: Rect): Rect {
        const { w, h } = this.screen
        const width = Math.min(Math.max(Math.round(rect.w), 1), w)
        const height = Math.min(Math.max(Math.round(rect.h), 1), h)

        return {
            x: Math.min(Math.max(Math.round(rect.x), 0), w - width),
            y: Math.min(Math.max(Math.round(rect.y), 0), h - height),
            w: width,
            h: height,
        }
    }

    nudge(edge: string, dir: number): void {
        const d = dir * this.pxStep
        const r = { ...this.rect }
        if (edge === 'left') {
            r.x += d
            r.w -= d
        } else if (edge === 'right') {
            r.w += d
        } else if (edge === 'top') {
            r.y += d
            r.h -= d
        } else {
            r.h += d
        }
        this.rect = this.clamp(r)
        this.schedulePreview()
    }

    startDrag(event: PointerEvent, mode: 'move' | 'resize'): void {
        ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
        this.drag = { mode, startX: event.clientX, startY: event.clientY, origin: { ...this.rect } }
    }

    onDrag(event: PointerEvent): void {
        if (!this.drag || !this.stage) return
        const box = this.stage.getBoundingClientRect()
        const dx = ((event.clientX - this.drag.startX) / box.width) * this.screen.w
        const dy = ((event.clientY - this.drag.startY) / box.height) * this.screen.h
        const o = this.drag.origin
        this.rect = this.clamp(
            this.drag.mode === 'move' ? { ...o, x: o.x + dx, y: o.y + dy } : { ...o, w: o.w + dx, h: o.h + dy }
        )
        this.schedulePreview()
    }

    endDrag(): void {
        this.drag = null
    }

    // Saving

    saveFocus(): void {
        this.send('CAL_PROJECTOR_FOCUS_SAVE')
        this.step = 2
    }

    saveRect(): void {
        const r = this.rect
        this.send(`CAL_PLATE_RECT_SAVE X=${r.x} Y=${r.y} W=${r.w} H=${r.h}`)
        this.step = 3
    }

    saveTool(): void {
        this.send(`CAL_TOOL_SAVE TOOL=${this.tool}`)
        this.step = 4
    }

    resetAll(): void {
        this.send('CAL_PLATE_RECT_CLEAR')
        for (const name of Object.keys(this.calibration.offsets ?? {})) this.send(`CAL_TOOL_CLEAR TOOL=${name}`)
    }

    stopClock(): void {
        if (this.clockTimer) clearInterval(this.clockTimer)
        this.clockTimer = null
    }

    beforeDestroy(): void {
        this.stopClock()
    }

    closeDialog(): void {
        if (this.homing) return
        if (this.previewTimer) clearTimeout(this.previewTimer)
        this.stopClock()
        this.send('CAL_CANCEL')
        this.showDialog = false
    }

    @Watch('step')
    onStepChanged(step: number): void {
        this.startRequested = false
        if (step <= 2) {
            this.ensureProjector()
            this.showPattern()
        } else {
            this.send('CAL_CANCEL')
        }
    }

    @Watch('showDialog')
    onShowDialogChanged(show: boolean): void {
        if (!show) return

        const saved = this.calibration.rect
        this.rect = saved
            ? this.clamp({ x: saved[0], y: saved[1], w: saved[2], h: saved[3] })
            : { x: 0, y: 0, w: this.screen.w, h: this.screen.h }
        this.tool = this.toolNames[0]
        this.startRequested = false
        this.openedAt = Date.now()
        this.now = this.openedAt
        this.stopClock()
        this.clockTimer = setInterval(() => (this.now = Date.now()), 1000)
        if (this.step === 1) {
            this.ensureProjector()
            this.showPattern()
        } else {
            // The step watcher starts the pattern for the new step.
            this.step = 1
        }
    }

    // Lets a new start be requested if the projector dropped out again.
    @Watch('displayReady')
    onDisplayReadyChanged(ready: boolean): void {
        if (!ready) return

        this.startRequested = false
        if (this.showDialog && this.step <= 2) this.showPattern()
    }
}
</script>

<style scoped>
.plate-stage {
    position: relative;
    width: 100%;
    background: #000;
    border: 1px solid rgba(128, 128, 128, 0.6);
    overflow: hidden;
    touch-action: none;
}

.plate-rect {
    position: absolute;
    background: rgba(255, 255, 255, 0.9);
    cursor: move;
    touch-action: none;
}

.plate-handle {
    position: absolute;
    right: -2px;
    bottom: -2px;
    width: 18px;
    height: 18px;
    background: #1976d2;
    cursor: nwse-resize;
    touch-action: none;
}
</style>
