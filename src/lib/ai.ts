// ============================================================================
// Wrapper de IA (apenas backend) — MercaTool AI
//
// Dois providers, escolha automática:
//   1. API compatível com OpenAI (produção: Vercel/Cloudflare) — usada sempre
//      que OPENAI_API_KEY estiver definida. Funciona com OpenAI, Azure OpenAI,
//      Groq, OpenRouter, Together, etc. (base URL configurável).
//   2. SDK z-ai-web-dev-sdk (sandbox de desenvolvimento) — fallback sem
//      configuração, mantido para o ambiente de desenvolvimento local.
//
// Se nenhuma das vias responder, as funções devolvem null (as rotas fazem
// degradação elegante — sem 500 por falha de IA).
// ============================================================================

type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

type OpenAiMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string | ContentPart[]
}

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || ''
const OPENAI_BASE_URL = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '')
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini'
const OPENAI_VISION_MODEL = process.env.OPENAI_VISION_MODEL || OPENAI_MODEL
const REQUEST_TIMEOUT_MS = 45_000

async function openAiChat(messages: OpenAiMessage[], model: string): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify({ model, messages }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!res.ok) {
        console.error('[ai] OpenAI HTTP', res.status, await res.text().catch(() => ''))
        throw new Error(`HTTP ${res.status}`)
      }
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
      const content = data.choices?.[0]?.message?.content
      if (content && content.trim().length > 0) return content
    } catch (e) {
      console.error('[ai] erro OpenAI (tentativa', attempt + 1, '):', e instanceof Error ? e.message : e)
      if (attempt === 0) await new Promise((r) => setTimeout(r, 800))
    }
  }
  return null
}

export type LlmMessage = { role: 'user' | 'assistant'; content: string }

export async function llm(messages: LlmMessage[]): Promise<string | null> {
  // Produção (ou qualquer ambiente com OPENAI_API_KEY): API compatível OpenAI
  if (OPENAI_API_KEY) {
    return openAiChat(
      [{ role: 'system', content: 'Responde sempre em português de Portugal.' }, ...messages],
      OPENAI_MODEL,
    )
  }

  // Sandbox: SDK z-ai
  const ZAI = (await import('z-ai-web-dev-sdk')).default
  let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (!zaiInstance) zaiInstance = await ZAI.create()
      const completion = await zaiInstance.chat.completions.create({
        messages,
        thinking: { type: 'disabled' },
      })
      const content = completion.choices[0]?.message?.content
      if (content && content.trim().length > 0) return content
    } catch (e) {
      console.error('[ai] erro LLM (tentativa', attempt + 1, '):', e instanceof Error ? e.message : e)
      if (attempt === 0) await new Promise((r) => setTimeout(r, 800))
    }
  }
  return null
}

// Visão (OCR de talões, foto de produto) — recebe data URL base64
export async function vision(prompt: string, imageDataUrl: string): Promise<string | null> {
  // Produção: API compatível OpenAI (formato de content parts idêntico)
  if (OPENAI_API_KEY) {
    return openAiChat(
      [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        },
      ],
      OPENAI_VISION_MODEL,
    )
  }

  // Sandbox: SDK z-ai
  const ZAI = (await import('z-ai-web-dev-sdk')).default
  let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (!zaiInstance) zaiInstance = await ZAI.create()
      const completion = await zaiInstance.chat.completions.createVision({
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
        thinking: { type: 'disabled' },
      })
      const content = completion.choices[0]?.message?.content
      if (content && content.trim().length > 0) return content
    } catch (e) {
      console.error('[ai] erro VLM (tentativa', attempt + 1, '):', e instanceof Error ? e.message : e)
      if (attempt === 0) await new Promise((r) => setTimeout(r, 800))
    }
  }
  return null
}

// Normaliza texto para comparação (sem acentos, minúsculas, sem ruído)
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

// Extrai o primeiro objeto/array JSON válido de uma resposta LLM
export function extractJson<T>(text: string): T | null {
  const unfenced = text.replace(/```(?:json)?/gi, '')
  const starts = ['{', '['].map((ch) => unfenced.indexOf(ch)).filter((i) => i >= 0)
  if (starts.length === 0) return null
  const start = Math.min(...starts)
  const openChar = unfenced[start]
  const closeChar = openChar === '{' ? '}' : ']'
  const end = unfenced.lastIndexOf(closeChar)
  if (end <= start) return null
  try {
    return JSON.parse(unfenced.slice(start, end + 1)) as T
  } catch {
    return null
  }
}
