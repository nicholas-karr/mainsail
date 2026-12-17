<template>
    <panel v-if="rows.length" :icon="mdiArrowUpDown" title="Lifts and plungers" :collapsible="true" card-class="axes-panel">
        <v-card-text class="pt-2">
            <p class="text-caption mb-2">
                Each row moves on its own. Tick several and use the buttons at the bottom to move them all together.
            </p>
            <div v-for="row in rows" :key="row.id" class="axes-row d-flex align-center flex-wrap mb-2">
                <v-checkbox v-model="picked" :value="row.id" hide-details dense class="mt-0 pt-0 mr-1" />
                <span class="axes-name">{{ row.label }}</span>
                <span class="axes-pos text--secondary mr-2">{{ row.pos }}</span>
                <v-btn-toggle dense class="axes-btns">
                    <v-btn v-for="d in distances" :key="'m' + d" small :disabled="busy" @click="move([row], -d)">
                        {{ row.minus }}{{ d }}
                    </v-btn>
                    <v-btn v-for="d in distances" :key="'p' + d" small :disabled="busy" @click="move([row], d)">
                        {{ row.plus }}{{ d }}
                    </v-btn>
                </v-btn-toggle>
            </div>
            <div v-if="rows.length > 1" class="d-flex align-center flex-wrap mt-3">
                <span class="axes-name">Ticked ({{ picked.length }})</span>
                <v-btn-toggle dense class="axes-btns">
                    <v-btn v-for="d in distances" :key="'tm' + d" small :disabled="busy || !picked.length" @click="move(tickedRows, -d)">
                        −{{ d }}
                    </v-btn>
                    <v-btn v-for="d in distances" :key="'tp' + d" small :disabled="busy || !picked.length" @click="move(tickedRows, d)">
                        +{{ d }}
                    </v-btn>
                </v-btn-toggle>
                <span class="text-caption ml-2">mm; lifts: + is up, plungers: + pushes</span>
            </div>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
// Lab 12-17 (Nick): a machine with several Z lifts and plungers (Printess: two lifts on one Z dual carriage, two
// syringe plungers; BioTrident: manual steppers) needs every one of them in reach at once, not "pick the active
// head, then jog". One row per lift/plunger; ticked rows move together from one button press.
// Rows come from the printer itself: a BioKalico heads macro (_HEADS with LIFT/PLUNGER) gives named lifts and
// plungers; every [manual_stepper] is a row of its own. Manual steppers in one press start together (SYNC=0);
// LIFT/PLUNGER rows run one after another in a single command.
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { mdiArrowUpDown } from '@mdi/js'

interface AxisRow {
    id: string
    label: string
    pos: string
    plus: string
    minus: string
    kind: 'lift' | 'plunger' | 'stepper'
    name: string
    at: number
}

@Component({ components: { Panel } })
export default class AxesPanel extends Mixins(BaseMixin) {
    mdiArrowUpDown = mdiArrowUpDown
    picked: string[] = []
    busy = false
    distances = [0.1, 1, 10]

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
                    out.push(this.row('lift', name, `${this.cap(name)} lift`, 0, '↓', '↑'))
                }
                const e = extruder[name]
                if (hasPlunger && e && !seenPlunger.has(e) && ['left', 'right'].includes(name)) {
                    seenPlunger.add(e)
                    out.push(this.row('plunger', name, `${this.cap(name)} plunger`, 0, 'pull ', 'push '))
                }
            }
        }
        for (const key of Object.keys(p)) {
            if (!key.startsWith('manual_stepper ')) continue
            const name = key.slice('manual_stepper '.length)
            const at = Number(p[key]?.position ?? 0)
            out.push(this.row('stepper', name, name.replace(/_/g, ' '), at, '−', '+'))
        }
        return out
    }

    get tickedRows(): AxisRow[] {
        return this.rows.filter((r) => this.picked.includes(r.id))
    }

    row(kind: AxisRow['kind'], name: string, label: string, at: number, minus: string, plus: string): AxisRow {
        return {
            id: `${kind}:${name}`,
            label,
            pos: kind === 'stepper' ? `${at.toFixed(2)} mm` : '',
            plus,
            minus,
            kind,
            name,
            at,
        }
    }

    cap(s: string): string {
        return s.charAt(0).toUpperCase() + s.slice(1)
    }

    move(rows: AxisRow[], d: number): void {
        const lines: string[] = []
        for (const r of rows) {
            if (r.kind === 'lift') lines.push(`LIFT HEAD=${r.name} DISTANCE=${d}`)
            else if (r.kind === 'plunger') lines.push(`PLUNGER HEAD=${r.name} DISTANCE=${d}`)
            else lines.push(`MANUAL_STEPPER STEPPER=${r.name} MOVE=${(r.at + d).toFixed(3)} SYNC=0`)
        }
        if (rows.some((r) => r.kind === 'stepper')) lines.push('M400')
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
    min-width: 8.5rem;
    font-weight: 600;
}
.axes-pos {
    min-width: 5rem;
}
.axes-btns .v-btn {
    min-width: 2.6rem !important;
    padding: 0 6px !important;
}
</style>
