import Anthropic from '@anthropic-ai/sdk'
import { useRuntimeConfig } from 'nuxt/server'

// The one place that calls the language model, for the letters (Spec 26) and the CVs made for an offer (Spec 23).

/** What is sent to the model. */
export interface ModelRequest { system: string, message: string }

/** The key and the model, from the configuration. */
export interface ModelProvider { apiKey: string, model: string }

/** What the answer must look like, and what it may cost. */
export interface ModelAnswer {
  /** The JSON schema the provider enforces. */
  schema: Record<string, unknown>
  /** The tools of the provider it may use; none for the letters. */
  tools?: Anthropic.Beta.BetaToolUnion[]
  /** What it is for, in the log of the server. */
  purpose: 'letter' | 'cv'
}

/** How long the model may take, in milliseconds. */
const TIMEOUT = 90_000

/** The most tokens of an answer, its reasoning included: over it, the answer is cut and refused. */
const ANSWER_TOKENS = 8_000

/**
 * Asks the model once, and reads its answer.
 * @param request The request.
 * @param answer The form of the answer, and its tools.
 * @param provider The key and the model.
 * @param read Turns the blocks of the answer into what the caller wants; it throws when they are not usable.
 * @returns What was read; null when the model refused, was cut, was too slow or could not be reached.
 */
export async function askModel<Read>(request: ModelRequest, answer: ModelAnswer, provider: ModelProvider, read: (blocks: Anthropic.Beta.BetaContentBlock[]) => Read): Promise<Read | null> {
  try {
    // Never again by itself: each request may be billed, and counts in the cap of the day.
    // The address and the log are written here, or variables of the machine would choose them.
    const client = new Anthropic({ apiKey: provider.apiKey, baseURL: 'https://api.anthropic.com', logLevel: 'off', timeout: TIMEOUT, maxRetries: 0 })
    const reply = await client.beta.messages.create({
      model: provider.model,
      max_tokens: ANSWER_TOKENS,
      system: request.system,
      messages: [{ role: 'user', content: request.message }],
      ...answer.tools && { tools: answer.tools },
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: answer.schema } },
      // An offer refused by mistake goes to the model the provider names for it, inside the same request.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    })
    // Anything else was refused or cut.
    if (reply.stop_reason !== 'end_turn') throw new Error(`stopped: ${reply.stop_reason}`)
    return read(reply.content)
  }
  catch (error) {
    // The kind only: a message may quote the offer or the draft (Spec 26, “Security and personal data”).
    const { name, status } = error as { name?: string, status?: number }
    const stop = error instanceof Error && error.message.startsWith('stopped: ') ? error.message : ''
    console.error(`[${answer.purpose}] no answer of the model:`, [error?.constructor?.name ?? name, status, stop].filter(Boolean).join(' '))
    return null
  }
}

/**
 * Reads the text the model ended with. What it says before it uses a tool is no part of its answer.
 * @param blocks The blocks of the answer.
 * @returns The text after the last block of another kind.
 */
export function finalText(blocks: Anthropic.Beta.BetaContentBlock[]): string {
  const last = blocks.findLastIndex(block => block.type !== 'text')
  return blocks.slice(last + 1).flatMap(block => block.type === 'text' ? [block.text] : []).join('')
}

/** How long the check of the key may take, in milliseconds. */
const CHECK_TIMEOUT = 8_000

/**
 * Asks the provider about the model, which costs nothing: the key and the model are then known to work.
 * @returns False when no key is set; it throws the error of the provider when it refuses or does not answer.
 */
export async function checkModelKey(): Promise<boolean> {
  const { apiKey, model } = useRuntimeConfig().anthropic
  if (!apiKey) return false
  await new Anthropic({ apiKey, baseURL: 'https://api.anthropic.com', logLevel: 'off', timeout: CHECK_TIMEOUT, maxRetries: 0 }).models.retrieve(model)
  return true
}
