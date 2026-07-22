import { describe, expect, it } from 'vitest'
import { countActiveOthers, getMostRecentOtherHeartbeat, recentWindowMs } from '@/store/presence/getters'

describe('presence/countActiveOthers', () => {
    const now = 1_000_000_000

    it('ignores heartbeats from its own browser id', () => {
        const heartbeats = { self: now }
        expect(countActiveOthers(heartbeats, 'self', now)).toBe(0)
    })

    it('counts other browsers that heartbeated within the recent window', () => {
        const heartbeats = { self: now, other: now - 1000 }
        expect(countActiveOthers(heartbeats, 'self', now)).toBe(1)
    })

    it('excludes other browsers right at and beyond the recency boundary', () => {
        const heartbeats = {
            self: now,
            atBoundary: now - recentWindowMs,
            justInside: now - (recentWindowMs - 1),
            longGone: now - (recentWindowMs + 1),
        }

        expect(countActiveOthers(heartbeats, 'self', now)).toBe(1)
    })

    it('counts multiple other active browsers', () => {
        const heartbeats = { self: now, a: now - 1000, b: now - 2000, c: now - 3000 }
        expect(countActiveOthers(heartbeats, 'self', now)).toBe(3)
    })

    it('returns 0 when there are no other browsers', () => {
        expect(countActiveOthers({}, 'self', now)).toBe(0)
    })
})

describe('presence/getMostRecentOtherHeartbeat', () => {
    const now = 1_000_000_000

    it('returns null when there are no other browsers', () => {
        expect(getMostRecentOtherHeartbeat({ self: now }, 'self')).toBeNull()
        expect(getMostRecentOtherHeartbeat({}, 'self')).toBeNull()
    })

    it('ignores heartbeats from its own browser id', () => {
        const heartbeats = { self: now, other: now - 1000 }
        expect(getMostRecentOtherHeartbeat(heartbeats, 'self')).toBe(now - 1000)
    })

    it('returns the most recent heartbeat among multiple other browsers, regardless of recency', () => {
        const heartbeats = { self: now, a: now - 3000, b: now - 1000, c: now - 2_000_000_000 }
        expect(getMostRecentOtherHeartbeat(heartbeats, 'self')).toBe(now - 1000)
    })
})
