import { describe, expect, it } from 'vitest'
import TheTopCornerMenu from '@/components/TheTopCornerMenu.vue'

const createMenu = (components: string[]) => {
    // Constructing the class component with `new` gives it a `never` type,
    // so it is typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const menu: any = new TheTopCornerMenu()

    Object.defineProperty(menu, '$store', {
        value: { state: { server: { components } } },
    })

    return menu
}

describe('TheTopCornerMenu printerServicesAvailable', () => {
    it('shows Restart All when Moonraker loads printer_services', () => {
        expect(createMenu(['authorization', 'printer_services']).printerServicesAvailable).toBe(true)
    })

    it('hides Restart All without the printer_services component', () => {
        expect(createMenu(['authorization']).printerServicesAvailable).toBe(false)
    })
})
