// Adapter genérico para plataformas Salesforce Demandware (Salesforce B2C Commerce)
// Serve Continente, Pingo Doce e Auchan: o endpoint Search-UpdateGrid devolve o
// grid de tiles com JSON de telemetria GTM embutido em atributos HTML.

import type { ProviderProduct, ProviderResult, SupermarketProvider, SupermarketSlug } from './types'
import { absUrl, asNum, asObj, asStr, extractJsonAttr, fetchText, parseUnitPrice, splitTiles } from './http'

interface DemandwareConfig {
  slug: SupermarketSlug
  name: string
  baseUrl: string
  siteId: string // ex.: Sites-continente-Site
  storePath: string // ex.: pt_PT | default
  sortRule?: string // ex.: srule=tsctr
  pageSize?: number
  // Atributo HTML do tile que contém o JSON GTM com nome/preço
  tileAttr: 'data-product-tile-impression' | 'data-gtm-info' | 'data-gtm-new'
  mapProduct: (json: Record<string, unknown>, tileHtml: string) => ProviderProduct | null
}

function firstImg(tileHtml: string): string | null {
  const m = tileHtml.match(/<img[^>]+src="(https?:\/\/[^"]+|\/[^"]+)"/)
  return m ? m[1] : null
}

// ---------- Continente ----------
// JSON do tile: { name, id, price, brand, category, variant, channel }
function mapContinente(json: Record<string, unknown>, tile: string): ProviderProduct | null {
  const name = asStr(json.name)
  const price = asNum(json.price)
  if (!name || price === null) return null
  const href = tile.match(/href="([^"]+\.html[^"]*)"/)?.[1] ?? null
  return {
    externalId: asStr(json.id) ?? undefined,
    productName: name,
    brand: asStr(json.brand),
    price,
    oldPrice: null,
    promotion: null,
    productUrl: absUrl('https://www.continente.pt', href),
    imageUrl: firstImg(tile),
  }
}

// ---------- Pingo Doce ----------
// JSON do tile: { currency, value, items: [{ item_id, item_name, item_brand, discount, price }] }
// O tile também inclui "1 Kg | 1,57 €/Kg" em .product-unit
function mapPingoDoce(json: Record<string, unknown>, tile: string): ProviderProduct | null {
  const items = Array.isArray(json.items) ? (json.items as unknown[]) : []
  const first = asObj(items[0])
  const name = first ? asStr(first.item_name) : null
  const price = asNum(json.value)
  if (!name || price === null) return null
  const unitHtml = tile.match(/class="product-unit">\s*([^<]+)</)?.[1] ?? null
  const unitInfo = parseUnitPrice(unitHtml)
  const discount = first ? asNum(first.discount) : null
  return {
    externalId: first ? asStr(first.item_id) ?? undefined : undefined,
    productName: name,
    brand: first ? asStr(first.item_brand) : null,
    price,
    oldPrice: null,
    promotion: discount && discount > 0 ? 'Em promoção' : null,
    unit: unitInfo?.unit ?? null,
    unitPrice: unitInfo?.unitPrice ?? null,
    unitPriceBasis: unitInfo?.basis ?? null,
    productUrl: absUrl('https://www.pingodoce.pt', tile.match(/class="product-name-link">\s*<a href="([^"]+)"/)?.[1] ?? null),
    imageUrl: firstImg(tile),
  }
}

// ---------- Auchan ----------
// JSON do tile (data-gtm-new): { item_id, item_name, item_brand, price, discount }
// URL do produto em data-urls: { productUrl: "/pt/..." }
function mapAuchan(json: Record<string, unknown>, tile: string): ProviderProduct | null {
  const name = asStr(json.item_name)
  const price = asNum(json.price)
  if (!name || price === null) return null
  const discount = asNum(json.discount) ?? 0
  const urls = extractJsonAttr(tile, 'data-urls')[0] ?? null
  const productUrl = urls ? asStr(urls.productUrl) : null
  const unitHtml = tile.match(/([\d.,]+\s*(?:kg|g|l|ml|un)\b[^<€]*€\s*\/\s*(?:kg|l|un)\b)/i)?.[1] ?? null
  const unitInfo = parseUnitPrice(unitHtml)
  return {
    externalId: asStr(json.item_id) ?? undefined,
    productName: name,
    brand: asStr(json.item_brand),
    price,
    oldPrice: discount > 0 ? Math.round((price + discount) * 100) / 100 : null,
    promotion: discount > 0 ? `Desconto ${discount.toFixed(2).replace('.', ',')}€` : null,
    unit: unitInfo?.unit ?? null,
    unitPrice: unitInfo?.unitPrice ?? null,
    unitPriceBasis: unitInfo?.basis ?? null,
    productUrl: absUrl('https://www.auchan.pt', productUrl),
    imageUrl: firstImg(tile),
  }
}

export function makeDemandwareProvider(cfg: DemandwareConfig): SupermarketProvider {
  return {
    slug: cfg.slug,
    name: cfg.name,
    async search(query: string): Promise<ProviderResult> {
      try {
        const params = new URLSearchParams({
          q: query,
          start: '0',
          sz: String(cfg.pageSize ?? 12),
        })
        if (cfg.sortRule) params.set('srule', cfg.sortRule)
        const url = `${cfg.baseUrl}/on/demandware.store/${cfg.siteId}/${cfg.storePath}/Search-UpdateGrid?${params.toString()}`
        const html = await fetchText(url)
        const products: ProviderProduct[] = []
        const seen = new Set<string>()
        for (const tile of splitTiles(html)) {
          for (const json of extractJsonAttr(tile, cfg.tileAttr)) {
            const p = cfg.mapProduct(json, tile)
            if (!p || p.price <= 0) continue
            const key = p.externalId ?? `${p.productName}|${p.price}`
            if (seen.has(key)) continue
            seen.add(key)
            products.push(p)
            if (products.length >= 10) break
          }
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
}

export const continenteConfig: DemandwareConfig = {
  slug: 'continente',
  name: 'Continente',
  baseUrl: 'https://www.continente.pt',
  siteId: 'Sites-continente-Site',
  storePath: 'pt_PT',
  sortRule: 'tsctr',
  tileAttr: 'data-product-tile-impression',
  mapProduct: mapContinente,
}

export const pingoDoceConfig: DemandwareConfig = {
  slug: 'pingodoce',
  name: 'Pingo Doce',
  baseUrl: 'https://www.pingodoce.pt',
  siteId: 'Sites-pingo-doce-Site',
  storePath: 'default',
  tileAttr: 'data-gtm-info',
  mapProduct: mapPingoDoce,
}

export const auchanConfig: DemandwareConfig = {
  slug: 'auchan',
  name: 'Auchan',
  baseUrl: 'https://www.auchan.pt',
  siteId: 'Sites-AuchanPT-Site',
  storePath: 'pt_PT',
  tileAttr: 'data-gtm-new',
  mapProduct: mapAuchan,
}
