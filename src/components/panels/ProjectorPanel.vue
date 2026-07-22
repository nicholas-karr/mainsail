<template>
    <panel
        :icon="mdiProjector"
        :title="$t('Panels.ProjectorPanel.Headline')"
        :collapsible="true"
        card-class="projector-panel">
        <v-card-text class="pa-0">
            <div class="px-4 pt-3 pb-1">
                <v-chip small label :color="statusChipColor">{{ statusChipText }}</v-chip>
            </div>
            <v-simple-table dense>
                <tbody>
                    <tr v-for="row in rows" :key="row.label">
                        <td>{{ row.label }}</td>
                        <td class="text-right">{{ row.value }}</td>
                    </tr>
                </tbody>
            </v-simple-table>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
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
}

@Component({
    components: { Panel },
})
export default class ProjectorPanel extends Mixins(BaseMixin) {
    mdiProjector = mdiProjector

    // image_display is a Klipper printer object, not a Moonraker component,
    // so its state arrives for free through the same generic printer.objects
    // subscription every other dashboard panel already relies on
    get imageDisplay(): ImageDisplayObject | null {
        return this.$store.state.printer.image_display ?? null
    }

    get displayCount(): number {
        return this.imageDisplay?.display_count ?? this.imageDisplay?.displays?.length ?? 0
    }

    get statusChipColor(): string {
        if (this.imageDisplay === null) return 'error'
        if (this.imageDisplay.display_ready) return 'success'
        if (this.imageDisplay.projector_on) return 'warning'
        if (this.imageDisplay.projector_available) return 'warning'

        return 'error'
    }

    get statusChipText(): string {
        if (this.imageDisplay === null) return this.$t('Panels.ProjectorPanel.Offline').toString()
        if (this.imageDisplay.display_ready) return this.$t('Panels.ProjectorPanel.Ready').toString()
        if (this.imageDisplay.projector_on) return this.$t('Panels.ProjectorPanel.OnNoDisplay').toString()
        if (this.imageDisplay.projector_available) return this.$t('Panels.ProjectorPanel.Available').toString()

        return this.$t('Panels.ProjectorPanel.Off').toString()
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

        return [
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
    }
}
</script>
