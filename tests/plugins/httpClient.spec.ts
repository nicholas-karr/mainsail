import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import Vue from 'vue'
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import httpClient, {
    authFetch,
    downloadWithAuth,
    setAuthToken,
    setUnauthorizedHandler,
    withAuthToken,
} from '@/plugins/httpClient'

describe('authFetch', () => {
    const originalFetch = global.fetch

    beforeEach(() => {
        global.fetch = vi.fn()
        setAuthToken(null)
        setUnauthorizedHandler(async () => false)
    })

    afterEach(() => {
        global.fetch = originalFetch
    })

    it('does not attach an Authorization header when no token is set', async () => {
        vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 200 }))

        await authFetch('/server/info')

        const [, init] = vi.mocked(global.fetch).mock.calls[0]
        const headers = init?.headers as Headers
        expect(headers.has('Authorization')).toBe(false)
    })

    it('attaches a Bearer token header once a token is set', async () => {
        setAuthToken('issued-jwt')
        vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 200 }))

        await authFetch('/server/info')

        const [, init] = vi.mocked(global.fetch).mock.calls[0]
        const headers = init?.headers as Headers
        expect(headers.get('Authorization')).toBe('Bearer issued-jwt')
    })

    it('invokes the unauthorized handler on a 401 response', async () => {
        setAuthToken('stale-jwt')
        const onUnauthorized = vi.fn().mockResolvedValue(false)
        setUnauthorizedHandler(onUnauthorized)
        vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 401 }))

        await authFetch('/server/info')

        expect(onUnauthorized).toHaveBeenCalledOnce()
    })

    it('does not invoke the unauthorized handler on a successful response', async () => {
        setAuthToken('issued-jwt')
        const onUnauthorized = vi.fn().mockResolvedValue(false)
        setUnauthorizedHandler(onUnauthorized)
        vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 200 }))

        await authFetch('/server/info')

        expect(onUnauthorized).not.toHaveBeenCalled()
    })

    it('retries once with the new token when a silent refresh succeeds', async () => {
        setAuthToken('stale-jwt')
        // stands in for the store's setToken after a real refresh
        const onUnauthorized = vi.fn().mockImplementation(async () => {
            setAuthToken('fresh-jwt')
            return true
        })
        setUnauthorizedHandler(onUnauthorized)
        vi.mocked(global.fetch)
            .mockResolvedValueOnce(new Response(null, { status: 401 }))
            .mockResolvedValueOnce(new Response(null, { status: 200 }))

        const response = await authFetch('/server/info')

        expect(response.status).toBe(200)
        expect(global.fetch).toHaveBeenCalledTimes(2)
        const [, retryInit] = vi.mocked(global.fetch).mock.calls[1]
        expect((retryInit?.headers as Headers).get('Authorization')).toBe('Bearer fresh-jwt')
    })

    it('gives up after one retry and returns the 401 when the refresh itself fails', async () => {
        setAuthToken('stale-jwt')
        const onUnauthorized = vi.fn().mockResolvedValue(false)
        setUnauthorizedHandler(onUnauthorized)
        vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 401 }))

        const response = await authFetch('/server/info')

        expect(response.status).toBe(401)
        expect(global.fetch).toHaveBeenCalledTimes(1)
    })
})

describe('withAuthToken', () => {
    beforeEach(() => {
        setAuthToken(null)
    })

    it('leaves the URL unchanged when no token is set', () => {
        expect(withAuthToken('//printer.local/server/files/klippy.log')).toBe('//printer.local/server/files/klippy.log')
    })

    it('appends access_token with a leading "?" when the URL has no existing query string', () => {
        setAuthToken('issued-jwt')

        expect(withAuthToken('//printer.local/server/files/klippy.log')).toBe(
            '//printer.local/server/files/klippy.log?access_token=issued-jwt'
        )
    })

    it('appends access_token with a leading "&" when the URL already has a query string', () => {
        setAuthToken('issued-jwt')

        expect(withAuthToken('//printer.local/server/files/thumb.png?timestamp=123')).toBe(
            '//printer.local/server/files/thumb.png?timestamp=123&access_token=issued-jwt'
        )
    })

    it('URL-encodes the token', () => {
        setAuthToken('a b+c')

        expect(withAuthToken('//printer.local/server/info')).toBe('//printer.local/server/info?access_token=a%20b%2Bc')
    })
})

describe('downloadWithAuth', () => {
    const originalFetch = global.fetch

    beforeEach(() => {
        global.fetch = vi.fn()
        setAuthToken(null)
        setUnauthorizedHandler(async () => false)
        vi.stubGlobal('window', { location: { origin: 'http://printer.local' } })
    })

    afterEach(() => {
        global.fetch = originalFetch
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('triggers a native download carrying the real filename, not the opaque blob: URL', async () => {
        vi.mocked(global.fetch).mockResolvedValue(new Response(new Blob(['gcode data']), { status: 200 }))

        const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() }
        const createElement = vi.fn().mockReturnValue(link)
        const appendChild = vi.fn()
        vi.stubGlobal('document', { createElement, body: { appendChild } })
        vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url')
        vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

        await downloadWithAuth('/server/files/gcodes/print%20final.gcode')

        expect(link.download).toBe('print final.gcode')
        expect(link.href).toBe('blob:mock-url')
        expect(appendChild).toHaveBeenCalledWith(link)
        expect(link.click).toHaveBeenCalledOnce()
    })

    it('shows a toast instead of downloading the error body when the response is not ok', async () => {
        vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 404, statusText: 'Not Found' }))

        const createElement = vi.fn()
        vi.stubGlobal('document', { createElement, body: { appendChild: vi.fn() } })

        const toastError = vi.fn()
        const originalToast = (Vue as unknown as { $toast?: unknown }).$toast
        ;(Vue as unknown as { $toast: { error: typeof toastError } }).$toast = { error: toastError }

        await downloadWithAuth('/server/files/gcodes/missing.gcode')

        expect(createElement).not.toHaveBeenCalled()
        expect(toastError).toHaveBeenCalledOnce()

        ;(Vue as unknown as { $toast?: unknown }).$toast = originalToast
    })
})

// These run the real axios instance with only its network adapter replaced,
// because the retry logic depends on how axios itself copies request configs.
describe('axios 401 handling', () => {
    const originalAdapter = httpClient.defaults.adapter

    const respond = (config: InternalAxiosRequestConfig, status: number): Promise<AxiosResponse> => {
        const response = { data: {}, status, statusText: '', headers: {}, config } as AxiosResponse
        if (status < 400) return Promise.resolve(response)

        return Promise.reject(Object.assign(new Error(`status ${status}`), { config, response, isAxiosError: true }))
    }

    beforeEach(() => {
        setAuthToken('stale-jwt')
        setUnauthorizedHandler(async () => false)
    })

    afterEach(() => {
        httpClient.defaults.adapter = originalAdapter
    })

    it('retries once with the refreshed token', async () => {
        const sent: string[] = []
        httpClient.defaults.adapter = async (config) => {
            sent.push(String(config.headers.get('Authorization')))
            return respond(config, sent.length === 1 ? 401 : 200)
        }
        setUnauthorizedHandler(async () => {
            setAuthToken('fresh-jwt')
            return true
        })

        const response = await httpClient.get('/server/info')

        expect(response.status).toBe(200)
        expect(sent).toEqual(['Bearer stale-jwt', 'Bearer fresh-jwt'])
    })

    it.each(['/access/login', '/access/refresh_jwt'])('sends no access token to %s', async (url) => {
        let authorization: unknown = 'unset'
        httpClient.defaults.adapter = async (config) => {
            authorization = config.headers.get('Authorization')
            return respond(config, 200)
        }

        await httpClient.post(url, {})

        expect(authorization).toBeUndefined()
    })

    it('does not loop when the server rejects the refreshed token too', async () => {
        const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
            // A runaway loop would never end, so cut it off and let the count show it
            return respond(config, adapter.mock.calls.length > 20 ? 500 : 401)
        })
        httpClient.defaults.adapter = adapter
        const onUnauthorized = vi.fn().mockResolvedValue(true)
        setUnauthorizedHandler(onUnauthorized)

        await expect(httpClient.get('/server/info')).rejects.toMatchObject({ response: { status: 401 } })

        expect(adapter).toHaveBeenCalledTimes(2)
        expect(onUnauthorized).toHaveBeenCalledOnce()
    })

    it('resends the body of a retried POST', async () => {
        const bodies: unknown[] = []
        httpClient.defaults.adapter = async (config) => {
            bodies.push(config.data)
            return respond(config, bodies.length === 1 ? 401 : 200)
        }
        setUnauthorizedHandler(async () => true)

        await httpClient.post('/printer/gcode/script', { script: 'G28' })

        expect(bodies).toHaveLength(2)
        expect(bodies[1]).toEqual(bodies[0])
        expect(JSON.parse(String(bodies[1]))).toEqual({ script: 'G28' })
    })

    it('returns the original 401 without retrying when the refresh fails', async () => {
        const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => respond(config, 401))
        httpClient.defaults.adapter = adapter
        setUnauthorizedHandler(async () => false)

        await expect(httpClient.get('/server/info')).rejects.toMatchObject({ response: { status: 401 } })

        expect(adapter).toHaveBeenCalledOnce()
    })

    it('lets requests that 401 together share one refresh', async () => {
        const seen = new Set<string>()
        httpClient.defaults.adapter = async (config) => {
            const url = String(config.url)
            const first = !seen.has(url)
            seen.add(url)
            return respond(config, first ? 401 : 200)
        }
        let release: (ok: boolean) => void = () => {}
        const onUnauthorized = vi.fn().mockImplementation(() => new Promise<boolean>((resolve) => (release = resolve)))
        setUnauthorizedHandler(onUnauthorized)

        const requests = ['/a', '/b', '/c'].map((url) => httpClient.get(url))
        await vi.waitFor(() => expect(onUnauthorized).toHaveBeenCalled())
        release(true)
        const responses = await Promise.all(requests)

        expect(responses.map((response) => response.status)).toEqual([200, 200, 200])
        expect(onUnauthorized).toHaveBeenCalledOnce()
    })

    it.each(['/access/login', '/access/refresh_jwt'])('never refreshes on a 401 from %s', async (url) => {
        httpClient.defaults.adapter = async (config) => respond(config, 401)
        const onUnauthorized = vi.fn().mockResolvedValue(true)
        setUnauthorizedHandler(onUnauthorized)

        await expect(httpClient.post(url, {})).rejects.toMatchObject({ response: { status: 401 } })

        expect(onUnauthorized).not.toHaveBeenCalled()
    })

    it('lets authFetch calls that 401 together share one refresh too', async () => {
        const originalFetch = global.fetch
        const responses = [401, 401, 200, 200]
        global.fetch = vi.fn().mockImplementation(async () => new Response(null, { status: responses.shift() }))
        const onUnauthorized = vi.fn().mockResolvedValue(true)
        setUnauthorizedHandler(onUnauthorized)

        const results = await Promise.all([authFetch('/a'), authFetch('/b')])

        expect(results.map((response) => response.status)).toEqual([200, 200])
        expect(onUnauthorized).toHaveBeenCalledOnce()
        global.fetch = originalFetch
    })
})
