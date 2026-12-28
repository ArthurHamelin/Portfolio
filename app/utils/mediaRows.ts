/** Where a media item sits in the gallery: its share of its row's width, and how many gaps that row has. */
export interface GalleryPlace { share: number, gaps: number }

/** The sum of the ratios of a well-filled row: two landscape captures, or about six phone screens. */
const ROW_RATIO = 3.2

/**
 * Places the media in rows where every image is whole and as tall as its neighbours (Spec 05): an image takes a share
 * of the row in proportion to its ratio. The rows are cut, in order, so that none is much taller or flatter than the
 * others: filling them one by one would often leave a lone image at the end, larger than all the rest.
 * @param ratios The width divided by the height of each item, in order.
 * @returns The place of each item, in the same order.
 */
export function galleryPlaces(ratios: number[]): GalleryPlace[] {
  /** The best cut of the first items, by their number: its cost, and where its last row starts. */
  const cuts = [{ cost: 0, start: 0 }]
  for (let end = 1; end <= ratios.length; end++) {
    let best = { cost: Infinity, start: 0 }
    for (let start = 0; start < end; start++) {
      const row = ratios.slice(start, end)
      // Each image of a flat row is small, so it weighs as much as it has images; a lone image weighs as two.
      const cost = cuts[start]!.cost + Math.max(2, row.length) * Math.log(sum(row) / ROW_RATIO) ** 2
      if (cost < best.cost) best = { cost, start }
    }
    cuts.push(best)
  }

  const places: GalleryPlace[] = []
  for (let end = ratios.length; end > 0; end = cuts[end]!.start) {
    const row = ratios.slice(cuts[end]!.start, end)
    places.unshift(...row.map(ratio => ({ share: ratio / sum(row), gaps: row.length - 1 })))
  }
  return places
}

/**
 * Adds numbers up.
 * @param numbers The numbers.
 * @returns Their sum.
 */
function sum(numbers: number[]): number {
  return numbers.reduce((total, number) => total + number, 0)
}
