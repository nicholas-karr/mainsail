import { Module } from 'vuex'
import { v4 as uuidv4 } from 'uuid'
import { PresenceState } from '@/store/presence/types'
import { actions } from '@/store/presence/actions'
import { mutations } from '@/store/presence/mutations'
import { getters } from '@/store/presence/getters'
import { RootState } from '@/store/types'

export const presenceNamespace = 'biokalico_presence'

const browserIdStorageKey = 'presenceBrowserId'

export const getDefaultState = (): PresenceState => {
    // identifies this browser/profile, not this tab - multiple tabs in the
    // same browser share one id and should not warn each other
    let browserId = localStorage.getItem(browserIdStorageKey)
    if (!browserId) {
        browserId = uuidv4()
        localStorage.setItem(browserIdStorageKey, browserId)
    }

    return {
        browserId,
        heartbeats: {},
    }
}

// initial state
const state = getDefaultState()

export const presence: Module<PresenceState, RootState> = {
    namespaced: true,
    state,
    getters,
    actions,
    mutations,
}
