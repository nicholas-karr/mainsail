<template>
    <v-tooltip v-if="showWarning" bottom>
        <template #activator="{ on, attrs }">
            <v-btn
                tile
                icon
                :color="iconColor"
                class="button-min-width-auto px-3 d-none d-sm-flex presence-warning-button"
                v-bind="attrs"
                v-on="on">
                <v-icon>{{ mdiAccountAlert }}</v-icon>
            </v-btn>
        </template>
        <span>{{ tooltipText }}</span>
    </v-tooltip>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import { formatPrintTime } from '@/plugins/helpers'
import { mdiAccountAlert } from '@mdi/js'

const HEARTBEAT_INTERVAL_MS = 5000
const POLL_INTERVAL_MS = 5000
const IDLE_TIMEOUT_MS = 15000
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'] as const

@Component
export default class ThePresenceWarning extends Mixins(BaseMixin) {
    mdiAccountAlert = mdiAccountAlert

    lastActivityAt: number | null = null
    heartbeatTimer: number | null = null
    pollTimer: number | null = null

    get activeOthersCount(): number {
        return this.$store.getters['presence/getActiveOthersCount']
    }

    get mostRecentOtherHeartbeat(): number | null {
        return this.$store.getters['presence/getMostRecentOtherHeartbeat']
    }

    get showWarning(): boolean {
        return this.mostRecentOtherHeartbeat !== null
    }

    get isOtherRecentlyActive(): boolean {
        return this.activeOthersCount > 0
    }

    get iconColor(): string {
        return this.isOtherRecentlyActive ? 'warning' : 'grey'
    }

    get tooltipText(): string {
        if (this.mostRecentOtherHeartbeat === null) return ''

        const secondsAgo = Math.max(0, Math.round((Date.now() - this.mostRecentOtherHeartbeat) / 1000))
        if (secondsAgo < 5) return this.$t('App.TopBar.PresenceWarning.JustNow').toString()

        return this.$t('App.TopBar.PresenceWarning.LastActive', { time: formatPrintTime(secondsAgo) }).toString()
    }

    // a different browser, not just a different tab - tabs in the same
    // browser/profile all heartbeat under the same stored browser id
    get isLocallyActive(): boolean {
        return (
            this.lastActivityAt !== null &&
            Date.now() - this.lastActivityAt < IDLE_TIMEOUT_MS &&
            document.visibilityState === 'visible' &&
            document.hasFocus()
        )
    }

    noteActivity(): void {
        this.lastActivityAt = Date.now()
    }

    sendHeartbeatIfActive(): void {
        if (!this.isLocallyActive) return

        this.$store.dispatch('presence/sendHeartbeat')
    }

    mounted(): void {
        ACTIVITY_EVENTS.forEach((event) => document.addEventListener(event, this.noteActivity, { passive: true }))

        this.heartbeatTimer = window.setInterval(() => this.sendHeartbeatIfActive(), HEARTBEAT_INTERVAL_MS)
        this.pollTimer = window.setInterval(() => this.$store.dispatch('presence/pollHeartbeats'), POLL_INTERVAL_MS)
        this.$store.dispatch('presence/pollHeartbeats')
    }

    beforeDestroy(): void {
        ACTIVITY_EVENTS.forEach((event) => document.removeEventListener(event, this.noteActivity))

        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer)
        if (this.pollTimer) clearInterval(this.pollTimer)
    }
}
</script>
