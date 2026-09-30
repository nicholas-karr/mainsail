import { Module } from 'vuex'
import { AuthState, authRefreshTokenStorageKey, authTokenStorageKey } from '@/store/auth/types'
import { actions } from '@/store/auth/actions'
import { mutations } from '@/store/auth/mutations'
import { getters } from '@/store/auth/getters'
import { RootState } from '@/store/types'

export const getDefaultState = (): AuthState => {
    return {
        token: localStorage.getItem(authTokenStorageKey),
        refreshToken: localStorage.getItem(authRefreshTokenStorageKey),
    }
}

// initial state
const state = getDefaultState()

export const auth: Module<AuthState, RootState> = {
    namespaced: true,
    state,
    getters,
    actions,
    mutations,
}
