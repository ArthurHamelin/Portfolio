import { scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import Anthropic from '@anthropic-ai/sdk'
import { useRuntimeConfig } from 'nuxt/server'
import type { ModelKeyState } from '../../shared/admin/modelKey'

// Whether the provider still accepts the key of the language model (Spec 26, “The key is checked”).

/** How long an answer about the key holds, in milliseconds: a key disabled then enabled again comes back by itself. */
const FRESH_LENGTH = 5 * 60_000

/** How long the check may hold a screen, in milliseconds. */
const PATIENCE = 3_000

/** The last answer, for this instance. A replaced key comes with a new container, so with an empty memory. */
let known: { apiKey: string, isRefused: boolean, readAt: number } | undefined

/**
 * Opens the client of the provider. Its address and its log are written here, or variables of the machine would choose them.
 * @param apiKey The key.
 * @param timeout How long an answer may take, in milliseconds.
 * @returns The client. It never asks again by itself: each request to the model may be billed.
 */
export const openModelClient = (apiKey: string, timeout: number) => new Anthropic({ apiKey, baseURL: 'https://api.anthropic.com', logLevel: 'off', timeout, maxRetries: 0 })

/**
 * Tells whether an error of the provider is about the key itself.
 * @param error What its client threw.
 * @returns False for any other failure: a provider that is down must not switch the drafts off.
 */
export const isKeyRefusal = (error: unknown): boolean => error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError

/**
 * Keeps what the provider just said of the key.
 * @param apiKey The key.
 * @param isRefused Whether it was turned down.
 */
export function noteKey(apiKey: string, isRefused: boolean): void {
  if (isRefused) console.error('[model] the provider refuses the key: the drafts and the choices are off')
  known = { apiKey, isRefused, readAt: Date.now() }
}

/**
 * Asks the provider for its list of models, which costs nothing, and remembers nothing.
 * @param apiKey The key.
 * @returns What it says of the key, within three seconds; `unreachable` for any failure that is not about the key.
 */
export async function probeModelKey(apiKey: string): Promise<'accepted' | 'refused' | 'unreachable'> {
  try {
    await openModelClient(apiKey, PATIENCE).models.list({ limit: 1 })
    return 'accepted'
  }
  catch (error) {
    return isKeyRefusal(error) ? 'refused' : 'unreachable'
  }
}

/**
 * Says whether the model can be used. The provider is asked unless it was less than five minutes ago.
 * @returns The state of the key.
 */
export async function readModelKeyState(): Promise<ModelKeyState> {
  const { apiKey, isKeyChecked } = useRuntimeConfig().anthropic
  if (!apiKey) return 'absent'
  if (!isKeyChecked) return 'ready'
  const last = known?.apiKey === apiKey ? known : undefined
  if (!last || Date.now() - last.readAt > FRESH_LENGTH) {
    const answer = await probeModelKey(apiKey)
    // Without an answer, what was known stays true.
    noteKey(apiKey, answer === 'refused' || (answer === 'unreachable' && !!last?.isRefused))
  }
  return known!.isRefused ? 'refused' : 'ready'
}

/**
 * Names the key in the audit log without giving any of it. A slow hash salted with the secret of the site: the log alone
 * does not tell whether a key found elsewhere is this one.
 * @returns Eight hexadecimal digits, the same every time for one key.
 */
export async function keyFingerprint(): Promise<string> {
  const { anthropic, appSecret } = useRuntimeConfig()
  return (await promisify<string, string, number, Buffer>(scrypt)(anthropic.apiKey, appSecret, 4)).toString('hex')
}
