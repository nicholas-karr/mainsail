import { GetterTree } from 'vuex'
import { AuthState } from '@/store/auth/types'
import { RootState } from '@/store/types'

export const getters: GetterTree<AuthState, RootState> = {
    // the JWTs issued by the login endpoint never expire, so the absence of a
    // stored token is the only signal that the login gate needs to be shown
    isAuthRequired: (state) => state.token === null,
}
