import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlateCalibrationDialog from '@/components/dialogs/PlateCalibrationDialog.vue'

// Vue evaluates watchers while the instance is being constructed, so $store
// must already be reachable then. See TheToolheadMountDialog.spec.ts.
let currentStore: unknown = null
let currentSocket: unknown = null
Object.defineProperty(PlateCalibrationDialog.prototype, '$store', { get: () => currentStore, configurable: true })
Object.defineProperty(PlateCalibrationDialog.prototype, '$socket', { get: () => currentSocket, configurable: true })
Object.defineProperty(PlateCalibrationDialog.prototype, '$t', { value: (key: string) => key, configurable: true })

const createDialog = (printer: Record<string, unknown> = {}, loadings: string[] = []) => {
    const scripts: string[] = []
    currentStore = {
        state: {
            gui: { control: { feedrateXY: 100, feedrateZ: 7 } },
            socket: { loadings },
            printer: {
                image_display: { window_width: 1000, window_height: 500, display_ready: true },
                toolhead: { homed_axes: 'xyz' },
                toolheads: { toolheads: { nhk: {}, syringe: {} } },
                ...printer,
            },
        },
        dispatch: vi.fn(),
    }
    currentSocket = {
        emit: (method: string, params: { script: string }) => {
            if (method === 'printer.gcode.script') scripts.push(params.script)
        },
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dialog: any = new PlateCalibrationDialog()
    return { dialog, scripts }
}

describe('PlateCalibrationDialog', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('starts with the whole projector frame', () => {
        const { dialog } = createDialog()
        dialog.onShowDialogChanged(true)
        expect(dialog.rect).toEqual({ x: 0, y: 0, w: 1000, h: 500 })
    })

    it('starts from the saved rectangle', () => {
        const { dialog } = createDialog({ plate_calibration: { rect: [10, 20, 300, 200] } })
        dialog.onShowDialogChanged(true)
        expect(dialog.rect).toEqual({ x: 10, y: 20, w: 300, h: 200 })
    })

    it('shows the focus pattern when it opens', () => {
        const { dialog, scripts } = createDialog()
        dialog.onShowDialogChanged(true)
        expect(scripts).toEqual(['CAL_PROJECTOR_FOCUS_START'])
        dialog.closeDialog()
    })

    it('starts a cold projector in the background, once, without waiting for it', () => {
        const cold = { image_display: { window_width: 1000, window_height: 500, display_ready: false } }
        const { dialog, scripts } = createDialog(cold)
        dialog.onShowDialogChanged(true)
        expect(scripts).toEqual(['PROJECTOR_ON WAIT=0'])
        dialog.ensureProjector()
        dialog.nudge('right', -1)
        vi.advanceTimersByTime(200)
        expect(scripts).toEqual(['PROJECTOR_ON WAIT=0'])
        dialog.closeDialog()
    })

    it('shows the pattern as soon as the projector reports ready', () => {
        const { dialog, scripts } = createDialog()
        Object.defineProperty(dialog, 'showDialog', { get: () => true })
        dialog.onDisplayReadyChanged(true)
        expect(scripts).toEqual(['CAL_PROJECTOR_FOCUS_START'])
        scripts.length = 0
        dialog.onDisplayReadyChanged(false)
        expect(scripts).toEqual([])
    })

    it('tells the user the projector is starting, then ready, then that the pattern is up', () => {
        const cold = { image_display: { window_width: 1000, window_height: 500, display_ready: false } }
        const starting = createDialog(cold).dialog
        expect(starting.projectorAlert.text).toBe('Panels.PlateCalibration.ProjectorStarting')
        expect(starting.patternShowing).toBe(false)

        const warm = createDialog().dialog
        expect(warm.projectorAlert.text).toBe('Panels.PlateCalibration.ProjectorShowing')

        const showing = createDialog({ plate_calibration: { preview: 'focus' } }).dialog
        expect(showing.patternShowing).toBe(true)
        expect(showing.projectorAlert.text).toBe('Panels.PlateCalibration.ProjectorReady')
        showing.step = 2
        expect(showing.patternShowing).toBe(false)
    })

    it('counts the wait in minutes and seconds', () => {
        const { dialog } = createDialog()
        dialog.openedAt = 1000
        dialog.now = 1000 + 75_000
        expect(dialog.elapsedText).toBe('1:15')
    })

    it('keeps the rectangle inside the frame', () => {
        const { dialog } = createDialog()
        expect(dialog.clamp({ x: -50, y: 480, w: 2000, h: 100 })).toEqual({ x: 0, y: 400, w: 1000, h: 100 })
        expect(dialog.clamp({ x: 0, y: 0, w: 0, h: 0 })).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    })

    it('moves one edge at a time by the chosen step and previews it once', () => {
        const { dialog, scripts } = createDialog()
        dialog.step = 2
        dialog.rect = { x: 100, y: 100, w: 400, h: 200 }
        dialog.pxStep = 5
        dialog.nudge('left', 1)
        dialog.nudge('left', 1)
        dialog.nudge('bottom', -1)
        expect(dialog.rect).toEqual({ x: 110, y: 100, w: 390, h: 195 })
        vi.advanceTimersByTime(200)
        expect(scripts).toEqual(['CAL_PLATE_RECT X=110 Y=100 W=390 H=195'])
    })

    it('does not preview the rectangle outside the plate step', () => {
        const { dialog, scripts } = createDialog()
        dialog.step = 1
        dialog.nudge('right', 1)
        vi.advanceTimersByTime(200)
        expect(scripts).toEqual([])
    })

    it('saves the focus, the rectangle and the nozzle, one step at a time', () => {
        const { dialog, scripts } = createDialog()
        dialog.rect = { x: 1, y: 2, w: 3, h: 4 }
        dialog.tool = 'syringe'
        dialog.saveFocus()
        expect(dialog.step).toBe(2)
        dialog.saveRect()
        expect(dialog.step).toBe(3)
        dialog.saveTool()
        expect(dialog.step).toBe(4)
        expect(scripts).toEqual([
            'CAL_PROJECTOR_FOCUS_SAVE',
            'CAL_PLATE_RECT_SAVE X=1 Y=2 W=3 H=4',
            'CAL_TOOL_SAVE TOOL=syringe',
        ])
    })

    it('jogs with the chosen step and feedrate', () => {
        const { dialog } = createDialog()
        dialog.doSendMove = vi.fn()
        dialog.zStep = 0.05
        dialog.jog('Z', -1)
        dialog.xyStep = 5
        dialog.jog('X', 1)
        expect(dialog.doSendMove).toHaveBeenNthCalledWith(1, 'Z-0.05', 7)
        expect(dialog.doSendMove).toHaveBeenNthCalledWith(2, 'X+5', 100)
    })

    it('needs Z homed to save the focus and all axes to save a nozzle', () => {
        const zOnly = createDialog({ toolhead: { homed_axes: 'z' } }).dialog
        expect(zOnly.zHomed).toBe(true)
        expect(zOnly.allHomed).toBe(false)
        expect(createDialog({ toolhead: { homed_axes: '' } }).dialog.zHomed).toBe(false)
        expect(createDialog().dialog.allHomed).toBe(true)
    })

    it('keeps Z jogging and saving behind homing Z', () => {
        const { dialog, scripts } = createDialog({ toolhead: { homed_axes: 'xy' } })
        expect(dialog.zHomed).toBe(false)
        expect(dialog.allHomed).toBe(false)
        dialog.send('G28 Z', 'plateHomeZ')
        expect(scripts).toEqual(['G28 Z'])
        expect(createDialog({ toolhead: { homed_axes: '' } }).dialog.zHomed).toBe(false)
    })

    it('blocks the wizard while homing runs, and does not close in the middle of it', () => {
        expect(createDialog().dialog.homing).toBe(false)
        expect(createDialog({}, ['plateHomeAll']).dialog.homing).toBe(true)

        const { dialog, scripts } = createDialog({}, ['plateHomeZ'])
        expect(dialog.homing).toBe(true)
        dialog.closeDialog()
        expect(scripts).toEqual([])
    })

    it('lists the toolheads as nozzles', () => {
        expect(createDialog().dialog.toolNames).toEqual(['nhk', 'syringe'])
    })

    it('clears the projector when it closes', () => {
        const { dialog, scripts } = createDialog()
        dialog.showDialog = true
        dialog.closeDialog()
        expect(scripts).toContain('CAL_CANCEL')
    })

    it('summarizes what is saved, the SLA focus separately from the nozzles', () => {
        const { dialog } = createDialog({
            plate_calibration: {
                rect: [1, 2, 3, 4],
                sla_tool: 'sla',
                offsets: { sla: { z: 12.5 }, nhk: { x: 1, y: 2, z: 3 } },
            },
        })
        const rows = dialog.summary
        expect(rows.map((r: { label: string }) => r.label)).toEqual([
            'Panels.PlateCalibration.Plate',
            'Panels.PlateCalibration.FocusHeight',
            'nhk',
        ])
        expect(rows[1].value).toBe('Z 12.500')
        expect(rows[2].value).toBe('X 1.000  Y 2.000  Z 3.000')
    })
})
