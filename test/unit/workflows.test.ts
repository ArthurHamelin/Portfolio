import { globSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

interface Job { environment?: string | { name: string }, env?: Record<string, string> }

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

  // A tag can be moved to other code by whoever holds the account of the action: a commit cannot.
  it.each(globSync('.github/{workflows,actions}/**/*.yml'))('%s names the actions of other people by commit', (file) => {
    const actions = [...readFileSync(file, 'utf8').matchAll(/uses: (\S+)/g)].map(([, action]) => action!)
    expect(actions.filter(action => !action.startsWith('./') && !/@[0-9a-f]{40}$/.test(action))).toEqual([])
  })

  it.each(readdirSync('.github/workflows'))('%s gives its secrets to steps, never to a whole job', (file) => {
    const { env, jobs } = parse(readFileSync(`.github/workflows/${file}`, 'utf8'), { merge: true }) as { env?: Record<string, string>, jobs: Record<string, Job> }
    expect(JSON.stringify([env, ...Object.values(jobs).map(job => job.env)])).not.toContain('secrets.')
  })

  it('sees a key read by a job without an environment', () => {
    expect(findUnboundNames('jobs: { plan: { env: { KEY: "${{ secrets.SCW_SECRET_KEY }}" } } }')).toEqual(['SCW_SECRET_KEY'])
  })
})
