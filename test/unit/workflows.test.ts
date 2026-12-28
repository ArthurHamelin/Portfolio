import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

interface Job { environment?: string | { name: string } }

/** What a workflow may read outside a GitHub environment: the token GitHub makes, and a public identifier. */
const shared = ['GITHUB_TOKEN', 'UMAMI_WEBSITE_ID']

/**
 * Lists the secrets and variables that a workflow reads outside a job bound to a GitHub environment.
 * @param source - The YAML of the workflow.
 * @returns Their names, without the shared ones.
 */
function findUnboundNames(source: string): string[] {
  const { jobs, ...rest } = parse(source, { merge: true }) as { jobs: Record<string, Job> }
  const unbound = [rest, ...Object.values(jobs).filter(job => !job.environment)]
  const names = JSON.stringify(unbound).matchAll(/\b(?:secrets|vars)\.(\w+)/g)
  return [...names].map(([, name]) => name!).filter(name => !shared.includes(name))
}

describe('workflows', () => {
  it.each(readdirSync('.github/workflows'))('%s reads the cloud key and its settings in a GitHub environment only', (file) => {
    expect(findUnboundNames(readFileSync(`.github/workflows/${file}`, 'utf8'))).toEqual([])
  })

  it('sees a key read by a job without an environment', () => {
    expect(findUnboundNames('jobs: { plan: { env: { KEY: "${{ secrets.SCW_SECRET_KEY }}" } } }')).toEqual(['SCW_SECRET_KEY'])
  })
})
