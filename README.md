# YOKA

**Um site open source para estudantes perdidos.**

Sabe quando você abre o material da prova, lê três páginas e percebe que não entendeu nada? A YOKA nasceu pra esse momento. Em vez de despejar uma resposta pronta, o tutor **pergunta antes de explicar**: descobre o que você já sabe, onde travou e aonde quer chegar. Depois explica em linguagem simples, mostra de onde tirou a informação e, quando ajuda, monta um experimento interativo pra você mexer.

Tudo o que vem depois (resumo, prova, cartões de revisão, mapa mental) é feito só com o que você estudou naquele chat.

## Como ela é

![Tela inicial](docs/prints/inicio.png)

**Conversa.** O tutor explica com fontes, mostra a conta passo a passo e termina com uma prática curta pra você tentar.

![Conversa com o tutor](docs/prints/conversa.png)

**Playground.** Quando ajuda, a explicação vem com um experimento pra mexer: aqui, a parábola muda conforme você ajusta a, b e c.

![Playground da parábola](docs/prints/playground.png)

**Resumo e mapa mental.** O painel de estudo junta o que já foi visto naquele chat. O mapa é o "cérebro" da conversa: cresce a cada conceito novo e marca o que você já domina.

| Resumo | Mapa mental |
| --- | --- |
| ![Aba de resumo](docs/prints/resumo.png) | ![Aba do mapa mental](docs/prints/mapa-mental.png) |

**Conversa por voz.** Você fala, a esfera líquida escuta e, quando a resposta tem uma fórmula, o líquido vira a fórmula na tela.

| Ouvindo | Fórmula na tela |
| --- | --- |
| ![Esfera da voz ouvindo](docs/prints/voz.png) | ![Esfera virando a fórmula](docs/prints/voz-destaque.png) |

## Feito para o desafio da CodeNexus

A YOKA foi construída para um desafio/evento da comunidade **CodeNexus** ([discord.gg/codenexus](https://discord.gg/codenexus)).

- **[Kafox](https://kafox.dev)**: toda a parte de IA de texto (conversa com o tutor, resumo, prova, cartões, mapa mental e desafio).
- **[ZPay](https://zpaysolution.com)**: pagamento dos planos por Pix, dentro da própria Yoka (cobrança, consulta e webhook).

O código está aberto pra quem quiser estudar, rodar ou melhorar.

## O que tem dentro

- **Tutor que pergunta primeiro.** Pedido vago vira uma lista de opções; pedido claro vira explicação com fontes. Tem também o modo "explicar de volta" (técnica de Feynman): você explica e o tutor diz o que acertou e o que faltou.
- **Ferramentas em cada chat**
  - Resumo do que foi estudado
  - Fontes citadas (Wikipédia por padrão, Brave Search opcional)
  - Mapa mental, com ramos que você mesmo acrescenta
  - Prova em folha branca, com resposta escrita ou desenhada, correção questão por questão, PDF pra imprimir e link pra outra pessoa responder
  - Cartões de revisão espaçada (caixas de Leitner)
  - Progresso por período e rotina de estudo
  - Desafio: quiz em sala com código, pra jogar com a turma
- **Conversa por voz** com Fish Audio (e ElevenLabs de reserva).
- **Planos** Livre, Estudo, Foco e Tutor, pagos pela ZPay.
- **Painel admin** em `/admin`: pessoas, planos, pagamentos, registros, auditoria, anúncios, manutenção.
- **Contas** com e-mail e senha (Google opcional), recuperação de senha e exclusão de conta.

## Stack

- Next.js 16 (App Router, Turbopack), React 19 e TypeScript
- Auth.js (`next-auth` v5) com sessão JWT
- `zod` pra validar o que chega nas rotas
- SDK de chat completions apontado pra API da Kafox
- `pdf-lib` pro PDF da prova, Nodemailer pro e-mail, `lucide-react` nos ícones
- Sem banco de dados: tudo fica num arquivo só (o "caderno"), cifrado com AES-256-GCM. Por isso o projeto precisa de **um processo Node contínuo com disco persistente** (VPS, container com volume etc.), não de ambiente serverless.

## Rodando local

Precisa de **Node.js 24.22+** (24 LTS) e npm.

```bash
git clone https://github.com/Ssw0rDd/Yoka.git
cd Yoka
npm install
cp .env.example .env.local
```

No `.env.local`, preencha pelo menos:

- `AUTH_SECRET`: gere com `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
- `AUTH_URL`: `http://localhost:3000`
- `KAFOX_API_KEY`: sua chave da Kafox. Se ainda não tiver, deixe `local` e o tutor roda simulado, offline (só funciona fora de produção).

```bash
npm run dev
```

Abra <http://localhost:3000/entrar>, crie uma conta e comece um chat. Os dados ficam em `data/study.json` (cifrado e fora do Git).

Pra liberar o `/admin`: entre com sua conta, abra `/api/auth/session`, copie o `user.id` para `ADMIN_USER_IDS` e reinicie o servidor.

## Colocando no ar

1. Suba num servidor com Node 24.22+ e disco persistente.
2. Configure as variáveis do `.env.example` no ambiente (nunca versione o arquivo preenchido). Em produção, defina também `DATA_KEY` e aponte `YOKA_CADERNO` para um volume.
3. `npm ci && npm run build && npm start`
4. Na ZPay, cadastre o webhook em `https://SEU-DOMINIO/api/zpay/webhook` e copie o segredo para `ZPAY_WEBHOOK_SECRET`. Comece pelo sandbox (`ZPAY_BASE_URL=https://zpaysolution.com/api/v1/sandbox`).
5. Opcional: `NEXT_PUBLIC_YOKA_REPOSITORIO=https://github.com/Ssw0rDd/Yoka` mostra o link do código-fonte no site, como a AGPL pede.
6. Para travar o login com Google ou o envio de e-mail, use `YOKA_GOOGLE_BLOQUEADO=1` e `YOKA_SMTP_BLOQUEADO=1`.

### Card no Discord

Quem colar o link do site no Discord vê um card com o logo, o nome e os botões **Entrar** e **Abrir chat**, feito com [discord-component-embed](https://www.npmjs.com/package/discord-component-embed) em `app/componentes/cartao-discord.tsx`. Os links saem do `AUTH_URL`, então ele precisa ser o endereço público do site. O Discord guarda o preview por uns 30 minutos; pra testar uma mudança, cole o link com `?v=2` no fim.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento em `localhost:3000` |
| `npm run build` | Build de produção |
| `npm start` | Sobe o build |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Checagem de tipos |

## Onde fica cada coisa

```
app/          telas e rotas HTTP (App Router)
  estudo/     o estúdio: conversa, voz, playground e painel de ferramentas
  admin/      painel administrativo
  api/        rotas: chats, conta, voz, planos, provas, desafios, admin, webhook da ZPay...
lib/          regras de negócio, sem React
  tutor/      núcleo do tutor: turno, prompts, gateway de modelos, chamada à Kafox
  planos/     planos e integração com a ZPay
  diario/     o caderno cifrado (contas, chats, perfil)
  identidade/ conta, senha, sessão, recuperação
  prova/ cartoes/ mapa/ desafio/ voz/ ...  uma pasta por ferramenta
docs/prints/  as imagens deste README
```

## As integrações

### Kafox

- `lib/tutor/kafox.ts` faz a chamada em streaming (`https://api.kafox.dev/v1`), com fila de chamadas simultâneas.
- `lib/tutor/gateway.ts` guarda o catálogo de modelos, as cadeias de fallback, os prazos e a quarentena de modelo que falha.
- Variáveis: `KAFOX_API_KEY` e `KAFOX_MAX_PARALELO` (padrão 4).
- A chave nunca chega ao navegador.

### ZPay

- `lib/planos/zpay.ts`: cobrança Pix direta (`POST /payments`), consulta e verificação de assinatura.
- A aba de checkout fica em `/planos/checkout`: mostra o QR code e o copia e cola, e o plano muda sozinho quando o pagamento cai. Ninguém é mandado para a página da ZPay.
- Rotas: `app/api/planos/checkout` (gera o Pix e diz a situação), `app/api/planos/conciliacao` e o webhook em `app/api/zpay/webhook`.
- O webhook confere HMAC-SHA256 de `timestamp.corpo` (cabeçalhos `x-zpay-timestamp` e `x-zpay-signature`) com comparação em tempo constante, tolerância de 5 minutos e corpo de no máximo 64 KB. Sem `ZPAY_WEBHOOK_SECRET`, responde 503.
- Variáveis: `ZPAY_CLIENT_ID`, `ZPAY_CLIENT_SECRET`, `ZPAY_WEBHOOK_SECRET`, `ZPAY_BASE_URL`.

### Opcionais

- **Busca**: `BRAVE_API_KEY` (sem ela, Wikipédia em português)
- **Voz**: `FISH_API_KEY`, `FISH_VOICE_ID`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`
- **Google**: `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
- **E-mail**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE`
- **Triagem de pedidos** (Jev, da TypeSafe): `TYPESAFE_API_KEY`. Sem ela, a triagem local segue funcionando.

Todas as variáveis estão no [`.env.example`](.env.example).

## Segurança

- O HTML que o modelo gera roda num `<iframe sandbox="allow-scripts">` sem `allow-same-origin` e com CSP própria que bloqueia rede, formulários e frames.
- Nada que vem do modelo entra no DOM como HTML: texto e markdown viram elementos React.
- `/admin` e cada rota de `/api/admin` conferem a sessão no servidor e respondem 404 pra quem não é admin. Toda ação fica na auditoria.
- Limite de requisições no login, cadastro, recuperação de senha, turnos do tutor, voz, checkout e links públicos.
- Dados cifrados em repouso, senhas com scrypt, tokens guardados só como hash.
- CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy` e `Permissions-Policy` em `next.config.ts`.

Os limites ficam na memória do processo; com mais de uma instância, troque por um limitador compartilhado.

Achou uma falha? Veja o [`SECURITY.md`](SECURITY.md) e **não** abra issue pública.

## Contribuindo

PRs são bem-vindos. Antes de abrir, rode `npm run lint`, `npx tsc --noEmit` e `npm run build`.

## Licença

[AGPL-3.0-only](LICENSE). Pode usar, estudar, modificar e redistribuir. Se você hospedar uma versão modificada pra outras pessoas usarem, precisa disponibilizar o código dela sob a mesma licença.

A fonte Lato em `lib/prova/fonts/` segue a SIL Open Font License (`lib/prova/fonts/OFL-Lato.txt`).
