import axios, { InternalAxiosRequestConfig } from 'axios'
import Vue from 'vue'
import i18n from '@/plugins/i18n'

let authToken: string | null = null
// Tries a token refresh (store/auth/actions.ts's handleUnauthorized) and
// resolves true if authToken now holds a new access token.
let unauthorizedHandler: (() => Promise<boolean>) | null = null

export function setAuthToken(token: string | null): void {
    authToken = token
}

export function setUnauthorizedHandler(handler: () => Promise<boolean>): void {
    unauthorizedHandler = handler
}

// Login and refresh send credentials in the body. The stored access token
// is left off (Moonraker would reject an expired one), and their 401 is not
// retried.
const authEndpointPattern = /\/access\/(login|refresh_jwt)/

// Requests that fail together share one refresh.
let pendingRefresh: Promise<boolean> | null = null

function refreshSession(): Promise<boolean> {
    if (!unauthorizedHandler) return Promise.resolve(false)
    if (!pendingRefresh) {
        pendingRefresh = unauthorizedHandler()
            .catch(() => false)
            .finally(() => {
                pendingRefresh = null
            })
    }

    return pendingRefresh
}

/*
 * Shared axios instance for Moonraker REST calls. On a 401 it refreshes the
 * access token and retries once. The login screen appears only if the
 * refresh fails.
 */
const httpClient = axios.create()

httpClient.interceptors.request.use((config) => {
    if (authToken && !authEndpointPattern.test(config.url ?? ''))
        config.headers.set('Authorization', `Bearer ${authToken}`)

    return config
})

// axios copies the config for each request, so the retry mark must be on
// the config itself.
type RetryableRequestConfig = InternalAxiosRequestConfig & { authRetried?: boolean }

httpClient.interceptors.response.use(
    (response) => response,
    async (error) => {
        const config: RetryableRequestConfig | undefined = error.config

        if (
            error.response?.status === 401 &&
            config &&
            !config.authRetried &&
            !authEndpointPattern.test(config.url ?? '')
        ) {
            // Retry only once.
            config.authRetried = true
            if (await refreshSession()) return httpClient(config)
        }

        return Promise.reject(error)
    }
)

export default httpClient

/*
 * fetch() with the same auth header and refresh-and-retry as httpClient.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const attempt = () => {
        const headers = new Headers(init.headers)
        if (authToken) headers.set('Authorization', `Bearer ${authToken}`)

        return fetch(input, { ...init, headers })
    }

    const response = await attempt()
    if (response.status === 401 && (await refreshSession())) return attempt()

    return response
}

/*
 * Adds the token as an access_token query parameter, for <img>/<video>
 * sources and the WebSocket URL, which can't send headers.
 */
export function withAuthToken(url: string): string {
    if (!authToken) return url

    const separator = url.includes('?') ? '&' : '?'
    return `${url}${separator}access_token=${encodeURIComponent(authToken)}`
}

/*
 * Downloads a file with the token in a header rather than the URL, then
 * saves it with an <a download> link so the filename is kept.
 */
export async function downloadWithAuth(url: string): Promise<void> {
    try {
        const response = await authFetch(url)
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)

        const blob = await response.blob()
        const objectUrl = URL.createObjectURL(blob)
        const filename = decodeURIComponent(new URL(url, window.location.origin).pathname.split('/').pop() ?? '')

        const link = document.createElement('a')
        link.href = objectUrl
        link.download = filename
        document.body.appendChild(link)
        link.click()
        link.remove()

        setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        Vue.$toast.error(i18n.t('App.DownloadFailed', { message }).toString())
    }
}
