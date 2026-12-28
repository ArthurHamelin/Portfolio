/**
 * The small copy of a project image or video poster, written beside it by `scripts/media-thumbs.sh`: 640 px wide at
 * most, for the project's gallery and the cards (decision 83). The lightbox keeps the full file.
 * @param source The full file's URL, a `.webp` under `/projects/`.
 * @returns The thumbnail's URL.
 */
export function thumbnailOf(source: string): string {
  return source.replace(/\.webp$/, '.thumb.webp')
}

/**
 * The `srcset` of a visual: its small copy, and the full file for a large place or a dense screen.
 * @param source The full file's URL.
 * @param width The full file's width in pixels, unknown for a file that was not measured.
 * @returns The `srcset`, or undefined for a drawing (SVG) or an unmeasured file.
 */
export function srcsetOf(source: string, width: number | undefined): string | undefined {
  if (!width || !source.endsWith('.webp')) return undefined
  return `${thumbnailOf(source)} ${Math.min(640, width)}w, ${source} ${width}w`
}
