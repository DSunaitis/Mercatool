'use client'

// Módulo Lista de Compras — lista dinâmica automática com motivos e conclusão de compra
import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { api, formatEuro, formatQty } from '@/lib/api'
import { CategoryIcon } from '@/components/mercatool/category-icon'
import type { ListMarketTotalDTO, ShoppingListDTO } from '@/lib/types'
import {
  ShoppingBag,
  Sparkles,
  CheckCircle2,
  FileText,
  Trash2,
  ShoppingBasket,
  Trophy,
  TrendingDown,
  Scale,
  Download,
  Printer,
  MessageCircle,
  Mail,
  Copy,
  FileSpreadsheet,
} from 'lucide-react'

function reasonBadge(reason: string) {
  if (reason.includes('mínimo') || reason.includes('Stock'))
    return <Badge variant="secondary" className="bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300">{reason}</Badge>
  if (reason.includes('Plano'))
    return <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">{reason}</Badge>
  if (reason.includes('IA') || reason.includes('Previsão'))
    return <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">{reason}</Badge>
  return <Badge variant="secondary">{reason}</Badge>
}

function MarketTotalRow({ market, itemCount, rank }: { market: ListMarketTotalDTO; itemCount: number; rank: number }) {
  return (
    <div
      role={market.best ? 'status' : undefined}
      className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
        market.best
          ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30'
          : 'hover:bg-muted/50'
      }`}
    >
      <span
        aria-hidden
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
        style={market.color ? { backgroundColor: market.color } : undefined}
      >
        {rank}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {market.name}
          {market.best && (
            <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
              <Trophy className="size-3" /> Maior vantagem de preço
            </Badge>
          )}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {market.covered} de {itemCount} artigos com preço ({market.coveragePct}% de cobertura)
          {market.missing > 0 && ` · ${market.missing} sem preço neste mercado`}
        </p>
      </div>
      <div className="text-right">
        <p className={`font-bold tracking-tight ${market.best ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>
          {formatEuro(market.total)}
        </p>
        {market.diffFromBest > 0 && (
          <p className="text-xs text-red-600 dark:text-red-400">+{formatEuro(market.diffFromBest)} vs. melhor</p>
        )}
        {market.best && market.diffFromBest === 0 && <p className="text-xs text-emerald-600 dark:text-emerald-400">melhor preço pela lista</p>}
      </div>
    </div>
  )
}

export function ShoppingView({ refreshKey }: { refreshKey: number }) {
  const { household, refresh } = useAppStore()
  const { toast } = useToast()
  const [list, setList] = useState<ShoppingListDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState<string | null>(null)

  function load() {
    if (!household) return
    api
      .get<{ list: ShoppingListDTO | null }>(`/api/shopping-list?householdId=${household.id}`)
      .then((res) => setList(res.list))
      .catch((e) => toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro na lista', variant: 'destructive' }))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [household?.id, refreshKey])

  async function generate() {
    if (!household) return
    setActing('generate')
    try {
      const res = await api.post<{ list: ShoppingListDTO }>('/api/shopping-list', { householdId: household.id })
      setList(res.list)
      toast({
        title: 'Lista automática gerada',
        description: `${res.list.items.length} artigos com base no stock, plano e hábitos.`,
      })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao gerar lista', variant: 'destructive' })
    } finally {
      setActing(null)
    }
  }

  async function toggleItem(id: string, checked: boolean) {
    setActing(id)
    try {
      await api.patch(`/api/shopping-items/${id}`, { checked })
      setList((prev) =>
        prev ? { ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, checked } : i)) } : prev,
      )
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao atualizar', variant: 'destructive' })
    } finally {
      setActing(null)
    }
  }

  async function removeItem(id: string) {
    setActing(id)
    try {
      await api.delete(`/api/shopping-items/${id}`)
      setList((prev) => (prev ? { ...prev, items: prev.items.filter((i) => i.id !== id) } : prev))
      toast({ title: 'Artigo removido' })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao remover', variant: 'destructive' })
    } finally {
      setActing(null)
    }
  }

  async function completePurchase() {
    if (!household || !list) return
    const checkedCount = list.items.filter((i) => i.checked).length
    if (checkedCount === 0) {
      toast({ title: 'Nada marcado', description: 'Marca os artigos que já compraste.' })
      return
    }
    setActing('complete')
    try {
      const res = await api.post<{ addedCount: number; list: ShoppingListDTO | null }>('/api/shopping-list/complete', {
        householdId: household.id,
      })
      setList(res.list)
      toast({
        title: 'Compra concluída',
        description: `${res.addedCount} artigos adicionados ao inventário.`,
      })
      refresh()
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao concluir', variant: 'destructive' })
    } finally {
      setActing(null)
    }
  }

  // ---------- Exportação (CSV/Excel, PDF, WhatsApp, Email, copiar) ----------
  function buildListText(): string {
    if (!list || list.items.length === 0) return ''
    const lines = list.items.map(
      (i) =>
        `- ${i.ingredient.name}: ${formatQty(i.quantity)} ${i.unit} · médio ${i.avgPrice ? formatEuro(i.avgPrice) : '—'}${i.lastPaidPrice ? ` · último pago ${formatEuro(i.lastPaidPrice)}` : ''}${i.bestPrice ? ` · melhor ${formatEuro(i.bestPrice.price)} @ ${i.bestPrice.supermarket}` : ''}`,
    )
    const total = totals
      ? `\nTotal estimado: ${formatEuro(totals.bestTotal)}${list.avgTotal > 0 ? ` · pelo preço médio: ${formatEuro(list.avgTotal)}` : ''}`
      : ''
    return `Lista de Compras MercaTool\n\n${lines.join('\n')}${total}`
  }

  function exportCsv() {
    if (!household) return
    window.location.href = `/api/export?householdId=${household.id}&kind=list&format=csv`
  }

  function exportPdf() {
    if (!list || list.items.length === 0) return
    const rows = list.items
      .map(
        (i) =>
          `<tr><td>${i.ingredient.name}</td><td>${i.ingredient.category?.name ?? ''}</td><td>${formatQty(i.quantity)} ${i.unit}</td><td>${i.avgPrice ? formatEuro(i.avgPrice) : '—'}</td><td>${i.lastPaidPrice ? formatEuro(i.lastPaidPrice) : '—'}</td><td>${i.avgPrice ? formatEuro(Math.round(i.avgPrice * i.quantity * 100) / 100) : i.bestPrice ? formatEuro(Math.round(i.bestPrice.price * i.quantity * 100) / 100) : '—'}</td></tr>`,
      )
      .join('')
    const totalRow = totals
      ? `<tr><td colspan="5" style="text-align:right;font-weight:bold">Total previsto (preço médio)</td><td style="font-weight:bold">${formatEuro(list.avgTotal)}</td></tr>`
      : ''
    const w = window.open('', '_blank', 'width=760,height=900')
    if (!w) {
      toast({ title: 'Bloqueador de pop-ups', description: 'Permite pop-ups para exportar PDF.' })
      return
    }
    w.document.write(`<!doctype html><html lang="pt"><head><meta charset="utf-8"/><title>Lista de Compras MercaTool</title><style>body{font-family:system-ui,sans-serif;margin:32px;color:#111}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ddd;padding:8px;text-align:left;font-size:14px}th{background:#f0fdf4}tfoot td{background:#f9fafb}</style></head><body><h1>Lista de Compras MercaTool</h1><p>${new Date().toLocaleDateString('pt-PT')} · ${list.items.length} artigos</p><table><thead><tr><th>Produto</th><th>Categoria</th><th>Quantidade</th><th>Preço Médio</th><th>Último Preço</th><th>Valor Total Previsto</th></tr></thead><tbody>${rows}</tbody><tfoot>${totalRow}</tfoot></table></body></html>`)
    w.document.close()
    w.focus()
    w.print()
  }

  async function copyList() {
    const text = buildListText()
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      toast({ title: 'Lista copiada', description: 'Cola no Microsoft To Do, OneNote, Google Keep ou Apple Notes.' })
    } catch {
      toast({ title: 'Não foi possível copiar', description: 'O navegador bloqueou o acesso à área de transferência.', variant: 'destructive' })
    }
  }

  function shareWhatsApp() {
    const text = buildListText()
    if (!text) return
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }

  function shareEmail() {
    const text = buildListText()
    if (!text) return
    window.location.href = `mailto:?subject=${encodeURIComponent('Lista de Compras MercaTool')}&body=${encodeURIComponent(text)}`
  }

  if (!household) return null

  const checkedCount = list?.items.filter((i) => i.checked).length ?? 0
  const totals = list?.totals ?? null
  const preferredInTop = totals?.preferredMarketName
    ? totals.topMarkets.some((m) => m.name === totals.preferredMarketName)
    : false

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <ShoppingBag className="size-5" />
          </span>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Lista de Compras</h2>
            <p className="text-muted-foreground">Lista dinâmica gerada pela IA com base no teu stock e hábitos</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={generate} disabled={acting === 'generate'} className="gap-1.5">
            <Sparkles className={`size-4 ${acting === 'generate' ? 'animate-pulse' : ''}`} />
            {acting === 'generate' ? 'A gerar...' : 'Gerar Automático'}
          </Button>
        </div>
      </div>

      {/* Lista */}
      <Card>
        <CardContent className="p-2 md:p-4">
          {loading ? (
            <div className="space-y-2 p-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : !list || list.items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <ShoppingBasket className="size-10 text-muted-foreground/40" />
              <p className="font-medium">Lista vazia</p>
              <p className="text-sm text-muted-foreground">
                Gera a lista automática: stock abaixo do mínimo, plano de refeições e previsão IA.
              </p>
              <Button size="sm" className="mt-2 gap-1.5" onClick={generate} disabled={acting === 'generate'}>
                <Sparkles className="size-4" /> Gerar Automático
              </Button>
            </div>
          ) : (
            <ul className="divide-y">
              {list.items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-muted/50">
                  <Checkbox
                    id={`item-${item.id}`}
                    checked={item.checked}
                    onCheckedChange={(v) => toggleItem(item.id, v === true)}
                    disabled={acting === item.id}
                    className="size-5"
                    aria-label={`Marcar ${item.ingredient.name}`}
                  />
                  <label htmlFor={`item-${item.id}`} className={`min-w-0 flex-1 cursor-pointer ${item.checked ? 'opacity-50 line-through' : ''}`}>
                    <span className="flex items-center gap-2 font-medium">
                      <CategoryIcon icon={item.ingredient.category?.icon} className="size-4 text-muted-foreground" />
                      {item.ingredient.name}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-medium">
                        Qtd: {formatQty(item.quantity)} {item.unit}
                      </Badge>
                      {reasonBadge(item.reason)}
                      {item.avgPrice != null && (
                        <Badge variant="outline" className="text-muted-foreground">
                          Médio: {formatEuro(item.avgPrice)}
                        </Badge>
                      )}
                      {item.lastPaidPrice != null && (
                        <Badge variant="outline" className="text-sky-700 dark:text-sky-300">
                          Último pago: {formatEuro(item.lastPaidPrice)}
                        </Badge>
                      )}
                      {item.bestPrice && (
                        <Badge variant="outline" className="text-emerald-700 dark:text-emerald-300">
                          Melhor: {formatEuro(item.bestPrice.price)} · {item.bestPrice.supermarket}
                        </Badge>
                      )}
                    </span>
                  </label>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-9 text-red-500 hover:text-red-600"
                    onClick={() => removeItem(item.id)}
                    disabled={acting === item.id}
                    aria-label={`Remover ${item.ingredient.name}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Totalizador de preço total + comparação top-3 mercados */}
      {list && list.items.length > 0 && totals && (
        <>
          <Card>
            <CardContent className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:p-6">
              <div>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <ShoppingBasket className="size-4" /> Total estimado da lista
                </p>
                <p className="mt-1 text-3xl font-bold tracking-tight">{formatEuro(totals.bestTotal)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {totals.pricedItems} de {totals.itemCount} artigos com preço · melhores preços por artigo
                  {list.avgTotal > 0 && ` · pelo preço médio: ${formatEuro(list.avgTotal)}`}
                </p>
              </div>
              <div className="flex flex-col gap-2 md:items-end">
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">{checkedCount}</span> de{' '}
                  <span className="font-semibold text-foreground">{totals.itemCount}</span> artigos marcados
                </p>
                <Button onClick={completePurchase} disabled={acting === 'complete' || checkedCount === 0} className="gap-1.5">
                  <CheckCircle2 className="size-4" />
                  {acting === 'complete' ? 'A atualizar stock...' : 'Concluir Compra'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Comparação histórica com a última compra real (secção 8) */}
          {list.lastPurchaseTotal != null && list.lastPurchaseDate && (
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-6">
                <div>
                  <p className="text-sm text-muted-foreground">Última compra real</p>
                  <p className="mt-0.5 font-semibold">
                    {formatEuro(list.lastPurchaseTotal)}
                    {list.lastPurchaseStore && <span className="ml-2 text-sm font-normal text-muted-foreground">· {list.lastPurchaseStore}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">{new Date(list.lastPurchaseDate).toLocaleDateString('pt-PT')}</p>
                </div>
                <div className="text-right">
                  {totals.bestTotal < list.lastPurchaseTotal ? (
                    <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                      <TrendingDown className="size-3" /> esta lista é {formatEuro(Math.round((list.lastPurchaseTotal - totals.bestTotal) * 100) / 100)} mais barata
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1">
                      +{formatEuro(Math.round((totals.bestTotal - list.lastPurchaseTotal) * 100) / 100)} vs. última compra
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Scale className="size-4.5 text-emerald-600 dark:text-emerald-400" />
                Comparação nos 3 principais mercados
              </CardTitle>
              <CardDescription>
                Custo total desta lista em cada mercado — destacamos onde a tua lista tem maior vantagem de preço.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-0 md:p-6 md:pt-0">
              {totals.topMarkets.map((m, idx) => (
                <MarketTotalRow key={m.marketId} market={m} itemCount={totals.itemCount} rank={idx + 1} />
              ))}

              {totals.preferredMarketName && !preferredInTop && totals.preferredTotal != null && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2.5 text-sm">
                  <span className="text-muted-foreground">
                    No teu mercado preferido ({totals.preferredMarketName})
                  </span>
                  <span className="font-semibold">{formatEuro(totals.preferredTotal)}</span>
                </div>
              )}

              {totals.topMarkets[0] && totals.savingVsTop3Avg > 0 && (
                <p className="flex items-center gap-1.5 pt-1 text-sm text-emerald-700 dark:text-emerald-300">
                  <TrendingDown className="size-4" />
                  Comprar no <span className="font-semibold">{totals.topMarkets[0].name}</span> poupa{' '}
                  <span className="font-semibold">{formatEuro(totals.savingVsTop3Avg)}</span> vs. média dos 3 mercados.
                </p>
              )}
              {totals.pricedItems < totals.itemCount && (
                <p className="pt-1 text-xs text-muted-foreground">
                  Artigos sem preço catalogado entram apenas no total mínimo — a comparação reflete os preços conhecidos.
                </p>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Exportação — PDF, Excel/CSV, Email, WhatsApp e apps de notas */}
      <Card>
        <CardContent className="p-4 md:p-6">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <FileText className="size-4 text-muted-foreground" /> Exportar lista
            <span className="ml-1 text-xs font-normal text-muted-foreground">formato: Produto · Categoria · Quantidade · Preço Médio · Último Preço · Valor Total Previsto</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportPdf} disabled={!list || list.items.length === 0} className="gap-1.5">
              <Printer className="size-4" /> PDF
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={!list || list.items.length === 0} className="gap-1.5">
              <FileSpreadsheet className="size-4" /> Excel / CSV
            </Button>
            <Button variant="outline" size="sm" onClick={shareEmail} disabled={!list || list.items.length === 0} className="gap-1.5">
              <Mail className="size-4" /> Email
            </Button>
            <Button variant="outline" size="sm" onClick={shareWhatsApp} disabled={!list || list.items.length === 0} className="gap-1.5">
              <MessageCircle className="size-4" /> WhatsApp
            </Button>
            <Button variant="outline" size="sm" onClick={copyList} disabled={!list || list.items.length === 0} className="gap-1.5">
              <Copy className="size-4" /> Copiar para Notas / To Do
            </Button>
            {household ? (
              <Button variant="ghost" size="sm" onClick={() => { window.location.href = `/api/export?householdId=${household.id}&kind=inventory&format=csv` }} className="gap-1.5 text-muted-foreground">
                <Download className="size-4" /> Inventário (CSV)
              </Button>
            ) : null}
            {household ? (
              <Button variant="ghost" size="sm" onClick={() => { window.location.href = `/api/export?householdId=${household.id}&kind=finance&format=csv` }} className="gap-1.5 text-muted-foreground">
                <Download className="size-4" /> Finanças (CSV)
              </Button>
            ) : null}
            {household ? (
              <Button variant="ghost" size="sm" onClick={() => { window.location.href = `/api/export?householdId=${household.id}&kind=purchases&format=csv` }} className="gap-1.5 text-muted-foreground">
                <Download className="size-4" /> Histórico de Compras (CSV)
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
