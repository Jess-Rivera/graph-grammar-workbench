// Provider factory: TTS_PROVIDER picks the adapter (default elevenlabs); each
// adapter fail-fast validates its own keys with Zod, so a missing key dies with a
// named error before any audio is generated.
import { z } from 'zod'
import { createElevenLabsProvider } from './elevenlabs.ts'
import { createOpenAiProvider } from './openai.ts'
import type { TtsProvider } from './provider.ts'

const providerName = z.enum(['elevenlabs', 'openai']).default('elevenlabs')

export function createProviderFromEnv(env: NodeJS.ProcessEnv): TtsProvider {
  const name = providerName.parse(env.TTS_PROVIDER)
  switch (name) {
    case 'elevenlabs':
      return createElevenLabsProvider(env)
    case 'openai':
      return createOpenAiProvider(env)
  }
}
