'use client'

// Vista "Assistente IA" — chat com sugestões rápidas e histórico local

import * as React from 'react'
import { Bot, SendHorizontal } from 'lucide-react'

import ReactMarkdown from 'react-markdown'
import { api } from '@/lib/api'
import { useAppStore } from '@/lib/store'
import { toast } from '@/hooks/use-toast'
import type { ChatMessageDTO } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'

// Entrada local do chat: mensagem standard ou mensagem de sistema (erro)
interface ChatEntry extends ChatMessageDTO {
  system?: boolean
}

// As 6 perguntas de exemplo da especificação do Assistente IA Alimentar
const SUGESTOES: string[] = [
  'O que vai expirar esta semana?',
  'Quanto vou gastar no próximo mês?',
  'O que posso cozinhar hoje sem comprar nada?',
  'Que produto subiu mais de preço?',
  'O que devo comprar na próxima semana?',
  'Quanto desperdicei nos últimos 6 meses?',
]

const HISTORICO_MAX = 10

function greeting(nome: string | null): string {
  return `Olá${nome ? ` ${nome}` : ''}! Sou o teu assistente MercaTool. Posso sugerir refeições com o teu stock, avisar-te do que vai acabar e ajudar a poupar. O que procuras hoje?`
}

function SystemBubble({ message }: { message: string }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border bg-muted/60 p-3 md:p-4">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Bot className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="mt-0.5 text-sm text-muted-foreground">{message}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

function LoadingBubble() {
  return (
    <div className="flex justify-start">
      <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-muted px-4 py-3">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  )
}

export function AssistantView({ refreshKey }: { refreshKey: number }) {
  const { household, user, portalSettings } = useAppStore()
  const [messages, setMessages] = React.useState<ChatEntry[]>(() => [
    { role: 'assistant', content: greeting(user?.name ?? null) },
  ])
  const [input, setInput] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const chatRef = React.useRef<HTMLDivElement | null>(null)
  const inputRef = React.useRef<HTMLInputElement | null>(null)

  // Auto-scroll para a última mensagem (usa o viewport do ScrollArea para não mexer a página)
  React.useEffect(() => {
    const viewport = chatRef.current?.querySelector<HTMLDivElement>(
      '[data-slot="scroll-area-viewport"]'
    )
    if (viewport) viewport.scrollTop = viewport.scrollHeight
  }, [messages, loading])

  // refreshKey reservado para sincronização futura (ex.: plano alterado nas definições)
  void refreshKey

  async function send(text: string) {
    const trimmed = text.trim()
    if (!trimmed || loading) return
    if (!household) return

    // Histórico enviado à IA: mensagens anteriores sem a atual, máx. 10
    const history: ChatMessageDTO[] = messages
      .filter((m) => !m.system)
      .slice(-HISTORICO_MAX)
      .map((m) => ({ role: m.role, content: m.content }))

    setMessages((prev) => [...prev, { role: 'user', content: trimmed }])
    setInput('')
    setLoading(true)
    try {
      const res = await api.post<{ reply: string }>('/api/ai/chat', {
        householdId: household.id,
        message: trimmed,
        history,
      })
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }])
    } catch (err) {
      const e = err as Error & { code?: string; status?: number }
      if (e.code === 'AI_DISABLED' || e.status === 403) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: e.message || 'O assistente IA está temporariamente indisponível.',
            system: true,
          },
        ])
      } else {
        toast({
          title: 'Erro',
          description: e.message || 'Não foi possível obter resposta do assistente.',
          variant: 'destructive',
        })
      }
    } finally {
      setLoading(false)
      inputRef.current?.focus()
    }
  }

  if (!household) return null

  const aiDisabled = portalSettings?.aiAssistantEnabled === false

  if (aiDisabled) {
    return (
      <div className="flex flex-col gap-4 md:gap-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Assistente IA</h2>
          <p className="text-muted-foreground">
            Pergunta sobre o teu stock, refeições e como poupar no dia a dia.
          </p>
        </div>
        <Card className="gap-0 rounded-xl border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <Bot className="mt-0.5 size-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold text-amber-900">Assistente IA temporariamente desativado</p>
              <p className="mt-1 text-sm text-amber-800/90">
                O administrador do portal desativou este módulo de inteligência. As restantes
                funcionalidades (inventário, listas e comparador de preços) continuam disponíveis.
              </p>
            </div>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Assistente IA</h2>
        <p className="text-muted-foreground">
          Pergunta sobre o teu stock, refeições e como poupar no dia a dia.
        </p>
      </div>

      <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
        {/* Cabeçalho do chat */}
        <div className="flex items-center gap-3 border-b pb-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Bot className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">Assistente MercaTool</p>
            <p className="truncate text-xs text-muted-foreground">
              IA personalizada para a tua despensa
            </p>
          </div>
          <Badge className="border-transparent bg-emerald-100 text-emerald-700">Copilot</Badge>
        </div>

        {/* Área de mensagens */}
        <div ref={chatRef}>
          <ScrollArea className="h-[420px] md:h-[52vh]">
            <div className="flex flex-col gap-3 py-4 pr-3">
              {messages.map((msg, i) =>
                msg.system ? (
                  <SystemBubble key={i} message={msg.content} />
                ) : (
                  <div
                    key={i}
                    className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
                  >
                    <div
                      className={
                        msg.role === 'user'
                          ? 'max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-emerald-600 px-4 py-2.5 text-sm text-white'
                          : 'max-w-[85%] rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm'
                      }
                    >
                      {msg.role === 'assistant' ? (
                        <div className="[&_li]:ml-4 [&_li]:list-disc [&_ol_li]:list-decimal [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_strong]:font-semibold [&_ul]:mb-1.5 [&_ul:last-child]:mb-0 space-y-1">
                          <ReactMarkdown>{msg.content}</ReactMarkdown>
                        </div>
                      ) : (
                        msg.content
                      )}
                    </div>
                  </div>
                )
              )}
              {loading && <LoadingBubble />}
            </div>
          </ScrollArea>
        </div>

        {/* Sugestões + input */}
        <div className="border-t pt-4">
          <div className="flex flex-wrap gap-2">
            {SUGESTOES.map((s) => (
              <Button
                key={s}
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full text-xs"
                disabled={loading}
                onClick={() => send(s)}
              >
                {s}
              </Button>
            ))}
          </div>
          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(ev) => {
              ev.preventDefault()
              void send(input)
            }}
          >
            <Input
              ref={inputRef}
              value={input}
              onChange={(ev) => setInput(ev.target.value)}
              placeholder="Escreve a tua pergunta..."
              className="h-11 flex-1 rounded-xl"
              aria-label="Mensagem para o assistente"
              maxLength={500}
            />
            <Button
              type="submit"
              size="icon"
              className="size-11 shrink-0 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={loading || !input.trim()}
              aria-label="Enviar mensagem"
            >
              <SendHorizontal className="size-4" />
            </Button>
          </form>
        </div>
      </Card>
    </div>
  )
}
