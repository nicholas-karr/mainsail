import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { authFetch, setAuthToken, setUnauthorizedHandler, withAuthToken } from '@/plugins/httpClient'

describe('authFetch', () => {
    const originalFetch = global.fetch

    beforeEach(() => {
        global.fetch = vi.fn()
        setAuthToken(null)
        setUnauthorizedHandler(() => {})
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
        const onUnauthorized = vi.fn()
        setUnauthorizedHandler(onUnauthorized)
        vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 401 }))

        await authFetch('/server/info')

        expect(onUnauthorized).toHaveBeenCalledOnce()
    })

    it('does not invoke the unauthorized handler on a successful response', async () => {
        setAuthToken('issued-jwt')
        const onUnauthorized = vi.fn()
        setUnauthorizedHandler(onUnauthorized)
        vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 200 }))

        await authFetch('/server/info')

        expect(onUnauthorized).not.toHaveBeenCalled()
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
