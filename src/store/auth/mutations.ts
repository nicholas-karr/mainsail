import { MutationTree } from 'vuex'
import { AuthState, authTokenStorageKey } from '@/store/auth/types'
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
}
