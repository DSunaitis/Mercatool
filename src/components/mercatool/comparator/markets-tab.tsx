'use client'

// FASE 2.3 — Mercados: gestão de mercados + Mercados Conectados (login)
import { useCallback, useEffect, useState } from 'react'
import {
  BadgeCheck,
  ExternalLink,
  LoaderCircle,
  LogOut,
  MapPin,
  ShoppingBag,
  Star,
  Truck,
  XCircle,
} from 'lucide-react'

import { api, formatDate, formatEuro } from '@/lib/api'
import { useAppStore } from '@/lib/store'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { MarketMetaDTO, PreferencesDTO } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Não foi possível comunicar com o servidor.'
}

interface MarketsTabProps {
  householdId: string
  refreshKey: number
  prefs: PreferencesDTO | null
  onUpdatePrefs: (patch: Partial<PreferencesDTO>) => void
}

function MarketCard({
  market,
  householdId,
  isPreferred,
  onSetPreferred,
  onConnectionChange,
}: {
  market: MarketMetaDTO
  householdId: string
  isPreferred: boolean
  onSetPreferred: () => void
  onConnectionChange: (updated: MarketMetaDTO, message: string) => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const connected = market.connectionStatus === 'ligado'

  async function connect() {
    setBusy(true)
    try {
      const res = await api.post<{ market: MarketMetaDTO; message: string }>('/api/connections', {
        householdId,
        marketId: market.id,
        action: 'ligar',
        email,
        password,
      })
      onConnectionChange(res.market, res.message)
      setPassword('')
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function disconnect() {
    setBusy(true)
    try {
      const res = await api.post<{ market: MarketMetaDTO; message: string }>('/api/connections', {
        householdId,
        marketId: market.id,
        action: 'desligar',
      })
      onConnectionChange(res.market, res.message)
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
            style={{ backgroundColor: market.color ?? '#52525b' }}
          >
            {market.name[0]}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{market.name}</p>
            <p className="text-muted-foreground text-[11px]">
              {market.hasApi ? 'API de carrinho disponível' : 'Preços em cache'}
            </p>
          </div>
        </div>
        {market.integrationPending ? (
          <Badge variant="outline" className="shrink-0 border-amber-300 text-[10px] text-amber-700 dark:border-amber-800 dark:text-amber-300">
            Integração em breve
          </Badge>
        ) : (
          <Badge className="shrink-0 border-transparent bg-emerald-100 text-[10px] text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            Carrinho OK
          </Badge>
        )}
      </div>

      <div className="text-muted-foreground mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px]">
        <div className="rounded-md bg-muted/50 p-1.5">
          <Truck className="mx-auto size-3.5" />
          <p className="mt-0.5 font-medium text-foreground">{formatEuro(market.deliveryFee)}</p>
          <p className="text-[10px]">portes</p>
        </div>
        <div className="rounded-md bg-muted/50 p-1.5">
          <ShoppingBag className="mx-auto size-3.5" />
          <p className="mt-0.5 font-medium text-foreground">{formatEuro(market.minOrderValue)}</p>
          <p className="text-[10px]">pedido mín.</p>
        </div>
        <div className="rounded-md bg-muted/50 p-1.5">
          <MapPin className="mx-auto size-3.5" />
          <p className="mt-0.5 font-medium text-foreground">{market.distanceKm} km</p>
          <p className="text-[10px]">distância</p>
        </div>
      </div>

      {/* Estado da ligação */}
      <div className="mt-3 flex items-center justify-between">
        {connected ? (
          <Badge className="gap-1 border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <BadgeCheck className="size-3.5" /> Ligado
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1 text-muted-foreground">
            <XCircle className="size-3.5" /> Não Ligado
          </Badge>
        )}
        <Button
          variant={isPreferred ? 'secondary' : 'ghost'}
          size="sm"
          className={cn('h-8 gap-1 text-xs', isPreferred && 'font-semibold text-emerald-700 dark:text-emerald-300')}
          onClick={onSetPreferred}
          disabled={isPreferred}
        >
          <Star className={cn('size-3.5', isPreferred && 'fill-current')} />
          {isPreferred ? 'Mercado Principal' : 'Definir principal'}
        </Button>
      </div>

      {/* Formulário de ligação */}
      {market.hasApi && !market.integrationPending && (
        <div className="mt-3 space-y-2 border-t pt-3">
          {connected ? (
            <>
              <p className="text-muted-foreground truncate text-xs">
                {market.connectionEmail} · desde {formatDate(market.connectedAt)}
              </p>
              <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => void disconnect()} disabled={busy}>
                {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
                Desligar
              </Button>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <Label htmlFor={`email-${market.id}`} className="text-xs">
                  Email
                </Label>
                <Input
                  id={`email-${market.id}`}
                  type="email"
                  placeholder={`o_seu_email@${market.slug ?? 'mercado'}.pt`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`pass-${market.id}`} className="text-xs">
                  Palavra-passe
                </Label>
                <Input
                  id={`pass-${market.id}`}
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
              <Button
                size="sm"
                className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                onClick={() => void connect()}
                disabled={busy || !email || !password}
              >
                {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : null} Ligar conta
              </Button>
            </>
          )}
        </div>
      )}

      {market.website && (
        <a
          href={market.website}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground mt-2 inline-flex items-center gap-1 text-xs transition-colors hover:text-foreground"
        >
          <ExternalLink className="size-3" /> Abrir site do mercado
        </a>
      )}
    </div>
  )
}

export function MarketsTab({ householdId, refreshKey, prefs, onUpdatePrefs }: MarketsTabProps) {
  const [markets, setMarkets] = useState<MarketMetaDTO[]>([])
  const [loading, setLoading] = useState(true)
  const { refresh } = useAppStore()

  const load = useCallback(async () => {
    if (!householdId) return
    try {
      const res = await api.get<{ markets: MarketMetaDTO[] }>(`/api/connections?householdId=${householdId}`)
      setMarkets(res.markets)
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [householdId])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load, refreshKey])

  const connectedCount = markets.filter((m) => m.connectionStatus === 'ligado').length

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-64 rounded-xl" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border bg-card p-4">
        <div>
          <p className="font-semibold">Mercados Conectados</p>
          <p className="text-muted-foreground text-xs">
            {connectedCount} de {markets.length} mercados ligados · ligações usadas pelo carrinho inteligente
          </p>
        </div>
        <Badge className="border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          {connectedCount} ligados
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {markets.map((m) => (
          <MarketCard
            key={m.id}
            market={m}
            householdId={householdId}
            isPreferred={prefs?.preferredMarketId === m.id}
            onSetPreferred={() => {
              onUpdatePrefs({ preferredMarketId: m.id })
              toast({ title: 'Mercado principal atualizado', description: `${m.name} é agora o seu mercado principal.` })
            }}
            onConnectionChange={(updated, message) => {
              setMarkets((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
              toast({ title: message })
              if (message.includes('ligado')) refresh()
            }}
          />
        ))}
      </div>
    </div>
  )
}
