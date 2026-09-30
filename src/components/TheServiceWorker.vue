<template>
    <div v-if="false" />
</template>
<script lang="ts">
import Component from 'vue-class-component'
import { Mixins, Watch } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'

// How often an open tab checks for a new build. Browsers otherwise check
// only on reload or about once a day.
const UPDATE_CHECK_INTERVAL = 60 * 1000

@Component
export default class TheServiceWorker extends Mixins(BaseMixin) {
    pendingUpdate = false
    updateSW: ((reloadPage?: boolean | undefined) => Promise<void>) | null = null
    updateTimer: number | null = null

    // Set once a reload has been chosen. A newer build found while the
    // confirm dialog was open is then applied without asking again.
    reloadInFlight = false
    promptDismissed = false

    @Watch('klipperReadyForGui')
    onReadyChange(ready: boolean) {
        if (!ready && this.pendingUpdate) this.applyUpdate()
    }

    async mounted() {
        const { registerSW } = await import('virtual:pwa-register')
        this.updateSW = registerSW({
            immediate: true,
            onNeedRefresh: this.onNeedRefresh,
            onRegisteredSW: this.onRegisteredSW,
            onRegisterError: this.onRegisterError,
        })
    }

    beforeDestroy() {
        if (this.updateTimer !== null) window.clearInterval(this.updateTimer)
    }

    onNeedRefresh() {
        this.pendingUpdate = true
        if (this.reloadInFlight) {
            this.applyUpdate()
            return
        }
        this.maybeApply()
    }

    maybeApply() {
        if (!this.pendingUpdate) return
        // Reload without asking while disconnected.
        if (!this.klipperReadyForGui) {
            this.applyUpdate()
            return
        }
        if (this.promptDismissed) return
        // Otherwise ask once. If declined, the update is applied on the next
        // disconnect or reload.
        if (window.confirm(this.$t('App.TheServiceWorker.NewVersionConfirm').toString())) {
            this.applyUpdate()
        } else {
            this.promptDismissed = true
        }
    }

    applyUpdate() {
        this.pendingUpdate = false
        this.promptDismissed = false
        this.reloadInFlight = true
        this.updateSW?.(true)
    }

    onRegisteredSW(_swScriptUrl: string, registration: ServiceWorkerRegistration | undefined) {
        if (!registration) return
        this.updateTimer = window.setInterval(() => {
            registration.update().catch(() => {
                /* offline or transient; the next tick retries */
            })
        }, UPDATE_CHECK_INTERVAL)
    }

    onRegisterError(error: Error) {
        window.console.error('Service worker registration error:', error)
    }
}
</script>
