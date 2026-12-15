<template>
    <div class="joystick">
        <div
            ref="pad"
            class="joystick__pad"
            :class="{ 'joystick__pad--disabled': !enabled }"
            @pointerdown.prevent="onDown"
            @pointermove.prevent="onMove"
            @pointerup.prevent="onUp"
            @pointercancel.prevent="onUp"
            @lostpointercapture="onUp">
            <div class="joystick__ring" />
            <div class="joystick__knob" :style="knobStyle" />
            <span class="joystick__label">
                {{ enabled ? `${fmt(speed)} mm/s` : $t('Cameras.JoystickDisabled') }}
            </span>
        </div>
        <!-- max-speed slider (log scale, default 5 mm/s) -->
        <div class="joystick__speed">
            <span class="joystick__speed-label">{{ fmt(maxSpeed) }} mm/s</span>
            <input v-model.number="sliderPos" type="range" min="0" max="100" step="1" class="joystick__slider" />
        </div>
    </div>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import ControlMixin from '@/components/mixins/control'

/** Slider range for the max XY speed at full deflection (mm/s), log scale: 0.05 .. 20, default 5 mm/s.
 *  At 0.05 mm/s a full-deflection tick moves 0.01 mm. Response is quadratic for fine control near centre. */
const MIN_SPEED = 0.05
const MAX_SPEED = 20
/** Initial max speed (mm/s). */
const DEFAULT_SPEED = 5
/** Never send a step smaller than this (mm). */
const MIN_STEP = 0.01
const TICK_MS = 200
const DEADZONE = 0.08

@Component
export default class JoystickControl extends Mixins(BaseMixin, ControlMixin) {
    // normalised deflection, -1..1 (y positive = up on screen = +Y)
    x = 0
    y = 0
    dragging = false
    sliderPos = Math.round((100 * Math.log(DEFAULT_SPEED / MIN_SPEED)) / Math.log(MAX_SPEED / MIN_SPEED))
    timer: number | null = null
    pointerId: number | null = null

    get enabled(): boolean {
        return this.klipperReadyForGui && this.xAxisHomed && this.yAxisHomed && this.printer_state !== 'printing'
    }

    get maxSpeed(): number {
        return MIN_SPEED * (MAX_SPEED / MIN_SPEED) ** (this.sliderPos / 100)
    }

    get speed(): number {
        return Math.hypot(this.x, this.y) ** 2 * this.maxSpeed
    }

    fmt(v: number): string {
        return v < 1 ? v.toFixed(2) : v.toFixed(1)
    }

    get knobStyle() {
        return { transform: `translate(calc(-50% + ${this.x * 42}px), calc(-50% + ${-this.y * 42}px))` }
    }

    update(ev: PointerEvent) {
        const pad = this.$refs.pad as HTMLElement
        const rect = pad.getBoundingClientRect()
        let nx = (ev.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)
        let ny = -(ev.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)
        const len = Math.hypot(nx, ny)
        if (len > 1) {
            nx /= len
            ny /= len
        }
        this.x = nx
        this.y = ny
    }

    onDown(ev: PointerEvent) {
        if (!this.enabled) return
        this.dragging = true
        this.pointerId = ev.pointerId
        ;(this.$refs.pad as HTMLElement).setPointerCapture(ev.pointerId)
        this.update(ev)
        this.timer = window.setInterval(this.tick, TICK_MS)
    }

    onMove(ev: PointerEvent) {
        if (this.dragging && ev.pointerId === this.pointerId) this.update(ev)
    }

    onUp() {
        this.stop()
    }

    stop() {
        this.dragging = false
        this.pointerId = null
        this.x = 0
        this.y = 0
        if (this.timer !== null) {
            window.clearInterval(this.timer)
            this.timer = null
        }
    }

    tick() {
        if (!this.dragging || !this.enabled) return this.stop()
        const mag = Math.hypot(this.x, this.y)
        if (mag < DEADZONE) return
        const dist = Math.max(MIN_STEP, (mag ** 2 * this.maxSpeed * TICK_MS) / 1000) // mm this tick
        const v = (dist * 1000) / TICK_MS // mm/s
        const dx = (this.x / mag) * dist
        const dy = (this.y / mag) * dist
        if (Math.abs(dx) < 0.0005 && Math.abs(dy) < 0.0005) return
        const f = Math.max(1, Math.round(v * 60))
        // relative step, then restore the user's coordinate mode. Sent straight to the socket (no console spam).
        const script = `SAVE_GCODE_STATE NAME=_joystick\nG91\nG1 X${dx.toFixed(3)} Y${dy.toFixed(3)} F${f}\nRESTORE_GCODE_STATE NAME=_joystick`
        this.$socket.emit('printer.gcode.script', { script })
    }

    onHidden() {
        if (document.hidden) this.stop()
    }

    mounted() {
        document.addEventListener('visibilitychange', this.onHidden)
        window.addEventListener('blur', this.stop)
    }

    beforeDestroy() {
        document.removeEventListener('visibilitychange', this.onHidden)
        window.removeEventListener('blur', this.stop)
        this.stop()
    }
}
</script>

<style scoped>
.joystick {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 14px;
    padding: 6px 0;
}
.joystick__pad {
    position: relative;
    width: 120px;
    height: 120px;
    border-radius: 50%;
    background: rgba(128, 128, 128, 0.25);
    touch-action: none;
    user-select: none;
    cursor: grab;
}
.joystick__pad--disabled {
    opacity: 0.4;
    cursor: not-allowed;
}
.joystick__ring {
    position: absolute;
    inset: 12px;
    border-radius: 50%;
    border: 1px dashed rgba(255, 255, 255, 0.5);
}
.joystick__knob {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.85);
    box-shadow: 0 0 6px rgba(0, 0, 0, 0.6);
    pointer-events: none;
}
.joystick__label {
    position: absolute;
    bottom: -16px;
    width: 100%;
    text-align: center;
    font-size: 11px;
    color: #fff;
    text-shadow: 0 0 3px #000;
    pointer-events: none;
}
.joystick__speed {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
}
.joystick__speed-label {
    font-size: 11px;
    line-height: 1;
    white-space: nowrap;
    color: #fff;
    text-shadow: 0 0 3px #000;
}
.joystick__slider {
    writing-mode: vertical-lr;
    direction: rtl;
    width: 22px;
    height: 120px;
    margin: 0;
    cursor: pointer;
}
</style>
