// FASE 2.3 — Motor "Compra Ótima"
// Problema de otimização: dado um conjunto de artigos com preços em vários mercados,
// distribuir os artigos por até N mercados minimizando o custo total:
//   custo total = Σ preços dos artigos + Σ custos fixos dos mercados usados
//   custo fixo  = portes de entrega                                  (modo entrega)
//               | combustível ida-e-volta = 2 × distância × €/km     (modo recolha)
// Restrição (modo entrega): subtotal de cada mercado usado ≥ valor mínimo de encomenda
// Resolução: enumeração exata de todos os subconjuntos de mercados (2^n, n ≤ 6)
// com atribuição greedy por artigo + reparação do valor mínimo de encomenda.

import type {
  OptimalGroupDTO,
  OptimalMode,
  OptimalResultDTO,
  OptimalScenarioDTO,
} from '@/lib/types'

export interface OptimizeMarket {
  id: string
  name: string
  slug: string | null
  color: string | null
  deliveryFee: number
  minOrderValue: number
  distanceKm: number
}

export interface OptimizeItem {
  ingredientId: string
  name: string
  unit: string
  quantity: number
  /** preço efetivo por unidade por mercado (null = indisponível) */
  prices: Record<string, number | null>
}

export interface OptimizeParams {
  mode: OptimalMode
  fuelPerKm: number
  maxMarkets: number
  marketIds: string[]
  preferredMarketId?: string | null
}

const round2 = (v: number): number => Math.round(v * 100) / 100

const eur = (v: number): string => `${v.toFixed(2).replace('.', ',')}€`

function fixedCostOf(m: OptimizeMarket, mode: OptimalMode, fuelPerKm: number): number {
  if (mode === 'entrega') return round2(m.deliveryFee)
  return round2(2 * m.distanceKm * fuelPerKm)
}

interface AssignResult {
  byItem: Map<string, { marketId: string; price: number }>
  subtotals: Map<string, number>
  itemsCost: number
  missing: string[]
}

function greedyAssign(items: OptimizeItem[], subset: Set<string>): AssignResult {
  const byItem = new Map<string, { marketId: string; price: number }>()
  const subtotals = new Map<string, number>()
  const missing: string[] = []
  let itemsCost = 0
  for (const it of items) {
    let bestMid: string | null = null
    let bestPrice = Number.POSITIVE_INFINITY
    for (const mid of subset) {
      const p = it.prices[mid]
      if (p != null && p < bestPrice) {
        bestPrice = p
        bestMid = mid
      }
    }
    if (bestMid == null) {
      missing.push(it.name)
      continue
    }
    const line = round2(bestPrice * it.quantity)
    byItem.set(it.ingredientId, { marketId: bestMid, price: bestPrice })
    subtotals.set(bestMid, round2((subtotals.get(bestMid) ?? 0) + line))
    itemsCost = round2(itemsCost + line)
  }
  return { byItem, subtotals, itemsCost, missing }
}

// Reparação: move artigos do mercado em violação para a sua 2.ª melhor opção
// até o subtotal atingir o valor mínimo de encomenda (modo entrega).
function repairMinOrder(
  items: OptimizeItem[],
  marketsById: Map<string, OptimizeMarket>,
  subset: Set<string>,
  res: AssignResult,
): boolean {
  const maxIters = items.length * 2 + 8
  for (let iter = 0; iter < maxIters; iter++) {
    const violating = [...res.subtotals.entries()]
      .filter(
        ([mid, sub]) =>
          sub > 0.004 && sub < (marketsById.get(mid)?.minOrderValue ?? 0) - 0.004,
      )
      .sort(
        (a, b) =>
          (marketsById.get(b[0])?.minOrderValue ?? 0) - b[1] -
          ((marketsById.get(a[0])?.minOrderValue ?? 0) - a[1]),
      )
    if (violating.length === 0) return true

    const mid = violating[0][0]
    let move: { ingId: string; to: string; delta: number } | null = null
    for (const it of items) {
      const cur = res.byItem.get(it.ingredientId)
      if (!cur || cur.marketId !== mid) continue
      for (const alt of subset) {
        if (alt === mid) continue
        const p = it.prices[alt]
        if (p == null) continue
        const delta = p - cur.price // ≥ 0: cur.price era o mínimo do subset
        if (!move || delta < move.delta) move = { ingId: it.ingredientId, to: alt, delta }
      }
    }
    if (!move) return false

    const it = items.find((x) => x.ingredientId === move.ingId)!
    const old = res.byItem.get(move.ingId)!
    const oldLine = round2(old.price * it.quantity)
    const newLine = round2(it.prices[move.to]! * it.quantity)
    res.byItem.set(move.ingId, { marketId: move.to, price: it.prices[move.to]! })
    res.subtotals.set(old.marketId, round2((res.subtotals.get(old.marketId) ?? 0) - oldLine))
    res.subtotals.set(move.to, round2((res.subtotals.get(move.to) ?? 0) + newLine))
    res.itemsCost = round2(res.itemsCost - oldLine + newLine)
    res.missing = res.missing.filter((x) => x !== it.name)
  }
  return false
}

export function solveOptimalPurchase(
  items: OptimizeItem[],
  markets: OptimizeMarket[],
  params: OptimizeParams,
): OptimalResultDTO {
  const byId = new Map(markets.map((m) => [m.id, m]))
  const candidates = params.marketIds.filter((id) => byId.has(id))
  const maxMarkets = Math.max(1, Math.min(params.maxMarkets, candidates.length))
  const n = candidates.length

  const base: OptimalResultDTO = {
    ok: true,
    mode: params.mode,
    fuelPerKm: params.fuelPerKm,
    groups: [],
    itemsCost: 0,
    fixedCostTotal: 0,
    totalCost: 0,
    assignedCount: 0,
    unassignedItems: [],
    singleBest: null,
    preferredPlan: null,
    savingsVsSingleBest: 0,
    savingsVsPreferred: 0,
    suggestion: '',
    scenarios: [],
  }

  if (items.length === 0) {
    return { ...base, ok: false, reason: 'A lista semanal não tem artigos por atribuir.' }
  }
  if (n === 0) {
    return { ...base, ok: false, reason: 'Selecione pelo menos um mercado com preços disponíveis.' }
  }

  interface Candidate {
    subset: string[]
    res: AssignResult
    fixed: number
    total: number
    used: string[]
  }

  let best: Candidate | null = null
  const bestBySize = new Map<number, { total: number; used: string[] }>()
  let singleBest: { marketName: string; totalCost: number } | null = null
  let preferredPlan: { marketName: string; totalCost: number } | null = null

  for (let mask = 1; mask < 1 << n; mask++) {
    const subsetIds: string[] = []
    let size = 0
    for (let i = 0; i < n; i++) {
      if ((mask >> i) & 1) {
        subsetIds.push(candidates[i])
        size++
      }
    }
    if (size > maxMarkets) continue

    const subset = new Set(subsetIds)
    const res = greedyAssign(items, subset)
    if (params.mode === 'entrega') {
      const viable = repairMinOrder(items, byId, subset, res)
      if (!viable) continue
    }

    const used = [...res.subtotals.entries()]
      .filter(([, sub]) => sub > 0.004)
      .map(([mid]) => mid)
    const fixed = round2(
      used.reduce(
        (acc, mid) => acc + fixedCostOf(byId.get(mid)!, params.mode, params.fuelPerKm),
        0,
      ),
    )
    const total = round2(res.itemsCost + fixed)
    const cand: Candidate = { subset: subsetIds, res, fixed, total, used }

    const better =
      !best ||
      total < best.total - 0.004 ||
      (Math.abs(total - best.total) <= 0.004 && used.length < best.used.length)
    if (better) best = cand

    const prevSize = bestBySize.get(size)
    if (!prevSize || total < prevSize.total - 0.004) bestBySize.set(size, { total, used })

    if (size === 1) {
      const name = byId.get(subsetIds[0])!.name
      if (!singleBest || total < singleBest.totalCost) {
        singleBest = { marketName: name, totalCost: total }
      }
    }
    if (
      params.preferredMarketId &&
      size === 1 &&
      subsetIds[0] === params.preferredMarketId
    ) {
      preferredPlan = {
        marketName: byId.get(params.preferredMarketId)!.name,
        totalCost: total,
      }
    }
  }

  if (!best) {
    return {
      ...base,
      ok: false,
      reason:
        'Nenhum cenário viável: os subtotais não atingem os valores mínimos de encomenda nos mercados selecionados. Experimente ativar mais mercados ou o modo recolha.',
    }
  }

  // Grupos por mercado (ordenados pelos candidatos)
  const groups: OptimalGroupDTO[] = []
  for (const mid of candidates) {
    if (!best.used.includes(mid)) continue
    const m = byId.get(mid)!
    const groupItems = items
      .filter((it) => best.res.byItem.get(it.ingredientId)?.marketId === mid)
      .map((it) => {
        const price = best.res.byItem.get(it.ingredientId)!.price
        return {
          ingredientId: it.ingredientId,
          name: it.name,
          quantity: it.quantity,
          unit: it.unit,
          unitPrice: price,
          lineTotal: round2(price * it.quantity),
        }
      })
      .sort((a, b) => b.lineTotal - a.lineTotal)
    const subtotal = best.res.subtotals.get(mid) ?? 0
    const fixed = fixedCostOf(m, params.mode, params.fuelPerKm)
    groups.push({
      marketId: mid,
      marketName: m.name,
      slug: m.slug,
      color: m.color,
      items: groupItems,
      subtotal,
      fixedCost: fixed,
      fixedLabel: params.mode === 'entrega' ? 'Portes de entrega' : 'Combustível (ida e volta)',
      total: round2(subtotal + fixed),
      meetsMinOrder:
        params.mode !== 'entrega' || m.minOrderValue <= 0 || subtotal >= m.minOrderValue - 0.004,
      minOrderValue: m.minOrderValue,
      distanceKm: m.distanceKm,
    })
  }

  // Cenários por número de mercados (escada de poupança)
  const scenarios: OptimalScenarioDTO[] = []
  for (let k = 1; k <= maxMarkets; k++) {
    const s = bestBySize.get(k)
    if (!s) continue
    scenarios.push({
      marketCount: k,
      marketNames: s.used.map((id) => byId.get(id)!.name).sort((a, b) => a.localeCompare(b)),
      totalCost: s.total,
    })
  }

  const savingsVsSingleBest = singleBest
    ? round2(Math.max(0, singleBest.totalCost - best.total))
    : 0
  const savingsVsPreferred = preferredPlan
    ? round2(Math.max(0, preferredPlan.totalCost - best.total))
    : 0

  const modeLabel = params.mode === 'entrega' ? 'portes de entrega' : 'custos de deslocação'
  const names = groups.map((g) => g.marketName)
  let suggestion: string
  if (groups.length >= 2 && savingsVsSingleBest > 0.004 && singleBest) {
    suggestion = `Ao dividir a compra entre ${names.join(' e ')} o custo total fica em ${eur(best.total)} (incluindo ${modeLabel}) — poupa ${eur(savingsVsSingleBest)} face a comprar tudo no ${singleBest.marketName}.`
  } else if (singleBest) {
    suggestion = `Todos os produtos já se encontram ao melhor preço no ${singleBest.marketName} — com os ${modeLabel} atuais, dividir a compra não compensa.`
  } else {
    suggestion = `Compra otimizada calculada com ${modeLabel} incluídos.`
  }
  if (best.res.missing.length > 0) {
    suggestion += ` Atenção: ${best.res.missing.length} ${best.res.missing.length === 1 ? 'artigo ficou' : 'artigos ficaram'} sem preço nos mercados selecionados.`
  }

  return {
    ...base,
    groups,
    itemsCost: best.res.itemsCost,
    fixedCostTotal: best.fixed,
    totalCost: best.total,
    assignedCount: best.res.byItem.size,
    unassignedItems: [...best.res.missing],
    singleBest,
    preferredPlan,
    savingsVsSingleBest,
    savingsVsPreferred,
    suggestion,
    scenarios,
  }
}
