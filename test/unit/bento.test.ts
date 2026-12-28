import { describe, expect, it } from 'vitest'
import { layBento } from '../../app/utils/bento'

/** The shapes met in the projects: only captures, phone screens then captures, charts of every shape. */
const PROJECTS = [
  [1.78, 1.6, 1.6, 1.6],
  [1.78, ...Array.from({ length: 11 }, () => 1.6)],
  [1.78, 0.46, 0.46, 0.46, 0.46, 0.46, 0.46, 1.6, 1.6, 1.6],
  [1.78, 1.6, 1.6, 1.6, 1.6, 1.69, 2.7, 1.34, 1.51, 1.34, 0.54, 0.86],
]

describe('bento of a project', () => {
  it.each(PROJECTS)('gives each tile the shape of its image, inside the bento (%#)', (...ratios) => {
    const { tiles, height } = layBento(ratios)
    expect(tiles).toHaveLength(ratios.length)
    for (const [index, tile] of tiles.entries()) {
      expect(tile.width / tile.height).toBeCloseTo(ratios[index]!)
      expect(tile.left).toBeGreaterThanOrEqual(-1e-9)
      expect(tile.left + tile.width).toBeLessThanOrEqual(1 + 1e-9)
      expect(tile.top + tile.height).toBeLessThanOrEqual(height + 1e-9)
    }
  })

  it.each(PROJECTS)('never puts a tile over another (%#)', (...ratios) => {
    const { tiles } = layBento(ratios)
    for (const [index, tile] of tiles.entries()) {
      for (const other of tiles.slice(index + 1)) {
        const apart = tile.left + tile.width <= other.left || other.left + other.width <= tile.left
          || tile.top + tile.height <= other.top || other.top + other.height <= tile.top
        expect(apart).toBe(true)
      }
    }
  })

  it('starts with the first visual across the width, then mixes the sizes', () => {
    const { tiles } = layBento([1.78, 1.6, 1.6, 1.6])
    expect(tiles[0]!.width).toBeCloseTo(1)
    expect(tiles[1]!.width).toBeGreaterThan(tiles[2]!.width * 1.9)
  })

  it('is empty without visuals', () => {
    expect(layBento([])).toEqual({ tiles: [], height: 0 })
  })
})
