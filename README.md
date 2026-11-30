# MercaTool AI

**Copilot doméstico de gestão alimentar** — ERP de alimentos para famílias em Portugal: inventário inteligente, previsão de consumo, controlo financeiro e recomendação automática de receitas.

## Funcionalidades

- **Inventário inteligente** — despensa, frigorífico e congelador com validade efetiva de consumo e data prevista de rutura
- **Lista de compras** — criação manual, semanal e a partir de receitas, com totalizador e deteção de promoções
- **Comparação de mercados** — preço por produto, carrinho ótimo e poupança estimada (Continente, Pingo Doce, Auchan, Mercadona, Lidl e outras)
- **Base de dados EAN Portugal** — catálogo de códigos de barras GS1 (prefixo 560) para digitalização e enriquecimento de produtos
- **Leitura de faturas por imagem** — fotografia do recibo impresso → OCR/vision → extração estruturada (produto, quantidade, preço, promoção) → confirmação e atualização do inventário
- **Assistente IA alimentar** — chat, insights de consumo e sugestão automática de receitas com base no inventário
- **Inteligência doméstica** — índices de eficiência, sustentabilidade e desperdício (0–100), histórico de consumo e gráfico de conhecimento do agregado
- **Planeamento de refeições** — plano semanal ligado à lista de compras e ao inventário
- **Painel admin** — gestão de utilizadores, mercados, catálogo EAN e definições do sistema (acesso restrito a administradores)

## Stack

| Camada | Tecnologia |
|---|---|
| App | Next.js 16 (App Router) + TypeScript |
| UI | Tailwind CSS 4 + shadcn/ui + Lucide |
| Dados | Prisma ORM — SQLite (dev/sandbox) · PostgreSQL (Neon) em produção |
| IA | API compatível com OpenAI (texto + visão) |
| Hosting | Vercel |
| Base de dados cloud | Neon |
| DNS/CDN/Storage | Cloudflare (DNS, R2 para imagens) |
| Runtime | Bun |

## Arranque rápido (local)

```bash
bun install
cp .env.example .env   # configurar DATABASE_URL (SQLite local ou Neon)
bun run db:sqlite      # criar schema na base de dados local
bun run db:seed        # dados de demonstração (utilizadores, mercados, receitas)
bun run db:seed:ean    # catálogo EAN Portugal
bun run dev            # http://localhost:3000
```

Contas de demonstração criadas pelo seed:

| Conta | Password | Papel |
|---|---|---|
| `demo@mercatool.pt` | (login demo) | utilizador |
| `admin@mercatool.pt` | `admin2024` | administrador |

## Scripts

| Comando | Descrição |
|---|---|
| `bun run dev` | servidor de desenvolvimento (porta 3000) |
| `bun run build` / `bun run start` | build e produção (`next start`) |
| `bun run lint` | ESLint |
| `bun run db:provider` | mostra o provider Prisma ativo (sqlite/postgresql) |
| `bun run db:sqlite` | alterna para SQLite e faz push do schema |
| `bun run db:pg` | alterna para PostgreSQL/Neon e faz push do schema |
| `bun run db:seed` | seed de demonstração |
| `bun run db:seed:ean` | seed do catálogo EAN PT (idempotente) |
| `bun run db:demo` | reset dos dados dinâmicos (mantém catálogos) |

## Deploy

O projeto está preparado para **GitHub + Vercel + Neon + Cloudflare** — guia passo-a-passo em [`docs/DEPLOY.md`](docs/DEPLOY.md).

Resumo da arquitetura de deploy:

- **GitHub** — repositório de origem; GitHub Actions corre lint + build (SQLite) em cada PR/push
- **Neon** — PostgreSQL serverless; `DATABASE_URL` (pooled) para runtime e `DIRECT_DATABASE_URL` para migrações
- **Vercel** — hosting; o build alterna o schema Prisma para PostgreSQL (`scripts/db-provider.mjs`), aplica o schema (`prisma db push`) e compila
- **Cloudflare** — DNS do domínio apontado à Vercel; R2 preparado para armazenamento de imagens de talões

## Estrutura

```
prisma/            schema + seeds (dados demo, catálogo EAN)
scripts/           db-provider.mjs (switch SQLite <-> PostgreSQL)
src/app/api/       rotas API (auth, inventário, listas, IA, admin, OCR...)
src/components/    UI (mercatool/* + ui/shadcn)
src/lib/           sessão, auth, IA, mercados, inteligência, otimizador
docs/              DEPLOY.md (guia de deploy completo)
```
