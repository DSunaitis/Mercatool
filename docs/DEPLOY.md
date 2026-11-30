# Guia de Deploy — GitHub + Vercel + Neon + Cloudflare

Este guia leva o MercaTool AI do sandbox de desenvolvimento para produção:

```
GitHub (código) → Vercel (app Next.js) → Neon (PostgreSQL serverless) → Cloudflare (DNS/R2)
```

O schema Prisma é único: em desenvolvimento usa **SQLite** e em produção é alternado automaticamente para **PostgreSQL** pelo script `scripts/db-provider.mjs` durante o build da Vercel.

---

## 1. GitHub

O repositório git local já está limpo (`.env`, base de dados local e artefactos do sandbox não são versionados).

```bash
# criar o repositório em github.com (ex.: mercatool) e depois:
git remote add origin git@github.com:<utilizador>/mercatool.git
git push -u origin main
```

- A CI (`.github/workflows/ci.yml`) corre **lint + build com SQLite** em cada push/PR — não precisa de Neon nem segredos.
- Cada push a `main` dispara automaticamente deploy na Vercel (após ligar o repo, passo 3).

## 2. Neon (PostgreSQL serverless)

### 2.1 Criar o projeto

1. Registar em [neon.tech](https://neon.tech) (plano Free suficiente para o MVP).
2. **New Project** → nome `mercatool` → região **AWS eu-central-1 (Frankfurt)** (a mais próxima de Portugal; dados na UE — relevante para RGPD).

### 2.2 Obter as connection strings

No dashboard Neon → **Connection Details**:

| Variável | Qual string usar | Para quê |
|---|---|---|
| `DATABASE_URL` | **Pooled** (host termina em `-pooler.neon.tech`) + `?sslmode=require` | runtime da app (PgBouncer) |
| `DIRECT_DATABASE_URL` | **Direct** (host sem `-pooler`) + `?sslmode=require` | `prisma db push` / `migrate` |

O build da Vercel usa `DIRECT_DATABASE_URL` para aplicar o schema (o script `db-provider.mjs` só adiciona `directUrl` ao schema se esta variável existir).

### 2.3 Criar o schema e semear (opcional mas recomendado)

Pode ser feito localmente apontando ao Neon:

```bash
# num terminal, com as variáveis do Neon exportadas:
export DATABASE_URL="postgresql://...@ep-xxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require"
export DIRECT_DATABASE_URL="postgresql://...@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require"

bun run db:pg          # push do schema para o Neon
bun run db:seed        # dados de demonstração
bun run db:seed:ean    # catálogo EAN Portugal
```

Alternativa: saltar este passo — o **build da Vercel aplica o schema automaticamente** (`prisma db push` no `buildCommand` do `vercel.json`); os seeds correm depois localmente quando necessário.

> Nota: os seeds são idempotentes nos catálogos (upsert), mas os dados de demonstração recriam utilizadores demo — não correr contra produção com dados reais sem rever `prisma/seed.ts`.

## 3. Vercel

1. [vercel.com](https://vercel.com) → **Add New → Project** → **Import** o repositório GitHub.
2. O `vercel.json` já define tudo: framework Next.js, `bun install`, build command (`db-provider postgresql` → `prisma db push` → `next build`).
3. **Environment Variables** (Production + Preview):

| Variável | Valor |
|---|---|
| `DATABASE_URL` | string **pooled** do Neon |
| `DIRECT_DATABASE_URL` | string **direct** do Neon |
| `SESSION_SECRET` | `openssl rand -base64 32` |
| `NEXTAUTH_SECRET` | `openssl rand -base64 32` |
| `NEXTAUTH_URL` | URL final (ex.: `https://mercatool.vercel.app`) |
| `OPENAI_API_KEY` | chave da API de IA (produção) |
| `OPENAI_BASE_URL` | (opcional) default `https://api.openai.com/v1` |
| `OPENAI_MODEL` | (opcional) default `gpt-4o-mini` |
| `OPENAI_VISION_MODEL` | (opcional) modelo com visão para OCR de talões |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | (opcional) login Google |

4. **Deploy**. A partir daqui, cada push a `main` faz deploy automático.

### Login Google (opcional)

No Google Cloud Console → credenciais OAuth → adicionar aos **Authorized redirect URIs**:

```
https://<dominio-final>/api/auth/callback/google
```

### Região

- A Vercel executa por omissão em `iad1` (EUA). Se o plano permitir, definir **Function Region = `cdg1` (Paris)** ou `fra1` (Frankfurt) para reduzir a latência para o Neon (Frankfurt) e para os utilizadores em Portugal.

## 4. Cloudflare

### 4.1 DNS (domínio próprio)

1. Domínio gerido na Cloudflare (ou transferir nameservers para a Cloudflare).
2. No painel Vercel → Project → **Domains** → adicionar o domínio (ex.: `mercatool.pt` e `www.mercatool.pt`).
3. Na Cloudflare → DNS → criar:

| Tipo | Nome | Conteúdo | Proxy |
|---|---|---|---|
| CNAME | `@` (ou subdomínio) | `cname.vercel-dns.com` | **DNS only (cinzento)** |

> **Porquê "DNS only"?** A Vercel emite o certificado TLS e trata redirects/headers. Com o proxy laranja da Cloudflare ativo, a renovação de certificados e os redirects HTTPS podem falhar. Se quiser a Cloudflare à frente (WAF/CDN), ativar o proxy apenas **depois** do domínio validado na Vercel e garantir que o modo SSL da Cloudflare é **Full (strict)**.

### 4.2 R2 — armazenamento de imagens (talões/produtos)

Nesta fase as imagens são processadas como data URL pela API de visão. Para persistir imagens (v2):

1. Cloudflare → **R2** → criar bucket `mercatool-receipts` (região automática/UE).
2. R2 → **Manage API Tokens** → criar token com permissão *Object Read & Write* sobre o bucket.
3. Preencher no Vercel: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` (se usar domínio público do bucket). As variáveis já estão documentadas no `.env.example`.
4. Integração no código: usar a API S3-compatible do R2 (`endpoint: https://<account_id>.r2.cloudflarestorage.com`) via `@aws-sdk/client-s3` quando a funcionalidade for ativada.

### 4.3 Turnstile (opcional)

Para proteção anti-bot no login/onboarding: Cloudflare → **Turnstile** → criar widget → definir `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` e validar server-side nas rotas de login.

## 5. Checklist pós-deploy

- [ ] `https://<dominio>` carrega sem erros (ver *Deployments* na Vercel)
- [ ] Login demo/email funciona (cookies Secure ativos em HTTPS)
- [ ] `bun run db:seed` + `db:seed:ean` executados contra o Neon (dados presentes)
- [ ] OCR de talão funciona (fotografia → produtos extraídos) — requer `OPENAI_API_KEY`
- [ ] Login Google funciona (se configurado)
- [ ] Painel admin acessível apenas com `admin@mercatool.pt`
- [ ] `SESSION_SECRET`/`NEXTAUTH_SECRET` definidos (sem aviso `[seguranca]` nos logs)

## 6. Troubleshooting

| Sintoma | Causa provável | Solução |
|---|---|---|
| Build falha com `Environment variable not found: DIRECT_DATABASE_URL` | `prisma db push` sem ligação directa | definir `DIRECT_DATABASE_URL` (string sem `-pooler`) |
| Runtime: `prepared statement "s0" already exists` | usar a string *direct* em runtime | `DATABASE_URL` deve ser a **pooled** (`-pooler`) |
| Domínio sem HTTPS / cookies não Secure | TLS não resolvido | seguir 4.1 (DNS only + validar domínio na Vercel) |
| OCR de talões devolve erro/null | `OPENAI_API_KEY` ausente/inválida | definir a chave e `OPENAI_VISION_MODEL` com suporte de visão |
| Build CI falha no `prisma db push` | schema alternado para postgres no repo | correr `bun run db:sqlite` (ou `node scripts/db-provider.mjs sqlite`) antes de commit; o repo deve ficar em `sqlite` |
| Dados demo ausentes | seeds não corridos | `bun run db:seed && bun run db:seed:ean` apontando ao Neon |

## 7. Notas de segurança

- `.env` nunca é versionado (o `.gitignore` bloqueia; apenas `.env.example` vai para o GitHub).
- Segredos (Neon, OpenAI, Google, R2) vivem exclusivamente no dashboard da Vercel/Cloudflare.
- O aviso `[seguranca] SESSION_SECRET nao definidos` nos logs indica que os segredos de produção não foram configurados — corrigir antes de exposição pública.
