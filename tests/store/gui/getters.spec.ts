import { describe, expect, it } from 'vitest'
import { getters } from '@/store/gui/getters'
import { getDefaultState } from '@/store/gui/index'
import { allDashboardPanels } from '@/store/variables'
import type { GuiState, GuiStateLayoutoption } from '@/store/gui/types'
import type { RootState } from '@/store/types'

// getAllPossiblePanels drops a panel whenever its backing printer object is
// missing. These tests isolate the materials and toolheads filters by making
// every other filter pass, then toggling only their printer objects.
const callGetAllPossiblePanels = (hasMaterials: boolean, hasToolheads = true): string[] => {
    const state = { macros: { mode: 'simple' } } as unknown as GuiState
    const gettersMock: Record<string, unknown> = {
        'macros/getAllMacrogroups': [],
        'webcams/getWebcams': [{}],
    }
    const rootGettersMock: Record<string, unknown> = {
        'printer/getKinematics': 'cartesian',
        'printer/getExtruders': [{}],
    }
    const rootState = {
        printer: {
            heaters: { available_sensors: ['extruder'] },
            image_display: {},
            ...(hasMaterials ? { materials: { materials: {}, slot_groups: {} } } : {}),
            ...(hasToolheads ? { toolheads: { toolheads: {}, docks: [], order: [] } } : {}),
        },
        server: { components: ['spoolman'] },
    } as unknown as RootState

    const fn = getters.getAllPossiblePanels as (
        s: GuiState,
        g: Record<string, unknown>,
        rs: RootState,
        rg: Record<string, unknown>
    ) => string[]
    return fn(state, gettersMock, rootState, rootGettersMock)
}

describe('gui/getAllPossiblePanels materials visibility', () => {
    it('includes the materials panel when a materials printer object exists', () => {
        expect(callGetAllPossiblePanels(true)).toContain('materials')
    })

    it('removes the materials panel when no materials printer object exists', () => {
        expect(callGetAllPossiblePanels(false)).not.toContain('materials')
    })
})

describe('gui/getAllPossiblePanels toolheads visibility', () => {
    it('includes the toolheads panel when a toolheads printer object exists', () => {
        expect(callGetAllPossiblePanels(true, true)).toContain('toolheads')
    })

    it('removes the toolheads panel when no toolheads printer object exists', () => {
        expect(callGetAllPossiblePanels(true, false)).not.toContain('toolheads')
    })

    it('does not tie the toolheads panel to the materials object', () => {
        expect(callGetAllPossiblePanels(false, true)).toContain('toolheads')
    })
})

describe('gui default layout places materials directly above temperature', () => {
    const dashboard = getDefaultState().dashboard as unknown as Record<string, GuiStateLayoutoption[]>

    it('lists materials immediately before temperature in every layout that has temperature', () => {
        const layoutsWithTemperature = Object.keys(dashboard).filter(
            (key) => Array.isArray(dashboard[key]) && dashboard[key].some((p) => p?.name === 'temperature')
        )
        // sanity: the fixture should actually contain temperature layouts
        expect(layoutsWithTemperature.length).toBeGreaterThan(0)

        for (const key of layoutsWithTemperature) {
            const names = dashboard[key].map((p) => p.name)
            const tempIndex = names.indexOf('temperature')
            expect(names[tempIndex - 1], `layout ${key}`).toBe('materials')
        }
    })

    it('registers materials directly before temperature in the generic panel list', () => {
        const materialsIndex = allDashboardPanels.indexOf('materials')
        const temperatureIndex = allDashboardPanels.indexOf('temperature')
        expect(materialsIndex).toBeGreaterThanOrEqual(0)
        expect(temperatureIndex).toBe(materialsIndex + 1)
    })
})
