import { GetterTree } from 'vuex'
import { SocketState } from '@/store/socket/types'
import { RootState } from '@/store/types'

export const getters: GetterTree<SocketState, RootState> = {
    getUrl: (state) => {
        const port = state.port !== 80 ? ':' + state.port : ''
        let path = '/' + state.path.replace(/^\/|\/$/g, '')

        // remove last / in path
        if (path.endsWith('/')) path = path.slice(0, -1)

        return `//${state.hostname}${port}${path}`
    },

    getHostUrl: (state) => {
        const protocol = state.protocol === 'wss' ? 'https' : 'http'

        return `${protocol}://${state.hostname}/`
    },

    getWebsocketUrl: (state, getters, rootState) => {
        const url = state.protocol + ':' + getters['getUrl'] + '/websocket'

        // a websocket handshake can't carry a custom Authorization header, so
        // the token has to be passed as a query param instead
        const token = rootState.auth?.token
        if (!token) return url

        return url + '?access_token=' + encodeURIComponent(token)
    },
}
