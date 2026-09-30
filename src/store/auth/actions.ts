import axios from 'axios'
import { ActionTree } from 'vuex'
import { AuthState } from '@/store/auth/types'
import { RootState } from '@/store/types'
import httpClient from '@/plugins/httpClient'

// True for no response or a 5xx (e.g. Moonraker restarting). Only a 401
// means the refresh token is no longer valid.
const isTransientFailure = (error: unknown): boolean =>
    axios.isAxiosError(error) && (!error.response || error.response.status >= 500)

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
        commit('setRefreshToken', response.data.result.refresh_token)
    },

    // Called when a request is rejected as unauthenticated. The access
    // token lasts an hour and the refresh token 90 days ([authorization]
    // login_timeout), so try a refresh first. Returns true if it worked, so
    // the caller can retry.
    async handleUnauthorized({ commit, dispatch, state }): Promise<boolean> {
        if (state.refreshToken) {
            try {
                await dispatch('refresh')
                return true
            } catch (error) {
                // Keep the session; the next request tries again.
                if (isTransientFailure(error)) return false

                // The refresh token expired or the password changed: log
                // out.
            }
        }

        commit('setToken', null)
        commit('setRefreshToken', null)
        return false
    },

    async refresh({ commit, rootGetters, state }) {
        const response = await httpClient.post(rootGetters['socket/getUrl'] + '/access/refresh_jwt', {
            refresh_token: state.refreshToken,
        })

        commit('setToken', response.data.result.token)
    },

    async fetchHint({ rootGetters }): Promise<string> {
        // Not /access/info: simple_password_auth.py registers this as its
        // own dedicated endpoint rather than adding a field there (see
        // that file's header comment for why).
        const response = await httpClient.get(rootGetters['socket/getUrl'] + '/server/simple_password_auth/hint')

        return response.data.result.password_hint ?? ''
    },
}
