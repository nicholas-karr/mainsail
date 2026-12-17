<template>
    <panel v-if="rows.length" :icon="mdiArrowUpDown" title="Lifts and plungers" :collapsible="true" card-class="axes-panel">
        <v-card-text class="pt-2">
            <p class="text-caption mb-2">
                Distances in mm, rounded to whole motor steps. Each row moves on its own; tick several and use the
                last row to move them together, at the same instant.
            </p>
            <p v-if="said" class="axes-said mb-2">{{ said }}</p>
            <div v-for="row in rows" :key="row.id" class="axes-row mb-2">
                <div class="d-flex align-center">
                    <v-checkbox v-model="picked" :value="row.id" hide-details dense class="mt-0 pt-0 mr-1" />
                    <span class="axes-name">{{ row.label }}</span>
                    <span class="axes-hint text--secondary">{{ row.hint }}</span>
                </div>
                <div class="axes-btns">
                    <v-btn v-for="d in down" :key="'m' + d" small outlined :disabled="busy" @click="move([row], -d)">−{{ d }}</v-btn>
                    <v-btn v-for="d in distances" :key="'p' + d" small outlined :disabled="busy" @click="move([row], d)">+{{ d }}</v-btn>
                </div>
                <div class="axes-btns axes-typed">
                    <input v-model="typed[row.id]" class="axes-input" type="number" step="0.001" min="0" inputmode="decimal" :aria-label="row.label + ' distance in mm'" placeholder="mm" />
                    <v-btn small outlined :disabled="busy || !typedOk(row.id)" @click="move([row], -typedVal(row.id))">− typed</v-btn>
                    <v-btn small outlined :disabled="busy || !typedOk(row.id)" @click="move([row], typedVal(row.id))">+ typed</v-btn>
                </div>
            </div>
            <div v-if="rows.length > 1" class="axes-row mt-3">
                <div class="d-flex align-center">
                    <span class="axes-name">All ticked ({{ picked.length }}), together</span>
                </div>
                <div class="axes-btns">
                    <v-btn v-for="d in down" :key="'tm' + d" small outlined :disabled="busy || !picked.length" @click="move(tickedRows, -d)">−{{ d }}</v-btn>
                    <v-btn v-for="d in distances" :key="'tp' + d" small outlined :disabled="busy || !picked.length" @click="move(tickedRows, d)">+{{ d }}</v-btn>
                </div>
                <div class="axes-btns axes-typed">
                    <input v-model="typed.all" class="axes-input" type="number" step="0.001" min="0" inputmode="decimal" aria-label="All ticked: distance in mm" placeholder="mm" />
                    <v-btn small outlined :disabled="busy || !picked.length || !typedOk('all')" @click="move(tickedRows, -typedVal('all'))">− typed</v-btn>
                    <v-btn small outlined :disabled="busy || !picked.length || !typedOk('all')" @click="move(tickedRows, typedVal('all'))">+ typed</v-btn>
                </div>
            </div>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
// Lab 12-17 (Nick): a machine with several Z lifts and plungers (Printess: two lifts on one Z dual carriage, two
// syringe plungers; BioTrident: manual steppers) needs every one of them in reach at once, not "pick the active
// head, then jog". One row per lift/plunger; ticked rows move together from one button press.
// Rows come from the printer itself: a BioKalico heads macro (_HEADS with LIFT/PLUNGER) gives named lifts and
// plungers; every [manual_stepper] is a row of its own. Ticked lifts/plungers go to MOVE_TOGETHER (one G1, Z dual
// carriage in copy mode, plungers synced: the same instant); manual steppers in one press start together (SYNC=0).
// Distances are rounded to whole microsteps here and in the macro, and the panel says what actually moved.
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { mdiArrowUpDown } from '@mdi/js'

interface AxisRow {
    id: string
    label: string
    pos: string
    hint: string
    kind: 'lift' | 'plunger' | 'stepper'
    name: string
    at: number
    step: number
}

@Component({ components: { Panel } })
export default class AxesPanel extends Mixins(BaseMixin) {
    mdiArrowUpDown = mdiArrowUpDown
    picked: string[] = []
    busy = false
    said = ''
    typed: { [id: string]: string } = { all: '' }
    distances = [0.01, 0.05, 0.1, 1, 10]
    down = [10, 1, 0.1, 0.05, 0.01]

    get settings(): { [key: string]: any } {
        return this.$store.state.printer?.configfile?.settings ?? {}
    }

    stepOf(section: string): number {
        const s = this.settings[section] ?? {}
        const rd = Number(s.rotation_distance ?? 0)
        const ms = Number(s.microsteps ?? 0)
        const fs = Number(s.full_steps_per_rotation ?? 200)
        return rd > 0 && ms > 0 ? rd / (ms * fs) : 0.001
    }

    get ulPerMm(): number {
        const d = Number(this.settings.extruder?.filament_diameter ?? 0)
        return d > 0 ? Math.PI * (d / 2) ** 2 : 0
    }

    get rows(): AxisRow[] {
        const p = this.$store.state.printer ?? {}
        const out: AxisRow[] = []
        const heads = p['gcode_macro _HEADS']
        const hasLift = 'gcode_macro LIFT' in p
        const hasPlunger = 'gcode_macro PLUNGER' in p
        if (heads && (hasLift || hasPlunger)) {
            const carriage = heads.carriage ?? {}
            const extruder = heads.extruder ?? {}
            const seenLift = new Set<number>()
            const seenPlunger = new Set<string>()
            for (const name of (heads.names ?? []) as string[]) {
                const c = carriage[name]
                if (hasLift && c !== undefined && !seenLift.has(c)) {
                    seenLift.add(c)
                    out.push(this.row('lift', name, `${this.cap(name)} lift`, 0, '+ is up', this.stepOf('stepper_z')))
                }
                const e = extruder[name]
                if (hasPlunger && e && !seenPlunger.has(e) && ['left', 'right'].includes(name)) {
                    seenPlunger.add(e)
                    const ul = this.ulPerMm ? `, 1 mm = ${this.ulPerMm.toFixed(1)} µL` : ''
                    out.push(this.row('plunger', name, `${this.cap(name)} plunger`, 0, `+ pushes${ul}`, this.stepOf(e)))
                }
            }
        }
        for (const key of Object.keys(p)) {
            if (!key.startsWith('manual_stepper ')) continue
            const name = key.slice('manual_stepper '.length)
            const at = Number(p[key]?.position ?? 0)
            out.push(this.row('stepper', name, this.cap(name.replace(/_/g, ' ')), at, `at ${at.toFixed(3)} mm`, this.stepOf(key)))
        }
        return out
    }

    get tickedRows(): AxisRow[] {
        return this.rows.filter((r) => this.picked.includes(r.id))
    }

    row(kind: AxisRow['kind'], name: string, label: string, at: number, hint: string, step: number): AxisRow {
        return { id: `${kind}:${name}`, label, pos: '', hint, kind, name, at, step }
    }

    cap(s: string): string {
        return s.charAt(0).toUpperCase() + s.slice(1)
    }

    typedVal(id: string): number {
        return Math.abs(Number(this.typed[id] ?? ''))
    }

    typedOk(id: string): boolean {
        const v = this.typedVal(id)
        return Number.isFinite(v) && v >= 0.001 && v <= 100
    }

    move(rows: AxisRow[], want: number): void {
        // one rounding for the whole press, to the coarsest step among the rows, so everything moves the same
        const step = Math.max(...rows.map((r) => r.step))
        const n = Math.round(want / step)
        if (n === 0) {
            this.said = `${Math.abs(want)} mm is less than one motor step (${step.toFixed(5)} mm). Nothing moved.`
            return
        }
        const d = Number((n * step).toFixed(6))
        const p = this.$store.state.printer ?? {}
        const together = 'gcode_macro MOVE_TOGETHER' in p
        const lines: string[] = []
        const lifts = rows.filter((r) => r.kind === 'lift').map((r) => r.name)
        const plungers = rows.filter((r) => r.kind === 'plunger').map((r) => r.name)
        if (together && (lifts.length || plungers.length)) {
            const parts = [lifts.length ? `LIFTS=${lifts.join(',')}` : '', plungers.length ? `PLUNGERS=${plungers.join(',')}` : '']
            lines.push(`MOVE_TOGETHER ${parts.filter(Boolean).join(' ')} DISTANCE=${d}`)
        } else {
            for (const name of lifts) lines.push(`LIFT HEAD=${name} DISTANCE=${d}`)
            for (const name of plungers) lines.push(`PLUNGER HEAD=${name} DISTANCE=${d}`)
        }
        const steppers = rows.filter((r) => r.kind === 'stepper')
        for (const r of steppers) lines.push(`MANUAL_STEPPER STEPPER=${r.name} MOVE=${(r.at + d).toFixed(6)} SYNC=0`)
        if (steppers.length) lines.push('M400')
        const what = rows.map((r) => r.label).join(', ')
        const ul = plungers.length && this.ulPerMm ? `, ${(Math.abs(d) * this.ulPerMm).toFixed(2)} µL per plunger` : ''
        this.said = `${what}: ${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(4)} mm (${Math.abs(n)} motor steps${ul})`
        const script = lines.join('\n')
        this.busy = true
        this.$store.dispatch('server/addEvent', { message: script, type: 'command' })
        this.$socket.emit('printer.gcode.script', { script })
        window.setTimeout(() => (this.busy = false), 600)
    }
}
</script>

<style scoped>
.axes-name {
    font-weight: 600;
    margin-right: 8px;
}
.axes-said {
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
}
.axes-btns {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 4px 0 0 28px;
}
.axes-btns .v-btn {
    min-width: 2.7rem !important;
    padding: 0 6px !important;
}
.axes-input {
    width: 6.5rem;
    height: 28px;
    padding: 0 6px;
    border: 1px solid currentColor;
    border-radius: 4px;
    color: inherit;
    background: transparent;
    font-variant-numeric: tabular-nums;
}
</style>
