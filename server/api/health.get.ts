import { defineEventHandler } from 'nuxt/server'

// What the probes of the container ask (infra/modules/site, Dockerfile): does this server answer? It asks nothing else,
// neither the database nor another service: their failure must not take the site down with it. Their state is in
// server/api/monitoring.get.ts (Spec 21, “Monitoring”).
export default defineEventHandler((event) => {
  event.res.headers.set('cache-control', 'no-store')
  return { status: 'ok' }
})
