import { describe, expect, it } from 'vitest'
import { formatLength, mmPerPixel, niceLength, pixelToStage, scanFileUrl } from '@/plugins/scanViewer'

describe('scanFileUrl', () => {
    it('points into the scans file root', () => {
        expect(scanFileUrl('http://printer', 'board', 'pyramid/mosaic.dzi')).toBe(
            'http://printer/server/files/scans/board/pyramid/mosaic.dzi'
        )
    })

    it('escapes names that would break a URL, but keeps the folder separators', () => {
        expect(scanFileUrl('', 'my scan #1', 'a b/c.jpg')).toBe('/server/files/scans/my%20scan%20%231/a%20b/c.jpg')
    })
})

describe('mmPerPixel', () => {
    it('is the length of each column of the map', () => {
        // an image rotated by 90 degrees: mosaic columns run along stage Y
        expect(
            mmPerPixel([
                [0, 0.002, 5],
                [0.001, 0, 7],
            ])
        ).toEqual([0.001, 0.002])
    })

    it('is the same whichever way the stage is rotated', () => {
        const angle = (30 * Math.PI) / 180
        const k = 0.0013
        const rotated = [
            [k * Math.cos(angle), -k * Math.sin(angle), 0],
            [k * Math.sin(angle), k * Math.cos(angle), 0],
        ]
        const [x, y] = mmPerPixel(rotated) ?? [0, 0]

        expect(x).toBeCloseTo(k, 12)
        expect(y).toBeCloseTo(k, 12)
    })

    it.each([
        ['no map', null],
        [
            'a map that is not 2 x 3',
            [
                [1, 2],
                [3, 4],
            ],
        ],
        ['a map with only one row', [[1, 2, 3]]],
        [
            'a map that collapses an axis',
            [
                [0, 0, 1],
                [0, 0, 1],
            ],
        ],
    ])('is null for %s', (_, map) => {
        expect(mmPerPixel(map as number[][] | null)).toBeNull()
    })
})

describe('pixelToStage', () => {
    const map = [
        [0.001, 0, 10],
        [0, -0.002, 50],
    ]

    it('applies the map to a pixel', () => {
        expect(pixelToStage(map, 0, 0)).toEqual([10, 50])
        const [x, y] = pixelToStage(map, 1000, 500)
        expect(x).toBeCloseTo(11, 9)
        expect(y).toBeCloseTo(49, 9)
    })
})

describe('niceLength', () => {
    it.each([
        [1, 1],
        [1.9, 1],
        [2, 2],
        [4.99, 2],
        [5, 5],
        [9.99, 5],
        [10, 10],
        [137, 100],
        [250, 200],
        [0.34, 0.2],
        [0.0049, 0.002],
    ])('%d fits a bar of %d', (max, expected) => {
        expect(niceLength(max)).toBeCloseTo(expected, 12)
    })

    it.each([0, -3, NaN, Infinity])('gives no bar for %s', (max) => {
        expect(niceLength(max)).toBe(0)
    })

    it('never overshoots', () => {
        for (let max = 0.001; max < 1e7; max *= 1.37) expect(niceLength(max)).toBeLessThanOrEqual(max)
    })
})

describe('formatLength', () => {
    it.each([
        [0.5, '500 nm'],
        [1, '1 µm'],
        [250, '250 µm'],
        [999, '999 µm'],
        [1000, '1 mm'],
        [2500, '2.5 mm'],
        [20000, '20 mm'],
    ])('%d micrometres is %s', (micrometres, text) => {
        expect(formatLength(micrometres)).toBe(text)
    })
})
