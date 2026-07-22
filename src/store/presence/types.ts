// Tracks which browsers are currently viewing this printer, so the UI can warn
// when more than one person is controlling it at the same time.
export interface PresenceState {
    // UUID generated once per browser and cached in localStorage. Identifies
    // this browser/tab, not a user account.
    browserId: string
    // Map of browserId -> last heartbeat timestamp (ms since epoch), synced
    // from Moonraker's database namespace so all clients see each other.
    heartbeats: Record<string, number>
}
