'use client'

// Wizard Inteligente de Onboarding — 6 passos (especificação MercaTool)
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { useToast } from '@/hooks/use-toast'
import { api } from '@/lib/api'
import type { HouseholdDTO, UserDTO } from '@/lib/types'
import {
  Users,
  UserPlus,
  Heart,
  ShieldAlert,
  Ban,
  Target,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Sparkles,
  Check,
  X,
} from 'lucide-react'

interface OnboardingViewProps {
  email: string
  name: string
  onDone: (user: UserDTO, household: HouseholdDTO) => void
}

const COMPOSITIONS = [
  { id: 'sozinho', label: 'Vivo sozinho' },
  { id: 'casal', label: 'Casal' },
  { id: 'casal+filhos', label: 'Casal + Filhos' },
  { id: 'familia', label: 'Família' },
  { id: 'outro', label: 'Outro' },
]

const PREFERENCES = ['Portuguesa', 'Mediterrânica', 'Italiana', 'Brasileira', 'Asiática', 'Mexicana', 'Vegetariana', 'Vegana']
const ALLERGIES = ['Marisco', 'Amendoim', 'Lactose', 'Glúten', 'Frutos secos', 'Ovos']
const RESTRICTIONS = ['Sem lactose', 'Sem glúten', 'Diabético', 'Hipertensão', 'Vegano', 'Vegetariano', 'Keto', 'Paleo', 'Kosher', 'Halal']
const OBJECTIVES = ['Poupar dinheiro', 'Comer saudável', 'Emagrecer', 'Ganhar massa muscular', 'Reduzir desperdício', 'Organizar compras']

interface ResidentForm {
  name: string
  age: string
  height: string
  weight: string
}

function Chip({
  label,
  selected,
  onToggle,
}: {
  label: string
  selected: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className={`flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors ${
        selected
          ? 'border-emerald-600 bg-emerald-600 text-white'
          : 'bg-background text-foreground hover:border-emerald-400'
      }`}
    >
      {selected ? <Check className="size-4" /> : <Plus className="size-4 opacity-50" />}
      {label}
    </button>
  )
}

export function OnboardingView({ email, name, onDone }: OnboardingViewProps) {
  const { toast } = useToast()
  const [step, setStep] = useState(1)
  const [submitting, setSubmitting] = useState(false)

  const [composition, setComposition] = useState<string | null>(null)
  const [residentsCount, setResidentsCount] = useState(2)
  const [residents, setResidents] = useState<ResidentForm[]>([
    { name: name || '', age: '', height: '', weight: '' },
    { name: '', age: '', height: '', weight: '' },
  ])
  const [preferences, setPreferences] = useState<string[]>(['Portuguesa'])
  const [allergies, setAllergies] = useState<string[]>([])
  const [restrictions, setRestrictions] = useState<string[]>([])
  const [bannedFoods, setBannedFoods] = useState<string[]>([])
  const [bannedInput, setBannedInput] = useState('')
  const [objective, setObjective] = useState<string | null>(null)

  function syncResidentsCount(count: number) {
    const c = Math.max(1, Math.min(8, count))
    setResidentsCount(c)
    setResidents((prev) => {
      const next = [...prev]
      while (next.length < c) next.push({ name: '', age: '', height: '', weight: '' })
      return next.slice(0, c)
    })
  }

  function toggle(list: string[], setList: (v: string[]) => void, item: string) {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item])
  }

  function addBanned() {
    const t = bannedInput.trim()
    if (t && !bannedFoods.includes(t)) setBannedFoods([...bannedFoods, t])
    setBannedInput('')
  }

  const summary = useMemo(
    () => [
      `${residentsCount} ${residentsCount === 1 ? 'pessoa' : 'pessoas'} em casa`,
      preferences.length > 0 ? `Cozinha: ${preferences.slice(0, 3).join(', ')}` : null,
      allergies.length > 0 ? `Sem ${allergies.join(', ').toLowerCase()}` : null,
      restrictions.length > 0 ? restrictions.join(', ') : null,
      bannedFoods.length > 0 ? `Proibidos: ${bannedFoods.join(', ')}` : null,
      objective ? `Foco: ${objective}` : null,
    ].filter(Boolean) as string[],
    [residentsCount, preferences, allergies, restrictions, bannedFoods, objective],
  )

  function validateStep(): string | null {
    if (step === 1 && !composition) return 'Escolhe a composição da casa'
    if (step === 2) {
      const filled = residents.slice(0, residentsCount).every((r) => r.name.trim().length > 0)
      if (!filled) return 'Indica o nome de todos os residentes'
    }
    if (step === 6 && !objective) return 'Escolhe o principal objetivo'
    return null
  }

  function next() {
    const err = validateStep()
    if (err) {
      toast({ title: 'Falta um passo', description: err, variant: 'destructive' })
      return
    }
    setStep((s) => Math.min(6, s + 1))
  }

  async function submit() {
    const err = validateStep()
    if (err) {
      toast({ title: 'Falta um passo', description: err, variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const res = await api.post<{ user: UserDTO; household: HouseholdDTO }>('/api/onboarding', {
        email,
        name,
        householdName: name ? `Casa ${name === name.split(' ')[0] ? 'do ' + name.split(' ')[0] : 'de ' + name.split(' ')[0]}` : 'A minha casa',
        composition: composition ?? 'familia',
        objective: objective ?? '',
        residents: residents.slice(0, residentsCount).map((r) => ({
          name: r.name.trim(),
          age: r.age ? Number(r.age) : null,
          height: r.height ? Number(r.height) : null,
          weight: r.weight ? Number(r.weight) : null,
          preferences,
          allergies,
          restrictions,
          bannedFoods,
          objective: objective ?? undefined,
        })),
      })
      toast({
        title: 'Perfil IA criado',
        description: 'A IA já está a adaptar receitas, quantidades e compras à tua casa.',
      })
      onDone(res.user, res.household)
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Não foi possível criar o perfil',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const stepTitles = [
    { icon: Users, title: 'Composição da Casa', sub: 'Quem vive nesta casa?' },
    { icon: UserPlus, title: 'Residentes', sub: 'Perfil individual de cada pessoa' },
    { icon: Heart, title: 'Preferências', sub: 'Selecione os estilos preferidos' },
    { icon: ShieldAlert, title: 'Restrições', sub: 'Alergias e restrições alimentares' },
    { icon: Ban, title: 'Alimentos Proibidos', sub: 'O que nunca deve entrar em casa' },
    { icon: Target, title: 'Objetivo', sub: 'Qual o principal objetivo?' },
  ]

  const CurrentIcon = stepTitles[step - 1].icon

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-emerald-50/60 to-background dark:from-emerald-950/20">
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10">
        {/* Cabeçalho do wizard */}
        <div className="mb-6">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span className="font-medium">Passo {step} de 6</span>
            <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <Sparkles className="size-3.5" /> Onboarding IA
            </span>
          </div>
          <Progress value={(step / 6) * 100} className="mt-2 h-1.5" />
        </div>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-6 md:p-8">
            <div className="mb-6 flex items-start gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                <CurrentIcon className="size-5" />
              </span>
              <div>
                <h1 className="text-xl font-bold tracking-tight">{stepTitles[step - 1].title}</h1>
                <p className="text-sm text-muted-foreground">{stepTitles[step - 1].sub}</p>
              </div>
            </div>

            {/* Passo 1 — Composição */}
            {step === 1 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {COMPOSITIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setComposition(c.id)}
                      aria-pressed={composition === c.id}
                      className={`flex min-h-11 items-center justify-between rounded-xl border px-4 py-2.5 text-sm transition-colors ${
                        composition === c.id
                          ? 'border-emerald-600 bg-emerald-50 font-medium text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'hover:border-emerald-300'
                      }`}
                    >
                      {c.label}
                      {composition === c.id && <Check className="size-4 text-emerald-600" />}
                    </button>
                  ))}
                </div>
                <div>
                  <Label className="mb-2">Número de residentes</Label>
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-11"
                      onClick={() => syncResidentsCount(residentsCount - 1)}
                      aria-label="Menos um residente"
                    >
                      <Minus className="size-4" />
                    </Button>
                    <span className="w-10 text-center text-2xl font-bold">{residentsCount}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-11"
                      onClick={() => syncResidentsCount(residentsCount + 1)}
                      aria-label="Mais um residente"
                    >
                      <Plus className="size-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Passo 2 — Residentes */}
            {step === 2 && (
              <div className="space-y-4">
                {residents.slice(0, residentsCount).map((r, i) => (
                  <div key={i} className="rounded-xl border p-4">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Residente {i + 1}
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2 space-y-1.5">
                        <Label htmlFor={`res-name-${i}`}>Nome</Label>
                        <Input
                          id={`res-name-${i}`}
                          value={r.name}
                          placeholder={i === 0 ? name || 'O teu nome' : 'Nome'}
                          onChange={(e) =>
                            setResidents((prev) => prev.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`res-age-${i}`}>Idade</Label>
                        <Input
                          id={`res-age-${i}`}
                          type="number"
                          min="0"
                          max="120"
                          inputMode="numeric"
                          value={r.age}
                          onChange={(e) =>
                            setResidents((prev) => prev.map((p, j) => (j === i ? { ...p, age: e.target.value } : p)))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`res-height-${i}`}>Altura (cm)</Label>
                        <Input
                          id={`res-height-${i}`}
                          type="number"
                          min="50"
                          max="250"
                          inputMode="numeric"
                          value={r.height}
                          onChange={(e) =>
                            setResidents((prev) => prev.map((p, j) => (j === i ? { ...p, height: e.target.value } : p)))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`res-weight-${i}`}>Peso (kg)</Label>
                        <Input
                          id={`res-weight-${i}`}
                          type="number"
                          min="1"
                          max="300"
                          inputMode="decimal"
                          value={r.weight}
                          onChange={(e) =>
                            setResidents((prev) => prev.map((p, j) => (j === i ? { ...p, weight: e.target.value } : p)))
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Passo 3 — Preferências */}
            {step === 3 && (
              <div className="flex flex-wrap gap-2">
                {PREFERENCES.map((p) => (
                  <Chip key={p} label={p} selected={preferences.includes(p)} onToggle={() => toggle(preferences, setPreferences, p)} />
                ))}
              </div>
            )}

            {/* Passo 4 — Restrições */}
            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <Label className="mb-2">Alergias</Label>
                  <div className="flex flex-wrap gap-2">
                    {ALLERGIES.map((a) => (
                      <Chip key={a} label={a} selected={allergies.includes(a)} onToggle={() => toggle(allergies, setAllergies, a)} />
                    ))}
                  </div>
                </div>
                <div>
                  <Label className="mb-2">Restrições</Label>
                  <div className="flex flex-wrap gap-2">
                    {RESTRICTIONS.map((r) => (
                      <Chip
                        key={r}
                        label={r}
                        selected={restrictions.includes(r)}
                        onToggle={() => toggle(restrictions, setRestrictions, r)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Passo 5 — Alimentos proibidos */}
            {step === 5 && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    value={bannedInput}
                    onChange={(e) => setBannedInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addBanned()
                      }
                    }}
                    placeholder="Ex.: Pimento, Coentros, Marisco..."
                    aria-label="Alimento proibido"
                  />
                  <Button type="button" variant="outline" onClick={addBanned} className="gap-1.5">
                    <Plus className="size-4" /> Adicionar
                  </Button>
                </div>
                {bannedFoods.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {bannedFoods.map((f) => (
                      <Badge key={f} variant="secondary" className="gap-1.5 py-1.5 pl-3 pr-1.5">
                        {f}
                        <button
                          type="button"
                          onClick={() => setBannedFoods(bannedFoods.filter((b) => b !== f))}
                          aria-label={`Remover ${f}`}
                          className="rounded-full p-1 hover:bg-muted"
                        >
                          <X className="size-3.5" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Passo 6 — Objetivo + Resultado */}
            {step === 6 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {OBJECTIVES.map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setObjective(o)}
                      aria-pressed={objective === o}
                      className={`flex min-h-11 items-center justify-between rounded-xl border px-4 py-2.5 text-sm transition-colors ${
                        objective === o
                          ? 'border-emerald-600 bg-emerald-50 font-medium text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'hover:border-emerald-300'
                      }`}
                    >
                      {o}
                      {objective === o && <Check className="size-4 text-emerald-600" />}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                    <Sparkles className="size-4" /> Perfil IA
                  </p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {summary.map((s) => (
                      <li key={s} className="flex items-center gap-2 text-muted-foreground">
                        <Check className="size-3.5 text-emerald-600" /> {s}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-muted-foreground">
                    A IA irá adaptar: receitas, quantidades, compras e promoções.
                  </p>
                </div>
              </div>
            )}

            {/* Navegação */}
            <div className="mt-8 flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1} className="gap-1.5">
                <ChevronLeft className="size-4" /> Anterior
              </Button>
              {step < 6 ? (
                <Button onClick={next} className="gap-1.5">
                  Próximo <ChevronRight className="size-4" />
                </Button>
              ) : (
                <Button onClick={submit} disabled={submitting} className="gap-1.5">
                  {submitting ? 'A criar perfil...' : 'Entrar'}
                  {!submitting && <ChevronRight className="size-4" />}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Conta: <span className="font-medium text-foreground">{email}</span>
        </p>
      </main>
    </div>
  )
}
