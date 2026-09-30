import { describe, expect, it } from 'vitest'
import PageMachine from '@/pages/Machine.vue'

const createPage = (components: string[]) => {
    // Constructing the class component with `new` gives it a `never` type,
    // so it is typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const page: any = new PageMachine()

    Object.defineProperty(page, '$store', {
        value: { state: { server: { components } } },
    })

    return page
}

describe('PageMachine firmwareBuildAvailable', () => {
    it('shows the Firmware panel when Moonraker loads firmware_build', () => {
        expect(createPage(['authorization', 'firmware_build']).firmwareBuildAvailable).toBe(true)
    })

    it('hides the Firmware panel without the firmware_build component', () => {
        expect(createPage(['authorization']).firmwareBuildAvailable).toBe(false)
    })
})
