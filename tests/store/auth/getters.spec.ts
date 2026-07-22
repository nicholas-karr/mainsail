import { describe, expect, it } from 'vitest'
import { getters } from '@/store/auth/getters'
import type { AuthState } from '@/store/auth/types'
import type { RootState } from '@/store/types'

describe('auth/isAuthRequired', () => {
    it('is true when no token is stored', () => {
        const state = { token: null } as AuthState
        expect(getters.isAuthRequired(state, {}, {} as RootState, {})).toBe(true)
    })

    it('is false once a token is stored', () => {
        const state = { token: 'some-jwt' } as AuthState
        expect(getters.isAuthRequired(state, {}, {} as RootState, {})).toBe(false)
    })
})
