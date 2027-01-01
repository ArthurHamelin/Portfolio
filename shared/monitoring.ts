/** The services the site depends on, in the order of the screen (Spec 21, “Monitoring”). */
export const SERVICES = ['database', 'mail', 'model', 'analytics'] as const

/** One of them. */
export type Service = typeof SERVICES[number]

/** What a check says of a service. */
export interface ServiceHealth {
  service: Service
  /** `off`: the site was not given what it needs to use it, so nothing was asked. */
  state: 'ok' | 'failed' | 'off'
  /** How long the answer took; null when nothing was asked. */
  milliseconds: number | null
  /** The code of the failure, never its message, which may quote an address or a key. */
  reason: string | null
}

/** What the monitoring answers, to a machine and to the screen. */
export interface HealthReport {
  /** False when at least one service failed; the answer is then a 503. */
  isHealthy: boolean
  /** The moment of the checks, in ISO 8601. */
  checkedAt: string
  /** Without the database when it was not asked for. */
  services: ServiceHealth[]
}
