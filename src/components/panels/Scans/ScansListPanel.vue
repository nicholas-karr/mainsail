<template>
    <panel :icon="mdiMicroscope" :title="$t('Scans.Headline')" card-class="scans-list-panel" :loading="loading">
        <template #buttons>
            <v-btn icon tile :disabled="loading" @click="$emit('refresh')">
                <v-icon>{{ mdiRefresh }}</v-icon>
            </v-btn>
        </template>

        <v-list v-if="scans.length" dense class="py-0 scans-list">
            <v-list-item
                v-for="scan in scans"
                :key="scan.name"
                :input-value="scan.name === selected"
                three-line
                @click="$emit('select', scan.name)">
                <v-list-item-avatar tile size="64" class="scans-list-thumbnail">
                    <v-img v-if="thumbnailUrl(scan)" :src="thumbnailUrl(scan)" :aspect-ratio="1" contain />
                    <v-icon v-else>{{ kindIcon(scan) }}</v-icon>
                </v-list-item-avatar>
                <v-list-item-content>
                    <v-list-item-title>{{ scan.name }}</v-list-item-title>
                    <v-list-item-subtitle>{{ details(scan) }}</v-list-item-subtitle>
                    <v-list-item-subtitle>
                        <v-chip v-if="scan.complete === false" x-small label color="warning" class="mr-1">
                            {{ $t('Scans.Incomplete') }}
                        </v-chip>
                        <v-chip v-else-if="scan.can_prepare" x-small label class="mr-1">
                            {{ $t('Scans.NotPreparedShort') }}
                        </v-chip>
                        <span class="text--secondary">{{ date(scan) }}</span>
                    </v-list-item-subtitle>
                </v-list-item-content>
            </v-list-item>
        </v-list>
        <v-card-text v-else-if="!loading">
            <p class="mb-0">{{ error ? $t('Scans.LoadFailed') : $t('Scans.NoScans') }}</p>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
import { Component, Mixins, Prop } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { withAuthToken } from '@/plugins/httpClient'
import { scanFileUrl } from '@/plugins/scanViewer'
import { ScanSummary } from '@/types/scans'
import {
    mdiCameraBurst,
    mdiFileImageOutline,
    mdiImageFilterCenterFocus,
    mdiMicroscope,
    mdiRefresh,
    mdiVideoOutline,
    mdiViewGridOutline,
} from '@mdi/js'

const MILLISECONDS = 1000

@Component({
    components: { Panel },
})
export default class ScansListPanel extends Mixins(BaseMixin) {
    mdiMicroscope = mdiMicroscope
    mdiRefresh = mdiRefresh

    @Prop({ type: Array, required: true }) declare readonly scans: ScanSummary[]
    @Prop({ type: String, default: null }) declare readonly selected: string | null
    @Prop({ type: Boolean, default: false }) declare readonly loading: boolean
    @Prop({ type: Boolean, default: false }) declare readonly error: boolean

    thumbnailUrl(scan: ScanSummary): string | null {
        if (!scan.thumbnail) return null

        return withAuthToken(scanFileUrl(this.apiUrl, scan.name, scan.thumbnail))
    }

    kindIcon(scan: ScanSummary): string {
        return (
            {
                area: mdiViewGridOutline,
                tiles: mdiCameraBurst,
                record: mdiVideoOutline,
                focus: mdiImageFilterCenterFocus,
                images: mdiFileImageOutline,
            }[scan.kind] ?? mdiFileImageOutline
        )
    }

    details(scan: ScanSummary): string {
        const parts = [this.$t(`Scans.Kind.${scan.kind}`)]
        if (scan.mosaic?.width && scan.mosaic?.height) parts.push(`${scan.mosaic.width} × ${scan.mosaic.height} px`)
        else if (scan.tiles) parts.push(this.$t('Scans.TileCount', { count: scan.tiles }))

        return parts.join(' · ')
    }

    date(scan: ScanSummary): string {
        const time = scan.created ? new Date(scan.created.replace(' ', 'T')) : new Date(scan.modified * MILLISECONDS)

        return time.toLocaleString()
    }
}
</script>

<style scoped>
.scans-list {
    max-height: 70vh;
    overflow-y: auto;
}

.scans-list-thumbnail {
    background: rgba(128, 128, 128, 0.15);
}
</style>
