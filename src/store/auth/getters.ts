import { GetterTree } from 'vuex'
import { AuthState } from '@/store/auth/types'
import { RootState } from '@/store/types'

export const getters: GetterTree<AuthState, RootState> = {
    // an expired token is handled by the 401 handling in httpClient
    isAuthRequired: (state) => state.token === null,
}
