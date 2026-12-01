'use client'

// Tab Fidelização (Painel da Família) — integração estruturada com os programas
// de fidelização de cada mercado (ex.: Cartão Poupa Mais do Pingo Doce).
// FASE ATUAL: registo do cartão do utilizador por mercado.
// NOVA FASE: sincronização automática de descontos/cupões — label visível no UI.
import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { api } from '@/lib/api'
import type { LoyaltyMarketDTO, LoyaltyPageDTO } from '@/lib/types'
import {
  CreditCard,
  Clock,
  Loader2,
  Check,
  Trash2,
  Wallet,
  Info,
  BadgeCheck,
} from 'lucide-react'

type Draft = { holder: string; card: string }

function marketDot(color: string | null) {
  return (
    <span
      aria-hidden
      className="inline-block size-3 shrink-0 rounded-full"
      style={color ? { backgroundColor: color } : undefined}
    />
  )
}

function ProgramCard({
  market,
  draft,
  syncPending,
  saving,
  removing,
  onDraft,
  onSave,
  onRemove,
}: {
  market: LoyaltyMarketDTO
  draft: Draft
  syncPending: boolean
  saving: boolean
  removing: boolean
  onDraft: (d: Draft) => void
  onSave: () => void
  onRemove: () => void
}) {
  const registered = market.account != null
  const canSave = draft.card.trim().length >= 4

  // Mercado sem programa próprio (Mercadona, Aldi, Spar)
  if (!market.program) {
    return (
      <Card className="opacity-75">
        <CardContent className="space-y-2 p-4">
          <p className="flex items-center gap-2 font-medium">
            {marketDot(market.color)} {market.name}
          </p>
          <p className="text-sm text-muted-foreground">
            Sem programa de fidelização integrado neste mercado.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className={registered ? 'border-emerald-300 dark:border-emerald-800' : undefined}>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-medium">
              {marketDot(market.color)} {market.name}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <Wallet className="size-3.5" /> {market.program.program}
            </p>
          </div>
          {registered ? (
            <Badge variant="outline" className="gap-1 border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300">
              <BadgeCheck className="size-3" /> Cartão registado
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1">
              <CreditCard className="size-3" /> Sem cartão
            </Badge>
          )}
        </div>

        <p className="text-sm text-muted-foreground">{market.program.description}</p>
        <ul className="space-y-1">
          {market.program.benefits.map((b) => (
            <li key={b} className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" /> {b}
            </li>
          ))}
        </ul>

        {/* Label informativo: sincronização automática numa nova fase */}
        {syncPending && (
          <p className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            <Clock className="mt-0.5 size-3.5 shrink-0" />
            Integração e sincronização automáticas — nova fase. Os dados do cartão ficam guardados e
            os descontos serão aplicados quando a ligação ao {market.name} for ativada.
          </p>
        )}

        <div className="space-y-2 border-t pt-3">
          {registered && (
            <p className="text-xs text-muted-foreground">
              Cartão atual: <span className="font-medium text-foreground">{market.account?.cardNumber}</span>
              {market.account?.holderName ? ` · ${market.account.holderName}` : ''}
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`holder-${market.marketId}`} className="text-xs">
                Titular
              </Label>
              <Input
                id={`holder-${market.marketId}`}
                value={draft.holder}
                onChange={(e) => onDraft({ ...draft, holder: e.target.value })}
                placeholder="Nome no cartão"
                maxLength={80}
                className="min-h-10"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`card-${market.marketId}`} className="text-xs">
                Número do cartão
              </Label>
              <Input
                id={`card-${market.marketId}`}
                value={draft.card}
                onChange={(e) => onDraft({ ...draft, card: e.target.value })}
                placeholder="Ex.: 1234 5678 9012"
                maxLength={40}
                inputMode="numeric"
                className="min-h-10"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="gap-1.5"
              onClick={onSave}
              disabled={saving || !canSave}
              aria-label={`Guardar cartão ${market.program.program}`}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {registered ? 'Atualizar cartão' : 'Guardar cartão'}
            </Button>
            {registered && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-red-600 hover:text-red-700 dark:text-red-400"
                onClick={onRemove}
                disabled={removing}
                aria-label={`Remover cartão ${market.program.program}`}
              >
                {removing ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Remover
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function LoyaltyTab({ householdId }: { householdId: string }) {
  const { toast } = useToast()
  const [page, setPage] = useState<LoyaltyPageDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})

  function applyPage(res: LoyaltyPageDTO) {
    setPage(res)
    setDrafts((prev) => {
      const next: Record<string, Draft> = { ...prev }
      for (const m of res.markets) {
        const cur = next[m.marketId]
        next[m.marketId] = {
          holder: cur?.holder ?? m.account?.holderName ?? '',
          card: cur?.card ?? m.account?.cardNumber ?? '',
        }
      }
      return next
    })
  }

  useEffect(() => {
    let alive = true
    api
      .get<LoyaltyPageDTO>(`/api/loyalty?householdId=${householdId}`)
      .then((res) => alive && applyPage(res))
      .catch((e) =>
        alive &&
        toast({
          title: 'Erro',
          description: e instanceof Error ? e.message : 'Erro ao carregar fidelização',
          variant: 'destructive',
        }),
      )
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [householdId])

  async function save(market: LoyaltyMarketDTO) {
    const draft = drafts[market.marketId]
    if (!draft || draft.card.trim().length < 4) return
    setSavingId(market.marketId)
    try {
      const res = await api.post<{ page: LoyaltyPageDTO; message: string }>('/api/loyalty', {
        householdId,
        marketId: market.marketId,
        holderName: draft.holder,
        cardNumber: draft.card,
      })
      setDrafts((prev) => ({ ...prev, [market.marketId]: draft }))
      applyPage(res.page)
      toast({ title: 'Cartão guardado', description: res.message })
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Erro ao guardar cartão',
        variant: 'destructive',
      })
    } finally {
      setSavingId(null)
    }
  }

  async function remove(market: LoyaltyMarketDTO) {
    setRemovingId(market.marketId)
    try {
      const res = await api.delete<{ page: LoyaltyPageDTO }>(
        `/api/loyalty?householdId=${householdId}&marketId=${market.marketId}`,
      )
      setDrafts((prev) => ({ ...prev, [market.marketId]: { holder: '', card: '' } }))
      applyPage(res.page)
      toast({ title: 'Cartão removido', description: `${market.program?.program ?? market.name} desligado da conta.` })
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Erro ao remover cartão',
        variant: 'destructive',
      })
    } finally {
      setRemovingId(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    )
  }
  if (!page) return null

  const withProgram = page.markets.filter((m) => m.program)
  const registeredCount = withProgram.filter((m) => m.account).length

  return (
    <div className="space-y-4">
      {/* Banner informativo — label sobre a nova fase */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40">
        <Info className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1 text-sm">
          <p className="font-medium text-amber-800 dark:text-amber-300">
            Fidelização com mercados — integração estruturada
          </p>
          <p className="text-amber-800/90 dark:text-amber-300/90">
            Liga o teu cartão de fidelização a cada mercado (ex.: Cartão Poupa Mais do Pingo Doce,
            Cartão Continente, Lidl Plus). O registo já fica guardado na tua conta — a{' '}
            <span className="font-semibold">sincronização automática de descontos e cupões</span> será
            criada numa nova fase.
          </p>
        </div>
        <Badge className="ml-auto hidden shrink-0 gap-1 bg-amber-500 text-white hover:bg-amber-500 sm:flex">
          <Clock className="size-3" /> Nova fase
        </Badge>
      </div>

      <p className="text-sm text-muted-foreground">
        {registeredCount > 0
          ? `${registeredCount} cartão${registeredCount > 1 ? 'es' : ''} registado${registeredCount > 1 ? 's' : ''} de ${withProgram.length} programas disponíveis.`
          : `${withProgram.length} programas de fidelização disponíveis para integrar.`}
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        {page.markets.map((m) => (
          <ProgramCard
            key={m.marketId}
            market={m}
            draft={drafts[m.marketId] ?? { holder: '', card: '' }}
            syncPending={page.syncPending}
            saving={savingId === m.marketId}
            removing={removingId === m.marketId}
            onDraft={(d) => setDrafts((prev) => ({ ...prev, [m.marketId]: d }))}
            onSave={() => void save(m)}
            onRemove={() => void remove(m)}
          />
        ))}
      </div>
    </div>
  )
}
