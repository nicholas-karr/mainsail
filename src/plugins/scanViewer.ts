import { escapePath } from '@/plugins/helpers'

// The Moonraker file root the scan worker's folder is registered as.
const SCAN_ROOT = 'scans'

const NICE_STEPS = [1, 2, 5]

/*
 * URL of a file inside a scan folder, through Moonraker's file API.
 */
export function scanFileUrl(apiUrl: string, scan: string, path: string): string {
    return `${apiUrl}/server/files/${SCAN_ROOT}/${escapePath(`${scan}/${path}`)}`
}

/*
 * Millimetres of stage travel per mosaic pixel along each image axis, from the mosaic's 2 x 3 pixel-to-stage map.
 */
export function mmPerPixel(pxToStage: number[][] | null): [number, number] | null {
    if (!pxToStage || pxToStage.length !== 2 || pxToStage.some((row) => row.length !== 3)) return null

    const [[a, b], [d, e]] = pxToStage
    const perColumn = Math.hypot(a, d)
    const perRow = Math.hypot(b, e)
    if (!(perColumn > 0) || !(perRow > 0)) return null

    return [perColumn, perRow]
}

/*
 * Stage position (mm) of a mosaic pixel.
 */
export function pixelToStage(pxToStage: number[][], col: number, row: number): [number, number] {
    const [[a, b, c], [d, e, f]] = pxToStage

    return [a * col + b * row + c, d * col + e * row + f]
}

/*
 * The longest 1, 2 or 5 x 10^n that is not longer than maxLength, for a scale bar.
 */
export function niceLength(maxLength: number): number {
    if (!(maxLength > 0) || !Number.isFinite(maxLength)) return 0

    const decade = Math.pow(10, Math.floor(Math.log10(maxLength)))
    const step = [...NICE_STEPS].reverse().find((s) => s * decade <= maxLength) ?? NICE_STEPS[0]

    return step * decade
}

/*
 * A length given in micrometres, written in the unit that reads best.
 */
export function formatLength(micrometres: number): string {
    if (micrometres >= 1000) return `${parseFloat((micrometres / 1000).toPrecision(6))} mm`
    if (micrometres >= 1) return `${parseFloat(micrometres.toPrecision(6))} µm`

    return `${parseFloat((micrometres * 1000).toPrecision(6))} nm`
}
