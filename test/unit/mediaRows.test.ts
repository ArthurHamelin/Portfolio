import { describe, expect, it } from 'vitest'
import { galleryPlaces } from '../../app/utils/mediaRows'

/**
 * The number of items of each row, read from the places.
 * @param ratios The ratios of the media.
 * @returns The size of each row, in order.
 */
function rowsOf(ratios: number[]): number[] {
  const places = galleryPlaces(ratios)
  const rows: number[] = []
  for (let index = 0; index < places.length; index += rows.at(-1)!) rows.push(places[index]!.gaps + 1)
  return rows
}

describe('gallery of a project', () => {
  it('puts landscape captures two by two, and never leaves one alone after full rows', () => {
    expect(rowsOf([1.6, 1.6, 1.6, 1.6])).toEqual([2, 2])
    expect(rowsOf(Array.from({ length: 11 }, () => 1.6)).toSorted()).toEqual([2, 2, 2, 2, 3])
  })

  it('keeps phone screens together, large enough to read', () => {
    expect(rowsOf([0.46, 0.46, 0.46, 0.46, 0.46, 0.46, 1.6, 1.6, 1.6])).toEqual([6, 3])
  })

  it('shares each row in proportion to the ratios, so its images have the same height', () => {
    const [wide, tall] = galleryPlaces([1.6, 0.8])
    expect(wide!.share).toBeCloseTo(2 / 3)
    expect(tall!.share).toBeCloseTo(1 / 3)
  })

  it('places nothing when there is nothing', () => {
    expect(galleryPlaces([])).toEqual([])
  })
})
