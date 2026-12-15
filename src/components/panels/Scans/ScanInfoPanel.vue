<template>
    <panel :icon="mdiInformationOutline" :title="$t('Scans.Details')" card-class="scan-info-panel" :collapsible="true">
        <v-card-text v-if="sections.length" class="pa-0">
            <v-simple-table dense>
                <tbody>
                    <template v-for="section in sections">
                        <tr :key="section.title" class="scan-info-section">
                            <th colspan="2">{{ section.title }}</th>
                        </tr>
                        <tr v-for="row in section.rows" :key="section.title + row.label">
                            <td class="text--secondary">{{ row.label }}</td>
                            <td>{{ row.value }}</td>
                        </tr>
                    </template>
                </tbody>
            </v-simple-table>
        </v-card-text>
        <v-card-text v-else>
            <p class="mb-0">{{ $t('Scans.NoMetadata') }}</p>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
import { Component, Mixins, Prop } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { formatLength, mmPerPixel } from '@/plugins/scanViewer'
import { ScanMetadata, ScanSummary } from '@/types/scans'
import { mdiInformationOutline } from '@mdi/js'

const MICROMETRES_PER_MM = 1000

interface InfoRow {
    label: string
    value: string
}

interface InfoSection {
    title: string
    rows: InfoRow[]
}

@Component({
    components: { Panel },
})
export default class ScanInfoPanel extends Mixins(BaseMixin) {
    mdiInformationOutline = mdiInformationOutline

    @Prop({ type: Object, required: true }) declare readonly scan: ScanSummary
    @Prop({ type: Object, default: null }) declare readonly metadata: ScanMetadata | null

    get sections(): InfoSection[] {
        const meta = this.metadata
        if (!meta) return []

        return [
            this.scanSection(meta),
            this.cameraSection(meta),
            this.stageSection(meta),
            this.mosaicSection(meta),
        ].filter((section) => section.rows.length)
    }

    row(label: string, value: string | number | null | undefined, unit = ''): InfoRow[] {
        if (value === null || value === undefined || value === '') return []

        return [{ label: this.$t(`Scans.Info.${label}`).toString(), value: `${value}${unit}` }]
    }

    scanSection(meta: ScanMetadata): InfoSection {
        const capture = meta.capture
        const region = meta.region?.map((v) => v.toFixed(2)).join(', ')

        return {
            title: this.$t('Scans.Info.Scan').toString(),
            rows: [
                ...this.row('Created', meta.created),
                ...this.row('Finished', capture?.finished),
                ...this.row('Region', region, ' mm'),
                ...this.row('Grid', meta.grid?.join(' × ')),
                ...this.row('Overlap', meta.overlap !== undefined ? Math.round(meta.overlap * 100) : null, ' %'),
                ...this.row('Tiles', capture?.tiles),
                ...this.row('Averaged', capture?.avg && capture.avg > 1 ? capture.avg : null, ' ×'),
                ...this.row('FocusStack', capture?.zstack && capture.zstack > 1 ? capture.zstack : null, ' ×'),
                ...this.row(
                    'ZRange',
                    capture?.z_range ? `${capture.z_range[0].toFixed(3)} … ${capture.z_range[1].toFixed(3)}` : null,
                    ' mm'
                ),
                ...this.row('Focus', meta.focus),
                ...this.row('Corrections', capture?.corrections),
            ],
        }
    }

    cameraSection(meta: ScanMetadata): InfoSection {
        const camera = meta.camera

        return {
            title: this.$t('Scans.Info.Camera').toString(),
            rows: [
                ...this.row('Resolution', camera?.wh?.join(' × '), ' px'),
                ...this.row('Exposure', camera?.exposure_us ? camera.exposure_us / MICROMETRES_PER_MM : null, ' ms'),
                ...this.row('Iso', camera?.iso),
                ...this.row('JpegQuality', camera?.q),
            ],
        }
    }

    stageSection(meta: ScanMetadata): InfoSection {
        const stage = meta.stage
        const perPixel = mmPerPixel(meta.mosaic?.px_to_stage ?? null)
        const resolution = perPixel
            ? perPixel.map((mm) => formatLength(mm * MICROMETRES_PER_MM)).join(' × ')
            : stage?.um_per_px?.map((um) => formatLength(um)).join(' × ')

        return {
            title: this.$t('Scans.Info.Stage').toString(),
            rows: [
                ...this.row('PixelSize', resolution),
                ...this.row('FieldOfView', stage?.fov_mm?.map((v) => v.toFixed(2)).join(' × '), ' mm'),
                ...this.row('Rotation', stage?.rotation_deg !== undefined ? stage.rotation_deg.toFixed(2) : null, ' °'),
                ...this.row('Calibrated', stage?.time),
            ],
        }
    }

    mosaicSection(meta: ScanMetadata): InfoSection {
        const mosaic = meta.mosaic

        return {
            title: this.$t('Scans.Info.Mosaic').toString(),
            rows: [
                ...this.row('Size', mosaic ? `${mosaic.w} × ${mosaic.h}` : null, ' px'),
                ...this.row('RegisteredPairs', mosaic?.registered_pairs),
                ...this.row('Residual', mosaic?.residual_px != null ? mosaic.residual_px.toFixed(2) : null, ' px'),
                ...this.row(
                    'PositionFit',
                    mosaic?.px_to_stage_rms_mm !== null && mosaic?.px_to_stage_rms_mm !== undefined
                        ? (mosaic.px_to_stage_rms_mm * MICROMETRES_PER_MM).toFixed(1)
                        : null,
                    ' µm'
                ),
            ],
        }
    }
}
</script>

<style scoped>
.scan-info-section th {
    background: rgba(128, 128, 128, 0.15);
}
</style>
