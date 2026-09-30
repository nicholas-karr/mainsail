import { describe, expect, it, vi, beforeEach } from 'vitest'
import Vue from 'vue'
import { actions } from '@/store/server/actions'
import type { ActionContext } from 'vuex'
import type { ServerState } from '@/store/server/types'
import type { RootState } from '@/store/types'
import type { WebSocketClient } from '@/plugins/webSocketClient'

type Context = Partial<ActionContext<ServerState, RootState>>

const init = actions.init as (context: Context, payload?: { retry?: boolean }) => Promise<void>

// Errors identify rejects with for a bad token (from authorization.py's
// decode_jwt), and "Unauthorized" for no token.
const jwtExpired = { code: -32602, message: 'JWT Expired' }
const jwtDecodeError = { code: -32602, message: 'Failed to decode JWT: bad signature' }
const unknownUser = { code: -32602, message: 'Unknown user' }
const noTokenSupplied = { code: -32602, message: 'Unauthorized' }

const runInit = async (identifyError: unknown) => {
    const emitAndWait = vi.fn().mockRejectedValue(identifyError)
    const emit = vi.fn()
    Vue.$socket = { emitAndWait, emit } as unknown as WebSocketClient

    const rootDispatch = vi.fn()
    const dispatch = vi.fn()
    const commit = vi.fn()
    const rootState = { packageVersion: '1.0.0', auth: { token: 'stale-jwt' } } as unknown as RootState

    // Vuex calls action handlers with `this` bound to the store, so
    // `this.dispatch` inside init() resolves to the store's root dispatch
    await init.call({ dispatch: rootDispatch } as unknown as ActionContext<ServerState, RootState>, {
        commit,
        dispatch,
        rootState,
    })

    return { rootDispatch, dispatch, commit }
}

describe('server/init identify failure handling', () => {
    beforeEach(() => {
        vi.stubGlobal('window', { console })
    })

    it.each([
        ['an expired JWT', jwtExpired],
        ['an undecodable JWT', jwtDecodeError],
        ['a JWT for a user Moonraker no longer knows about', unknownUser],
        ['no token supplied at all', noTokenSupplied],
    ])('clears the stored token when identify fails with %s', async (_label, error) => {
        const { rootDispatch } = await runInit(error)

        expect(rootDispatch).toHaveBeenCalledWith('auth/handleUnauthorized')
    })

    it('does not proceed to load init modules after an identify failure', async () => {
        const { dispatch } = await runInit(jwtExpired)

        expect(dispatch).not.toHaveBeenCalledWith('socket/addInitModule', expect.anything(), expect.anything())
    })

    it('leaves the token in place for identify failures unrelated to auth', async () => {
        const { rootDispatch } = await runInit({ code: -32601, message: 'Invalid Client Type: bogus' })

        expect(rootDispatch).not.toHaveBeenCalledWith('auth/handleUnauthorized')
    })

    it('re-identifies once via a fresh init instead of giving up, after a successful silent refresh', async () => {
        const emitAndWait = vi.fn().mockRejectedValue(jwtExpired)
        Vue.$socket = { emitAndWait, emit: vi.fn() } as unknown as WebSocketClient

        // the refresh worked, so init should retry
        const rootDispatch = vi.fn().mockResolvedValue(true)
        const dispatch = vi.fn()
        const commit = vi.fn()
        const rootState = { packageVersion: '1.0.0', auth: { token: 'stale-jwt' } } as unknown as RootState

        await init.call({ dispatch: rootDispatch } as unknown as ActionContext<ServerState, RootState>, {
            commit,
            dispatch,
            rootState,
        })

        expect(dispatch).toHaveBeenCalledWith('init', { retry: true })
        expect(rootDispatch).not.toHaveBeenCalledWith('socket/setConnectionFailed', expect.anything())
    })

    it('gives up and reports a failed connection when the retried identify fails again', async () => {
        const emitAndWait = vi.fn().mockRejectedValue(jwtExpired)
        Vue.$socket = { emitAndWait, emit: vi.fn() } as unknown as WebSocketClient

        const rootDispatch = vi.fn()
        const dispatch = vi.fn()
        const commit = vi.fn()
        const rootState = { packageVersion: '1.0.0', auth: { token: 'still-stale-jwt' } } as unknown as RootState

        await init.call(
            { dispatch: rootDispatch } as unknown as ActionContext<ServerState, RootState>,
            { commit, dispatch, rootState },
            { retry: true }
        )

        expect(rootDispatch).not.toHaveBeenCalledWith('auth/handleUnauthorized')
        expect(rootDispatch).toHaveBeenCalledWith('socket/setConnectionFailed', jwtExpired.message)
    })
})
