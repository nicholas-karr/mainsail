import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TheLoginDialog from '@/components/dialogs/TheLoginDialog.vue'

let currentStore: unknown = null
Object.defineProperty(TheLoginDialog.prototype, '$store', { get: () => currentStore, configurable: true })

// Runs the dialog's address check for a page opened at `href` and returns
// what it did with the address bar and the password.
const openAt = async (href: string) => {
    const replaceState = vi.fn()
    vi.stubGlobal('window', { location: { href }, history: { replaceState } })
    currentStore = { dispatch: vi.fn().mockResolvedValue('') }

    // See MaterialsPanel.spec.ts for why this is constructed with `new` and typed `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dialog: any = new TheLoginDialog()
    const submit = vi.spyOn(dialog, 'submit').mockResolvedValue(undefined)
    await dialog.loginFromAddress()

    return { dialog, submit, replaceState }
}

describe('TheLoginDialog one-click login link', () => {
    beforeEach(() => {
        vi.unstubAllGlobals()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('does nothing when the address carries no password', async () => {
        const { dialog, submit, replaceState } = await openAt('http://printer.local/#/dashboard')

        expect(submit).not.toHaveBeenCalled()
        expect(replaceState).not.toHaveBeenCalled()
        expect(dialog.password).toBe('')
    })

    it('logs in with a password from the fragment and removes it from the address', async () => {
        const { dialog, submit, replaceState } = await openAt('http://printer.local/#password=hunter2')

        expect(dialog.password).toBe('hunter2')
        expect(submit).toHaveBeenCalledOnce()
        expect(replaceState).toHaveBeenCalledWith({}, '', '/')
    })

    it('keeps other fragment parameters when it removes the password', async () => {
        const { replaceState } = await openAt('http://printer.local/#password=hunter2&tab=console')

        expect(replaceState).toHaveBeenCalledWith({}, '', '/#tab=console')
    })

    it('still honors an older query-string link, and keeps the rest of the address', async () => {
        const { dialog, replaceState } = await openAt('http://printer.local/?password=hunter2&lang=de#top')

        expect(dialog.password).toBe('hunter2')
        expect(replaceState).toHaveBeenCalledWith({}, '', '/?lang=de#top')
    })

    it('decodes a percent-encoded password', async () => {
        const { dialog } = await openAt('http://printer.local/#password=p%40ss%20word')

        expect(dialog.password).toBe('p@ss word')
    })
})
