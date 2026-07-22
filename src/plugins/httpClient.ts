import axios from 'axios'

let authToken: string | null = null
let unauthorizedHandler: (() => void) | null = null

export function setAuthToken(token: string | null): void {
    authToken = token
}

export function setUnauthorizedHandler(handler: () => void): void {
    unauthorizedHandler = handler
}

/*
 * Shared axios instance for same-origin REST calls against Moonraker.
 * Requests are transparently authenticated and a 401 clears the stored
 * token so the app falls back to the login gate instead of looping forever.
 */
const httpClient = axios.create()

httpClient.interceptors.request.use((config) => {
    if (authToken) config.headers.set('Authorization', `Bearer ${authToken}`)

    return config
})

httpClient.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) unauthorizedHandler?.()

        return Promise.reject(error)
    }
)

export default httpClient

/*
 * fetch()-compatible helper for call sites that use the native fetch API
 * instead of axios, carrying the same auth header and 401 handling.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers)
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`)

    const response = await fetch(input, { ...init, headers })
    if (response.status === 401) unauthorizedHandler?.()

    return response
}

/*
 * Helper for call sites that can't attach an Authorization header, such as
 * window.open() navigations, <img>/<video> sources and plain <a> download
 * links. Moonraker falls back to an `access_token` query parameter when no
 * Authorization/X-Access-Token header is present, so this appends the same
 * token there instead. Leaves the URL untouched when there's no token (not
 * logged in, or auth is disabled).
 */
export function withAuthToken(url: string): string {
    if (!authToken) return url

    const separator = url.includes('?') ? '&' : '?'
    return `${url}${separator}access_token=${encodeURIComponent(authToken)}`
}
