<template>
    <div>
        <v-row>
            <v-col class="col-12 col-md-4 col-lg-3 pb-0">
                <scans-list-panel
                    :scans="scans"
                    :selected="selectedName"
                    :loading="loading"
                    :error="loadFailed"
                    @select="select"
                    @refresh="loadScans" />
            </v-col>
            <v-col class="col-12 col-md-8 col-lg-9">
                <template v-if="selected">
                    <scan-viewer-panel :scan="selected" :metadata="metadata" />
                    <scan-info-panel :scan="selected" :metadata="metadata" />
                </template>
                <v-alert v-else-if="!loading" dense text type="info">{{ $t('Scans.SelectScan') }}</v-alert>
            </v-col>
        </v-row>
    </div>
</template>

<script lang="ts">
import { Component, Mixins, Watch } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import ScansListPanel from '@/components/panels/Scans/ScansListPanel.vue'
import ScanViewerPanel from '@/components/panels/Scans/ScanViewerPanel.vue'
import ScanInfoPanel from '@/components/panels/Scans/ScanInfoPanel.vue'
import httpClient from '@/plugins/httpClient'
import { ScanDetail, ScanMetadata, ScanSummary } from '@/types/scans'

@Component({
    components: { ScansListPanel, ScanViewerPanel, ScanInfoPanel },
})
export default class PageScans extends Mixins(BaseMixin) {
    scans: ScanSummary[] = []
    metadata: ScanMetadata | null = null
    loading = false
    loadFailed = false

    // The scan being looked at is kept in the address (?scan=name), so a view can be bookmarked or shared.
    get selectedName(): string | null {
        const name = this.$route.query.scan
        const value = Array.isArray(name) ? name[0] : name

        return value ?? null
    }

    get selected(): ScanSummary | null {
        return this.scans.find((scan) => scan.name === this.selectedName) ?? null
    }

    get workerRunning(): boolean {
        return this.$store.state.printer.scan_camera?.running === true
    }

    @Watch('workerRunning')
    onWorkerRunningChanged(running: boolean): void {
        if (!running) this.loadScans()
    }

    @Watch('selectedName', { immediate: true })
    onSelectedNameChanged(): void {
        this.loadMetadata()
    }

    mounted(): void {
        this.loadScans()
    }

    async loadScans(): Promise<void> {
        this.loading = true
        this.loadFailed = false
        try {
            const response = await httpClient.get(`${this.apiUrl}/server/scan_camera/scans`)
            this.scans = response.data.result.scans
        } catch {
            this.loadFailed = true
            this.scans = []
        } finally {
            this.loading = false
        }

        if (!this.selected && this.scans.length) this.select(this.scans[0].name)
        else this.loadMetadata()
    }

    select(name: string): void {
        if (name !== this.selectedName) this.$router.replace({ query: { scan: name } })
    }

    async loadMetadata(): Promise<void> {
        const name = this.selectedName
        this.metadata = null
        if (!name) return

        try {
            const response = await httpClient.get(`${this.apiUrl}/server/scan_camera/scan`, { params: { name } })
            const detail: ScanDetail = response.data.result
            // A slower answer for a scan that is no longer selected must not replace the current one.
            if (name === this.selectedName) this.metadata = detail.metadata
        } catch {
            if (name === this.selectedName) this.metadata = null
        }
    }
}
</script>
