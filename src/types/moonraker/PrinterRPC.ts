/**
 * A material slot, as returned by klippy/extras/materials.py.
 */
export interface MaterialSlot {
    index: number
    material: string | null
    amount: number | null
    container_height: number | null
    comments: string
    /** This slot's color, or null to use the material's color. */
    color: string | null
    date_inserted: number | null
    uncovered_since: number | null
    last_used: number | null
}

/** A material definition as exposed by the materials extra's status. */
export interface MaterialDefinitionView {
    display_name: string
    source: string
    /** Default color for slots holding this material. */
    color?: string
    [key: string]: unknown
}

export interface MaterialSlotGroupView {
    display_name: string
    count: number
    params: Record<string, string>
    uncovered_mode: 'off' | 'auto' | 'always'
    active_slot: number | null
    slots: MaterialSlot[]
}

export interface MaterialsObject {
    materials: Record<string, MaterialDefinitionView>
    slot_groups: Record<string, MaterialSlotGroupView>
}

export type ToolheadState = 'disconnected' | 'unmounted' | 'docked' | 'mounted'

/** One toolhead, as exposed by the toolheads extra (klippy/extras/toolheads.py). */
export interface ToolheadView {
    display_name: string
    state: ToolheadState
    dock: number | null
    /** True when the toolchanger engine can exchange this head by itself. */
    can_swap: boolean
    material_group: string | null
    /** Ids of the materials the head owns (the materials in its group's slots). */
    materials: string[]
    mcu: string | null
    /** True when the head's connected state follows a non-critical MCU. */
    follows_mcu: boolean
}

/** A request for the user to mount a toolhead by hand. */
export interface AwaitingMount {
    toolhead: string
    material: string | null
    reason: string
    /** The toolhead currently registered as mounted, which must come off first. */
    remove: string | null
    since: number
}

export interface ToolheadsObject {
    dock_count: number
    /** The occupant of dock 1..n (null for an empty dock). */
    docks: (string | null)[]
    /** Toolhead names in config order. */
    order: string[]
    mounted: string | null
    toolheads: Record<string, ToolheadView>
    selectors: Record<string, { material_group: string }>
    awaiting_mount: AwaitingMount | null
    busy: boolean
    last_error: string
}

/**
 * Printer Administration RPC Interface
 *
 * These endpoints provide access to printer state and printer control.
 * Klippy must be connected to Moonraker to receive a successful response.
 *
 * @see https://moonraker.readthedocs.io/en/latest/external_api/printer/
 */
export interface PrinterRPC {
    /**
     * Returns a list of all available printer objects.
     */
    'printer.objects.list': () => Promise<{
        /** Array of available printer object names */
        objects: string[]
    }>

    /**
     * Subscribe to printer object updates.
     * The objects parameter specifies which objects and attributes to subscribe to.
     * Use `null` to subscribe to all attributes of an object.
     */
    'printer.objects.subscribe': (params: {
        /** Object names mapped to arrays of attribute names (or null for all attributes) */
        objects: Record<string, string[] | null>
    }) => Promise<{
        /** The time at which the status was received, according Klipper's monotonic clock */
        eventtime: number
        /** Current status of all subscribed objects */
        status: Record<string, unknown>
    }>

    /**
     * Query printer object status.
     * Returns the current values of the specified objects and attributes.
     */
    'printer.objects.query': (params: {
        /** Object names mapped to arrays of attribute names (or null for all attributes) */
        objects: Record<string, string[] | null>
    }) => Promise<{
        /** The time at which the status was received, according Klipper's monotonic clock */
        eventtime: number
        /** Current status of all queried objects */
        status: Record<string, unknown>
    }>

    /**
     * Assign or edit a material slot. Only the given fields change. A new
     * material resets `color` to null unless `color` is also given. `color`
     * is "#rrggbb", or null/"" to clear it.
     */
    'printer.materials.set_slot': (params: {
        group: string
        slot: number
        material?: string | null
        amount?: number | null
        container_height?: number | null
        comments?: string
        color?: string | null
        date_inserted?: number | null
    }) => Promise<MaterialSlot>

    /**
     * Empty a material slot.
     */
    'printer.materials.clear_slot': (params: { group: string; slot: number }) => Promise<MaterialSlot>

    /**
     * Correct how long the active slot has been uncovered. Only for groups
     * with uncovered_mode 'auto'.
     */
    'printer.materials.set_uncovered_duration': (params: {
        group: string
        slot: number
        seconds: number
    }) => Promise<MaterialSlot>

    /**
     * Create or edit a material definition.
     */
    'printer.materials.set_definition': (params: {
        id: string
        display_name?: string
        params?: Record<string, string>
    }) => Promise<{ id: string; material: Record<string, unknown> }>

    /**
     * Delete a material created in Mainsail. Fails if a slot uses it or it is
     * defined in the config.
     */
    'printer.materials.delete_definition': (params: { id: string }) => Promise<{ deleted: string }>

    /**
     * Record where a toolhead is. `dock` is only valid for docked and
     * mounted heads.
     */
    'printer.toolheads.set_state': (params: {
        toolhead: string
        state: ToolheadState
        dock?: number
    }) => Promise<{ toolhead: string }>

    /**
     * Give the new occupant of every dock, in dock order (null for an empty
     * dock). Must be a permutation of the heads that already hold a dock.
     */
    'printer.toolheads.reorder_docks': (params: { order: (string | null)[] }) => Promise<{ order: (string | null)[] }>

    /**
     * Tell a waiting SELECT_MATERIAL that the toolhead is mounted. If another
     * head had to come off, `removed_state` (and `removed_dock` for 'docked')
     * says where it went; the default is 'unmounted'.
     */
    'printer.toolheads.confirm_mount': (params: {
        removed_state?: 'unmounted' | 'disconnected' | 'docked'
        removed_dock?: number
    }) => Promise<{ confirmed: string }>

    /**
     * Give up waiting for a manual mount. The waiting command fails.
     */
    'printer.toolheads.cancel_mount': () => Promise<{ cancelled: string }>
}
