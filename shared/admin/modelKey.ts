// The key of the language model (Specs 23 and 26): what the screens that need the model are told about it.

/**
 * `absent` without a key, `refused` when the provider turns it down (revoked, disabled, without the rights). A provider
 * that cannot be reached says nothing about the key, which then stays `ready`.
 */
export type ModelKeyState = 'absent' | 'ready' | 'refused'
