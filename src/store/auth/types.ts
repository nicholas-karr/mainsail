export const authTokenStorageKey = 'authToken'
export const authRefreshTokenStorageKey = 'authRefreshToken'

export interface AuthState {
    token: string | null
    refreshToken: string | null
}
