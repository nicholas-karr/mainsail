<template>
    <panel :icon="mdiMicroscope" :title="scan.name" card-class="scan-viewer-panel" :loading="loading">
        <template #buttons>
            <v-tooltip v-if="pngUrl" bottom>
                <template #activator="{ on }">
                    <v-btn icon tile :href="pngUrl" download v-on="on">
                        <v-icon>{{ mdiDownload }}</v-icon>
                    </v-btn>
                </template>
                <span>{{ $t('Scans.DownloadMosaic') }}</span>
            </v-tooltip>
            <v-tooltip v-if="hasViewer && positionsAvailable" bottom>
                <template #activator="{ on }">
                    <v-btn icon tile :color="showTiles ? 'primary' : ''" v-on="on" @click="toggleTiles">
                        <v-icon>{{ mdiGrid }}</v-icon>
                    </v-btn>
                </template>
                <span>{{ $t('Scans.ShowTiles') }}</span>
            </v-tooltip>
            <template v-if="hasViewer">
                <v-tooltip bottom>
                    <template #activator="{ on }">
                        <v-btn icon tile v-on="on" @click="zoomBy(ZOOM_STEP)">
                            <v-icon>{{ mdiMagnifyPlusOutline }}</v-icon>
                        </v-btn>
                    </template>
                    <span>{{ $t('Scans.ZoomIn') }}</span>
                </v-tooltip>
                <v-tooltip bottom>
                    <template #activator="{ on }">
                        <v-btn icon tile v-on="on" @click="zoomBy(1 / ZOOM_STEP)">
                            <v-icon>{{ mdiMagnifyMinusOutline }}</v-icon>
                        </v-btn>
                    </template>
                    <span>{{ $t('Scans.ZoomOut') }}</span>
                </v-tooltip>
                <v-tooltip bottom>
                    <template #activator="{ on }">
                        <v-btn icon tile v-on="on" @click="zoomToPixels">
                            <v-icon>{{ mdiNumeric1BoxOutline }}</v-icon>
                        </v-btn>
                    </template>
                    <span>{{ $t('Scans.ActualPixels') }}</span>
                </v-tooltip>
                <v-tooltip bottom>
                    <template #activator="{ on }">
                        <v-btn icon tile v-on="on" @click="fitToWindow">
                            <v-icon>{{ mdiFitToPageOutline }}</v-icon>
                        </v-btn>
                    </template>
                    <span>{{ $t('Scans.FitToWindow') }}</span>
                </v-tooltip>
                <v-tooltip bottom>
                    <template #activator="{ on }">
                        <v-btn icon tile v-on="on" @click="fullscreen">
                            <v-icon>{{ mdiFullscreen }}</v-icon>
                        </v-btn>
                    </template>
                    <span>{{ $t('Scans.Fullscreen') }}</span>
                </v-tooltip>
            </template>
        </template>

        <div v-if="hasViewer" class="scan-viewer-wrapper">
            <div ref="viewer" class="scan-viewer" tabindex="0" />
            <div v-if="scaleBar" class="scan-viewer-scalebar">
                <div class="scan-viewer-scalebar-line" :style="{ width: scaleBar.widthPx + 'px' }" />
                <span>{{ scaleBar.label }}</span>
            </div>
            <div v-if="readout" class="scan-viewer-readout">
                <span v-if="readout.stage" class="mr-3">X {{ readout.stage[0] }} mm</span>
                <span v-if="readout.stage" class="mr-3">Y {{ readout.stage[1] }} mm</span>
                <span class="mr-3">{{ readout.pixel[0] }}, {{ readout.pixel[1] }} px</span>
                <span>{{ readout.zoom }}</span>
            </div>
            <v-alert v-if="loadError" dense text type="error" class="scan-viewer-error">
                {{ $t('Scans.TilesFailed') }}
            </v-alert>
        </div>

        <v-card-text v-else-if="scan.can_prepare">
            <p class="mb-3">{{ $t('Scans.NotPrepared') }}</p>
            <v-btn color="primary" :disabled="!klipperReadyForGui || preparing" @click="prepare">
                <v-icon left>{{ mdiImageMultipleOutline }}</v-icon>
                {{ preparing ? $t('Scans.Preparing') : $t('Scans.Prepare') }}
            </v-btn>
            <p v-if="!klipperReadyForGui" class="mt-3 mb-0 text--secondary">{{ $t('Scans.PrepareNeedsKlipper') }}</p>
        </v-card-text>

        <v-card-text v-else>
            <v-alert dense text type="info" class="mb-0">{{ $t('Scans.NoMosaic') }}</v-alert>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
import { Component, Mixins, Prop, Watch } from 'vue-property-decorator'
import OpenSeadragon from 'openseadragon'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import httpClient, { withAuthToken } from '@/plugins/httpClient'
import { formatLength, mmPerPixel, niceLength, pixelToStage, scanFileUrl } from '@/plugins/scanViewer'
import { ScanMetadata, ScanSummary } from '@/types/scans'
import {
    mdiDownload,
    mdiFitToPageOutline,
    mdiFullscreen,
    mdiGrid,
    mdiImageMultipleOutline,
    mdiMagnifyMinusOutline,
    mdiMagnifyPlusOutline,
    mdiMicroscope,
    mdiNumeric1BoxOutline,
} from '@mdi/js'

const TILE_SIZE = 512
const ZOOM_STEP = 2
const SCALE_BAR_MAX_PX = 160
const MAX_ZOOM_PIXEL_RATIO = 4
const TILE_LOAD_TIMEOUT_MS = 60_000
const MM_DECIMALS = 3

interface ScaleBar {
    widthPx: number
    label: string
}

interface Readout {
    pixel: [number, number]
    stage: [string, string] | null
    zoom: string
}

@Component({
    components: { Panel },
})
export default class ScanViewerPanel extends Mixins(BaseMixin) {
    mdiMicroscope = mdiMicroscope
    mdiDownload = mdiDownload
    mdiGrid = mdiGrid
    mdiMagnifyPlusOutline = mdiMagnifyPlusOutline
    mdiMagnifyMinusOutline = mdiMagnifyMinusOutline
    mdiNumeric1BoxOutline = mdiNumeric1BoxOutline
    mdiFitToPageOutline = mdiFitToPageOutline
    mdiFullscreen = mdiFullscreen
    mdiImageMultipleOutline = mdiImageMultipleOutline
    ZOOM_STEP = ZOOM_STEP

    @Prop({ type: Object, required: true }) declare readonly scan: ScanSummary
    @Prop({ type: Object, default: null }) declare readonly metadata: ScanMetadata | null

    viewer: OpenSeadragon.Viewer | null = null
    tracker: OpenSeadragon.MouseTracker | null = null
    loading = false
    loadError = false
    preparing = false
    scaleBar: ScaleBar | null = null
    readout: Readout | null = null
    showTiles = false
    tileOverlays: HTMLElement[] = []
    tilePositions: { col: number; row: number }[] | null = null

    get hasViewer(): boolean {
        return !!this.scan.pyramid && !!this.scan.mosaic?.width && !!this.scan.mosaic?.height
    }

    get pxToStage(): number[][] | null {
        return this.metadata?.mosaic?.px_to_stage ?? null
    }

    get mmPerPx(): [number, number] | null {
        return mmPerPixel(this.pxToStage)
    }

    get positionsAvailable(): boolean {
        return !!this.metadata?.mosaic?.tile_wh && this.scan.kind === 'area'
    }

    get pngUrl(): string | null {
        const png = this.metadata?.mosaic?.png
        if (!png) return null

        return withAuthToken(scanFileUrl(this.apiUrl, this.scan.name, png))
    }

    // Switching scans changes the name and the pyramid together, so both watchers fire for one switch.
    @Watch('scan.name')
    @Watch('scan.pyramid')
    onScanChanged(): void {
        this.destroyViewer()
        this.$nextTick(() => this.createViewer())
    }

    @Watch('running')
    onRunningChanged(running: boolean): void {
        if (!running) this.preparing = false
    }

    get running(): boolean {
        return this.$store.state.printer.scan_camera?.running === true
    }

    mounted(): void {
        this.createViewer()
    }

    beforeDestroy(): void {
        this.destroyViewer()
    }

    createViewer(): void {
        const element = this.$refs.viewer as HTMLElement | undefined
        const width = this.scan.mosaic?.width
        const height = this.scan.mosaic?.height
        if (!this.hasViewer || !element || !this.scan.pyramid || !width || !height) return

        // Never stack a second viewer on an element that already has one.
        this.destroyViewer()
        this.loadError = false
        // The tile source is built from the mosaic's size instead of reading the .dzi file, so every tile request goes
        // through one place that adds the login token.
        const tilesUrl = scanFileUrl(this.apiUrl, this.scan.name, this.scan.pyramid.replace(/\.dzi$/, '_files/'))
        const source = new OpenSeadragon.DziTileSource(width, height, TILE_SIZE, 0, tilesUrl, 'jpg')
        const tileUrl = source.getTileUrl.bind(source)
        source.getTileUrl = (level: number, x: number, y: number) => withAuthToken(tileUrl(level, x, y))

        const viewer = OpenSeadragon({
            element,
            showNavigationControl: false,
            showNavigator: true,
            navigatorPosition: 'BOTTOM_LEFT',
            navigatorAutoFade: false,
            showRotationControl: false,
            maxZoomPixelRatio: MAX_ZOOM_PIXEL_RATIO,
            visibilityRatio: 0.5,
            constrainDuringPan: true,
            timeout: TILE_LOAD_TIMEOUT_MS,
            gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true },
        })
        viewer.addHandler('open-failed', () => (this.loadError = true))
        viewer.addHandler('tile-load-failed', () => (this.loadError = true))
        viewer.addHandler('tile-loaded', () => (this.loadError = false))
        viewer.addHandler('animation', this.updateScaleBar)
        viewer.addHandler('open', this.updateScaleBar)
        viewer.addHandler('resize', this.updateScaleBar)
        viewer.open(source)
        this.viewer = viewer

        this.tracker = new OpenSeadragon.MouseTracker({
            element: viewer.canvas,
            moveHandler: (event) => this.updateReadout(event.position),
            exitHandler: () => (this.readout = null),
        })
        this.showTiles = false
        this.tilePositions = null
    }

    destroyViewer(): void {
        this.removeTileOverlays()
        this.tracker?.destroy()
        this.tracker = null
        this.viewer?.destroy()
        this.viewer = null
        this.scaleBar = null
        this.readout = null
    }

    // Screen pixels per mosaic pixel.
    get screenPerPixel(): number | null {
        const viewport = this.viewer?.viewport
        if (!viewport) return null

        return viewport.viewportToImageZoom(viewport.getZoom(true))
    }

    updateScaleBar(): void {
        const perPixel = this.screenPerPixel
        const mmPer = this.mmPerPx
        if (!perPixel || !mmPer) {
            this.scaleBar = null
            return
        }

        const micrometresPerScreenPixel = (mmPer[0] * 1000) / perPixel
        const length = niceLength(micrometresPerScreenPixel * SCALE_BAR_MAX_PX)
        if (!length) {
            this.scaleBar = null
            return
        }

        this.scaleBar = { widthPx: length / micrometresPerScreenPixel, label: formatLength(length) }
    }

    updateReadout(position: OpenSeadragon.Point): void {
        const viewport = this.viewer?.viewport
        const perPixel = this.screenPerPixel
        if (!viewport || !perPixel) return

        const point = viewport.viewportToImageCoordinates(viewport.pointFromPixel(position))
        const stage = this.pxToStage ? pixelToStage(this.pxToStage, point.x, point.y) : null
        this.readout = {
            pixel: [Math.round(point.x), Math.round(point.y)],
            stage: stage ? [stage[0].toFixed(MM_DECIMALS), stage[1].toFixed(MM_DECIMALS)] : null,
            zoom: this.formatZoom(perPixel),
        }
    }

    formatZoom(screenPerPixel: number): string {
        return screenPerPixel >= 1
            ? `${parseFloat(screenPerPixel.toPrecision(3))}:1`
            : `1:${parseFloat((1 / screenPerPixel).toPrecision(3))}`
    }

    zoomBy(factor: number): void {
        this.viewer?.viewport.zoomBy(factor)
        this.viewer?.viewport.applyConstraints()
    }

    zoomToPixels(): void {
        const viewport = this.viewer?.viewport
        if (!viewport) return

        viewport.zoomTo(viewport.imageToViewportZoom(1))
        viewport.applyConstraints()
    }

    fitToWindow(): void {
        this.viewer?.viewport.goHome()
    }

    fullscreen(): void {
        this.viewer?.setFullScreen(true)
    }

    async toggleTiles(): Promise<void> {
        this.showTiles = !this.showTiles
        if (!this.showTiles) {
            this.removeTileOverlays()
            return
        }

        if (!this.tilePositions) this.tilePositions = await this.loadTilePositions()
        if (this.showTiles) this.addTileOverlays()
    }

    async loadTilePositions(): Promise<{ col: number; row: number }[]> {
        try {
            const response = await httpClient.get(scanFileUrl(this.apiUrl, this.scan.name, 'positions.csv'), {
                responseType: 'text',
            })
            return String(response.data)
                .trim()
                .split('\n')
                .slice(1)
                .map((line) => {
                    const [, , row, col] = line.split(',').map(Number)
                    return { col, row }
                })
                .filter((tile) => Number.isFinite(tile.col) && Number.isFinite(tile.row))
        } catch {
            return []
        }
    }

    addTileOverlays(): void {
        const viewer = this.viewer
        const size = this.metadata?.mosaic?.tile_wh
        if (!viewer || !size || !this.tilePositions) return

        this.removeTileOverlays()
        this.tilePositions.forEach((tile) => {
            const element = document.createElement('div')
            element.className = 'scan-viewer-tile'
            viewer.addOverlay(element, viewer.viewport.imageToViewportRectangle(tile.col, tile.row, size[0], size[1]))
            this.tileOverlays.push(element)
        })
    }

    removeTileOverlays(): void {
        this.tileOverlays.forEach((element) => this.viewer?.removeOverlay(element))
        this.tileOverlays = []
    }

    prepare(): void {
        this.preparing = true
        const script = `SCAN_CAM_PYRAMID NAME=${this.scan.name}`
        this.$store.dispatch('server/addEvent', { message: script, type: 'command' })
        this.$socket.emit('printer.gcode.script', { script })
    }
}
</script>

<style scoped>
.scan-viewer-wrapper {
    position: relative;
    background: #111;
}

.scan-viewer {
    width: 100%;
    height: 70vh;
    min-height: 360px;
}

.scan-viewer-scalebar {
    position: absolute;
    right: 12px;
    bottom: 12px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    color: #fff;
    font-size: 12px;
    text-shadow: 0 0 3px #000;
    pointer-events: none;
}

.scan-viewer-scalebar-line {
    height: 6px;
    margin-bottom: 2px;
    border: 2px solid #fff;
    border-top: none;
    box-shadow: 0 0 3px #000;
}

.scan-viewer-readout {
    position: absolute;
    top: 8px;
    left: 8px;
    padding: 2px 8px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    font-size: 12px;
    pointer-events: none;
}

.scan-viewer-error {
    position: absolute;
    top: 8px;
    right: 8px;
    max-width: 60%;
}

.scan-viewer :deep(.scan-viewer-tile) {
    border: 1px solid rgba(255, 200, 0, 0.7);
    pointer-events: none;
}
</style>
