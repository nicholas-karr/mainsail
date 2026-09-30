import { describe, expect, it, vi } from 'vitest'
import { getters } from '@/store/server/getters'
import type { GetterTree } from 'vuex'
import type { ServerState } from '@/store/server/types'
import type { RootState } from '@/store/types'

// DOMPurify needs a browser DOM, which the test environment does not have
vi.mock('dompurify', () => ({ default: { sanitize: (html: string) => html } }))

const getConsoleEvents = (getters as GetterTree<ServerState, RootState>).getConsoleEvents as (
    state: ServerState
) => (reverse?: boolean, limit?: number) => { message: string; formatMessage: string; type: string }[]

const stateWith = (events: unknown[] = [], cleared = false) =>
    ({ events, console_cleared_this_session: cleared }) as unknown as ServerState

describe('server/getConsoleEvents help text', () => {
    it('adds the help text to a console with few entries', () => {
        const events = getConsoleEvents(stateWith())()

        expect(events).toHaveLength(1)
        expect(events[0].type).toBe('response')
    })

    it('keeps the plain message free of markup and the formatted one linked', () => {
        const [help] = getConsoleEvents(stateWith())()

        expect(help.message).toContain('- Type HELP to get a list of available commands.')
        expect(help.message).not.toContain('<')
        expect(help.message.endsWith('\n')).toBe(false)
        expect(help.formatMessage).toContain('<a class="command text--blue">HELP</a>')
    })

    it('shows the same five lines in both versions', () => {
        const [help] = getConsoleEvents(stateWith())()

        expect(help.message.split('\n')).toHaveLength(5)
        expect(help.formatMessage.split('<br>').filter((line) => line !== '')).toHaveLength(5)
    })

    it('leaves the console alone once it was cleared', () => {
        expect(getConsoleEvents(stateWith([], true))()).toHaveLength(0)
    })

    it('leaves a console with plenty of entries alone', () => {
        const events = Array.from({ length: 20 }, () => ({ date: new Date(), message: 'x', type: 'response' }))

        expect(getConsoleEvents(stateWith(events))()).toHaveLength(20)
    })
})
