# YOKA

**Um site open source para estudantes perdidos.**

Sabe quando você abre o material da prova, lê três páginas e percebe que não entendeu nada? A YOKA nasceu pra esse momento. Em vez de despejar uma resposta pronta, o tutor **pergunta antes de explicar**: descobre o que você já sabe, onde travou e aonde quer chegar. Depois explica em linguagem simples, mostra de onde tirou a informação e, quando ajuda, monta um experimento interativo pra você mexer.

Tudo o que vem depois (resumo, prova, cartões de revisão, mapa mental) é feito só com o que você estudou naquele chat.

## Como ela é

![Tela inicial](docs/prints/inicio.png)

**Conversa.** O tutor explica com fontes, mostra a conta passo a passo e termina com uma prática curta pra você tentar.

![Conversa com o tutor](docs/prints/conversa.png)

**Playground.** Quando ajuda, a explicação vem com um experimento pra mexer, com o desenho de um lado e os controles do outro. Aqui, a parábola muda conforme você ajusta a, b e c.

![Playground da parábola](docs/prints/playground.png)

**Resumo e mapa mental.** O painel de estudo junta o que já foi visto naquele chat. O mapa é o "cérebro" da conversa: cresce a cada conceito novo e marca o que você já domina.

| Resumo | Mapa mental |
| --- | --- |
| ![Aba de resumo](docs/prints/resumo.png) | ![Aba do mapa mental](docs/prints/mapa-mental.png) |

**Conversa por voz.** Você fala, a esfera líquida escuta e, quando a resposta tem uma fórmula, o líquido vira a fórmula na tela. De vez em quando ele toma a forma do que vocês estão falando, como um coração ou Saturno.

| Ouvindo | Fórmula na tela |
| --- | --- |
| ![Esfera da voz ouvindo](docs/prints/voz.png) | ![Esfera virando a fórmula](docs/prints/voz-destaque.png) |

**Menu do botão direito.** Em chats, provas e matérias: abrir em nova aba, renomear, copiar o link, esquecer a memória do chat ou apagar. No celular, o mesmo menu abre pelo ⋯ de cada chat.

![Menu do botão direito num chat](docs/prints/menu-contexto.png)

### Área de vestibular

Em `/vestibular` fica o preparatório. Você escolhe as provas que vai fazer (ENEM, Fuvest, Unicamp, ITA, IME, EsPCEx e outras). Cada uma vira uma categoria com as matérias dentro, e o painel mostra quantos dias faltam, a ofensiva e a meta do dia. A ofensiva também aparece no chat, ao lado de Vestibular.

![Painel do vestibular](docs/prints/vestibular-painel.png)

**Chat por matéria.** A conversa sabe qual prova e qual matéria você está estudando. Ela prioriza o que mais cai e fecha com uma questão no estilo da banca. Os atalhos levam a "O que mais cai", "Questão no estilo", "Revisão rápida" e à redação.

![Chat de Matemática do ENEM](docs/prints/vestibular-chat.png)

**Simulado do dia.** São três provas novas por dia (10, 20 e 30 questões), as mesmas pra todo mundo. A correção mostra o acerto por matéria e como você foi em relação a quem fez a prova no dia.

![Correção do simulado do dia](docs/prints/simulado.png)

**Minha prova.** A Yoka monta uma prova do tamanho da de verdade (até 180 questões), no estilo da sua banca. Ela escreve em blocos, então dá pra sair e voltar enquanto monta.

![Montando a própria prova](docs/prints/minha-prova.png)

**Calendário e caderno de erros.** O calendário mostra o mês com o que estudar em cada dia: você edita à mão ou pede pra Yoka montar até a prova. Toda questão errada vai pro caderno de erros, onde você refaz sem olhar a resposta ou manda a Yoka revisar com você no chat da matéria.

| Calendário | Caderno de erros |
| --- | --- |
| ![Calendário do mês](docs/prints/calendario.png) | ![Caderno de erros](docs/prints/caderno-de-erros.png) |

**Redação.** O tema é o mesmo pra todo mundo e muda todo sábado. A redação é corrigida nas 5 competências do ENEM, com a nota estimada e o que fazer pra subir em cada uma.

![Redação corrigida nas 5 competências](docs/prints/redacao.png)

**Livraria.** As provas antigas de ENEM, Fuvest, Unicamp, Uerj, Unesp, ITA, IME, UnB, AFA, EPCAR, EFOMM e ESA, de 1977 até hoje. Você clica no ano e abre a prova ou o gabarito oficial, direto no site da banca. As provas que a equipe sobe com cartão-resposta abrem dentro da Yoka: você marca as respostas, pode rabiscar a folha, e o gabarito corrige na hora e manda os erros pro caderno.

| Provas por banca e ano | Prova e gabarito oficiais |
| --- | --- |
| ![Livraria com as provas antigas](docs/prints/livraria.png) | ![ENEM 2024 com prova e gabarito](docs/prints/livraria-ano.png) |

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
- **Área de vestibular** em `/vestibular`
  - Provas como categorias, com a data e os dias que faltam, e um chat por matéria que conhece a banca
  - Simulado do dia, igual pra todo mundo, com percentil de quem fez
  - Prova pessoal montada pela IA, do tamanho da prova real
  - Calendário do mês, editável ou montado pela IA
  - Caderno de erros, ofensiva e meta do dia
  - Redação do ENEM corrigida nas 5 competências, com tema da semana igual pra todo mundo
  - Livraria com as provas antigas e os gabaritos oficiais de cada banca, e provas com cartão-resposta corrigidas na hora
- **Arquivos no chat**: além de foto, dá pra mandar PDF, Word (.docx), texto e código, pelo clipe, colando ou arrastando.
- **Menu do botão direito** em chats, provas e matérias.
- **Conversa por voz** com Fish Audio (e ElevenLabs de reserva).
- **Planos** Livre, Estudo, Foco e Tutor, pagos pela ZPay. Um interruptor no admin libera o Tutor pra todo mundo.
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
7. Opcional: `YOKA_SIMULADO_AGENDADOR=1` gera o simulado do dia às 04:00 (horário de Brasília). Sem ela, o primeiro acesso do dia gera. Ligue em um processo só.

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
    preparo/  telas do vestibular: painel, simulado, minha prova, calendário, erros, redação
  vestibular/ a área de vestibular (/vestibular)
  livraria/   leitor das provas com cartão-resposta (/livraria)
  admin/      painel administrativo
  api/        rotas: chats, conta, voz, planos, provas, simulados, calendário, redações, admin, webhook da ZPay...
  ui/         peças comuns: modal, avisos, menu do botão direito...
lib/          regras de negócio, sem React
  tutor/      núcleo do tutor: turno, prompts, gateway de modelos, chamada à Kafox
  vestibular/ catálogo das provas, datas e o contexto que vai pro tutor
  simulado/   simulado do dia, prova pessoal, correção e erros
  preparo/    calendário, ofensiva, meta do dia e prompts do preparatório
  redacao/    correção da redação nas 5 competências
  livraria/   catálogo das provas oficiais e correção pelo gabarito
  arquivos/   leitura de PDF, Word e texto enviados no chat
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
- Várias chaves: `KAFOX_API_KEY=chave1,chave2`. A cota grátis é da conta, não da chave: separe as contas com `|` em `KAFOX_API_KEYS` (`a1,a2|b1,b2`) ou use `KAFOX_CONTA_1`, `KAFOX_CONTA_2`. A segunda conta só entra se a primeira for recusada.
- Variáveis: `KAFOX_API_KEY`, `KAFOX_API_KEYS`, `KAFOX_CONTA_n`, `KAFOX_MAX_PARALELO` (padrão 4), `KAFOX_LIMITE_MINUTO` e `KAFOX_LIMITE_HORA`.
- A chave nunca chega ao navegador.

### ZPay

- `lib/planos/zpay.ts`: cobrança Pix direta (`POST /payments`), consulta e verificação de assinatura.
- A aba de checkout fica em `/planos/checkout`: mostra o QR code e o copia e cola, e o plano muda sozinho quando o pagamento cai.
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
