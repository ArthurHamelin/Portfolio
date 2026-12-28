import { existsSync } from 'node:fs'
import { CoverageReport } from 'monocart-coverage-reports'
import { COVERAGE_FOLDER, coverageOptions, isMeasured } from './options.ts'

// Brings together what Vitest and the browser tests ran, and fails under the threshold (Spec 18).
// Usage: node test/code-coverage/report.ts, after the runs of `pnpm coverage`.

/** The least share of the site's code the tests run, in percent. It only goes up. */
const THRESHOLDS = { lines: 90, statements: 90, functions: 90, branches: 90 }

// Vitest leaves what it saw in `raw`, the browser tests in `.cache`: each worker of theirs writes there, and none ends the run.
const runs = ['vitest/raw', 'e2e/.cache'].map(folder => `${COVERAGE_FOLDER}/${folder}`)
const missing = runs.filter(folder => !existsSync(folder))
if (missing.length) throw new Error(`Nothing in ${missing.join(' and ')}: run the tests with their coverage first`)
const report = new CoverageReport({
  ...coverageOptions('report'),
  name: 'Portfolio',
  inputDir: runs,
  // The build writes a few files of its own, which exist nowhere in the repository.
  outputFilter: ({ sourcePath = '' }) => isMeasured(sourcePath) && existsSync(sourcePath),
  all: { dir: ['app', 'server', 'shared', 'modules', 'config'] },
  reports: ['v8', 'json-summary', 'console-summary', ['markdown-summary', { outputFile: 'summary.md' }]],
})
const results = await report.generate()
const missed = Object.entries(THRESHOLDS).filter(([metric, least]) => {
  const reached = results?.summary[metric as keyof typeof THRESHOLDS]?.pct
  return typeof reached !== 'number' || reached < least
})
for (const [metric, least] of missed) console.error(`Coverage of ${metric} under ${least} %`)
if (missed.length) process.exitCode = 1
