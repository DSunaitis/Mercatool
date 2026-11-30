// Contratos da camada de integração com supermercados (scraping live + cache)

export type SupermarketSlug = 'continente' | 'pingodoce' | 'lidl' | 'auchan'

export function isSupermarketSlug(v: string): v is SupermarketSlug {
  return v === 'continente' || v === 'pingodoce' || v === 'lidl' || v === 'auchan'
}

// Produto normalizado devolvido por qualquer provider
export interface ProviderProduct {
  externalId?: string
  productName: string
  brand?: string | null
  price: number
  oldPrice?: number | null
  promotion?: string | null
  unit?: string | null
  unitPrice?: number | null
  unitPriceBasis?: string | null
  productUrl?: string | null
  imageUrl?: string | null
}

export interface ProviderResult {
  ok: boolean
  reason?: string
  products: ProviderProduct[]
}

export interface SupermarketProvider {
  slug: SupermarketSlug
  name: string
  search(query: string): Promise<ProviderResult>
}
