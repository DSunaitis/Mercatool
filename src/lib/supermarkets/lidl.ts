// Adapter para o Lidl Portugal — API JSON nativa de pesquisa do site
// https://www.lidl.pt/q/api/search?q=<termo>&assortment=PT&locale=pt_PT&version=v2.0.0

import type { ProviderProduct, ProviderResult, SupermarketProvider } from './types'
import { asNum, asObj, asStr, fetchText } from './http'

interface LidlPriceBlock {
  price: number
  oldPrice: number | null
  packaging: string | null
}

function priceFromRegion(region: unknown): LidlPriceBlock | null {
  const r = asObj(region)
  if (!r) return null
  const current = asObj(r.currentPrice) ?? asObj(r.currentLidlPlusPrice)
  const priceBlock = current ? asObj(current.price) : null
  if (!priceBlock) return null
  const price = asNum(priceBlock.price)
  if (price === null) return null
  const packaging = asObj(priceBlock.packaging)
  const oldPrice = asNum(priceBlock.oldPrice) ?? asNum(asObj(priceBlock.discount)?.deletedPrice)
  return {
    price,
    oldPrice: oldPrice && oldPrice > price ? oldPrice : null,
    packaging: packaging ? asStr(packaging.text) : null,
  }
}

export const lidlProvider: SupermarketProvider = {
  slug: 'lidl',
  name: 'Lidl',
  async search(query: string): Promise<ProviderResult> {
    try {
      const url = `https://www.lidl.pt/q/api/search?q=${encodeURIComponent(query)}&assortment=PT&locale=pt_PT&version=v2.0.0`
      const text = await fetchText(url)
      const data: unknown = JSON.parse(text)
      const root = asObj(data)
      const items = Array.isArray(root?.items) ? (root.items as unknown[]) : []
      const products: ProviderProduct[] = []
      for (const item of items) {
        const obj = asObj(item)
        if (!obj || obj.resultClass !== 'product') continue
        const gridbox = asObj(obj.gridbox)
        const d = gridbox ? asObj(gridbox.data) : null
        if (!d) continue
        const title = asStr(d.fullTitle) ?? asStr(d.title)
        if (!title) continue
        // preço: regionsPrices → primeiro bloco disponível
        let block: LidlPriceBlock | null = null
        const rp = d.regionsPrices
        if (rp && typeof rp === 'object' && !Array.isArray(rp)) {
          for (const region of Object.values(rp as Record<string, unknown>)) {
            block = priceFromRegion(region)
            if (block) break
          }
        }
        if (!block) continue
        const brand = asObj(d.brand)
        products.push({
          externalId: d.itemId !== undefined ? String(d.itemId) : (asStr(obj.code) ?? undefined),
          productName: title,
          brand: brand ? asStr(brand.name) : null,
          price: block.price,
          oldPrice: block.oldPrice,
          promotion: block.oldPrice ? 'Lidl Plus' : null,
          unit: block.packaging,
          unitPrice: null,
          unitPriceBasis: null,
          productUrl: asStr(d.canonicalUrl) ? `https://www.lidl.pt${asStr(d.canonicalUrl)}` : null,
          imageUrl: asStr(d.image),
        })
        if (products.length >= 10) break
      }
      return { ok: true, products }
    } catch (e) {
      return {
        ok: false,
        reason: e instanceof Error ? e.message : 'falha de rede',
        products: [],
      }
    }
  },
}
