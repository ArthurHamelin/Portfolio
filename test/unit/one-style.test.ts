import { describe, expect, it, vi } from 'vitest'

describe('the inlined styles of a page', () => {
  /**
   * Passes a head through the plugin.
   * @param head The head's parts.
   * @returns The head as it leaves.
   */
  async function rendered(head: string[]): Promise<string[]> {
    const page = { head }
    const nitro = { hooks: { hook: (_name: string, change: (html: typeof page) => void) => change(page) } }
    vi.stubGlobal('defineNitroPlugin', (plugin: (app: typeof nitro) => void) => plugin(nitro))
    vi.resetModules()
    await import('../../server/plugins/one-style')
    vi.unstubAllGlobals()
    return page.head
  }

  it('become one element where the first one stood, in their order', async () => {
    expect(await rendered(['<title>a</title><style>a{}</style>', '<style id="colours">b{}</style><style>c{}</style><style>d{}</style>']))
      .toEqual(['<title>a</title><style>a{}c{}d{}</style><style id="colours">b{}</style>'])
  })

  it('stay as they are when there is one', async () => {
    expect(await rendered(['<style>a{}</style>', '<title>a</title>'])).toEqual(['<style>a{}</style>', '<title>a</title>'])
  })
})
