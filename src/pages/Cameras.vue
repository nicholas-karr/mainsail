<template>
    <div class="cameras-page" :style="{ height: 'calc(100vh - 110px)' }">
        <div v-if="!webcams.length" class="pa-6 text-center">{{ $t('Cameras.NoWebcams') }}</div>

        <!-- GRID: all cams, or a single one filling the area -->
        <div v-else class="cameras-grid" :class="{ 'cameras-grid--single': !!expandedCam }">
            <div
                v-for="cam in visibleCams"
                :key="cam.uid || cam.name"
                class="cameras-tile"
                :title="expandedCam ? $t('Cameras.ClickToShrink') : $t('Cameras.ClickToExpand')"
                @click="toggle(cam.name)">
                <webcam-wrapper-item :webcam="cam" :show-fps="false" class="cameras-feed" />
                <span class="cameras-label">{{ cam.name }}</span>
            </div>
        </div>

        <!-- OVERLAY: toolhead menu + joystick, centred and see-through -->
        <div v-if="showOverlay" class="cameras-overlay">
            <div class="cameras-overlay__bar">
                <v-btn x-small icon @click="showOverlay = false">
                    <v-icon small>{{ mdiClose }}</v-icon>
                </v-btn>
            </div>
            <joystick-control />
            <div class="text-center pb-1">
                <v-btn
                    x-small
                    color="warning"
                    :disabled="!klipperReadyForGui || printer_state === 'printing'"
                    @click="syntheticHome">
                    {{ $t('Cameras.SyntheticHome') }}
                </v-btn>
            </div>
            <toolhead-control-panel />
        </div>
        <v-btn v-else fab small class="cameras-overlay-toggle" @click="showOverlay = true">
            <v-icon>{{ mdiGamepad }}</v-icon>
        </v-btn>
    </div>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import WebcamWrapperItem from '@/components/webcams/WebcamWrapperItem.vue'
import ToolheadControlPanel from '@/components/panels/ToolheadControlPanel.vue'
import JoystickControl from '@/components/panels/ToolheadControls/JoystickControl.vue'
import { GuiWebcamStateWebcam } from '@/store/gui/webcams/types'
import { mdiClose, mdiGamepad } from '@mdi/js'

@Component({
    components: { WebcamWrapperItem, ToolheadControlPanel, JoystickControl },
})
export default class PageCameras extends Mixins(BaseMixin) {
    mdiClose = mdiClose
    mdiGamepad = mdiGamepad

    expanded: string | null = null
    showOverlay = true

    get webcams(): GuiWebcamStateWebcam[] {
        return this.$store.getters['gui/webcams/getWebcams'] ?? []
    }

    get expandedCam(): GuiWebcamStateWebcam | undefined {
        return this.webcams.find((cam) => cam.name === this.expanded)
    }

    get visibleCams(): GuiWebcamStateWebcam[] {
        return this.expandedCam ? [this.expandedCam] : this.webcams
    }

    /** Declares XYZ homed at a fixed position WITHOUT moving - the head's real position is not checked. */
    syntheticHome() {
        if (!window.confirm(this.$t('Cameras.SyntheticHomeConfirm') as string)) return
        this.$socket.emit('printer.gcode.script', { script: 'SET_KINEMATIC_POSITION X=130 Y=90 Z=2' })
    }

    toggle(name: string) {
        this.expanded = this.expanded === name ? null : name
    }
}
</script>

<style scoped>
.cameras-page {
    position: relative;
    overflow: hidden;
}
.cameras-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-auto-rows: 1fr;
    gap: 4px;
    height: 100%;
}
.cameras-grid--single {
    grid-template-columns: 1fr;
}
.cameras-tile {
    position: relative;
    overflow: hidden;
    cursor: pointer;
    background: #000;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 0;
}
.cameras-feed {
    width: 100%;
    height: 100%;
}
.cameras-tile ::v-deep .webcamBackground {
    width: 100%;
    height: 100%;
    max-height: none;
    aspect-ratio: auto !important;
    padding: 0 !important;
}
.cameras-tile ::v-deep .webcamImage {
    height: 100%;
    object-fit: contain;
}
.cameras-label {
    position: absolute;
    left: 8px;
    top: 6px;
    padding: 1px 8px;
    border-radius: 4px;
    font-size: 12px;
    color: #fff;
    background: rgba(0, 0, 0, 0.5);
    pointer-events: none;
}
.cameras-overlay {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 340px;
    max-width: 92%;
    max-height: 96%;
    overflow-y: auto;
    opacity: 0.55;
    transition: opacity 0.15s;
    z-index: 5;
}
.cameras-overlay:hover,
.cameras-overlay:active {
    opacity: 0.92;
}
.cameras-overlay ::v-deep .v-card {
    background: rgba(20, 20, 20, 0.45) !important;
}
.cameras-overlay__bar {
    text-align: right;
}
.cameras-overlay-toggle {
    position: absolute;
    right: 12px;
    bottom: 12px;
    opacity: 0.7;
    z-index: 5;
}
</style>
