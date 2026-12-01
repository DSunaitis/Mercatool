// Utilitários HTTP e de parsing partilhados pelos providers de supermercados

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-PT,pt;q=0.9,en;q=0.5',
}

export async function fetchText(url: string, timeoutMs = 9000): Promise<string> {
  const res = await fetch(url, {
    headers: BROWSER_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

const NAMED_ENTITIES: Record<string, string> = {
  quot: '"',
  amp: '&',
  lt: '<',
  gt: '>',
  nbsp: ' ',
  euro: '€',
  pound: '£',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  eacute: 'é',
  ecirc: 'ê',
  iacute: 'í',
  oacute: 'ó',
  ocirc: 'ô',
  otilde: 'õ',
  uacute: 'ú',
  ccedil: 'ç',
  atilde: 'ã',
}

// Decodifica entidades HTML (&quot; &#233; &#xE9;) usadas nos atributos dos tiles
export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, code: string) => {
    if (code.startsWith('#')) {
      const hex = code[1] === 'x' || code[1] === 'X'
      const n = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10)
      return Number.isFinite(n) ? String.fromCodePoint(n) : m
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? m
  })
}

// Remove acentos e normaliza para comparação de nomes
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function asStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null
}

export function asNum(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

export function asObj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

export function absUrl(base: string, url?: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url, base).toString()
  } catch {
    return null
  }
}

// Extrai todos os objetos JSON embutidos num atributo HTML (aspas simples ou duplas)
// Ex.: data-gtm-info='{&quot;price&quot;:1.57}' | data-gtm-new="{&quot;price&quot;:&quot;1.15&quot;}"
// O JSON interno usa entidades HTML (&quot;), pelo que o delimitador não aparece no valor.
export function extractJsonAttr(html: string, attr: string): Record<string, unknown>[] {
  const esc = attr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`${esc}=(['"])([^'"]*)\\1`, 'g')
  const out: Record<string, unknown>[] = []
  for (const m of html.matchAll(re)) {
    try {
      const parsed: unknown = JSON.parse(decodeEntities(m[2]))
      const obj = asObj(parsed)
      if (obj) out.push(obj)
    } catch {
      // tile parcial ou atributo incompleto — ignora
    }
  }
  return out
}

// Divide o HTML do grid em blocos por tile (marcados por data-pid)
export function splitTiles(html: string): string[] {
  const marker = 'data-pid="'
  const parts: string[] = []
  let idx = html.indexOf(marker)
  while (idx !== -1) {
    const next = html.indexOf(marker, idx + marker.length)
    parts.push(html.slice(idx, next === -1 ? html.length : next))
    idx = next
  }
  return parts
}

// "1,57" → 1.57 | "1.57" → 1.57
export function parsePtNumber(s: string): number | null {
  const n = Number(s.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

// Extrai preço por unidade de textos tipo "1 Kg | 1,57 €/Kg"
export function parseUnitPrice(
  text: string | null | undefined,
): { unit: string; unitPrice: number; basis: string } | null {
  if (!text) return null
  const m = text
    .replace(/\u00a0/g, ' ')
    .match(/([\d.,]+)\s*(kg|g|l|ml|un)\b[^€]*?([\d.,]+)\s*€\s*\/\s*(kg|l|un)\b/i)
  if (!m) return null
  const unitPrice = parsePtNumber(m[3])
  if (unitPrice === null) return null
  return { unit: `${m[1]} ${m[2]}`.trim(), unitPrice, basis: m[4].toLowerCase() }
}

// Pontua a afinidade entre o nome do produto e o ingrediente procurado
export function scoreMatch(productName: string, brand: string | null, query: string): number {
  const n = normalize(`${productName} ${brand ?? ''}`)
  const tokens = normalize(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return 0
  let score = 0
  for (const t of tokens) {
    if (n.includes(t)) score += 2
    if (t.length >= 4 && n.startsWith(t)) score += 1
  }
  return score
}
