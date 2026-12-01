// GET /api/export?householdId=&kind=list|inventory|finance&format=csv
// Exportação MercaTool: CSV com ; e BOM (abre diretamente no Excel) —
// formatos: Lista de Compras, Inventário, Motor Financeiro.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getActiveShoppingList } from '@/lib/mercatool'
import { computeHomeIntelligence } from '@/lib/home-intelligence'

function csvEscape(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v)
  if (/[;"\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function toCsv(headers: string[], rows: (string | number | null)[][]): string {
  const lines = [headers.map(csvEscape).join(';'), ...rows.map((r) => r.map(csvEscape).join(';'))]
  return '\ufeff' + lines.join('\r\n')
}

function csvResponse(filename: string, csv: string): NextResponse {
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    const kind = searchParams.get('kind') ?? 'list'
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    if (kind === 'list') {
      const list = await getActiveShoppingList(householdId)
      if (!list || list.items.length === 0) {
        return NextResponse.json({ error: 'Sem lista ativa com artigos' }, { status: 404 })
      }
      // Formato da secção 11: Produto / Categoria / Quantidade / Preço Médio /
      // Último Preço / Valor Total Previsto
      const rows = list.items.map((i) => [
        i.ingredient.name,
        i.ingredient.category?.name ?? '',
        i.quantity,
        i.unit,
        i.avgPrice ?? i.bestPrice?.price ?? '',
        i.lastPaidPrice ?? '',
        i.avgPrice != null
          ? Math.round(i.avgPrice * i.quantity * 100) / 100
          : i.bestPrice
            ? Math.round(i.bestPrice.price * i.quantity * 100) / 100
            : '',
        i.reason,
        i.checked ? 'comprado' : 'pendente',
      ])
      const csv = toCsv(
        ['Produto', 'Categoria', 'Quantidade', 'Unidade', 'Preço Médio (€)', 'Último Preço (€)', 'Valor Total Previsto (€)', 'Motivo', 'Estado'],
        rows,
      )
      return csvResponse('mercatool-lista-compras.csv', csv)
    }

    if (kind === 'purchases') {
      // Histórico de compras (secção 1) — linhas reais pagas
      const purchases = await db.purchase.findMany({
        where: { householdId },
        orderBy: { purchasedAt: 'desc' },
        take: 100,
        include: { market: { select: { name: true } }, items: true },
      })
      if (purchases.length === 0) {
        return NextResponse.json({ error: 'Sem compras registadas' }, { status: 404 })
      }
      const rows: (string | number | null)[][] = []
      for (const p of purchases) {
        for (const i of p.items) {
          rows.push([
            new Date(p.purchasedAt).toLocaleDateString('pt-PT'),
            p.storeName ?? p.market?.name ?? '',
            i.name,
            i.brand ?? '',
            i.quantity,
            i.unit,
            i.unitPrice ?? '',
            i.lineTotal ?? '',
            i.promotion ?? '',
            p.source,
          ])
        }
      }
      const csv = toCsv(
        ['Data', 'Loja', 'Produto', 'Marca', 'Quantidade', 'Unidade', 'Preço Unitário (€)', 'Total Linha (€)', 'Promoção', 'Origem'],
        rows,
      )
      return csvResponse('mercatool-historico-compras.csv', csv)
    }

    if (kind === 'inventory') {
      const hi = await computeHomeIntelligence(householdId)
      if (!hi) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })
      const rows = hi.expiry.alerts.map((a) => [
        a.name,
        a.location,
        a.quantity,
        a.unit,
        a.expirationDate ? new Date(a.expirationDate).toLocaleDateString('pt-PT') : '',
        a.officialDays ?? '',
        a.effectiveDays ?? '',
        a.dailyRate,
        a.atRiskQty,
        a.atRiskValue,
        a.level,
      ])
      const csv = toCsv(
        ['Produto', 'Localização', 'Quantidade', 'Unidade', 'Validade', 'Dias Oficiais', 'Validade Efetiva (dias)', 'Consumo Médio/Dia', 'Qtd em Risco', 'Valor em Risco (€)', 'Nível'],
        rows,
      )
      return csvResponse('mercatool-inventario.csv', csv)
    }

    if (kind === 'finance') {
      const hi = await computeHomeIntelligence(householdId)
      if (!hi) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })
      const f = hi.finance
      const rows: (string | number | null)[][] = [
        ['Gasto semanal previsto (€)', f.forecasts.find((x) => x.days === 7)?.amount ?? ''],
        ['Gasto mensal previsto (€)', f.forecasts.find((x) => x.days === 30)?.amount ?? ''],
        ['Gasto trimestral previsto (€)', f.forecasts.find((x) => x.days === 90)?.amount ?? ''],
        ['Gasto anual previsto (€)', f.forecasts.find((x) => x.days === 365)?.amount ?? ''],
        ['Inflação da despesa alimentar (%)', f.inflationPct],
        ['Poupança promoções últimos 6 meses (€)', f.promoSavings6m],
        ['Poupança acumulada (€)', f.cumulativeSavings],
        ['Impacto do desperdício mensal (€)', f.wasteImpactMonth],
        ['Impacto do desperdício anual (€)', f.wasteImpactAnnual],
        ['Índice Eficiência Alimentar (0-100)', hi.indices.efficiency],
        ['Índice Sustentabilidade (0-100)', hi.indices.sustainability],
        ['Índice Desperdício (0-100)', hi.indices.waste],
        ['Valor em stock (€)', hi.inventory.stockValue],
        ['Cobertura alimentar (dias)', hi.inventory.coverageDays],
        [],
        ['Mês', 'Gasto (€)', 'Poupança (€)'],
        ...f.spendHistory.map((h) => [h.label, h.spent, h.saved]),
      ]
      return csvResponse('mercatool-financas.csv', toCsv(['Indicador', 'Valor'], rows))
    }

    return NextResponse.json({ error: 'Tipo de exportação inválido (list | purchases | inventory | finance)' }, { status: 400 })
  } catch (e) {
    console.error('[export]', e)
    return NextResponse.json({ error: 'Erro ao exportar' }, { status: 500 })
  }
}
