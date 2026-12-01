'use client'

// Painel da Família — perfil, a casa, componentes e perfil alimentar (FASE 2.5)
import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { api } from '@/lib/api'
import { HOUSEHOLD_COMPOSITIONS, HOUSEHOLD_OBJECTIVES } from '@/lib/types'
import type { HouseholdDTO, ResidentDTO, UserDTO } from '@/lib/types'
import { LoyaltyTab } from '@/components/mercatool/loyalty-tab'
import {
  Users,
  House,
  User,
  UserPlus,
  Salad,
  Heart,
  ShieldAlert,
  AlertTriangle,
  Ban,
  Mail,
  ShieldCheck,
  LogOut,
  Target,
  Sparkles,
  Check,
  Plus,
  X,
  Loader2,
  Pencil,
  Trash2,
} from 'lucide-react'

// ---------- Sugestões rápidas (Tab Alimentação) ----------

const PREFERENCE_SUGGESTIONS = ['Portuguesa', 'Mediterrânica', 'Italiana', 'Brasileira', 'Asiática', 'Vegetariana', 'Vegana']
const RESTRICTION_SUGGESTIONS = ['Sem lactose', 'Sem glúten', 'Diabético', 'Hipertensão', 'Keto', 'Paleo']
const ALLERGY_SUGGESTIONS = ['Marisco', 'Amendoim', 'Lactose', 'Glúten', 'Frutos secos', 'Ovos']
const BANNED_SUGGESTIONS = ['Frutos secos', 'Marisco', 'Lactose']

// ---------- Utilitários ----------

function parseNumber(value: string): number | null {
  const t = value.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?'
}

// ---------- Tons dos chips (esmeralda / âmbar / vermelho — sem azul) ----------

type ChipTone = 'emerald' | 'amber' | 'red'

const CHIP_STYLES: Record<ChipTone, { selected: string; idle: string; tag: string; icon: string }> = {
  emerald: {
    selected: 'border-emerald-600 bg-emerald-600 text-white',
    idle: 'bg-background text-foreground hover:border-emerald-400',
    tag: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300',
    icon: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  amber: {
    selected: 'border-amber-500 bg-amber-500 text-white',
    idle: 'bg-background text-foreground hover:border-amber-400',
    tag: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300',
    icon: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  },
  red: {
    selected: 'border-red-600 bg-red-600 text-white',
    idle: 'bg-background text-foreground hover:border-red-400',
    tag: 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300',
    icon: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  },
}

// ---------- Secção de chips (sugestões + selecionados removíveis) ----------

function DietSection({
  title,
  icon,
  tone,
  suggestions,
  selected,
  onToggle,
}: {
  title: string
  icon: React.ReactNode
  tone: ChipTone
  suggestions: readonly string[]
  selected: string[]
  onToggle: (item: string) => void
}) {
  const styles = CHIP_STYLES[tone]
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${styles.icon}`}>{icon}</span>
        <Label>{title}</Label>
        {selected.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {selected.length} selecionado{selected.length > 1 ? 's' : ''}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {suggestions.map((s) => {
          const isSel = selected.includes(s)
          return (
            <button
              key={s}
              type="button"
              aria-pressed={isSel}
              onClick={() => onToggle(s)}
              className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-colors ${
                isSel ? styles.selected : styles.idle
              }`}
            >
              {isSel ? <Check className="size-3.5" /> : <Plus className="size-3.5 opacity-50" />}
              {s}
            </button>
          )
        })}
      </div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onToggle(s)}
              aria-label={`Remover ${s}`}
              className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors hover:opacity-80 ${styles.tag}`}
            >
              {s}
              <X className="size-3.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- Editor do perfil alimentar (Tab Alimentação) ----------

function DietPanel({ resident, onSaved }: { resident: ResidentDTO; onSaved: (r: ResidentDTO) => void }) {
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [preferences, setPreferences] = useState<string[]>(resident.preferences)
  const [restrictions, setRestrictions] = useState<string[]>(resident.restrictions)
  const [allergies, setAllergies] = useState<string[]>(resident.allergies)
  const [bannedFoods, setBannedFoods] = useState<string[]>(resident.bannedFoods)
  const [bannedInput, setBannedInput] = useState('')

  const dirty =
    !sameList(preferences, resident.preferences) ||
    !sameList(restrictions, resident.restrictions) ||
    !sameList(allergies, resident.allergies) ||
    !sameList(bannedFoods, resident.bannedFoods)

  function toggle(list: string[], setList: (v: string[]) => void, item: string) {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item])
  }

  function addBanned() {
    const v = bannedInput.trim()
    if (!v) return
    if (!bannedFoods.includes(v)) setBannedFoods([...bannedFoods, v])
    setBannedInput('')
  }

  async function save() {
    if (!dirty || saving) return
    setSaving(true)
    try {
      const res = await api.patch<{ resident: ResidentDTO }>(`/api/residents/${resident.id}`, {
        preferences,
        restrictions,
        allergies,
        bannedFoods,
      })
      onSaved(res.resident)
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Erro ao guardar perfil alimentar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-9 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          {initialOf(resident.name)}
        </span>
        <div>
          <p className="font-medium">{resident.name}</p>
          <p className="text-xs text-muted-foreground">Perfil alimentar individual</p>
        </div>
        {dirty && (
          <Badge
            variant="outline"
            className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
          >
            Alterações não guardadas
          </Badge>
        )}
      </div>

      <Separator />

      <DietSection
        title="Preferências"
        icon={<Heart className="size-3.5" />}
        tone="emerald"
        suggestions={PREFERENCE_SUGGESTIONS}
        selected={preferences}
        onToggle={(item) => toggle(preferences, setPreferences, item)}
      />

      <DietSection
        title="Restrições"
        icon={<ShieldAlert className="size-3.5" />}
        tone="amber"
        suggestions={RESTRICTION_SUGGESTIONS}
        selected={restrictions}
        onToggle={(item) => toggle(restrictions, setRestrictions, item)}
      />

      <DietSection
        title="Alergias"
        icon={<AlertTriangle className="size-3.5" />}
        tone="red"
        suggestions={ALLERGY_SUGGESTIONS}
        selected={allergies}
        onToggle={(item) => toggle(allergies, setAllergies, item)}
      />

      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${CHIP_STYLES.red.icon}`}>
            <Ban className="size-3.5" />
          </span>
          <Label>Alimentos proibidos</Label>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={bannedInput}
            onChange={(e) => setBannedInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addBanned()
              }
            }}
            placeholder="Escreve um alimento e prime Enter"
            aria-label="Adicionar alimento proibido"
            maxLength={60}
            className="min-h-11 flex-1"
          />
          <Button
            type="button"
            variant="outline"
            onClick={addBanned}
            disabled={!bannedInput.trim()}
            className="min-h-11 gap-1.5"
          >
            <Plus className="size-4" /> Adicionar
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {BANNED_SUGGESTIONS.map((s) => {
            const isSel = bannedFoods.includes(s)
            return (
              <button
                key={s}
                type="button"
                aria-pressed={isSel}
                onClick={() => toggle(bannedFoods, setBannedFoods, s)}
                className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-colors ${
                  isSel ? CHIP_STYLES.red.selected : CHIP_STYLES.red.idle
                }`}
              >
                {isSel ? <Check className="size-3.5" /> : <Plus className="size-3.5 opacity-50" />}
                {s}
              </button>
            )
          })}
        </div>
        {bannedFoods.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {bannedFoods.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggle(bannedFoods, setBannedFoods, s)}
                aria-label={`Remover ${s}`}
                className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors hover:opacity-80 ${CHIP_STYLES.red.tag}`}
              >
                {s}
                <X className="size-3.5" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900 dark:bg-emerald-950/20">
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-emerald-600 sm:mt-0 dark:text-emerald-400" />
          As restrições e alergias influenciam as sugestões de receitas IA e as listas de compras.
        </p>
        <Button onClick={() => void save()} disabled={saving || !dirty} className="min-h-11 shrink-0 gap-1.5">
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Guardar perfil alimentar
        </Button>
      </div>
    </div>
  )
}

// ---------- Cartão de componente da casa (Tab Componentes) ----------

function ResidentCard({
  resident,
  onEdit,
  onRemove,
}: {
  resident: ResidentDTO
  onEdit: () => void
  onRemove: () => void
}) {
  const dietCount = resident.allergies.length + resident.bannedFoods.length
  return (
    <div className="rounded-xl border p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          {initialOf(resident.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <p className="truncate font-medium">{resident.name}</p>
            {resident.age !== null && <span className="text-sm text-muted-foreground">{resident.age} anos</span>}
          </div>
          <p className="text-xs text-muted-foreground">
            {resident.height !== null && `${resident.height} cm`}
            {resident.height !== null && resident.weight !== null && ' · '}
            {resident.weight !== null && `${resident.weight} kg`}
            {resident.height === null && resident.weight === null && 'Dados físicos não preenchidos'}
          </p>
        </div>
      </div>
      {resident.objective && (
        <Badge variant="outline" className="mt-3 gap-1">
          <Target className="size-3" /> {resident.objective}
        </Badge>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {resident.preferences.length > 0 && (
          <Badge
            variant="outline"
            className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            {resident.preferences.length} preferência{resident.preferences.length > 1 ? 's' : ''}
          </Badge>
        )}
        {resident.restrictions.length > 0 && (
          <Badge
            variant="outline"
            className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
          >
            {resident.restrictions.length} restrição{resident.restrictions.length > 1 ? 'es' : ''}
          </Badge>
        )}
        {dietCount > 0 && (
          <Badge
            variant="outline"
            className="border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          >
            {dietCount} alergia{dietCount > 1 ? 's' : ''}/proibido{dietCount > 1 ? 's' : ''}
          </Badge>
        )}
        {resident.preferences.length + resident.restrictions.length + dietCount === 0 && (
          <span className="text-xs text-muted-foreground">Perfil alimentar por preencher no separador Alimentação.</span>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <Button variant="outline" size="sm" onClick={onEdit} className="min-h-11 flex-1 gap-1.5 sm:flex-none">
          <Pencil className="size-3.5" /> Editar
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onRemove}
          className="min-h-11 gap-1.5 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
        >
          <Trash2 className="size-3.5" /> Remover
        </Button>
      </div>
    </div>
  )
}

// ---------- Formulário de componente (Dialog criar/editar) ----------

const OBJECTIVE_NONE = 'none'

function ResidentForm({
  resident,
  householdId,
  onDone,
  onCancel,
}: {
  resident: ResidentDTO | null
  householdId: string
  onDone: (r: ResidentDTO, created: boolean) => void
  onCancel: () => void
}) {
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState(resident?.name ?? '')
  const [age, setAge] = useState(resident?.age !== null && resident?.age !== undefined ? String(resident.age) : '')
  const [height, setHeight] = useState(
    resident?.height !== null && resident?.height !== undefined ? String(resident.height) : '',
  )
  const [weight, setWeight] = useState(
    resident?.weight !== null && resident?.weight !== undefined ? String(resident.weight) : '',
  )

  const objectiveList = HOUSEHOLD_OBJECTIVES as readonly string[]
  const customObjective =
    resident?.objective && !objectiveList.includes(resident.objective) ? resident.objective : null
  const [objective, setObjective] = useState<string>(resident?.objective ?? OBJECTIVE_NONE)

  const canSave = name.trim().length >= 2 && !saving

  async function submit() {
    if (!canSave) return
    setSaving(true)
    const parsedAge = parseNumber(age)
    const payload = {
      name: name.trim(),
      age: parsedAge === null ? null : Math.round(parsedAge),
      height: parseNumber(height),
      weight: parseNumber(weight),
      objective: objective === OBJECTIVE_NONE ? null : objective,
    }
    try {
      if (resident) {
        const res = await api.patch<{ resident: ResidentDTO }>(`/api/residents/${resident.id}`, payload)
        onDone(res.resident, false)
      } else {
        const res = await api.post<{ resident: ResidentDTO }>('/api/residents', { householdId, ...payload })
        onDone(res.resident, true)
      }
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Erro ao guardar componente',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      className="space-y-4"
    >
      <DialogHeader>
        <DialogTitle>{resident ? `Editar ${resident.name}` : 'Adicionar componente'}</DialogTitle>
        <DialogDescription>
          {resident
            ? 'Atualiza os dados pessoais e o objetivo deste componente.'
            : 'Novo componente da casa. O perfil alimentar pode ser preenchido depois no separador Alimentação.'}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4">
        <div className="space-y-2">
          <Label htmlFor="res-name">Nome *</Label>
          <Input
            id="res-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Maria"
            maxLength={80}
            className="min-h-11"
            autoFocus
            required
          />
          {name.trim().length > 0 && name.trim().length < 2 && (
            <p className="text-xs text-red-600 dark:text-red-400">O nome precisa de pelo menos 2 caracteres.</p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-2">
            <Label htmlFor="res-age">Idade</Label>
            <Input
              id="res-age"
              type="number"
              min={0}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="—"
              className="min-h-11"
              inputMode="numeric"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="res-height">Altura (cm)</Label>
            <Input
              id="res-height"
              type="number"
              min={0}
              max={250}
              step="0.1"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              placeholder="—"
              className="min-h-11"
              inputMode="decimal"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="res-weight">Peso (kg)</Label>
            <Input
              id="res-weight"
              type="number"
              min={0}
              max={300}
              step="0.1"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="—"
              className="min-h-11"
              inputMode="decimal"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="res-objective">Objetivo pessoal</Label>
          <Select value={objective} onValueChange={setObjective}>
            <SelectTrigger id="res-objective" className="min-h-11 w-full">
              <SelectValue placeholder="Sem objetivo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={OBJECTIVE_NONE}>Sem objetivo</SelectItem>
              {HOUSEHOLD_OBJECTIVES.map((o) => (
                <SelectItem key={o} value={o}>
                  {o}
                </SelectItem>
              ))}
              {customObjective && <SelectItem value={customObjective}>{customObjective}</SelectItem>}
            </SelectContent>
          </Select>
        </div>
      </div>

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onCancel} className="min-h-11">
          Cancelar
        </Button>
        <Button type="submit" disabled={!canSave} className="min-h-11 gap-1.5">
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          {resident ? 'Guardar alterações' : 'Adicionar'}
        </Button>
      </DialogFooter>
    </form>
  )
}

// ---------- Painel principal ----------

function FamilyPanel({ user, household, onLogout }: { user: UserDTO; household: HouseholdDTO; onLogout: () => void }) {
  const { setUser, setHousehold, setView, refresh } = useAppStore()
  const { toast } = useToast()

  // Perfil
  const [profileName, setProfileName] = useState(user.name ?? '')
  const [savingProfile, setSavingProfile] = useState(false)

  // A Casa
  const [hhName, setHhName] = useState(household.name)
  const [hhComposition, setHhComposition] = useState<string>(household.composition)
  const [hhObjective, setHhObjective] = useState<string | null>(household.objective ?? null)
  const [savingHousehold, setSavingHousehold] = useState(false)

  // Componentes da casa
  const [resDialogOpen, setResDialogOpen] = useState(false)
  const [resDialogTarget, setResDialogTarget] = useState<ResidentDTO | null>(null)
  const [removeTarget, setRemoveTarget] = useState<ResidentDTO | null>(null)
  const [removing, setRemoving] = useState(false)

  // Alimentação
  const [dietResidentId, setDietResidentId] = useState<string | null>(null)
  const activeResident = household.residents.find((r) => r.id === dietResidentId) ?? household.residents[0] ?? null

  // (planos ocultos — plataforma participativa, apenas funcionalidades)

  const compositionLabel =
    HOUSEHOLD_COMPOSITIONS.find((c) => c.id === household.composition)?.label ?? household.composition

  const householdChanged =
    hhName.trim() !== household.name ||
    hhComposition !== household.composition ||
    (hhObjective ?? null) !== (household.objective ?? null)

  const profileChanged = profileName.trim() !== (user.name ?? '')

  async function saveProfile() {
    const name = profileName.trim()
    if (name.length < 2) return
    setSavingProfile(true)
    try {
      const res = await api.patch<{ user: UserDTO }>('/api/profile', { userId: user.id, name })
      setUser(res.user)
      toast({ title: 'Perfil atualizado', description: 'O teu nome foi guardado com sucesso.' })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao atualizar perfil', variant: 'destructive' })
    } finally {
      setSavingProfile(false)
    }
  }

  async function saveHousehold() {
    if (!householdChanged || hhName.trim().length < 2) return
    setSavingHousehold(true)
    try {
      const res = await api.patch<{ household: HouseholdDTO }>('/api/household', {
        householdId: household.id,
        name: hhName.trim(),
        composition: hhComposition,
        objective: hhObjective,
      })
      setHousehold(res.household)
      refresh()
      toast({ title: 'Casa atualizada', description: 'Nome, composição e objetivo guardados com sucesso.' })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao atualizar a casa', variant: 'destructive' })
    } finally {
      setSavingHousehold(false)
    }
  }

  function handleResidentSaved(resident: ResidentDTO, created: boolean) {
    setHousehold({
      ...household,
      residents: created
        ? [...household.residents, resident]
        : household.residents.map((r) => (r.id === resident.id ? resident : r)),
    })
    refresh()
    setResDialogOpen(false)
    setResDialogTarget(null)
    toast({
      title: created ? 'Componente adicionado' : 'Componente atualizado',
      description: created ? `${resident.name} foi adicionado à casa.` : `Os dados de ${resident.name} foram guardados.`,
    })
  }

  async function confirmRemove() {
    if (!removeTarget || removing) return
    const target = removeTarget
    setRemoving(true)
    try {
      await api.delete<{ ok: true }>(`/api/residents/${target.id}`)
      setHousehold({ ...household, residents: household.residents.filter((r) => r.id !== target.id) })
      refresh()
      toast({
        title: 'Componente removido',
        description: `${target.name} e os respetivos dados alimentares foram removidos.`,
      })
      setRemoveTarget(null)
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao remover componente', variant: 'destructive' })
    } finally {
      setRemoving(false)
    }
  }

  function handleDietSaved(resident: ResidentDTO) {
    setHousehold({
      ...household,
      residents: household.residents.map((r) => (r.id === resident.id ? resident : r)),
    })
    refresh()
    toast({
      title: 'Perfil alimentar guardado',
      description: `As preferências de ${resident.name} foram atualizadas. As sugestões IA serão ajustadas.`,
    })
  }

  function openResidentDialog(target: ResidentDTO | null) {
    setResDialogTarget(target)
    setResDialogOpen(true)
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6">
      {/* Cabeçalho */}
      <div className="flex items-start gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          <Users className="size-5" />
        </span>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Painel da Família</h2>
          <p className="text-muted-foreground">Perfil, componentes da casa e perfil alimentar geridos num só lugar</p>
        </div>
      </div>

      <Tabs defaultValue="perfil" className="gap-4">
        <TabsList className="h-auto w-full grid-cols-5">
          <TabsTrigger value="perfil" className="min-h-11 px-1 text-xs sm:px-2 sm:text-sm">
            Perfil
          </TabsTrigger>
          <TabsTrigger value="casa" className="min-h-11 px-1 text-xs sm:px-2 sm:text-sm">
            A Casa
          </TabsTrigger>
          <TabsTrigger value="componentes" className="min-h-11 px-1 text-xs sm:px-2 sm:text-sm">
            Componentes
          </TabsTrigger>
          <TabsTrigger value="alimentacao" className="min-h-11 px-1 text-xs sm:px-2 sm:text-sm">
            Alimentação
          </TabsTrigger>
          <TabsTrigger value="fidelizacao" className="min-h-11 px-1 text-xs sm:px-2 sm:text-sm">
            Fidelização
          </TabsTrigger>
        </TabsList>

        {/* Tab 1 — Perfil */}
        <TabsContent value="perfil">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="size-4.5 text-emerald-600 dark:text-emerald-400" /> O teu perfil
              </CardTitle>
              <CardDescription>Identidade e dados de acesso da tua conta MercaTool AI.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0 md:p-6 md:pt-0">
              <div className="flex items-center gap-4">
                <Avatar className="size-14 border">
                  {user.image && <AvatarImage src={user.image} alt={`Foto de ${user.name ?? user.email}`} />}
                  <AvatarFallback className="bg-emerald-100 text-lg font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    {initialOf(user.name ?? user.email)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-1">
                  <p className="truncate font-semibold">{user.name ?? 'Sem nome definido'}</p>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Mail className="size-3.5 shrink-0" />
                    <span className="truncate">{user.email}</span>
                  </p>
                  <Badge variant="outline" className="w-fit gap-1">
                    <ShieldCheck className="size-3" /> {user.provider === 'google' ? 'Google' : 'Email'}
                  </Badge>
                </div>
              </div>
              <Separator />
              <div className="space-y-2">
                <Label htmlFor="profile-name">Nome</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="profile-name"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="O teu nome"
                    maxLength={80}
                    className="min-h-11 sm:flex-1"
                  />
                  <Button
                    onClick={() => void saveProfile()}
                    disabled={savingProfile || profileName.trim().length < 2 || !profileChanged}
                    className="min-h-11 gap-1.5"
                  >
                    {savingProfile ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Guardar
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Mínimo de 2 caracteres. O email não pode ser alterado.</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2 — A Casa */}
        <TabsContent value="casa">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <House className="size-4.5 text-emerald-600 dark:text-emerald-400" /> A Casa
              </CardTitle>
              <CardDescription>Nome, composição e objetivo do teu agregado familiar.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 p-4 pt-0 md:p-6 md:pt-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="gap-1">
                  <Users className="size-3" /> {household.residents.length} componente
                  {household.residents.length === 1 ? '' : 's'}
                </Badge>
                <Badge variant="outline">{compositionLabel}</Badge>
                {household.objective && (
                  <Badge variant="outline" className="gap-1">
                    <Target className="size-3" /> {household.objective}
                  </Badge>
                )}
              </div>
              <Separator />
              <div className="space-y-2">
                <Label htmlFor="household-name">Nome da casa</Label>
                <Input
                  id="household-name"
                  value={hhName}
                  onChange={(e) => setHhName(e.target.value)}
                  placeholder="Ex.: Casa do João"
                  maxLength={80}
                  className="min-h-11"
                />
              </div>
              <div className="space-y-2">
                <Label>Composição</Label>
                <div className="flex flex-wrap gap-2">
                  {HOUSEHOLD_COMPOSITIONS.map((c) => {
                    const isSel = hhComposition === c.id
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={isSel}
                        onClick={() => setHhComposition(c.id)}
                        className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition-colors ${
                          isSel ? CHIP_STYLES.emerald.selected : CHIP_STYLES.emerald.idle
                        }`}
                      >
                        {isSel ? <Check className="size-3.5" /> : <Plus className="size-3.5 opacity-50" />}
                        {c.label}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Objetivo da casa</Label>
                <div className="flex flex-wrap gap-2">
                  {HOUSEHOLD_OBJECTIVES.map((o) => {
                    const isSel = hhObjective === o
                    return (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={isSel}
                        onClick={() => setHhObjective(o)}
                        className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition-colors ${
                          isSel ? CHIP_STYLES.emerald.selected : CHIP_STYLES.emerald.idle
                        }`}
                      >
                        {isSel ? <Check className="size-3.5" /> : <Plus className="size-3.5 opacity-50" />}
                        {o}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    aria-pressed={hhObjective === null}
                    onClick={() => setHhObjective(null)}
                    className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition-colors ${
                      hhObjective === null ? CHIP_STYLES.amber.selected : CHIP_STYLES.amber.idle
                    }`}
                  >
                    <X className="size-3.5 opacity-60" /> Sem objetivo
                  </button>
                </div>
              </div>
              <Separator />
              <div className="flex justify-end">
                <Button
                  onClick={() => void saveHousehold()}
                  disabled={savingHousehold || !householdChanged || hhName.trim().length < 2}
                  className="min-h-11 gap-1.5"
                >
                  {savingHousehold ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Guardar alterações
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3 — Componentes da Casa */}
        <TabsContent value="componentes">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <UserPlus className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Componentes da Casa
                  </CardTitle>
                  <CardDescription>Até 10 pessoas. Cada componente tem o seu perfil alimentar.</CardDescription>
                </div>
                <Button
                  onClick={() => openResidentDialog(null)}
                  disabled={household.residents.length >= 10}
                  className="min-h-11 gap-1.5"
                >
                  <Plus className="size-4" /> Adicionar componente
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
              {household.residents.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    <UserPlus className="size-5" />
                  </span>
                  <div>
                    <p className="font-medium">Sem componentes registados</p>
                    <p className="text-sm text-muted-foreground">
                      Adiciona quem vive na casa para personalizar as sugestões.
                    </p>
                  </div>
                  <Button onClick={() => openResidentDialog(null)} className="min-h-11 gap-1.5">
                    <Plus className="size-4" /> Adicionar componente
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {household.residents.map((r) => (
                    <ResidentCard
                      key={r.id}
                      resident={r}
                      onEdit={() => openResidentDialog(r)}
                      onRemove={() => setRemoveTarget(r)}
                    />
                  ))}
                </div>
              )}
              {household.residents.length >= 10 && (
                <p className="mt-3 text-xs text-muted-foreground">Limite máximo de 10 componentes atingido.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4 — Alimentação */}
        <TabsContent value="alimentacao">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Salad className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Perfil Alimentar
              </CardTitle>
              <CardDescription>
                Preferências, restrições, alergias e alimentos proibidos de cada componente.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 p-4 pt-0 md:p-6 md:pt-0">
              {household.residents.length > 1 && (
                <div className="space-y-2">
                  <Label>Componente</Label>
                  <div className="flex flex-wrap gap-2">
                    {household.residents.map((r) => {
                      const isSel = activeResident?.id === r.id
                      return (
                        <button
                          key={r.id}
                          type="button"
                          aria-pressed={isSel}
                          onClick={() => setDietResidentId(r.id)}
                          className={`flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors ${
                            isSel ? CHIP_STYLES.emerald.selected : CHIP_STYLES.emerald.idle
                          }`}
                        >
                          <span
                            className={`flex size-5 items-center justify-center rounded-full text-[10px] font-semibold ${
                              isSel
                                ? 'bg-white/25 text-white'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            }`}
                          >
                            {initialOf(r.name)}
                          </span>
                          {r.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {activeResident ? (
                <DietPanel key={activeResident.id} resident={activeResident} onSaved={handleDietSaved} />
              ) : (
                <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Adiciona componentes da casa no separador Componentes para configurar o perfil alimentar.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        {/* Tab 5 — Fidelização (cartões de mercados — sincronização numa nova fase) */}
        <TabsContent value="fidelizacao">
          <LoyaltyTab householdId={household.id} />
        </TabsContent>
      </Tabs>

      {/* Sessão */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Sessão
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 p-4 pt-0 md:p-6 md:pt-0">
          <p className="text-sm">
            <span className="text-muted-foreground">Email: </span>
            <span className="font-medium">{user.email}</span>
          </p>
          <p className="text-sm">
            <span className="text-muted-foreground">Método de acesso: </span>
            <span className="font-medium">{user.provider === 'google' ? 'Google' : 'Email'}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={onLogout} className="gap-1.5">
              <LogOut className="size-4" /> Terminar Sessão
            </Button>
            {/* Painel Administrativo — apenas para contas admin (RBAC) */}
            {user.role === 'admin' ? (
              <Button variant="ghost" size="sm" onClick={() => setView('admin')} className="gap-1.5">
                <ShieldCheck className="size-4" /> Painel Administrativo
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Dialog criar/editar componente */}
      <Dialog
        open={resDialogOpen}
        onOpenChange={(o) => {
          setResDialogOpen(o)
          if (!o) setResDialogTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          {resDialogOpen && (
            <ResidentForm
              key={resDialogTarget?.id ?? 'novo'}
              resident={resDialogTarget}
              householdId={household.id}
              onDone={handleResidentSaved}
              onCancel={() => setResDialogOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog de confirmação de remoção */}
      <AlertDialog open={removeTarget !== null} onOpenChange={(o) => !o && setRemoveTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover {removeTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Os dados alimentares também serão removidos. As sugestões IA e as listas de compras deixarão de considerar
              este componente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={removing}
              onClick={(e) => {
                e.preventDefault()
                void confirmRemove()
              }}
              className="min-h-11 gap-1.5 bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600/40 dark:bg-red-600 dark:hover:bg-red-700"
            >
              {removing ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export function SettingsView({ onLogout }: { onLogout: () => void }) {
  const { user, household } = useAppStore()
  // O page.tsx só renderiza esta vista com sessão e agregado ativos
  if (!user || !household) return null
  return <FamilyPanel user={user} household={household} onLogout={onLogout} />
}
