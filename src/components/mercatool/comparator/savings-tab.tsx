'use client'

// FASE 2.3 — Dashboard "A Minha Poupança": métricas históricas por utilizador
import { useEffect, useState } from 'react'
import { Coins, PiggyBank, Scale, Store, TrendingUp } from 'lucide-react'

import { api, formatEuro } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { SavingsDTO } from '@/lib/types'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Não foi possível comunicar com o servidor.'
}

interface SavingsTabProps {
  householdId: string
}

export function SavingsTab({ householdId }: SavingsTabProps) {
  const [data, setData] = useState<SavingsDTO | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!householdId) return
    let cancelled = false
    api
      .get<SavingsDTO>(`/api/savings?householdId=${householdId}`)
      .then((res) => {
        if (!cancelled) setData(res)
      })
      .catch((err: unknown) => {
        if (!cancelled) toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [householdId])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    )
  }
  if (!data) return null

  const current = data.current
  const maxSaved = Math.max(...data.history.map((h) => h.totalSaved), 0.01)
  const first = data.history[0]
  const last = data.history[data.history.length - 1]
  const trend =
    first && last && first.totalSaved > 0
      ? Math.round(((last.totalSaved - first.totalSaved) / first.totalSaved) * 100)
      : null

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {/* Total gasto este mês */}
        <Card className="rounded-xl border p-4">
          <div className="flex size-8 items-center justify-center rounded-full bg-muted text-foreground/70">
            <Coins className="size-4" />
          </div>
          <p className="text-muted-foreground mt-3 text-xs">Total gasto este mês</p>
          <p className="text-xl font-bold tracking-tight">{current ? formatEuro(current.totalSpent) : '—'}</p>
        </Card>

        {/* Total poupado */}
        <Card className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-800 dark:bg-emerald-900/20">
          <div className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <PiggyBank className="size-4" />
          </div>
          <p className="mt-3 text-xs text-emerald-800 dark:text-emerald-200">Poupança mensal</p>
          <p className="text-xl font-bold tracking-tight text-emerald-700 dark:text-emerald-300">
            {current ? formatEuro(current.totalSaved) : '—'}
          </p>
        </Card>

        {/* Melhor mercado do mês */}
        <Card className="rounded-xl border p-4">
          <div className="flex size-8 items-center justify-center rounded-full bg-muted text-foreground/70">
            <Store className="size-4" />
          </div>
          <p className="text-muted-foreground mt-3 text-xs">Mercado mais económico</p>
          <p className="truncate text-xl font-bold tracking-tight">{data.bestMarketOfMonth ?? '—'}</p>
        </Card>

        {/* Produto com maior diferença */}
        <Card className="rounded-xl border p-4">
          <div className="flex size-8 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
            <Scale className="size-4" />
          </div>
          <p className="text-muted-foreground mt-3 text-xs">Maior diferença encontrada</p>
          {current?.maxDiffProduct ? (
            <>
              <p className="truncate text-xl font-bold tracking-tight">{current.maxDiffProduct}</p>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                até {current.maxDiffValue != null ? formatEuro(current.maxDiffValue) : '—'} de diferença
              </p>
            </>
          ) : (
            <p className="text-xl font-bold tracking-tight">—</p>
          )}
        </Card>

        {/* Economia média */}
        <Card className="rounded-xl border p-4">
          <div className="flex size-8 items-center justify-center rounded-full bg-muted text-foreground/70">
            <TrendingUp className="size-4" />
          </div>
          <p className="text-muted-foreground mt-3 text-xs">Economia média</p>
          <p className="text-xl font-bold tracking-tight">{data.avgEconomy}%</p>
        </Card>
      </div>

      {/* Histórico mensal */}
      <Card className="rounded-xl border bg-card p-4 md:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Poupança dos últimos meses</p>
            <p className="text-muted-foreground text-xs">
              Total poupado em {data.history.length} meses: {formatEuro(data.savedYearTotal)}
              {trend != null && trend !== 0 && (
                <span className={cn('ml-2 font-medium', trend > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
                  {trend > 0 ? `+${trend}% desde ${first?.label}` : `${trend}% desde ${first?.label}`}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="mt-6 flex items-end gap-2 sm:gap-4">
          {data.history.map((h) => (
            <div key={`${h.year}-${h.month}`} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {formatEuro(h.totalSaved)}
              </span>
              <div className="flex h-28 w-full items-end rounded-md bg-muted/60">
                <div
                  className="w-full rounded-md bg-emerald-500 transition-all"
                  style={{ height: `${Math.max(8, (h.totalSaved / maxSaved) * 100)}%` }}
                />
              </div>
              <span className="text-muted-foreground text-[11px]">{h.label}</span>
              <span className="text-muted-foreground/70 hidden truncate text-[10px] sm:block">
                {h.bestMarket ?? '—'}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
