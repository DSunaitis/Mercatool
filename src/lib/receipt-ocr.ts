// ============================================================================
// PIPELINE DE LEITURA DE FATURAS POR IMAGEM (OCR)
// Estrutura formal da lógica de interpretação de faturas/talões:
//
//   ETAPA 1 — VALIDAÇÃO DA IMAGEM      validateImage()
//             formato (data URL), tipo MIME e tamanho
//   ETAPA 2 — INTERPRETAÇÃO VLM        interpretReceipt()
//             leitura por modelo de visão → JSON bruto estruturado
//   ETAPA 3 — NORMALIZAÇÃO             normalizeReceipt()
//             nomes, unidades, quantidades, preços, datas e EANs
//             (com validação do dígito de controlo GS1 módulo 10)
//   ETAPA 4 — RESOLUÇÃO / MATCHING     matchReceiptLines()
//             T1: EAN → Base EAN Portugal (vínculo ao catálogo)
//             T2: EAN → catálogo de produtos (barcode)
//             T3: nome → similaridade alta (≥ 0.85)
//             T4: nome → similaridade média (≥ 0.55)
//             + sugestões alternativas para revisão manual
//   ETAPA 5 — AUDITORIA DE CONSISTÊNCIA auditReceiptLines()
//             soma das linhas vs. total declarado, duplicados,
//             coerência preço unitário × quantidade
//   ETAPA 6 — PERSISTÊNCIA             (route /api/ocr/receipt)
//             ReceiptScan (histórico de faturas submetidas)
//   ETAPA 7 — APRENDIZAGEM             (route /api/purchases)
//             EANs confirmados alimentam a Base EAN Portugal e
//             ficam vinculados ao produto escolhido pelo utilizador
//
// O route /api/ocr/receipt é o orquestrador; as regras vivem todas aqui.
// ============================================================================
import { vision, extractJson, normalizeText } from '@/lib/ai'
import type { IngredientSuggestionDTO } from '@/lib/types'

// ---------- Contratos das etapas ----------

/** JSON bruto devolvido pelo modelo de visão (etapa 2) */
export interface OcrRawItem {
  nome?: string
  name?: string
  ean?: string | number | null
  quantidade?: number | string
  quantity?: number | string
  unidade?: string
  unit?: string
  preco?: number | string
  price?: number | string
  precoUnitario?: number | string
  unitPrice?: number | string
  promocao?: string | null
  promotion?: string | null
}

export interface OcrRawReceipt {
  loja?: string | null
  store?: string | null
  data?: string | null
  date?: string | null
  total?: number | string | null
  produtos?: OcrRawItem[]
  items?: OcrRawItem[]
}

/** Linha normalizada (etapa 3) */
export interface NormalizedLine {
  rawName: string
  /** EAN validado por checksum GS1 (null se ilegível/inválido) */
  ean: string | null
  /** EAN tal como foi lido (antes da validação) */
  rawEan: string | null
  brand: string | null
  quantity: number
  unit: string
  /** total da linha */
  price: number | null
  /** preço por unidade */
  unitPrice: number | null
  promotion: string | null
}

/** Linha resolvida contra as bases de produtos (etapa 4) */
export interface MatchedLine extends NormalizedLine {
  key: number
  ingredientId: string | null
  /** 0-100 */
  confidence: number
  matchTier: 'ean_base' | 'ean_catalogo' | 'nome_alta' | 'nome_media' | 'none'
  suggestions: IngredientSuggestionDTO[]
}

/** Resultado da auditoria de consistência (etapa 5) */
export interface OcrAudit {
  /** soma calculada das linhas (€) */
  sumLines: number | null
  /** total declarado na fatura (€) */
  declaredTotal: number | null
  /** diferença absoluta |soma − total| */
  diff: number | null
  /** true quando a soma casa com o total dentro da tolerância (null sem total) */
  balanced: boolean | null
  warnings: string[]
}

/** Resultado final do pipeline antes da persistência */
export interface MatchedReceipt {
  store: string | null
  purchasedAt: Date | null
  total: number | null
  lines: MatchedLine[]
  audit: OcrAudit
}

/** Parâmetros das bases de produtos para o matching */
export interface MatchingIngredient {
  id: string
  name: string
  unit: string
  barcode?: string | null
  category: { id: string; name: string; icon: string } | null
}

export interface MatchingEanProduct {
  ean: string
  name: string
  brand: string | null
  unit: string
  quantity: number
  ingredientId: string | null
  verified: boolean
}

// ---------- Constantes do pipeline ----------

export const OCR_CONFIG = {
  /** tamanho máximo da imagem em bytes (base64 ~ +33%) */
  maxImageBytes: 6_000_000,
  /** MIME aceites */
  mimeWhitelist: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
  /** similaridade mínima para matching por nome */
  nameMatchHigh: 0.85,
  nameMatchMedium: 0.55,
  /** tolerância da soma das linhas vs. total declarado (€) */
  sumTolerance: 0.05,
  /** comprimento mínimo do nome de uma linha para ser considerada produto */
  minNameLength: 2,
} as const

// ---------- ETAPA 1 — Validação da imagem ----------

export function validateImage(dataUrl: string): { ok: true; mime: string } | { ok: false; error: string } {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    return { ok: false, error: 'Envia uma fotografia válida da fatura (imagem base64).' }
  }
  const mime = dataUrl.slice(5, dataUrl.indexOf(';')).toLowerCase()
  if (!OCR_CONFIG.mimeWhitelist.includes(mime)) {
    return { ok: false, error: `Formato não suportado (${mime}). Usa JPG, PNG ou WebP.` }
  }
  if (dataUrl.length > OCR_CONFIG.maxImageBytes) {
    return { ok: false, error: 'Imagem demasiado grande. Tenta uma foto mais leve.' }
  }
  return { ok: true, mime }
}

// ---------- Utilitários GS1 ----------

/** Calcula o dígito de controlo EAN (módulo 10) para uma base de 12/7 dígitos */
export function eanCheckDigit(base: string): number {
  const digits = base.replace(/\D/g, '')
  let sum = 0
  for (let i = 0; i < digits.length; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3)
  return (10 - (sum % 10)) % 10
}

/**
 * Valida um EAN lido por OCR: aceita EAN-8, EAN-13 e UPC-A (12 → 13).
 * A validação por checksum elimina a maioria das leituras erradas do OCR.
 */
export function isValidEan(code: string): boolean {
  const digits = (code ?? '').replace(/\D/g, '')
  if (digits.length === 12) {
    // UPC-A → EAN-13 com 0 à esquerda
    return isValidEan(`0${digits}`)
  }
  if (digits.length === 8) {
    // EAN-8: corpo de 7 dígitos com pesos 3,1,3,1,3,1,3
    const body = digits.slice(0, 7)
    let sum = 0
    for (let i = 0; i < 7; i++) sum += Number(body[i]) * (i % 2 === 0 ? 3 : 1)
    return (10 - (sum % 10)) % 10 === Number(digits[7])
  }
  if (digits.length !== 13 && digits.length !== 14) return false
  const check = Number(digits[digits.length - 1])
  // para 14 dígitos (GTIN), o dígito de controlo é o mesmo do EAN-13 interior
  const base = digits.length === 14 ? digits.slice(1) : digits.slice(0, 12)
  return eanCheckDigit(base) === check
}

// ---------- Utilitários de normalização ----------

const UNIT_MAP: Record<string, string> = {
  kg: 'kg',
  kilo: 'kg',
  quilograma: 'kg',
  quilogramas: 'kg',
  gr: 'g',
  g: 'g',
  grama: 'g',
  gramas: 'g',
  l: 'l',
  litro: 'l',
  litros: 'l',
  ml: 'ml',
  mililitro: 'ml',
  un: 'un',
  unidade: 'un',
  unidades: 'un',
  emb: 'emb',
  embalagem: 'emb',
  pacote: 'emb',
  pct: 'emb',
  pack: 'emb',
  caixa: 'emb',
  frasco: 'emb',
  lata: 'emb',
  duzia: 'un',
  'dúzia': 'un',
}

export function normalizeUnit(u?: string | null): string {
  if (!u) return 'un'
  return UNIT_MAP[normalizeText(u)] ?? 'un'
}

export function parseMoney(v: number | string | null | undefined): number | null {
  if (v == null) return null
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}

export function parseReceiptDate(raw?: string | null): Date | null {
  if (!raw) return null
  const t = String(raw).trim()
  // ISO (YYYY-MM-DD)
  const iso = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (iso) {
    const d = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12))
    return Number.isNaN(d.getTime()) ? null : d
  }
  // PT (DD/MM/YYYY ou DD-MM-YYYY)
  const pt = t.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/)
  if (pt) {
    const d = new Date(Date.UTC(Number(pt[3]), Number(pt[2]) - 1, Number(pt[1]), 12))
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

/** Remove ruído comum de faturas (códigos, eans, pesos, promoções) */
export function cleanName(raw: string): string {
  return raw
    .replace(/\d{8,14}/g, ' ')
    .replace(/ean[:\s]*/gi, ' ')
    .replace(/c[oó]d[.:\s]*\d*/gi, ' ')
    .replace(/\bx\s*[\d.,]+\b/gi, ' ')
    .replace(/[\d.,]+\s*(kg|g|l|ml|un|emb|pct)\b/gi, ' ')
    .replace(/[-–*_=]{2,}/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Similaridade de nomes normalizados (contenção + interseção de palavras) */
export function nameSimilarity(a: string, b: string): number {
  const na = normalizeText(a)
  const nb = normalizeText(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  if (na.includes(nb) || nb.includes(na)) return 0.85
  const ta = new Set(na.split(/\s+/).filter((w) => w.length > 2))
  const tb = new Set(nb.split(/\s+/).filter((w) => w.length > 2))
  if (ta.size === 0 || tb.size === 0) return 0
  let inter = 0
  for (const w of ta) if (tb.has(w)) inter++
  return inter / Math.max(ta.size, tb.size)
}

// ---------- ETAPA 2 — Interpretação VLM ----------

const INTERPRET_PROMPT = `És um sistema de leitura e interpretação de faturas/talões de supermercados portugueses (Continente, Pingo Doce, Lidl, Auchan, Intermarché, Mercadona...).
Analisa a fotografia da fatura e devolve APENAS um objeto JSON válido, sem texto fora do JSON:
{
  "loja": "nome do supermercado ou null",
  "data": "data da compra no formato YYYY-MM-DD ou null",
  "total": número total da fatura em euros ou null,
  "produtos": [
    { "nome": "nome do produto", "ean": "código EAN visível na linha ou null", "quantidade": 1, "unidade": "kg", "preco": 3.49, "precoUnitario": 3.49, "promocao": "promoção aplicada ou null" }
  ]
}
Regras:
- Ignora linhas de totais, IVA, troco, pagamento, cartão e cabeçalho da fatura (exceto a data).
- "quantidade": se a linha não indicar quantidade/peso, usa 1.
- "unidade": uma de kg, g, l, ml, un, emb (emb para embalagens, frascos, latas, pacotes).
- "nome": limpo, sem códigos EAN, sem pesos, sem promoções.
- "precoUnitario": preço por unidade quando a fatura o indica; senão igual a "preco" quando quantidade = 1.
- "promocao": texto da promoção aplicada (ex.: "2ª unidade 50%", "desconto clube") ou null.
- Se a imagem não for uma fatura de supermercado, devolve { "produtos": [] }.`

/** Etapa 2: leitura da imagem pelo modelo de visão → JSON bruto */
export async function interpretReceipt(imageDataUrl: string): Promise<OcrRawReceipt | null> {
  const raw = await vision(INTERPRET_PROMPT, imageDataUrl)
  if (!raw) return null
  return extractJson<OcrRawReceipt>(raw)
}

// ---------- ETAPA 3 — Normalização ----------

/** Etapa 3: normaliza o JSON bruto em linhas tipadas (com validação de EAN) */
export function normalizeReceipt(raw: OcrRawReceipt): {
  store: string | null
  purchasedAt: Date | null
  total: number | null
  lines: NormalizedLine[]
} {
  const lines: NormalizedLine[] = []
  for (const r of raw.produtos ?? raw.items ?? []) {
    const rawName = cleanName(r.nome ?? r.name ?? '')
    if (rawName.trim().length < OCR_CONFIG.minNameLength) continue

    const rawEan = r.ean != null ? String(r.ean).replace(/\D/g, '') : null
    const ean = rawEan && isValidEan(rawEan) ? rawEan : null

    const qtyRaw = parseMoney(typeof r.quantidade === 'string' ? (r.quantidade as string) : (r.quantidade as number | undefined) ?? undefined)
    const unitPrice = parseMoney(r.precoUnitario ?? r.unitPrice)
    const price = parseMoney(r.preco ?? r.price) ?? (unitPrice != null ? Math.round(unitPrice * (qtyRaw ?? 1) * 100) / 100 : null)

    lines.push({
      rawName,
      ean,
      rawEan,
      brand: null,
      quantity: qtyRaw ?? 1,
      unit: normalizeUnit(r.unidade ?? r.unit),
      price,
      unitPrice,
      promotion: (r.promocao ?? r.promotion ?? null) || null,
    })
  }

  return {
    store: (raw.loja ?? raw.store ?? null) || null,
    purchasedAt: parseReceiptDate(raw.data ?? raw.date),
    total: parseMoney(raw.total ?? undefined),
    lines,
  }
}

// ---------- ETAPA 4 — Resolução / Matching ----------

function suggestionsFor(
  line: NormalizedLine,
  ingredients: MatchingIngredient[],
): IngredientSuggestionDTO[] {
  return ingredients
    .map((ing) => ({ ing, score: nameSimilarity(line.rawName, ing.name) }))
    .filter((s) => s.score > 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((s) => ({
      id: s.ing.id,
      name: s.ing.name,
      unit: s.ing.unit,
      category: s.ing.category,
    }))
}

/**
 * Etapa 4: resolve cada linha contra a Base EAN Portugal e o catálogo.
 * T1 ean_base       → EAN existe na base e já aponta para o catálogo (100%)
 * T2 ean_catalogo   → EAN coincide com barcode de um produto (100%)
 * T3 nome_alta      → similaridade ≥ 0.85
 * T4 nome_media     → similaridade ≥ 0.55
 * T5 none           → sem correspondência; sugestões para revisão manual
 */
export function matchReceiptLines(
  lines: NormalizedLine[],
  ingredients: MatchingIngredient[],
  eanProducts: MatchingEanProduct[],
): MatchedLine[] {
  const eanByCode = new Map(eanProducts.map((p) => [p.ean, p]))
  const ingredientByBarcode = new Map(
    ingredients.filter((i) => i.barcode).map((i) => [i.barcode!, i]),
  )

  return lines.map((line, index) => {
    let ingredientId: string | null = null
    let confidence = 0
    let matchTier: MatchedLine['matchTier'] = 'none'

    if (line.ean) {
      const eanProd = eanByCode.get(line.ean)
      if (eanProd?.ingredientId) {
        ingredientId = eanProd.ingredientId
        confidence = 100
        matchTier = 'ean_base'
      } else {
        const byBarcode = ingredientByBarcode.get(line.ean)
        if (byBarcode) {
          ingredientId = byBarcode.id
          confidence = 100
          matchTier = 'ean_catalogo'
        } else if (eanProd) {
          // EAN na base mas sem vínculo — confiança parcial no nome do produto da base
          const s = nameSimilarity(line.rawName, eanProd.name)
          if (s >= OCR_CONFIG.nameMatchMedium) {
            confidence = Math.round(s * 100)
            matchTier = 'nome_media'
          }
        }
      }
    }

    if (!ingredientId && matchTier === 'none') {
      const scored = ingredients
        .map((ing) => ({ ing, score: nameSimilarity(line.rawName, ing.name) }))
        .sort((a, b) => b.score - a.score)
      const best = scored[0]
      if (best && best.score >= OCR_CONFIG.nameMatchHigh) {
        ingredientId = best.ing.id
        confidence = Math.round(best.score * 100)
        matchTier = 'nome_alta'
      } else if (best && best.score >= OCR_CONFIG.nameMatchMedium) {
        ingredientId = best.ing.id
        confidence = Math.round(best.score * 100)
        matchTier = 'nome_media'
      }
    }

    return {
      ...line,
      key: index,
      ingredientId,
      confidence,
      matchTier,
      suggestions: suggestionsFor(line, ingredients),
    }
  })
}

// ---------- ETAPA 5 — Auditoria de consistência ----------

/**
 * Etapa 5: valida a coerência interna da fatura interpretada.
 * - soma das linhas vs. total declarado (tolerância OCR_CONFIG.sumTolerance)
 * - linhas duplicadas (mesmo nome normalizado)
 * - coerência preço unitário × quantidade vs. total da linha
 */
export function auditReceiptLines(lines: MatchedLine[], declaredTotal: number | null): OcrAudit {
  const warnings: string[] = []

  const priced = lines.filter((l) => l.price != null)
  const sumLines = priced.length > 0 ? Math.round(priced.reduce((acc, l) => acc + (l.price ?? 0), 0) * 100) / 100 : null

  let balanced: boolean | null = null
  let diff: number | null = null
  if (sumLines != null && declaredTotal != null) {
    diff = Math.round(Math.abs(sumLines - declaredTotal) * 100) / 100
    balanced = diff <= OCR_CONFIG.sumTolerance
    if (!balanced) {
      warnings.push(
        `A soma das linhas (${sumLines.toFixed(2)}€) difere do total da fatura (${declaredTotal.toFixed(2)}€) em ${diff.toFixed(2)}€ — revê as linhas antes de importar.`,
      )
    }
  }

  // Duplicados: mesmo nome normalizado (linhas repetidas por erro de leitura)
  const byName = new Map<string, number>()
  for (const l of lines) {
    const n = normalizeText(l.rawName)
    byName.set(n, (byName.get(n) ?? 0) + 1)
  }
  const dupes = [...byName.entries()].filter(([, c]) => c > 1)
  if (dupes.length > 0) {
    warnings.push(
      `${dupes.length} linha(s) parecem duplicadas na leitura — confirma se são realmente duas unidades do mesmo produto.`,
    )
  }

  // Coerência preço unitário × quantidade
  const inconsistent = lines.filter((l) => {
    if (l.unitPrice == null || l.price == null) return false
    const expected = Math.round(l.unitPrice * l.quantity * 100) / 100
    return Math.abs(expected - l.price) > OCR_CONFIG.sumTolerance
  })
  if (inconsistent.length > 0) {
    warnings.push(
      `${inconsistent.length} linha(s) com preço unitário incoerente com o total da linha — verifica quantidades e preços.`,
    )
  }

  if (lines.length === 0) {
    warnings.push('Nenhuma linha de produto foi interpretada — tenta uma fotografia mais nítida e completa.')
  }

  return { sumLines, declaredTotal, diff, balanced, warnings }
}

// ---------- Orquestração (etapas 2-5 em memória) ----------

/**
 * Executa o pipeline em memória: interpretação → normalização → matching → auditoria.
 * A persistência (etapa 6) e a aprendizagem (etapa 7) ficam nos routes.
 */
export async function processReceiptImage(
  imageDataUrl: string,
  ingredients: MatchingIngredient[],
  eanProducts: MatchingEanProduct[],
): Promise<{ receipt: MatchedReceipt } | { error: string; status: number }> {
  const raw = await interpretReceipt(imageDataUrl)
  if (!raw) {
    return { error: 'Não foi possível ler a fatura agora. Tenta uma fotografia com melhor iluminação.', status: 502 }
  }

  const normalized = normalizeReceipt(raw)
  if (normalized.lines.length === 0) {
    return { error: 'Nenhuma linha de produto foi interpretada. Tenta uma foto mais nítida e completa da fatura.', status: 422 }
  }

  const lines = matchReceiptLines(normalized.lines, ingredients, eanProducts)
  const audit = auditReceiptLines(lines, normalized.total)

  return {
    receipt: {
      store: normalized.store,
      purchasedAt: normalized.purchasedAt,
      total: normalized.total,
      lines,
      audit,
    },
  }
}
