# Como contribuir com a Yoka

Obrigado pelo interesse. Este guia explica como preparar o ambiente e quais regras o código precisa seguir para um pull request ser aceito.

## Ambiente de desenvolvimento

1. Instale o **Node.js 22.18+** (recomendado: 24 LTS) e o npm.
2. Faça um fork, clone e instale as dependências:

   ```bash
   git clone https://github.com/SEU-USUARIO/Yoka.git
   cd Yoka
   npm install
   cp .env.example .env.local
   ```

3. Em `.env.local`, preencha `AUTH_SECRET` e `AUTH_URL=http://localhost:3000`. Para trabalhar sem chave de IA, deixe `KAFOX_API_KEY=local`: o tutor simulado responde offline.
4. Rode `npm run dev` e abra <http://localhost:3000/entrar>.

Os dados de desenvolvimento ficam em `data/study.json` (ignorado pelo Git). Para testes que alteram contas ou o painel, use um caderno separado com `YOKA_CADERNO=data/teste.json` e outra porta, como descrito em [`docs/GUIA-BACKEND.md`](docs/GUIA-BACKEND.md).

Leia [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) antes de mexer no tutor, no caderno ou nas rotas.

## Idioma e nomes

O projeto é escrito em português: nomes de arquivos, funções, variáveis, comentários, mensagens de erro e textos da interface. Mantenha esse padrão no código novo. Termos técnicos consagrados (`route.ts`, `props`, `fetch`) continuam como são.

## Regras que importam

- **Sem degradê.** Nenhum CSS usa `linear-gradient`, `radial-gradient` ou `conic-gradient`; um teste (`app/globals.tema.test.ts`) verifica isso. Use cores sólidas e os tokens de `app/globals.css`.
- **Playground sempre isolado.** O HTML que vem do modelo é código não confiável. Ele só roda no `<iframe>` com `sandbox="allow-scripts"` e a CSP do `srcDoc` (`lib/tutor/artefato.ts`, `lib/tutor/playground-document.ts`). Nunca acrescente `allow-same-origin`, `allow-forms`, `allow-popups` ou `allow-top-navigation`, e não afrouxe a CSP.
- **Sem `innerHTML`.** Não use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` nem `dangerouslySetInnerHTML` com conteúdo dinâmico. Texto do modelo ou do usuário vira elementos React; SVG gerado só aparece via `<img>`.
- **Chaves só no servidor.** Nada de `NEXT_PUBLIC_` para segredos. Toda variável nova entra no `.env.example` com comentário em português.
- **Toda rota confere a sessão e a posse.** O `proxy.ts` só olha o cookie. Rotas de admin usam `exigirAdmin()`; rotas de chat usam `abrirChat()`. Valide a entrada com zod e aplique limite com `permitir()` (`lib/limite.ts`) em rotas que gravam ou chamam serviços pagos.
- **Gravação confirmada.** Alterações no caderno só são publicadas depois que a gravação cifrada confirma; siga o padrão das rotas existentes.
- **Testes primeiro quando possível.** Toda correção de bug vem com um teste que falhava antes.

## Verificações antes do pull request

Rode tudo e deixe sem erro nem aviso:

```bash
npx tsc --noEmit
npx eslint . --max-warnings 0
npm test
node --import ./lib/test-loader.mjs --test "lib/**/*.node-test.mjs"
npm run build
```

- Testes Vitest ficam ao lado do código, em `*.test.ts` ou `*.test.tsx`.
- Testes que precisam do `node:test` nativo (por exemplo, os que mexem no caderno cifrado) usam `*.node-test.mjs`.
- Não faça testes chamarem a Kafox, a ZPay, a TypeSafe ou provedores de voz de verdade: injete a chamada (`portas`, `Chamada`) ou use dublês.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/pt-br/) com a descrição em português, no imperativo e em minúsculas:

```
feat(prova): revisar enunciados e preservar versão aplicada
fix(backend): confirmar reset atômico e conciliar pagamento repetido
test(jev): criar corpus de rotas e falsos positivos
docs: explicar variáveis da ZPay
```

Tipos comuns: `feat`, `fix`, `test`, `docs`, `refactor`, `perf`, `chore`. O escopo é a área afetada (`tutor`, `prova`, `admin`, `api`, `voz`...). Um commit faz uma coisa só.

## Pull requests

- Abra um PR pequeno e focado, explicando **o quê** e **por quê**.
- Se mudar a interface, anexe capturas de tela (celular e desktop).
- Se mudar rota, variável de ambiente ou formato do caderno, atualize `docs/GUIA-BACKEND.md`, `docs/ARQUITETURA.md` e `.env.example`.
- Nunca inclua `.env*` (exceto `.env.example`), arquivos de `data/`, chaves, e-mails reais ou dados de pessoas.

## Segurança

Não abra issue pública para vulnerabilidades. Veja o [`SECURITY.md`](SECURITY.md).

## Licença

Ao contribuir, você concorda que sua contribuição será licenciada sob a [AGPL-3.0-only](LICENSE), a mesma licença do projeto.
