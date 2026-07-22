import Vue from 'vue'
import { ActionTree } from 'vuex'
import { PresenceState } from '@/store/presence/types'
import { RootState } from '@/store/types'
import { presenceNamespace } from '@/store/presence/index'

export const actions: ActionTree<PresenceState, RootState> = {
    sendHeartbeat({ state }) {
        Vue.$socket.emit('server.database.post_item', {
            namespace: presenceNamespace,
            key: state.browserId,
            value: Date.now(),
        })
    },

    pollHeartbeats() {
        Vue.$socket.emit(
            'server.database.get_item',
            { namespace: presenceNamespace },
            { action: 'presence/setHeartbeats' }
        )
    },

    setHeartbeats({ commit }, payload) {
        commit('setHeartbeats', payload.value ?? {})
    },
}
