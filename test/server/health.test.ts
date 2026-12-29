import { expect, it, vi } from 'vitest'
import route from '../../server/api/health.get'
import { Browser } from './areaRequests'
import { runtimeConfig } from './runtimeConfig'

// The route of the container's probes (Spec 15). No database is opened here.

it('answers without the database nor any other service', async () => {
  const request = vi.spyOn(globalThis, 'fetch')
  runtimeConfig.databaseUrl = ''
  expect(await new Browser().call(route, { method: 'GET' })).toMatchObject({ status: 200, body: { status: 'ok' } })
  expect(request).not.toHaveBeenCalled()
})
