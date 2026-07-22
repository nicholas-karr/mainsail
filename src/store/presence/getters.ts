import { GetterTree } from 'vuex'
import { PresenceState } from '@/store/presence/types'
import { RootState } from '@/store/types'

// how recently another browser must have heartbeated to still count as active
// default 5m
export const recentWindowMs = 5 * 60 * 1000

export function countActiveOthers(heartbeats: Record<string, number>, ownBrowserId: string, now: number): number {
    return Object.entries(heartbeats).filter(
        ([browserId, lastActive]) => browserId !== ownBrowserId && now - lastActive < recentWindowMs
    ).length
}

export function getMostRecentOtherHeartbeat(heartbeats: Record<string, number>, ownBrowserId: string): number | null {
    const otherHeartbeats = Object.entries(heartbeats)
        .filter(([browserId]) => browserId !== ownBrowserId)
        .map(([, lastActive]) => lastActive)

    return otherHeartbeats.length ? Math.max(...otherHeartbeats) : null
}

export const getters: GetterTree<PresenceState, RootState> = {
    getActiveOthersCount: (state) => countActiveOthers(state.heartbeats, state.browserId, Date.now()),
    getMostRecentOtherHeartbeat: (state) => getMostRecentOtherHeartbeat(state.heartbeats, state.browserId),
}
