import { describe, expect, it, vi } from 'vitest'
import ProjectorPanel from '@/components/panels/ProjectorPanel.vue'

const createPanel = (imageDisplay: Record<string, unknown> | null, dispatch = vi.fn()) => {
    // See MaterialsPanel.spec.ts for why this is constructed with `new` and typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const panel: any = new ProjectorPanel()
    Object.defineProperty(panel, '$store', {
        value: { state: { printer: imageDisplay ? { image_display: imageDisplay } : {} }, dispatch },
    })
    Object.defineProperty(panel, '$t', { value: (key: string) => key })
    return panel
}

const ready = { display_ready: true, projector_on: true, projector_available: true }

describe('ProjectorPanel status', () => {
    it('reports offline when the printer has no image_display object', () => {
        const panel = createPanel(null)
        expect(panel.statusChipText).toBe('Panels.ProjectorPanel.Offline')
        expect(panel.statusChipColor).toBe('error')
    })

    it('reports ready when the display is ready and nothing is wrong', () => {
        const panel = createPanel(ready)
        expect(panel.statusChipText).toBe('Panels.ProjectorPanel.Ready')
        expect(panel.statusChipColor).toBe('success')
    })

    it('shows a paused print as an error with the reason', () => {
        const panel = createPanel({ ...ready, pause_reason: 'projector timed out' })
        expect(panel.pauseReason).toBe('projector timed out')
        expect(panel.statusChipText).toBe('Panels.ProjectorPanel.PrintPaused')
        expect(panel.statusChipColor).toBe('error')
    })

    it('shows a link fault as an error, and a declined command as nothing at all', () => {
        expect(createPanel({ ...ready, projector_link_error: 'no reply' }).statusChipText).toBe(
            'Panels.ProjectorPanel.LinkError'
        )

        const declined = createPanel({ ...ready, projector_declined: 'already off' })
        expect(declined.linkError).toBeNull()
        expect(declined.statusChipText).toBe('Panels.ProjectorPanel.Ready')
    })

    it('ranks a paused print above a link fault above stale status', () => {
        const all = { ...ready, pause_reason: 'x', projector_link_error: 'y', status_stale: true }
        expect(createPanel(all).statusChipText).toBe('Panels.ProjectorPanel.PrintPaused')
        expect(createPanel({ ...all, pause_reason: null }).statusChipText).toBe('Panels.ProjectorPanel.LinkError')
        expect(createPanel({ ...all, pause_reason: null, projector_link_error: null }).statusChipText).toBe(
            'Panels.ProjectorPanel.Stale'
        )
    })

    it('marks stale status as a warning', () => {
        const panel = createPanel({ ...ready, status_stale: true })
        expect(panel.isStale).toBe(true)
        expect(panel.statusChipColor).toBe('warning')
    })
})

describe('ProjectorPanel resume', () => {
    it('sends RESUME through the shared gcode action so it shows in the console', () => {
        const dispatch = vi.fn()
        createPanel({ ...ready, pause_reason: 'x' }, dispatch).resumePrint()

        expect(dispatch).toHaveBeenCalledOnce()
        expect(dispatch).toHaveBeenCalledWith('printer/sendGcode', 'RESUME')
    })
})

describe('ProjectorPanel controls', () => {
    it('grays out the controls unless the server answers and the serial link works', () => {
        expect(createPanel(ready).isConnected).toBe(true)
        expect(createPanel({ ...ready, projector_on: false, projector_available: false }).isConnected).toBe(true)
        expect(createPanel({ ...ready, status_stale: true }).isConnected).toBe(false)
        expect(createPanel({ ...ready, projector_link_error: 'no reply' }).isConnected).toBe(false)
    })

    it('sends the command to the printer and shows it in the console', () => {
        const dispatch = vi.fn()
        const emit = vi.fn()
        const panel = createPanel(ready, dispatch)
        Object.defineProperty(panel, '$socket', { value: { emit } })

        panel.sendCommand('PROJECTOR_STANDBY', 'projectorStandby')

        expect(dispatch).toHaveBeenCalledWith('server/addEvent', { message: 'PROJECTOR_STANDBY', type: 'command' })
        expect(emit).toHaveBeenCalledWith(
            'printer.gcode.script',
            { script: 'PROJECTOR_STANDBY' },
            { loading: 'projectorStandby' }
        )
    })

    it('offers to turn the projector off only while it is on', () => {
        expect(createPanel(ready).powerLabel).toBe('Panels.ProjectorPanel.TurnOff')
        expect(createPanel({ ...ready, projector_on: false }).powerLabel).toBe('Panels.ProjectorPanel.TurnOn')
    })
})
