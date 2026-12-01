'use client'

// Ecrã de boas-vindas (landing) — min-h-screen flex flex-col com footer colado ao fundo
// Sem planos: apresenta apenas as funcionalidades da plataforma.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { api } from '@/lib/api'
import type { HouseholdDTO, UserDTO } from '@/lib/types'
import {
  ShoppingBasket,
  Sparkles,
  Refrigerator,
  UtensilsCrossed,
  ClipboardList,
  Bot,
  ScanLine,
  TrendingUp,
  Play,
  Check,
  ChevronRight,
  Clock,
} from 'lucide-react'
import { GoogleIcon } from '@/components/mercatool/google-icon'

interface LandingViewProps {
  onLoginOpen: () => void
  onRegisterOpen: () => void
  onGoogleOpen: () => void
}

interface FeatureSeed {
  icon: typeof Refrigerator
  title: string
  text: string
  phase2?: boolean
}

const FEATURES: FeatureSeed[] = [
  {
    icon: Refrigerator,
    title: 'Inventário inteligente',
    text: 'Regista o stock da casa com validades e localização. Barcode e faturas chegaram na Fase 2.',
  },
  {
    icon: UtensilsCrossed,
    title: 'Refeições com IA',
    text: 'A IA sugere receitas com o que já tens em casa, respeitando alergias e preferências.',
  },
  {
    icon: ClipboardList,
    title: 'Desconto automático',
    text: 'Ao concluir uma refeição, o stock é atualizado automaticamente — sem trabalho manual.',
    phase2: true,
  },
  {
    icon: Sparkles,
    title: 'Listas automáticas',
    text: 'Previsão de compras baseada nos teus hábitos: a IA aprende quanto consomes por semana.',
  },
  {
    icon: ScanLine,
    title: 'Faturas por imagem',
    text: 'Fotografa o talão e a IA lê os produtos, quantidades e preços — o histórico de compras constrói-se sozinho.',
  },
  {
    icon: Bot,
    title: 'Assistente IA',
    text: 'Pergunta o que queres à tua assistente alimentar: o que vai acabar, quanto gastaste, o que cozinhar hoje.',
  },
  {
    icon: TrendingUp,
    title: 'Estatísticas e desperdício',
    text: 'Acompanha a poupança, o desperdício evitado e os produtos mais consumidos.',
  },
]

// Pipeline do produto — funcionalidades em 4 passos (sem planos, sem preços)
const PIPELINE = [
  {
    step: '1',
    title: 'Captura',
    text: 'Digitaliza códigos EAN ou fotografa faturas: os produtos entram sozinhos no sistema.',
  },
  {
    step: '2',
    title: 'Inventário',
    text: 'O stock da casa fica organizado por local, com validades e consumos automáticos.',
  },
  {
    step: '3',
    title: 'Previsão',
    text: 'A IA prevê o que vai acabar, quando comprar e o que cozinhar antes de desperdiçar.',
  },
  {
    step: '4',
    title: 'Poupança',
    text: 'Listas de compras inteligentes e estatísticas mostram onde o teu dinheiro vai.',
  },
]

export function LandingView({ onLoginOpen, onRegisterOpen, onGoogleOpen }: LandingViewProps) {
  const { setUser, setHousehold } = useAppStore()
  const { toast } = useToast()
  const [demoLoading, setDemoLoading] = useState(false)

  async function startDemo() {
    setDemoLoading(true)
    try {
      const res = await api.post<{ user: UserDTO; household: HouseholdDTO }>('/api/demo')
      setUser(res.user)
      setHousehold(res.household)
      toast({ title: 'Bem-vindo à demonstração', description: 'Dados de exemplo carregados com produtos, stock e histórico.' })
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Não foi possível carregar a demo',
        variant: 'destructive',
      })
    } finally {
      setDemoLoading(false)
    }
  }

  function socialSoon(provider: string) {
    toast({
      title: `${provider} em breve`,
      description: 'Outros fornecedores sociais chegam numa fase posterior. Usa Google, email ou a demonstração.',
    })
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ShoppingBasket className="size-5" />
            </span>
            <div className="leading-tight">
              <p className="font-bold tracking-tight">MercaTool AI</p>
              <p className="text-[11px] text-muted-foreground">MVP 1.0 — Portugal</p>
            </div>
          </div>
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex" aria-label="Navegação principal">
            <a href="#funcionalidades" className="transition-colors hover:text-foreground">
              Funcionalidades
            </a>
            <a href="#como-funciona" className="transition-colors hover:text-foreground">
              Como funciona
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onLoginOpen}>
              Entrar
            </Button>
            <Button size="sm" onClick={onRegisterOpen}>
              Criar Conta
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="border-b bg-gradient-to-b from-emerald-50/70 to-background dark:from-emerald-950/30">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 md:grid-cols-2 md:items-center md:py-24">
            <div>
              <Badge className="mb-4 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                <Sparkles className="mr-1 size-3" /> Sistema preditivo de abastecimento alimentar
              </Badge>
              <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
                Gestão inteligente da <span className="text-emerald-600 dark:text-emerald-400">despensa</span>
              </h1>
              <p className="mt-4 text-lg text-muted-foreground">Saiba o que tem. Saiba o que cozinhar. Saiba o que comprar.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button size="lg" onClick={onRegisterOpen} className="gap-2">
                  Criar Conta <ChevronRight className="size-4" />
                </Button>
                <Button size="lg" variant="outline" onClick={onLoginOpen}>
                  Iniciar Sessão
                </Button>
                <Button size="lg" variant="secondary" onClick={startDemo} disabled={demoLoading} className="gap-2">
                  <Play className="size-4" />
                  {demoLoading ? 'A carregar...' : 'Experimentar Demo'}
                </Button>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">Continuar com:</span>
                <Button variant="outline" size="sm" onClick={onGoogleOpen} className="gap-2">
                  <GoogleIcon className="size-4" /> Google
                </Button>
                {['Microsoft', 'Apple'].map((p) => (
                  <Button key={p} variant="outline" size="sm" onClick={() => socialSoon(p)}>
                    {p}
                  </Button>
                ))}
              </div>
            </div>

            <Card className="border-2 border-emerald-100 shadow-lg dark:border-emerald-900/40">
              <CardContent className="p-6">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sugestão do dia</p>
                <h3 className="mt-1 text-xl font-bold">Frango Grelhado com Arroz e Brócolos</h3>
                <p className="mt-1 text-sm text-muted-foreground">Com base no teu stock atual — tens 100% dos ingredientes.</p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: 'Produtos', value: '102' },
                    { label: 'A expirar', value: '5' },
                    { label: 'Poupança', value: '56€' },
                  ].map((s) => (
                    <div key={s.label} className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/40">
                      <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{s.value}</p>
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                    </div>
                  ))}
                </div>
                <ul className="mt-4 space-y-2 text-sm">
                  {[
                    { t: 'Desconto automático de ingredientes', phase2: true },
                    { t: 'Lista de compras gerada pela IA', phase2: false },
                    { t: 'Preços nos 8 supermercados', phase2: false },
                  ].map(({ t, phase2 }) => (
                    <li key={t} className="flex items-center gap-2">
                      <Check className="size-4 text-emerald-600" /> {t}
                      {phase2 && (
                        <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                          2.ª fase
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Funcionalidades */}
        <section id="funcionalidades" className="border-b py-16">
          <div className="mx-auto w-full max-w-6xl px-4">
            <h2 className="text-center text-3xl font-bold tracking-tight">Tudo o que a tua despensa precisa</h2>
            <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">
              O MercaTool não é apenas um gestor de despensa — é um sistema preditivo que se adapta aos hábitos da família.
            </p>
            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <Card
                  key={f.title}
                  className={
                    f.phase2
                      ? 'border-amber-300/70 transition-shadow hover:shadow-md dark:border-amber-800/60'
                      : 'transition-shadow hover:shadow-md'
                  }
                >
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                        <f.icon className="size-5" />
                      </span>
                      {f.phase2 && (
                        <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                          Em breve
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 font-semibold">{f.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
                    {f.phase2 && (
                      <div
                        aria-live="polite"
                        className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        <Clock className="mt-0.5 size-4 shrink-0" />
                        <p>
                          <span className="font-semibold">Função prevista para a 2.ª fase do site.</span> O desconto
                          automático de ingredientes chega numa próxima atualização — fica atento.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Como funciona — pipeline de funcionalidades (sem planos) */}
        <section id="como-funciona" className="py-16">
          <div className="mx-auto w-full max-w-6xl px-4">
            <h2 className="text-center text-3xl font-bold tracking-tight">Como funciona</h2>
            <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">
              Da fatura à previsão de consumo: um copiloto doméstico de gestão alimentar em quatro passos.
            </p>
            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PIPELINE.map((p) => (
                <Card key={p.step} className="transition-shadow hover:shadow-md">
                  <CardContent className="p-6">
                    <span className="flex size-9 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
                      {p.step}
                    </span>
                    <h3 className="mt-3 font-semibold">{p.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-xl border bg-emerald-50/60 px-6 py-6 text-center dark:bg-emerald-950/20">
              <p className="font-semibold">Todas as funcionalidades disponíveis desde o primeiro dia</p>
              <p className="text-sm text-muted-foreground">
                Cria a tua conta gratuita, registas a tua casa e começas a usar o inventário, as refeições com IA, a
                leitura de faturas e as listas automáticas — tudo incluído.
              </p>
              <Button className="mt-1 gap-2" onClick={onRegisterOpen}>
                Criar Conta Grátis <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer colado ao fundo */}
      <footer className="mt-auto border-t bg-muted/40">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-sm text-muted-foreground sm:flex-row">
          <p className="flex items-center gap-1.5">
            <ShoppingBasket className="size-4 text-emerald-600" /> MercaTool AI — MVP 1.0
          </p>
          <p>Saber o que existe. Saber o que vai acabar. Saber onde comprar mais barato.</p>
        </div>
      </footer>
    </div>
  )
}
