import { MutationTree } from 'vuex'
import { AuthState, authRefreshTokenStorageKey, authTokenStorageKey } from '@/store/auth/types'
import { setAuthToken } from '@/plugins/httpClient'

export const mutations: MutationTree<AuthState> = {
    setToken(state, token: string | null) {
        state.token = token
        setAuthToken(token)

        if (token === null) {
            localStorage.removeItem(authTokenStorageKey)
        } else {
            localStorage.setItem(authTokenStorageKey, token)
        }
    },

    setRefreshToken(state, refreshToken: string | null) {
        state.refreshToken = refreshToken

        if (refreshToken === null) {
            localStorage.removeItem(authRefreshTokenStorageKey)
        } else {
            localStorage.setItem(authRefreshTokenStorageKey, refreshToken)
        }
    },
}
