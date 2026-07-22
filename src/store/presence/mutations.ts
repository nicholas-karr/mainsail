import { MutationTree } from 'vuex'
import { PresenceState } from '@/store/presence/types'

export const mutations: MutationTree<PresenceState> = {
    setHeartbeats(state, heartbeats: Record<string, number>) {
        state.heartbeats = heartbeats
    },
}
