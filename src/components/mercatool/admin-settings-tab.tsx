'use client'

// Aba "Configurações" do Painel Administrativo — dashboard de gestão:
//  - Portal: nome, lema, banner global, avisos de validade
//  - Inteligência: gates dos módulos IA (assistente, insights, receitas, previsões)
//  - Utilizadores: papel (admin / utilizador comum) por conta
//  - Mercados: portes, mínimo de encomenda, distância, API e integração
// Todas as ações passam por /api/admin/* protegidos pela sessão do servidor.
import * as React from 'react'
import {
  Bot,
  Building2,
  Gauge,
  Info,
  Lightbulb,
  Megaphone,
  Package,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Users,
} from 'lucide-react'

import { api } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import type {
  AdminSettingsPageDTO,
  MarketManageRowDTO,
  PortalSettingsDTO,
  UserManageRowDTO,
} from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

function SettingsSectionCard({
  title,
  description,
  icon: Icon,
  iconClass,
  children,
  footer,
}: {
  title: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  iconClass?: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
      <div className="flex items-center gap-2">
        <Icon className={cn('size-4', iconClass ?? 'text-emerald-600')} />
        <h3 className="font-semibold">{title}</h3>
      </div>
      <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      <div className="mt-4">{children}</div>
      {footer ? <div className="mt-4 flex items-center justify-end gap-2">{footer}</div> : null}
    </Card>
  )
}

function NumberField({
  id,
  label,
  value,
  onChange,
  min,
  max,
  hint,
}: {
  id: string
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  hint?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        inputMode="numeric"
        className="tabular-nums"
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

// ===================== Secção: Portal =====================
function PortalSection({
  settings,
  onSaved,
}: {
  settings: PortalSettingsDTO
  onSaved: (s: PortalSettingsDTO) => void
}) {
  const [form, setForm] = React.useState<PortalSettingsDTO>(settings)
  const [saving, setSaving] = React.useState(false)
  const dirty = JSON.stringify(form) !== JSON.stringify(settings)

  // Re-sincroniza quando as settings server-side mudarem (ex.: após guardar)
  React.useEffect(() => setForm(settings), [settings])

  function patch(p: Partial<PortalSettingsDTO>) {
    setForm((f) => ({ ...f, ...p }))
  }

  async function save() {
    setSaving(true)
    try {
      const res = await api.patch<{ settings: PortalSettingsDTO }>('/api/admin/settings', form)
      onSaved(res.settings)
      toast({ title: 'Configurações guardadas', description: 'As alterações do portal foram aplicadas.' })
    } catch (err) {
      toast({
        title: 'Erro',
        description: (err as Error).message || 'Não foi possível guardar as configurações.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsSectionCard
      title="Configurações do Portal"
      description="Identidade da plataforma e parâmetros globais visíveis para todos os utilizadores."
      icon={Megaphone}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="set-site-name">Nome do portal</Label>
          <Input
            id="set-site-name"
            value={form.siteName}
            maxLength={60}
            onChange={(e) => patch({ siteName: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">Aparece no menu lateral e no header móvel.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="set-tagline">Lema (tagline)</Label>
          <Input
            id="set-tagline"
            value={form.tagline}
            maxLength={140}
            onChange={(e) => patch({ tagline: e.target.value })}
          />
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="set-banner" className="flex items-center gap-1.5">
            <Megaphone className="size-3.5 text-amber-600" /> Aviso global (banner)
          </Label>
          <Textarea
            id="set-banner"
            value={form.banner}
            maxLength={200}
            rows={2}
            placeholder="Deixa vazio para desativar. Ex.: 'Manutenção no domingo às 02:00 — o portal pode ficar indisponível.'"
            onChange={(e) => patch({ banner: e.target.value })}
          />
        </div>
        <NumberField
          id="set-expiring"
          label="Aviso de validade (dias)"
          value={form.expiringDays}
          onChange={(v) => patch({ expiringDays: v })}
          min={1}
          max={30}
          hint="Produtos que expiram dentro deste intervalo entram no alerta 'A expirar'."
        />
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <span className="min-w-0">
            <span className="block text-sm font-medium">Lista semanal automática</span>
            <span className="block text-xs text-muted-foreground">
              Gera automaticamente a lista de compras da semana para as famílias.
            </span>
          </span>
          <Switch
            checked={form.weeklyAutoList}
            onCheckedChange={(v) => patch({ weeklyAutoList: v })}
            aria-label="Lista semanal automática"
          />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <span className="min-w-0">
            <span className="block text-sm font-medium">Popups de ajuda</span>
            <span className="block text-xs text-muted-foreground">
              Mostra os popups introdutórios para novos utilizadores.
            </span>
          </span>
          <Switch
            checked={form.defaultHelpPopups}
            onCheckedChange={(v) => patch({ defaultHelpPopups: v })}
            aria-label="Popups de ajuda"
          />
        </label>
      </div>
      <div className="mt-4 flex justify-end">
        <Button onClick={save} disabled={saving || !dirty} className="gap-1.5">
          {saving ? 'A guardar…' : 'Guardar portal'}
        </Button>
      </div>
    </SettingsSectionCard>
  )
}

// ===================== Secção: Inteligência =====================
const AI_MODULES: {
  key: keyof PortalSettingsDTO
  label: string
  description: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  {
    key: 'aiAssistantEnabled',
    label: 'Assistente IA',
    description: 'Chat conversacional com contexto do stock da família.',
    icon: Bot,
  },
  {
    key: 'aiInsightsEnabled',
    label: 'Insights de poupança',
    description: 'Sugestões inteligentes no comparador e na Compra Ótima.',
    icon: Lightbulb,
  },
  {
    key: 'aiRecipesEnabled',
    label: 'Receitas IA',
    description: 'Sugestões de receitas geradas com o stock disponível.',
    icon: Sparkles,
  },
  {
    key: 'predictionsEnabled',
    label: 'Previsões de consumo',
    description: 'Estimativa de reposição e risco de esgotamento (Estatísticas).',
    icon: TrendingDown,
  },
]

function IntelligenceSection({
  settings,
  onSaved,
}: {
  settings: PortalSettingsDTO
  onSaved: (s: PortalSettingsDTO) => void
}) {
  const [form, setForm] = React.useState<PortalSettingsDTO>(settings)
  const [saving, setSaving] = React.useState(false)
  const dirty = JSON.stringify(form) !== JSON.stringify(settings)
  React.useEffect(() => setForm(settings), [settings])

  async function save(next: PortalSettingsDTO) {
    setSaving(true)
    try {
      const res = await api.patch<{ settings: PortalSettingsDTO }>('/api/admin/settings', next)
      onSaved(res.settings)
      toast({ title: 'Inteligência atualizada', description: 'Os módulos IA foram reconfigurados.' })
    } catch (err) {
      toast({
        title: 'Erro',
        description: (err as Error).message || 'Não foi possível guardar.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsSectionCard
      title="Módulos de Inteligência"
      description="Ativa ou desativa os serviços de IA do portal. A alteração é aplicada imediatamente no servidor."
      icon={Sparkles}
      iconClass="text-amber-600"
      footer={
        <Button onClick={() => save(form)} disabled={saving || !dirty} className="gap-1.5">
          {saving ? 'A guardar…' : 'Guardar inteligência'}
        </Button>
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        {AI_MODULES.map((m) => {
          const checked = form[m.key] as boolean
          const Icon = m.icon
          return (
            <label
              key={m.key}
              className={cn(
                'flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors',
                checked ? 'border-emerald-200 bg-emerald-50/60' : 'bg-muted/30',
              )}
            >
              <span className="flex min-w-0 gap-2.5">
                <Icon className={cn('mt-0.5 size-4 shrink-0', checked ? 'text-emerald-600' : 'text-muted-foreground')} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{m.label}</span>
                  <span className="block text-xs text-muted-foreground">{m.description}</span>
                </span>
              </span>
              <Switch
                checked={checked}
                onCheckedChange={(v) => setForm((f) => ({ ...f, [m.key]: v }))}
                aria-label={m.label}
              />
            </label>
          )
        })}
      </div>
    </SettingsSectionCard>
  )
}

// ===================== Secção: Utilizadores =====================
function UsersSection({
  users,
  onChange,
}: {
  users: UserManageRowDTO[]
  onChange: (users: UserManageRowDTO[]) => void
}) {
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const meId = useAppStore((s) => s.user?.id)
  const adminCount = users.filter((u) => u.role === 'admin').length

  async function updateUser(id: string, patch: { role?: string }) {
    setBusyId(id)
    try {
      const res = await api.patch<{ user: { id: string; role: string } }>(
        `/api/admin/users/${id}`,
        patch,
      )
      onChange(users.map((u) => (u.id === id ? { ...u, role: res.user.role as UserManageRowDTO['role'] } : u)))
      toast({ title: 'Utilizador atualizado' })
    } catch (err) {
      toast({
        title: 'Erro',
        description: (err as Error).message || 'Não foi possível atualizar o utilizador.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <SettingsSectionCard
      title="Gestão de Utilizadores"
      description="Altera papéis (utilizador comum / administrador). O menu Admin e as APIs administrativas respeitam o papel em tempo real."
      icon={Users}
    >
      <p className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5" /> {adminCount} administrador(es) na plataforma
      </p>
      <div className="max-h-96 overflow-y-auto rounded-lg border">
        <Table>
          <TableHeader className="sticky top-0 bg-card">
            <TableRow>
              <TableHead>Utilizador</TableHead>
              <TableHead className="w-[160px]">Papel</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <p className="font-medium">{u.name ?? u.email.split('@')[0]}</p>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                </TableCell>
                <TableCell>
                  {u.id === meId ? (
                    <Badge className="gap-1 bg-foreground text-background" title="Não podes alterar o teu próprio papel">
                      <ShieldCheck className="size-3" /> Tu (admin)
                    </Badge>
                  ) : (
                    <label className="flex items-center gap-2 text-sm">
                      <Switch
                        checked={u.role === 'admin'}
                        onCheckedChange={(v) => updateUser(u.id, { role: v ? 'admin' : 'user' })}
                        disabled={busyId === u.id}
                        aria-label={`Papel de ${u.name ?? u.email}`}
                      />
                      {u.role === 'admin' ? 'Admin' : 'Utilizador'}
                    </label>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SettingsSectionCard>
  )
}

// ===================== Secção: Mercados =====================
function MarketsSection({
  markets,
  onChange,
}: {
  markets: MarketManageRowDTO[]
  onChange: (markets: MarketManageRowDTO[]) => void
}) {
  const [draft, setDraft] = React.useState<Record<string, MarketManageRowDTO>>(() =>
    Object.fromEntries(markets.map((m) => [m.id, m])),
  )
  const [busyId, setBusyId] = React.useState<string | null>(null)
  React.useEffect(() => {
    setDraft((d) => {
      const next = { ...d }
      for (const m of markets) if (!next[m.id]) next[m.id] = m
      return next
    })
  }, [markets])

  function patchRow(id: string, p: Partial<MarketManageRowDTO>) {
    setDraft((d) => ({ ...d, [id]: { ...d[id], ...p } }))
  }

  async function saveRow(id: string) {
    const row = draft[id]
    setBusyId(id)
    try {
      const res = await api.patch<{ market: MarketManageRowDTO }>(`/api/admin/markets/${id}`, {
        deliveryFee: row.deliveryFee,
        minOrderValue: row.minOrderValue,
        distanceKm: row.distanceKm,
        hasApi: row.hasApi,
        integrationPending: row.integrationPending,
      })
      const updated = res.market
      onChange(markets.map((m) => (m.id === id ? { ...m, ...updated } : m)))
      setDraft((d) => ({ ...d, [id]: { ...d[id], ...updated } }))
      toast({ title: `${updated.name} atualizado`, description: 'Comparador e Compra Ótima já usam os novos valores.' })
    } catch (err) {
      toast({
        title: 'Erro',
        description: (err as Error).message || 'Não foi possível atualizar o mercado.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <SettingsSectionCard
      title="Gestão de Mercados"
      description="Portes de entrega, mínimo de encomenda e distância alimentam diretamente o motor 'Compra Ótima'."
      icon={Building2}
    >
      <div className="space-y-3">
        {markets.map((m) => {
          const row = draft[m.id] ?? m
          const dirty =
            row.deliveryFee !== m.deliveryFee ||
            row.minOrderValue !== m.minOrderValue ||
            row.distanceKm !== m.distanceKm ||
            row.hasApi !== m.hasApi ||
            row.integrationPending !== m.integrationPending
          return (
            <div key={m.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: m.color ?? '#71717a' }} />
                  <span className="font-medium">{m.name}</span>
                  {m.hasApi ? (
                    <Badge className="bg-emerald-100 text-emerald-800">API carrinho</Badge>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant={dirty ? 'default' : 'ghost'}
                  disabled={!dirty || busyId === m.id}
                  onClick={() => saveRow(m.id)}
                >
                  {busyId === m.id ? 'A guardar…' : dirty ? 'Guardar' : 'Guardado'}
                </Button>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <NumberField
                  id={`fee-${m.id}`}
                  label="Portes (€)"
                  value={row.deliveryFee}
                  onChange={(v) => patchRow(m.id, { deliveryFee: v })}
                  min={0}
                  max={50}
                />
                <NumberField
                  id={`min-${m.id}`}
                  label="Mínimo encomenda (€)"
                  value={row.minOrderValue}
                  onChange={(v) => patchRow(m.id, { minOrderValue: v })}
                  min={0}
                  max={200}
                />
                <NumberField
                  id={`dist-${m.id}`}
                  label="Distância (km)"
                  value={row.distanceKm}
                  onChange={(v) => patchRow(m.id, { distanceKm: v })}
                  min={0}
                  max={200}
                />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                  <span className="text-sm">API de carrinho disponível</span>
                  <Switch
                    checked={row.hasApi}
                    onCheckedChange={(v) => patchRow(m.id, { hasApi: v })}
                    aria-label={`API de ${m.name}`}
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                  <span className="text-sm">Integração pendente</span>
                  <Switch
                    checked={row.integrationPending}
                    onCheckedChange={(v) => patchRow(m.id, { integrationPending: v })}
                    aria-label={`Integração de ${m.name}`}
                  />
                </label>
              </div>
            </div>
          )
        })}
      </div>
    </SettingsSectionCard>
  )
}

// ===================== Aba principal =====================
export function AdminSettingsTab({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = React.useState<AdminSettingsPageDTO | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    let active = true
    setLoading(true)
    api
      .get<AdminSettingsPageDTO>('/api/admin/settings')
      .then((d) => active && setData(d))
      .catch((err: unknown) => {
        if (active)
          toast({
            title: 'Erro',
            description: (err as Error).message || 'Não foi possível carregar as configurações.',
            variant: 'destructive',
          })
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [refreshKey])

  // Atualiza as settings globais (nome do portal / banner refletem de imediato)
  const setPortalSettings = useAppStore((s) => s.setPortalSettings)

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    )
  }
  if (!data) return <p className="text-sm text-muted-foreground">Sem dados disponíveis.</p>

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <Card className="gap-0 rounded-xl border-emerald-200 bg-emerald-50 p-4 md:p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold text-emerald-900">Dashboard de gestão do portal</p>
            <p className="mt-1 text-sm text-emerald-800/90">
              Configurações aplicadas em tempo real: identidade do portal, módulos de inteligência,
              papéis dos utilizadores e parâmetros dos mercados usados na inteligência de mercado.
            </p>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <PortalSection
          settings={data.settings}
          onSaved={(s) => {
            setData((d) => (d ? { ...d, settings: s } : d))
            setPortalSettings(s)
          }}
        />
        <IntelligenceSection
          settings={data.settings}
          onSaved={(s) => {
            setData((d) => (d ? { ...d, settings: s } : d))
            setPortalSettings(s)
          }}
        />
      </div>

      <UsersSection
        users={data.users}
        onChange={(users) => setData((d) => (d ? { ...d, users } : d))}
      />

      <MarketsSection
        markets={data.markets}
        onChange={(markets) => setData((d) => (d ? { ...d, markets } : d))}
      />

      <div className="grid gap-4 text-xs text-muted-foreground sm:grid-cols-3">
        <span className="flex items-center gap-1.5">
          <Gauge className="size-3.5" /> Alterações auditadas nos Eventos
        </span>
        <span className="flex items-center gap-1.5">
          <Package className="size-3.5" /> Funcionalidades abertas a todos os utilizadores registados
        </span>
        <span className="flex items-center gap-1.5">
          <Building2 className="size-3.5" /> Mercados sincronizados com a Compra Ótima
        </span>
      </div>
    </div>
  )
}
