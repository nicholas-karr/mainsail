import { describe, expect, it, vi, beforeEach } from 'vitest'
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
const handleUnauthorized = actions.handleUnauthorized as (context: Context) => void

describe('auth/login', () => {
    beforeEach(() => {
        postMock.mockReset()
    })

    it('posts the fixed username alongside the entered password', async () => {
        postMock.mockResolvedValue({ data: { result: { token: 'issued-jwt' } } })
        const commit = vi.fn()
        const rootGetters = { 'socket/getUrl': 'http://printer.local' }

        await login({ commit, rootGetters }, { password: 'hunter2' })

        expect(postMock).toHaveBeenCalledWith('http://printer.local/access/login', {
            username: 'biokalico',
            password: 'hunter2',
        })
        expect(commit).toHaveBeenCalledWith('setToken', 'issued-jwt')
    })

    it('propagates a rejected login so the caller can show an error', async () => {
        postMock.mockRejectedValue(new Error('Unauthorized'))
        const commit = vi.fn()
        const rootGetters = { 'socket/getUrl': 'http://printer.local' }

        await expect(login({ commit, rootGetters }, { password: 'wrong' })).rejects.toThrow()
        expect(commit).not.toHaveBeenCalled()
    })
})

describe('auth/handleUnauthorized', () => {
    it('clears the stored token', () => {
        const commit = vi.fn()

        handleUnauthorized({ commit })

        expect(commit).toHaveBeenCalledWith('setToken', null)
    })
})
