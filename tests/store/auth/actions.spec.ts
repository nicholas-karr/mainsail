import { describe, expect, it, vi, beforeEach } from 'vitest'
import { AxiosError } from 'axios'
import { actions } from '@/store/auth/actions'
import type { ActionContext } from 'vuex'
import type { AuthState } from '@/store/auth/types'
import type { RootState } from '@/store/types'

const { postMock } = vi.hoisted(() => ({ postMock: vi.fn() }))

vi.mock('@/plugins/httpClient', () => ({
    default: { post: postMock },
}))

type Context = Partial<ActionContext<AuthState, RootState>>

const login = actions.login as (context: Context, payload: { password: string }) => Promise<void>
const handleUnauthorized = actions.handleUnauthorized as (context: Context) => Promise<boolean>
const refresh = actions.refresh as (context: Context) => Promise<void>

describe('auth/login', () => {
    beforeEach(() => {
        postMock.mockReset()
    })

    it('posts the fixed username alongside the entered password, and stores both issued tokens', async () => {
        postMock.mockResolvedValue({ data: { result: { token: 'issued-jwt', refresh_token: 'issued-refresh-jwt' } } })
        const commit = vi.fn()
        const rootGetters = { 'socket/getUrl': 'http://printer.local' }

        await login({ commit, rootGetters }, { password: 'hunter2' })

        expect(postMock).toHaveBeenCalledWith('http://printer.local/access/login', {
            username: 'biokalico',
            password: 'hunter2',
        })
        expect(commit).toHaveBeenCalledWith('setToken', 'issued-jwt')
        expect(commit).toHaveBeenCalledWith('setRefreshToken', 'issued-refresh-jwt')
    })

    it('propagates a rejected login so the caller can show an error', async () => {
        postMock.mockRejectedValue(new Error('Unauthorized'))
        const commit = vi.fn()
        const rootGetters = { 'socket/getUrl': 'http://printer.local' }

        await expect(login({ commit, rootGetters }, { password: 'wrong' })).rejects.toThrow()
        expect(commit).not.toHaveBeenCalled()
    })
})

describe('auth/refresh', () => {
    beforeEach(() => {
        postMock.mockReset()
    })

    it('exchanges the stored refresh token for a new access token', async () => {
        postMock.mockResolvedValue({ data: { result: { token: 'fresh-jwt' } } })
        const commit = vi.fn()
        const rootGetters = { 'socket/getUrl': 'http://printer.local' }
        const state: AuthState = { token: 'stale-jwt', refreshToken: 'still-good-refresh-jwt' }

        await refresh({ commit, rootGetters, state })

        expect(postMock).toHaveBeenCalledWith('http://printer.local/access/refresh_jwt', {
            refresh_token: 'still-good-refresh-jwt',
        })
        expect(commit).toHaveBeenCalledWith('setToken', 'fresh-jwt')
    })
})

describe('auth/handleUnauthorized', () => {
    beforeEach(() => {
        postMock.mockReset()
    })

    it('silently refreshes and keeps the session when a refresh token is available and still valid', async () => {
        postMock.mockResolvedValue({ data: { result: { token: 'fresh-jwt' } } })
        const commit = vi.fn()
        const dispatch = vi.fn().mockImplementation((type: string) => {
            if (type === 'refresh') return refresh({ commit, rootGetters: { 'socket/getUrl': '' }, state })
        })
        const state: AuthState = { token: 'stale-jwt', refreshToken: 'still-good-refresh-jwt' }

        const result = await handleUnauthorized({ commit, dispatch, state })

        expect(result).toBe(true)
        expect(commit).not.toHaveBeenCalledWith('setToken', null)
        expect(commit).not.toHaveBeenCalledWith('setRefreshToken', null)
    })

    it('falls back to clearing both tokens when there is no refresh token to try', async () => {
        const commit = vi.fn()
        const dispatch = vi.fn()
        const state: AuthState = { token: 'stale-jwt', refreshToken: null }

        const result = await handleUnauthorized({ commit, dispatch, state })

        expect(result).toBe(false)
        expect(commit).toHaveBeenCalledWith('setToken', null)
        expect(commit).toHaveBeenCalledWith('setRefreshToken', null)
    })

    it('falls back to clearing both tokens when Moonraker answers the refresh with a 401', async () => {
        const commit = vi.fn()
        const rejection = new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
            status: 401,
        } as never)
        const dispatch = vi.fn().mockRejectedValue(rejection)
        const state: AuthState = { token: 'stale-jwt', refreshToken: 'expired-refresh-jwt' }

        const result = await handleUnauthorized({ commit, dispatch, state })

        expect(result).toBe(false)
        expect(commit).toHaveBeenCalledWith('setToken', null)
        expect(commit).toHaveBeenCalledWith('setRefreshToken', null)
    })

    it.each([
        ['no answer at all (network error)', new AxiosError('Network Error', 'ERR_NETWORK')],
        [
            'a 502 from the proxy while Moonraker restarts',
            new AxiosError('Bad Gateway', 'ERR_BAD_RESPONSE', undefined, undefined, { status: 502 } as never),
        ],
    ])('keeps the session when the refresh fails with %s', async (_label, failure) => {
        const commit = vi.fn()
        const dispatch = vi.fn().mockRejectedValue(failure)
        const state: AuthState = { token: 'stale-jwt', refreshToken: 'still-good-refresh-jwt' }

        const result = await handleUnauthorized({ commit, dispatch, state })

        expect(result).toBe(false)
        expect(commit).not.toHaveBeenCalled()
    })

    it('falls back to clearing both tokens when the refresh token itself is rejected', async () => {
        const commit = vi.fn()
        const dispatch = vi.fn().mockRejectedValue(new Error('Invalid Refresh Token'))
        const state: AuthState = { token: 'stale-jwt', refreshToken: 'expired-refresh-jwt' }

        const result = await handleUnauthorized({ commit, dispatch, state })

        expect(result).toBe(false)
        expect(commit).toHaveBeenCalledWith('setToken', null)
        expect(commit).toHaveBeenCalledWith('setRefreshToken', null)
    })
})
