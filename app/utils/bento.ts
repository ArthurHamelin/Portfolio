/** The place of a tile, every length a share of the width of the bento. */
export interface BentoTile { left: number, top: number, width: number, height: number }

/** Several tiles that fill the width together. */
interface Block { tiles: BentoTile[], height: number }

/** The space between two tiles. */
const GAP = 0.02
/** The height a block should have: that of a large capture beside two small ones. */
const BLOCK_HEIGHT = 0.44

/**
 * Lays out the visuals of a project (Spec 05): the first across the whole width, then blocks of mixed sizes. Every tile
 * has the exact shape of its image, so none is cropped.
 * @param ratios The width divided by the height of each visual, in order.
 * @returns The tiles in the same order, and the height of the whole.
 */
export function layBento(ratios: number[]): Block {
  const bento: Block = { tiles: [], height: 0 }
  const blocks = ratios.length ? [rowOf(ratios.slice(0, 1)), ...blocksOf(ratios.slice(1))] : []
  let mirrored = false
  for (const block of blocks) {
    const top = bento.height && bento.height + GAP
    // The large capture is on one side, then on the other.
    const isTrio = block.tiles.length === 3 && block.tiles[2]!.top > 0
    const isMirrored = isTrio && mirrored
    if (isTrio) mirrored = !mirrored
    bento.tiles.push(...block.tiles.map(tile => ({
      ...tile,
      top: top + tile.top,
      left: isMirrored ? 1 - tile.left - tile.width : tile.left,
    })))
    bento.height = top + block.height
  }
  return bento
}

/**
 * Cuts the visuals in blocks, in order, so that none is much taller or flatter than the others.
 * @param ratios The ratio of each visual.
 * @returns The blocks.
 */
function blocksOf(ratios: number[]): Block[] {
  /** The best cut of the first visuals, by their number. */
  const cuts: { cost: number, blocks: Block[] }[] = [{ cost: 0, blocks: [] }]
  for (let end = 1; end <= ratios.length; end++) {
    let best = { cost: Infinity, blocks: [] as Block[] }
    for (let start = 0; start < end; start++) {
      const part = ratios.slice(start, end)
      const block = part.length === 3 && part.every(ratio => ratio > 1) ? trioOf(part) : rowOf(part)
      // Each visual of a flat block is small, so it weighs as much as it has visuals; a lone one weighs as two.
      const cost = cuts[start]!.cost + Math.max(2, part.length) * Math.log(block.height / BLOCK_HEIGHT) ** 2
      if (cost < best.cost) best = { cost, blocks: [...cuts[start]!.blocks, block] }
    }
    cuts.push(best)
  }
  return cuts.at(-1)!.blocks
}

/**
 * Visuals side by side, at the same height.
 * @param ratios The ratio of each.
 * @returns The block.
 */
function rowOf(ratios: number[]): Block {
  const height = (1 - GAP * (ratios.length - 1)) / ratios.reduce((total, ratio) => total + ratio, 0)
  let left = 0
  const tiles = ratios.map((ratio) => {
    const tile = { left, top: 0, width: ratio * height, height }
    left += tile.width + GAP
    return tile
  })
  return { tiles, height }
}

/**
 * A large visual beside two small ones, one above the other, which reach the same height together.
 * @param ratios The ratio of the large one, then of the two small ones.
 * @returns The block.
 */
function trioOf(ratios: number[]): Block {
  const [large, upper, lower] = ratios as [number, number, number]
  // From: large × height + gap + width = 1, and height = width / upper + gap + width / lower.
  const width = (1 - GAP - large * GAP) / (1 + large * (1 / upper + 1 / lower))
  const height = width / upper + GAP + width / lower
  const left = 1 - width
  return {
    height,
    tiles: [
      { left: 0, top: 0, width: large * height, height },
      { left, top: 0, width, height: width / upper },
      { left, top: width / upper + GAP, width, height: width / lower },
    ],
  }
}
