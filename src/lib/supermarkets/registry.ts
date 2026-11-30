// Registry dos providers de supermercados integrados (scraping live)
import { auchanConfig, continenteConfig, makeDemandwareProvider, pingoDoceConfig } from './demandware'
import { lidlProvider } from './lidl'
import { isSupermarketSlug, type SupermarketProvider, type SupermarketSlug } from './types'

export const TARGET_SLUGS = ['continente', 'pingodoce', 'lidl', 'auchan'] as const

export const PROVIDERS: Record<SupermarketSlug, SupermarketProvider> = {
  continente: makeDemandwareProvider(continenteConfig),
  pingodoce: makeDemandwareProvider(pingoDoceConfig),
  lidl: lidlProvider,
  auchan: makeDemandwareProvider(auchanConfig),
}

export function getProvider(slug: string | null | undefined): SupermarketProvider | null {
  if (!slug || !isSupermarketSlug(slug)) return null
  return PROVIDERS[slug]
}

export { isSupermarketSlug } from './types'
export type { SupermarketSlug, ProviderProduct, ProviderResult, SupermarketProvider } from './types'
