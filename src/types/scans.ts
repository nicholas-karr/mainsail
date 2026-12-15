/*
 * What Moonraker's /server/scan_camera/scans and /scan return for the scan viewer. The fields are written by the
 * scan worker (scan.json) and summarized by Moonraker's scan_camera component.
 */
export type ScanKind = 'area' | 'tiles' | 'record' | 'focus' | 'images'

export interface ScanSummary {
    name: string
    modified: number
    created: string | null
    kind: ScanKind
    // false for a capture that did not finish, null when the folder predates scan.json
    complete: boolean | null
    tiles: number | null
    mosaic: { width: number | null; height: number | null } | null
    // path of the Deep Zoom file inside the scan folder, null until the viewer tiles have been made
    pyramid: string | null
    can_prepare: boolean
    thumbnail: string | null
    has_metadata: boolean
}

export interface ScanMosaicMetadata {
    w: number
    h: number
    // tile size, tile count and registration figures are null for a scan described after the fact (see Moonraker's
    // SCAN_CAM_PYRAMID), which has only the mosaic and the tile positions
    tile_wh: [number, number] | null
    tiles: number | null
    registered_pairs: number | null
    residual_px: number | null
    pyramid: string | null
    preview: string | null
    png: string | null
    // 2 x 3 map from mosaic pixels (col, row, 1) to stage mm (x, y), null when the tiles lie on a line
    px_to_stage: number[][] | null
    px_to_stage_rms_mm: number | null
}

export interface ScanMetadata {
    version?: number
    created?: string
    kind?: ScanKind
    region?: [number, number, number, number]
    overlap?: number
    grid?: [number, number]
    focus?: string
    camera?: {
        wh?: [number, number]
        exposure_us?: number | null
        iso?: number | null
        q?: number | null
        latency_ms?: number | null
    }
    stage?: {
        A?: number[][]
        um_per_px?: [number, number]
        fov_mm?: [number, number]
        rotation_deg?: number
        skew_deg?: number
        time?: string
    }
    capture?: {
        tiles?: number
        settle?: number
        avg?: number
        zstack?: number
        dz?: number
        corrections?: string
        z_range?: [number, number]
        done?: boolean
        started?: string
        finished?: string
    }
    mosaic?: ScanMosaicMetadata
}

export interface ScanDetail {
    summary: ScanSummary
    metadata: ScanMetadata
}
