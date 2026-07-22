import { ActionTree } from 'vuex'
import { AuthState } from '@/store/auth/types'
import { RootState } from '@/store/types'
import httpClient from '@/plugins/httpClient'

// the login form only ever collects a password; the backing Moonraker
// component pairs every session with this fixed operator account
const FIXED_USERNAME = 'biokalico'

export const actions: ActionTree<AuthState, RootState> = {
    async login({ commit, rootGetters }, payload: { password: string }) {
        const response = await httpClient.post(rootGetters['socket/getUrl'] + '/access/login', {
            username: FIXED_USERNAME,
            // Trimmed so a stray leading/trailing space or newline picked
            // up while copying the password from its config file doesn't
            // turn into a silent "wrong password" - simple_password_auth.py
            // trims the configured value the same way, so both sides agree.
            password: payload.password.trim(),
        })

        commit('setToken', response.data.result.token)
    },

    handleUnauthorized({ commit }) {
        commit('setToken', null)
    },

    async fetchHint({ rootGetters }): Promise<string> {
        // Not /access/info: simple_password_auth.py registers this as its
        // own dedicated endpoint rather than adding a field there (see
        // that file's header comment for why).
        const response = await httpClient.get(
            rootGetters['socket/getUrl'] + '/server/simple_password_auth/hint'
        )

        return response.data.result.password_hint ?? ''
    },
}
