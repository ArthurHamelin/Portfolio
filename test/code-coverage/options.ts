import type { CoverageReportOptions } from 'monocart-coverage-reports'

/** Where every run writes what it saw, one folder each. */
export const COVERAGE_FOLDER = 'coverage'

/** The code of the site: what a visitor, Arthur or the build runs. */
const MEASURED = /^(app|server|shared|modules|config)\/.+\.(ts|vue)$/

/** Files with nothing to run: types only. */
const TYPES_ONLY = /\.d\.ts$|^(app|shared)\/types\/|^app\/scene\/core\/types\//

/**
 * Brings the name of a source back to its path from the root: the browser files, the server's and Vitest's each write it
 * their own way.
 * @param path The name found in the source map.
 * @returns The path from the root of the repository.
 */
export function sourcePath(path: string): string {
  return path.replace(/\?.*$/, '').replace(/^.*?\b((app|server|shared|modules|config|test|node_modules)\/)/, '$1')
}

/**
 * Whether a file counts in the coverage.
 * @param path Its path from the root of the repository.
 * @returns True for the code of the site.
 */
export function isMeasured(path: string): boolean {
  const file = sourcePath(path)
  return MEASURED.test(file) && !TYPES_ONLY.test(file)
}

/**
 * The options common to the runs that collect and to the report that brings them together.
 * @param run The name of the run, its folder.
 * @returns The options.
 */
export function coverageOptions(run: string): CoverageReportOptions {
  return { name: run, outputDir: `${COVERAGE_FOLDER}/${run}`, logging: 'error', entryFilter: entry => !entry.url.includes('/node_modules/'), sourceFilter: isMeasured, sourcePath }
}
