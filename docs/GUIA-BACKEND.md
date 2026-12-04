# Guia do backend da Yoka

Este guia descreve o contrato **implementado agora** para construir outra interface no mesmo projeto Next.js e na mesma origem. Produto, decisões de armazenamento e integrações ficam em [`ARQUITETURA.md`](./ARQUITETURA.md); o desenho das telas, em [`ESPECIFICACAO-UI-UX.md`](./ESPECIFICACAO-UI-UX.md). Leia os tipos em `lib/tutor/types.ts`, `lib/diario/diario.ts` e `lib/diario/perfil.ts` ao modelar o cliente. As rotas HTTP estão em `app/api/`.

## Iniciar

1. Instale as dependências do `package.json` com o gerenciador Node disponível.
2. Copie `.env.example` para `.env` e preencha `AUTH_SECRET`, `AUTH_URL` e `KAFOX_API_KEY`. O arquivo `.env` é local e não deve entrar no Git.
3. Execute `npm run dev` (Next.js com Turbopack) e abra `http://localhost:3000/entrar`. Execute `npm test` e `npm run build` antes de uma entrega. Se `npm` não estiver no PATH desta máquina, os CLIs instalados podem ser chamados por `node node_modules/vitest/vitest.mjs run` e `node node_modules/next/dist/bin/next build --turbopack`.

`AUTH_URL` é a URL pública canônica; para recuperação de senha em produção, use HTTPS. `DATA_KEY` é opcional, mas mantenha `AUTH_SECRET` ou `DATA_KEY` estável: mudar a chave sem migrar o caderno impede ler dados cifrados. `YOKA_CADERNO` aponta para o arquivo do caderno em volume persistente; vazio usa `data/study.json`. O build não embute esse arquivo. A implantação atual espera **um processo Node** com acesso de escrita a esse volume, não múltiplas réplicas independentes.

Chaves de Kafox, ZPay, voz, SMTP, busca e TypeSafe ficam **só no servidor**. O gateway textual em `lib/tutor/gateway.ts` aceita somente IDs gratuitos conferidos em `https://kafox.dev/api/public/pricing` (dezembro de 2026): `deepseek-freemium (free)`, `qwen/qwen3.8-27b (free)`, `nvidia/nemotron-3.5-super-vl-120b-a12b (free)`, `openai/gpt-oss-120b (free)`, `minimax-m3.1-flash:free`, `openai/gpt-oss-20b (free)`, `nvidia/nemotron-3.5-lightning-30b-a3b (free)` e `kafox-free` (o roteador gratuito fecha toda cadeia). O catálogo e a disponibilidade do provedor podem mudar; um modelo que responde 404 ou "model not found" fica 6 h fora da cadeia, um que cai duas vezes com 5xx fica 5 min. Triagem, pesquisa, memória e mapa usam a cadeia rápida (`gpt-oss-20b`, `nemotron-3.5-lightning-30b-a3b`, `gpt-oss-120b`, `kafox-free`); escrita, prova, correção, cartões, desafio, resumo e explicar de volta usam a cadeia do **nível de modelo** da pessoa (`lib/tutor/modelos.ts`, abaixo). A escrita da conversa por voz usa a cadeia própria `CADEIA_VOZ` (veja "Conversa por voz em tempo real"). Prazos (`PRAZOS`): cada tentativa espera o primeiro pedaço do stream por 20–30 s no bastidor e 45–75 s nas funções que escrevem; depois que o stream começou, ele segue enquanto chegar pedaço a cada 20 s, até um teto (45–180 s), e não é cortado só pelo relógio total. Resposta vazia, fora do JSON da função ou estouro de prazo passa direto ao próximo modelo. Memória e mapa têm 8 s de folga depois que a aula chega (na voz, a memória tem 1 s); passou disso, o turno segue com a memória e o mapa anteriores. Sem `KAFOX_API_KEY`, as funções de IA não ficam prontas. Google, voz, pagamento, reset por e-mail e lembrete semanal dependem das respectivas variáveis do `.env.example`.

## Avaliar o Jev

O corpus de casos fixos fica em `lib/jev/corpus.mjs` e roda com `npm test`, em `lib/tutor/guarda.test.ts`: pedidos claros, vagos, de professor, cartões, prova, ataques e estudo legítimo de termos como base64, malware e jailbreak.

O runner chama `julgarPedido` e `acaoDe` da aplicação, registra IDs fixos, rota, confiança, abuso, latência, modelo e tokens. O resumo distingue falsa recusa, abuso liberado e indisponibilidade. O custo monetário precisa ser calculado pelos preços vigentes. Guarde os relatórios das mesmas amostras antes e depois de alterar perguntas ou limites. Os testes locais validam a ferramenta de medição. A precisão do Jev exige executar e revisar os resultados reais.

## Autenticação e chamadas do frontend

Auth.js (`auth.ts`) gerencia sessão JWT por cookie. O provedor local se chama `conta` e recebe `email` e `senha`; Google só é habilitado com `AUTH_GOOGLE_ID` e `AUTH_GOOGLE_SECRET`. Em um frontend React dentro do mesmo Next.js, use `signIn("conta", { email, senha, redirectTo: "/" })` e `signOut()` de `next-auth/react`, ou preserve as Server Actions de `app/entrar/acoes.ts`. Não coloque `KAFOX_API_KEY` nem outro segredo no navegador.

Para cadastrar por JSON, chame `POST /api/conta/cadastro` com `{ "nome": "Ana", "email": "ana@exemplo.com", "senha": "..." }` e `Content-Type: application/json`. A resposta `201 {"ok":true}` confirma a gravação, **sem iniciar sessão**; chame `signIn("conta", ...)` em seguida. A rota aceita pedidos da mesma origem e limita tentativas. `GET /api/auth/session` informa a sessão; trate `user.id` vazio ou ausente como sessão inválida. `POST /api/senha/pedido` recebe `{email}` e devolve um aviso genérico para não revelar contas; `POST /api/senha/troca` recebe `{token,senha}`. O link de e-mail só troca senha, nunca autentica.

As demais rotas de usuário esperam o cookie Auth.js. Para um frontend servido na mesma origem, use URLs relativas e `fetch(url, { credentials: "same-origin" })`. O proxy devolve `401` para API sem sessão e redireciona páginas para `/entrar`. Rotas públicas de prova e desafio usam token ou código próprios. Uma interface hospedada em outra origem exigiria desenho explícito de autenticação, cookies e CORS; isso ainda não está implementado.

Quando o admin ativa a manutenção, mutações de estudo, cadastro, perfil, voz, prova/sala pública e compra devolvem `503 MANUTENCAO`; a mensagem configurada vem em `error.message`. Leituras públicas, Auth.js e o webhook de pagamentos continuam acessíveis. A exclusão da própria conta permanece disponível para que a pessoa possa remover os próprios dados. Se a manutenção começar durante o hash de uma senha nova, a gravação de cadastro é recusada antes de publicar a conta.

Depois da entrada, `GET /api/inicio` fornece em uma resposta privada e sem cache `{usuario,chats,perfil,plano,smtpConfigurado,anuncio,recado,mensagensEspera,atividadeVisual,modelos,modelo}`. `usuario` contém `id`, `nome`, `email` e `admin`; `plano` contém `id`, `nome`, `restantes`, `voz` e `emailSemanal`. `modelos` é `ModeloPublico[]` (`{id,nome,descricao,planoMinimo,liberado,ligado}`, de `lib/tutor/modelos.ts`) e `modelo` é o nível que vale agora (veja "Nível de modelo"). Use esse estado para montar a primeira tela e as permissões visuais, mantendo as verificações definitivas no servidor. `GET /api/chats` permite atualizar só a lista.

As respostas JSON de erro seguem `{ "error": { "code": "NAO_AUTENTICADO", "message": "Entre para continuar." } }`. Use `code` e status HTTP para decidir o fluxo; exiba `message` à pessoa. Códigos possíveis estão em `lib/api/http.ts`: `PEDIDO_INVALIDO`, `NAO_ENCONTRADO`, `CONFLITO`, `LIMITE`, `BLOQUEIO`, `MANUTENCAO`, `INTERNO`, entre outros. Um bloqueio pode incluir `motivo` e `ate`. `204` não tem corpo; PDF, foto e áudio retornam bytes. Cancelamento de voz/turno pode resultar em `499`. Uma mutação que falha com `503` não deve ser apresentada como salva.

Ao confirmar a troca de senha, o servidor revalida o token após o hash e serializa a alteração com as operações da conta. A senha nova e a revogação das sessões só são publicadas depois da gravação cifrada. Duas trocas simultâneas com o mesmo token produzem uma única troca. Token substituído, expirado ou ligado a conta excluída é recusado. Uma falha de gravação devolve `503`, preservando senha anterior e token para tentar novamente.

## Fluxo mínimo de estudo

```ts
// Após signIn("conta", ...), sempre na mesma origem:
const criacao = await fetch("/api/chats", { method: "POST" });
const { chat } = await criacao.json(); // 201; chat.id é definido pelo servidor

const resposta = await fetch(`/api/chats/${encodeURIComponent(chat.id)}/turnos`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ input: { type: "fala", text: "Explique frações com um exemplo" } }),
});
const atualizado = await resposta.json(); // sucesso: { chat: ChatPublico }
```

`GET /api/chats` retorna `{chats: ResumoChat[]}` em ordem do mais recente para o mais antigo; cada resumo contém `id`, `title`, `updatedAt`, `lembrete` e `temMemoria`. `POST /api/chats` cria um chat sem corpo. `GET /api/chats/:id` retorna `{chat}`. `PATCH /api/chats/:id` recebe `{title}` (1 a 80 caracteres); `DELETE` retorna `204`. Um ID de outra pessoa responde `404`, sem revelar se existe. `ChatPublico` inclui mensagens, memória, mapa, provas, cartões, desafios e desenhos; **não** inclui gabaritos ainda ocultos, tokens de compartilhamento nem `userId`.

`GET /api/progresso?chatId=<id>` retorna `{progresso}` do chat pertencente à sessão. O objeto contém `pendencias` (cartões vencidos, provas sem correção, rotina de hoje), `registrado` (explicações, provas corrigidas, média, cartões e desafios), contagem de `mapa`, histórico `provas`, `periodos` dos dois meses mais recentes com correções datadas e `variacaoPontos`. `mediaProvas` e `periodos[].media` são frações entre 0 e 1; formate em porcentagem na interface. Os meses são `YYYY-MM` em `America/Sao_Paulo`; correções antigas sem `correctedAt` entram no histórico e na média geral, mas ficam fora da comparação mensal e somam em `correcoesSemData`. A variação entre meses não mede aprendizagem, pois a dificuldade das provas pode variar.

`POST /api/chats/:id/turnos` recebe `{input}`. A união de entradas em `lib/tutor/types.ts` é:

| `input.type` | Dados adicionais | Uso |
| --- | --- | --- |
| `fala` | `text` (1–4000 caracteres) | Pergunta ou conversa |
| `escolha` | `key` (1–2), `label` (1–160) | Escolher uma opção proposta |
| `prova`, `cartoes`, `desafio`, `resumo` | Nenhum | Gerar ferramenta a partir do chat |
| `explicar_de_volta` | `text` (1–4000) | A pessoa explica o que entendeu |
| `voz` | `text` (1–4000), `cortou?` | Enviar fala transcrita |
| `tentativa` | `answers: [{id,key?,text?}]` (até 20) | Entregar prova do próprio chat |

O retorno comum é `{chat: ChatPublico}`. A prova pública em `chat.provas` omite o gabarito até a correção; `correctedAt` pode faltar nas provas antigas. O campo `turn` de cada mensagem do tutor pode trazer texto, opções, fontes, imagens, playground, figura, mapa, prova ou resultado. Imagens vêm de fontes/busca via proxy, não do modelo gerador de imagens. O cliente deve tratar a saída textual e links externos como dados não confiáveis.

### Playground e figura: contrato de exibição

`turn.playground.html` contém HTML e JavaScript produzidos pela IA. O filtro em `lib/tutor/artefato.ts` limita tamanho e recusa alguns recursos externos, mas **não sanitiza HTML para a origem da Yoka**. Ao construir a nova interface, use `prepararPlayground(turn.playground)` do mesmo módulo e passe `srcDoc` e `sandbox` retornados a um `<iframe>`. O sandbox permite apenas scripts; sem `allow-same-origin`, o documento recebe origem opaca. A CSP dentro do `srcDoc` bloqueia subrecursos, conexões, formulários e objetos; a CSP da página também é herdada pelo `srcDoc`. Qualquer alteração futura na política deve preservar essas restrições. Nunca use `dangerouslySetInnerHTML`, `innerHTML` ou um iframe sem sandbox para esse conteúdo. Não adicione permissões de mesma origem, formulários, popups, navegação superior ou downloads. Não aceite `postMessage` do playground como comando ou dado confiável. Um script malicioso ainda pode tentar navegar **o próprio quadro**; o sandbox impede que isso vire navegação da página principal, mas não transforme o quadro em uma superfície de confiança.

```tsx
const quadro = prepararPlayground(turn.playground);
return quadro ? (
  <iframe
    title={quadro.title}
    sandbox={quadro.sandbox}
    srcDoc={quadro.srcDoc}
    referrerPolicy="no-referrer"
    loading="lazy"
  />
) : null;
```

`turn.figura` é SVG gerado pela IA. Use `figuraComoImagem(turn.figura)` e mostre a URL `data:image/svg+xml` resultante em `<img src={...} alt={...}>`, com texto alternativo que descreva o assunto. Não injete o SVG como nó da página. Os helpers repetem a validação para o cliente, mas o isolamento do navegador é a barreira decisiva. O contrato segue o comportamento do [sandbox no HTML Standard](https://html.spec.whatwg.org/multipage/iframe-embed-object.html) e da [herança de CSP em `srcdoc`](https://www.w3.org/TR/CSP/).

#### Kit do playground (`window.Yoka`)

`encaixarPlayground` (`lib/tutor/playground-document.ts`) põe no `<head>` do documento isolado, depois da CSP e da base visual e antes do HTML do modelo, um script pequeno exposto como `window.Yoka` (`KIT_PLAYGROUND`, abaixo de 10 KB; o teste trava esse teto). Ele roda dentro do mesmo iframe `sandbox="allow-scripts"`, sob a mesma CSP, e não conta no `TETO_PLAYGROUND`: o limite vale só para o HTML do modelo. O kit só usa `createElement`/`createElementNS` e `textContent`, sem `innerHTML`, `eval` ou `Function`. As cores seguem a base: preto e branco, acento `#ec4899`. O prompt de escrita pede que o modelo prefira o kit; o exemplo do prompt é uma parábola `y = ax² + bx + c` montada com ele.

| Função | Faz |
| --- | --- |
| `Yoka.plano(el, {xmin, xmax, ymin, ymax, passo?, passoY?, rotuloX?, rotuloY?, altura?, descricao?})` | SVG `.yoka-plano` com `viewBox` de 480 de largura (ocupa a largura, mantém a proporção): quadriculado de células quadradas, eixos com seta, números em cada marca (passo automático de 1, 2 ou 5 × 10ⁿ; um eixo pode ter passo diferente do outro), "0" na origem e nome dos eixos. `altura` é a altura máxima do quadriculado em unidades do `viewBox` (padrão 500). |
| `p.curva(fn, {cor?, rotulo?, tracejada?})` | Caminho de `y = fn(x)`, cortado na área do gráfico; com `rotulo`, entra na legenda. Depois de `p.limpar()`, a n-ésima curva desliza (~250 ms, `requestAnimationFrame`) do desenho anterior ao novo; a primeira curva sólida do plano se desenha com o traço (`stroke-dashoffset`) quando o navegador mede o caminho. |
| `p.ponto(x, y, {rotulo?, cor?, coordenadas?})` | Marca e escreve `rotulo (x; y)` em pt-BR; `coordenadas:false` omite o par. Fora da área, não desenha. Ponto com o mesmo `rotulo` (ou a mesma ordem, sem rótulo) do desenho anterior desliza até o lugar novo. |
| `p.linha(x1, y1, x2, y2, {tracejada?, cor?, rotulo?})`, `p.texto(x, y, texto, {ancora?, cor?, tamanho?})` | Linha e texto em coordenadas do gráfico. |
| `p.limpar()` | Apaga curvas, pontos, linhas, textos e legenda; mantém quadriculado, eixos e números. Cancela animações em curso e guarda o desenho para a próxima transição. Com `prefers-reduced-motion: reduce`, nada anima: tudo vai direto ao estado final. |
| `p.xPara(x)`, `p.yPara(y)`, `p.deX(px)`, `p.deY(py)`, `p.svg` | Coordenada do gráfico para unidade do `viewBox` e o inverso; o próprio SVG. |
| `Yoka.controle(el, {nome, min, max, passo, valor, unidade?, aoMudar})` | `<label>` com nome e valor vivo (`<output>` em forma de chip, que pulsa ao mudar), `<input type=range>` nativo com trilho próprio (`.yoka-trilho`: trilho cinza, parte cheia `.yoka-cheio` no acento, polegar branco com borda no acento e anel de foco), `aria-valuetext` e a faixa mínima/máxima embaixo. Devolve `{el, valor(), definir(v)}`; `definir` também chama `aoMudar`. `aoMudar` não roda na criação. |
| `Yoka.leitura(el)` | Parágrafo `aria-live="polite"`; devolve `{el, dizer(texto)}`. |
| `Yoka.botao(el, texto, aoClicar, {secundario?})` | `<button type="button">` com texto (pílula branca; `secundario` deixa só o contorno). |
| `Yoka.passos(el, ['Aumente a…', 'Observe…'], {botao?})` | Roteiro `<ol class="yoka-passos">` numerado; o passo atual tem `aria-current="step"` e o acento, os anteriores ficam marcados como feitos. Devolve `{el, ir(i), proximo(), atual()}`; `ir(total)` marca todos como feitos. `botao:true` acrescenta "Próximo passo". |
| `Yoka.num(n, casas?)`, `Yoka.polinomio([a, b, c])` | Número em pt-BR com sinal "−" (padrão 2 casas); polinômio legível, ex.: `x² − 2x − 3`. |

`el` aceita elemento ou seletor; se não existir, o kit cria uma `<div>` no fim do `body`.

### Texto rico da aula e prática na página

`turn.explanation` (e o `text` da mensagem do tutor) é um markdown curto. Leia com `lerMarkdown(texto)` de `lib/leitura/markdown.ts`, que devolve uma lista de `Bloco`: `p`, `ul`, `ol`, `h`, `codigo {linguagem, texto, aberto?}` e `pratica`. As cercas especiais chegam como `codigo` com `linguagem` `conta`, `fundo` (`fundo rosa`/`branco`/`amarelo`, veja `corDoFundo`) ou `desenho` (SVG; mostre como imagem, como a figura). Marcas inline (negrito, cor, fração, potência) saem de `lerInline`. Nada disso é HTML: renderize como texto e componentes.

A cerca `pratica` é um exercício que o aluno responde na própria aula:

````text
```pratica
pergunta: Em x^2 - 7x + 10 = 0, quanto vale Δ?
resposta: 9
dica: Δ = b^2 - 4ac, com a = 1, b = -7 e c = 10.
explicacao: Δ = 49 - 40 = 9. Como Δ > 0, há duas raízes reais.
```
````

Fechada, ela vira `BlocoPratica = { tipo: "pratica"; pergunta: string; resposta: string; dica?: string; explicacao?: string }`. As chaves ignoram caixa e acento (`Explicação`, `explicacao`); uma linha sem chave conhecida continua o valor anterior; chaves desconhecidas são ignoradas. Tetos: pergunta 300, resposta 120, dica e explicação 400 caracteres. Sem pergunta ou sem resposta, a cerca volta a ser `codigo` comum com `linguagem: "pratica"`. Enquanto a resposta chega em `preview` e a cerca ainda não fechou, o bloco é `{ tipo: "codigo", linguagem: "pratica", texto: "", aberto: true }`: o miolo (que traz a resposta) não é entregue; mostre um aviso de "exercício chegando". `ehCercaDePratica`, `lerPratica`, `trocarPraticas` e `semRespostaDePratica` estão no mesmo módulo.

Para conferir, use `confereResposta(dada, esperada)` de `lib/leitura/pratica.ts`, no navegador, sem chamar o servidor. `esperada` aceita alternativas com `|` (`0,5|1/2`) e vários valores com `;` (`2; 5`), que conferem em qualquer ordem contra `2 e 5`, `2, 5`, `{2;5}` ou `x = 2 ou x = 5`. A conferência ignora caixa, acento, espaço e artigo inicial; aceita vírgula ou ponto, frações e contas (`49-40` vale `9`), o que vem depois do último `=` (`x = 2`, `Δ = 49 - 40 = 9`) e tolerância relativa de 1e-6 (absoluta de 1e-9). Unidade só conta quando as duas respostas têm uma (`3 metros` vale `3 m`; `3 km` não). Mostre `dica` a pedido e `explicacao` depois da tentativa.

A calculadora da página usa `avaliar(expressao)` de `lib/leitura/conta.ts`: devolve `{ok: true, valor}` ou `{ok: false, erro}` com mensagem curta em português (`Parêntese sem fechar`, `Divisão por zero`, `Expressão incompleta`, `Conta longa demais`…). É um leitor recursivo, sem `eval`: `+ - * / ^` (potência à direita), menos unário, parênteses, multiplicação colada (`2(3)`, `2pi`, `3sqrt(4)`), `× ÷ · : −`, `x` entre números como vezes, `√9`, `%` como /100, `²`/`³`, funções `sqrt raiz sin sen cos tan tg log ln abs exp` (trigonometria em radianos, `log` na base 10) e constantes `pi π e`. Entrada até 200 caracteres e aninhamento até 32 níveis. `formatarNumero(valor)` escreve em pt-BR com até 10 algarismos significativos, vírgula decimal e sem separador de milhar (o resultado pode voltar para a conta); expoente `× 10^n` só fora da faixa de 1e-9 a 1e15.

A resposta de uma prática nunca entra em texto derivado: `paraFala` (voz) troca a cerca pela pergunta, e a conversa enviada ao modelo nos turnos seguintes guarda só `[prática proposta: … | resposta esperada: …]`. O prompt de escrita pede a prática no fim de aulas de conta, procedimento ou fato conferível, uma por resposta, e nunca em voz, cumprimento, seguimento curto, recusa, prova, cartões, desafio ou resumo.

### Resposta progressiva

Envie `Accept: application/x-ndjson` ao mesmo endpoint de turnos para receber uma linha JSON por evento. O fluxo admite `start`, `preview {text}`, `reset`, `etapa {etapa}`, `heartbeat`, `final {chat}` e `error {status,error}` (`lib/tutor/fluxo.ts`). `etapa` diz o que o tutor está fazendo: `{id, detalhe?}` com `id` em `entender`, `buscar`, `escrever`, `desenhar` ou `revisar` (tipo `Etapa` e `etapaValida` em `lib/tutor/types.ts`). Só sai etapa que acontece de verdade, a mesma não se repete em seguida, e `detalhe` é texto de tela com até 80 caracteres, nunca URL nem comando. No cliente, `api.turno(id, input, signal, onPreview, onEtapa)`. Um `preview` é provisório; substitua a prévia pelo `chat` de `final`. `reset` apaga a prévia quando o servidor troca de tentativa/modelo. Não trate a resposta HTTP inicial `200` como conclusão: um erro pode chegar dentro do fluxo. Se a resposta não tiver o tipo NDJSON, leia o JSON normal de sucesso/erro. Use `AbortController` para cancelar quando a pessoa sair do chat.

### Conversa por voz em tempo real

Voz é do plano Tutor (`plano.voz`): a rota de turnos recusa `input.type: "voz"` sem o plano (`429 LIMITE`), e `/api/voz/falar` e `/api/voz/transcrever` também conferem. O turno de voz (`falarCom` em `lib/tutor/take-turn.ts`) segue um caminho curto:

- **Sem rodada de pesquisa no modelo.** `pedeFonte` (`lib/tutor/fonte-na-voz.ts`) decide por regra: busca só quando a fala pede um fato com fonte (quem, quando, onde, quanto custa, notícia, algo atual, nome próprio, ano). Cumprimento, seguimento ("explica de novo", "por quê?"), opinião, conta e explicação de conceito não buscam. A consulta é `consultaDaFala(fala)`, com prazo de 2,5 s; estourou ou falhou, a busca é cancelada e a resposta sai sem fonte externa. A etapa `buscar` só aparece quando houve busca.
- **Escrita rápida.** Prompt próprio e curto (`PROMPT_ESCRITA_VOZ` em `lib/tutor/prompts.ts`), contexto com as 8 últimas falas (cada uma até 700 caracteres) e JSON pequeno, com o `speechText` primeiro: `{"speechText":"","explanation":"","sourceIds":[]}`. `speechText` tem de 1 a 3 frases; `explanation` até 3 frases curtas, sem lista. A escrita usa `CADEIA_VOZ` (`lib/tutor/gateway.ts`): `openai/gpt-oss-120b (free)` → `qwen/qwen3.8-27b (free)` → `openai/gpt-oss-20b (free)` → `kafox-free`, seja qual for o nível escolhido, com `PRAZO_VOZ` (primeiro pedaço em até 20 s por tentativa, 60 s no total). A rota só liga essa cadeia em entrada `voz`.
- **Memória com 1 s de folga.** A memória sai junto com a escrita; se não terminar até 1 s depois da fala pronta, é cancelada e fica a memória anterior. Num chat ainda "Chat novo", o nome provisório vem das palavras da fala (`nomeProvisorio`). O mapa não muda em turno de voz.

**Marcas de expressão.** O `speechText` da voz pode trazer as marcas neutras de `lib/voz/expressao.ts`, no máximo duas por resposta: `[sussurro]`, `[animada]`, `[calma]`, `[curiosa]` e `[risinho]` no começo de uma frase (valem para a frase), e `[enfase]…[/enfase]` num trecho curto. `paraFala` (`lib/tutor/texto.ts`) mantém só essas marcas (`limparExpressoes`), tira cor, cerca, URL e qualquer outra marca, e corta em 600 caracteres ouvidos sem partir marca (`falaComTeto` em `lib/voz/fala.ts`). A `explanation` nunca leva marca (`semMarcasDeExpressao`). **O cliente deve mostrar `turn.speechText` com `semExpressoes`** (ou `partesDaLegenda` para a legenda com efeito) e mandar o texto com as marcas para `/api/voz/falar`. O servidor de voz (`falarTexto` em `lib/voz/remoto.ts`) traduz para o provedor com `paraProvedor`: Fish S2 recebe `[whisper]`, `[excited]`, `[calm]`, `[curious]`, `[chuckle]` e `[emphasis]`; ElevenLabs recebe `[whispers]`, `[excited]`, `[calm]`, `[curious]`, `[chuckles]` e a ênfase em CAIXA ALTA. Marca desconhecida nunca chega ao provedor. A fala que estava no ar num corte volta ao modelo como texto puro.

**Blocos.** Para o primeiro áudio sair cedo, o cliente divide a fala com `blocosDaFala` (primeiro bloco curto, os outros até ~220 caracteres) e chama `POST /api/voz/falar` uma vez por bloco. O limite é 45 leituras por minuto por pessoa; o registro `voz` conta só os caracteres ouvidos.

**Cancelamento e reenvio.** Quando a pessoa continua falando, o cliente aborta o turno de voz em curso (`AbortController`) e manda logo um turno novo com o texto junto, no mesmo chat. O servidor garante:

- Turno cortado antes de gravar não entra no chat (nem a fala da pessoa nem a resposta) e devolve a pergunta da cota do dia. A resposta é `499` sem corpo; no NDJSON, `error` com `status: 499` e `code: "CANCELADO"`, se o fluxo ainda estiver aberto. Corte que chega depois de a resposta ser gravada não desfaz nada: o turno fica no chat e a pergunta conta (o próximo `final` já traz as duas mensagens).
- O turno novo espera o anterior: se o corte já chegou, até 5 s para ele devolver a pergunta e sair; se ainda não chegou (o pedido novo pode chegar antes de a conexão antiga fechar), um turno de voz espera até 1,5 s pelo corte. Só um turno vivo, sem corte, ainda recebe `409 CONFLITO`.

## Rotas por recurso

Todas as rotas abaixo de `/api/chats/:id` exigem a sessão da pessoa dona do chat, salvo as rotas públicas indicadas. A maioria das mutações devolve `{chat}` atualizado; use esse objeto como estado confirmado.

| Rota | Método e entrada | Saída/efeito |
| --- | --- | --- |
| `/api/chats/:id/cartoes/:cartaoId` | `PATCH {resultado:"acertei"|"errei"}` | `{chat}` com próxima revisão do cartão |
| `/api/chats/:id/nos` | `POST {title,parentId}` | `201 {chat}`; `parentId` pode ser `null` |
| `/api/chats/:id/nos/:noId` | `DELETE` | `{chat}`; só ramo manual pode ser removido |
| `/api/chats/:id/memoria` | `DELETE` | `{chat}` sem a memória guardada para o tutor |
| `/api/chats/:id/desenhos/:alvo` | `PUT {tracos}` | Salva desenho no alvo do mapa/prova; `204` |
| `/api/chats/:id/desafios/:desafioId/tentativa` | `POST {respostas:[{id,key?}]}` (até 10) | Corrige tentativa individual; `{chat}` |
| `/api/chats/:id/provas/:provaId/pdf` | `GET` | `application/pdf` para download, sem gabarito |
| `/api/chats/:id/provas/:provaId/revisao` | `PATCH {revisao,itens:[{id,enunciado?,ambigua?}]}` | Revê enunciados e marca ambiguidades antes da aplicação, retorna `{chat}` |
| `/api/chats/:id/provas/:provaId/link` | `GET` | Estado do link e tentativas |
| Mesmo link | `POST` / `DELETE` | Cria URL `/p/:token` / revoga o link (`204`) |
| `/api/provas/links/:token` | `GET`; `POST {respostas:[{id,key?,text?}]}` | Questões públicas; depois `{score,itens,resultados}` sem login |
| `/api/chats/:id/desafios/:desafioId/sala` | `POST`, `GET`, `PATCH {acao,revisao}` | Cria/consulta/controla sala compartilhada; URL `/d/:codigo` |
| `/api/desafios/salas/:codigo` | `GET`; `POST {acao:"entrar"}` ou `{acao:"responder",indice,revisao,key}` | Estado da sala; participação usa cookie `HttpOnly` próprio |

Ao criar link de prova, guarde a `url` **somente** para mostrar/copiar naquele retorno: o servidor armazena o hash do token; `GET` posterior informa estado e tentativas, mas não devolve o token original. A prova precisa ter gabarito disponível, seja da prova atual ainda aberta ou de uma prova já corrigida. A geração só publica provas com 4 a 8 questões válidas; múltipla escolha exige quatro alternativas A–D distintas. O anfitrião controla sala de desafio com `revisao` do estado atual; `409 CONFLITO` indica que outro comando mudou a sala e é preciso reler. Participante precisa manter o cookie no mesmo navegador. As páginas `/p/:token` e `/d/:codigo` continuam disponíveis para abrir esses links.

Tokens e códigos aparecem no caminho dessas URLs. O log de requisições do Next em desenvolvimento está desativado para não imprimi-los; em produção, configure o proxy/CDN para omitir esses caminhos dos logs de acesso. O `Referrer-Policy` do site envia só a origem para destinos externos, mas não substitui a proteção dos logs.

### Revisão de prova pelo professor

A revisão recebe a versão atual em `revisao` (use zero quando ausente) e de uma a oito alterações com IDs existentes. `enunciado` aceita de 1 a 2000 caracteres. `ambigua:true` marca a questão para revisão humana, e `false` resolve a marca. Cada gravação incrementa `prova.revisao`. Versão desatualizada retorna `409` e exige reler o chat. O servidor mantém alternativas e gabarito. O professor deve conferir que a alteração preserva a resposta esperada. A revisão editorial dispensa chamada ao modelo e cota de IA.

O endpoint atende a prova aberta no chat, antes de qualquer link compartilhado ou entrega. Compartilhamento, inclusive revogado, congela essa prova. Para preparar outro conteúdo após aplicação, gere outra prova. Turno em andamento também responde `409`, evitando corrigir enquanto o enunciado muda. Questões com marca de ambiguidade impedem criar link até resolução. O PDF usa os enunciados atuais. O chat retornado inclui as marcas e a versão, com gabarito oculto até a correção.

## Perfil, plano e serviços

| Rota | Entrada e resultado |
| --- | --- |
| `GET /api/perfil` | `{perfil}` |
| `PATCH /api/perfil` | Campos parciais: `nome`, `tom` (`padrao`, `resumido`, `emoji`, `sarcastico`, `serio`), `tema` (`escuro`/`claro`), `letra` (`p`/`m`/`g`), `exemplos`, `figuras`, `vozAuto`, `interromperAoFalar`, `jeito`, `temFoto`, `rotinaTexto`, `rotinaDias`, `rotinaEmail`, `modelo` (nível de modelo); retorna `{perfil}`. `modelo` desconhecido → `400 PEDIDO_INVALIDO`; acima do plano ou desligado pelo admin → `403 PROIBIDO`, com mensagem em português |
| `GET /api/perfil/foto` | Bytes JPEG/PNG/WebP ou `404` |
| `POST /api/perfil/foto` | `multipart/form-data` com campo `foto`; até 1,5 MB; retorna `{perfil}`. Para remover, envie `PATCH /api/perfil {temFoto:false}` |
| `GET /api/planos` | `{atual,restantes,ate,teto,pendentes,opcoes}`; cada opção inclui `precoCentavos`, `precoFinal`, `desconto`, capacidades, prioridade e descrições `inclui` |
| `POST /api/planos/checkout` | `{plano:"estudo"|"foco"|"tutor"}` → `{url}` HTTPS de ZPay |
| `POST /api/planos/conciliacao` | `{checkoutId}` → `{status:"pending"|"paid"|"expired"|"failed"}` |
| `POST /api/rotina/lembrete` | Tenta processar lembrete do próprio usuário → `{enviado:boolean}`; e-mail semanal requer plano Tutor, SMTP e consentimento no perfil |
| `POST /api/voz/falar` | `{texto}` (corpo até 8 KB) → `audio/mpeg`; requer voz no plano e provedor configurado. Aceita as marcas de expressão; o teto de 600 caracteres conta só o texto ouvido. 45 leituras por minuto por pessoa (uma por bloco da fala). `400` se não sobrar texto, `429` no limite ou sem plano, `499` se cancelada, `502`/`503 VOZ_INDISPONIVEL` |
| `POST /api/voz/transcrever` | `multipart/form-data`, campo `audio` até 4 MB → `{texto}` |
| `GET /api/imagem` | Proxy de imagem de fonte; veja parâmetros e restrições em `app/api/imagem/route.ts` |
| `DELETE /api/conta` | Apaga a própria conta, incluindo dados e foto; retorna `204` |

### Nível de modelo

`lib/tutor/modelos.ts` define quatro níveis, cada um com uma cadeia de modelos gratuitos da Kafox:

| `id` | Nome | Plano mínimo | Cadeia (primeiro ao de reserva) |
| --- | --- | --- | --- |
| `yoka-leve` | Yoka Leve | Livre | `openai/gpt-oss-20b (free)`, `nvidia/nemotron-3.5-lightning-30b-a3b (free)`, `kafox-free` |
| `yoka-agil` | Yoka Ágil | Estudo | `openai/gpt-oss-120b (free)`, `minimax-m3.1-flash:free`, `openai/gpt-oss-20b (free)`, `kafox-free` |
| `yoka-pro` | Yoka Pro | Foco | `qwen/qwen3.8-27b (free)`, `nvidia/nemotron-3.5-super-vl-120b-a12b (free)`, `openai/gpt-oss-120b (free)`, `kafox-free` |
| `yoka-max` | Yoka Max | Tutor | `deepseek-freemium (free)`, `qwen/qwen3.8-27b (free)`, `nvidia/nemotron-3.5-super-vl-120b-a12b (free)`, `openai/gpt-oss-120b (free)`, `kafox-free` |

Exporta `IdModelo`, `ModeloPublico = {id,nome,descricao,planoMinimo,liberado,ligado}`, `MODELOS`, `modelosPublicos(plano, desligados?)` e `modeloEfetivo(escolhido, plano, desligados?)`. A escolha fica em `perfil.modelo`; no cliente, `api.escolherModelo(id)` (`lib/cliente/api.ts`) faz `PATCH /api/perfil {modelo}` e resolve `{modelo}`. O servidor decide o nível de cada turno com `modeloEfetivo`: sem escolha, o melhor nível que o plano libera; com plano rebaixado ou nível desligado, cai sozinho para o melhor disponível, sem apagar a escolha guardada. O Yoka Leve é a base e não desliga. O nível só troca a cadeia das funções que a pessoa lê (escrita, prova, correção, cartões, desafio, resumo, explicar de volta); o bastidor fica na cadeia rápida e a escrita da conversa por voz fica na `CADEIA_VOZ`, seja qual for o nível.

O frontend deve exibir preço e plano recebidos do servidor e iniciar checkout pela rota, nunca calcular valor cobrado no navegador. A confirmação depende do webhook autenticado `/api/zpay/webhook` ou da conciliação pelo dono do checkout. Não considere o redirecionamento do provedor uma prova de pagamento.

A conciliação é idempotente após a confirmação de pagamento. Se o webhook já confirmou o checkout da sessão, a rota retorna `{status:"paid"}` e dispensa outra promoção. Se ele confirmar durante a consulta externa, o pagamento persistido prevalece sobre a resposta anterior do provedor. Um checkout de outra conta continua respondendo `404`.

## Admin

Configure `ADMIN_USER_IDS` no servidor com IDs estáveis; `ADMIN_EMAILS` pode restringir também os e-mails. `GET /api/admin` devolve só o resumo: `visao` (contagens por plano, `pagos`, `usoHoje` por plano), os 40 pagamentos e as 40 ações de auditoria mais recentes, `nomes` (ID → nome só dos IDs citados nesses itens), anúncio, preços, mensagens de espera, atividade visual, manutenção e `registrosPorTipo` (contagem dos últimos 7 dias). A lista de pessoas e os registros não vêm mais no resumo. Para listas, use `GET /api/admin/pessoas`, `GET /api/admin/auditoria` e `GET /api/admin/registros` com `pagina` (padrão 1, máximo 99999), `tamanho` (padrão 20, máximo 100) e `q` (busca sem acentos, até 100 caracteres). As três retornam `{itens,pagina,tamanho,total,paginas}` e `Cache-Control: private, no-store`; auditoria e registros acrescentam `nomes` com os IDs daquela página. `GET /api/admin/pessoas/:id/registros` (mesmos `pagina`, `tamanho`, `q`, e `tipo` = um tipo de registro ou `auditoria`) devolve a linha do tempo da pessoa, do mais novo ao mais velho: os registros dela e as ações da equipe que a tiveram como alvo, cada item `{id,em,origem,tipo,detalhe,acao?,adminId?}`, mais `porTipo`, `atividade` (14 dias de São Paulo: `{dia,total,estudo,alertas}`) e `nomes` dos admins citados. Pessoa inexistente responde 404; quem não é admin também recebe 404. Os registros ficam em `<caderno>.registros`, arquivo só de acréscimo com uma linha cifrada por lote, e guardam até 20 mil eventos por no máximo 90 dias; a auditoria fica no caderno e guarda as 5 mil ações mais recentes. Registros com dono incluem entrada, login recusado (sem e-mail; teto por minuto), cadastro, pedido e troca de senha, perguntas reservadas e devolvidas, cota esgotada, uso de voz (só tamanho), checkout criado/encerrado e pagamento confirmado. Excluir a conta apaga os registros da pessoa. Em registros, `tipo` filtra pela enumeração de `lib/admin/log.ts`; falhas do tutor guardam apenas o tipo de ação e a categoria do erro, sem texto da conversa ou chave. Tentativas da Kafox que falham também entram como `gateway` mesmo quando outro modelo conclui o turno; o registro contém função, ID de modelo permitido e categoria controlada, com teto de oito avisos por turno. Falha de envio do e-mail de recuperação registra `email-falha: reset`, sem endereço ou token. Assinaturas recusadas do webhook registram `webhook-recusado: assinatura` com limite de três gravações por minuto; a resposta pública não revela se o log foi gravado. As demais rotas exigem `exigirAdmin()` no servidor:

| Rota | Uso |
| --- | --- |
| `PUT`/`DELETE /api/admin/anuncio` | Publicar/remover anúncio com `texto`, `horas` e `nivel` |
| `PUT /api/admin/mensagens` | Alterar mensagens curtas de espera, sem HTML |
| `PUT /api/admin/atividade` | Alterar indicador e ritmo da atividade visual |
| `PUT /api/admin/manutencao` | `{ligada,texto,ate}`; ativa ou encerra manutenção |
| `GET /api/admin/modelos` | `{modelos:[{id,nome,planoMinimo,ligado,cadeia,uso:{chamadas,falhas,msMedio,porModelo:[{modelo,chamadas,falhas,msMedio}]}}]}` com o uso dos últimos 7 dias, `Cache-Control: private, no-store` |
| `PATCH /api/admin/modelos` | `{id,ligado}`; liga ou desliga um nível (auditoria `modelo`, alvo `<id>:ligado`/`<id>:desligado`). `yoka-leve` não desliga (`409`); nível desconhecido `400`. Devolve o mesmo corpo do `GET` |
| `PUT /api/admin/descontos` | `{plano,percentual,horas?}`; desconto controlado no servidor |
| `PATCH /api/admin/pessoas/:id` | Bloqueio, plano, zerar cota ou extensão (`dias`, `planoAteEsperado`) |
| `POST /api/admin/pessoas/:id/recado` | Recado individual com `texto`, `horas`, `nivel` |
| `POST /api/admin/pessoas/:id/sessao` | Revoga sessão da pessoa |
| `GET /api/admin/metricas?dias=7\|30\|90` | Números da visão geral (padrão 30; outro valor `400`). Ver abaixo |
| `GET /api/admin/pessoas/:id` | Ficha: `{pessoa,nota,extrasHoje,temSenha,resetDisponivel,nomes}` (`nota` = `{texto,em,adminId}` ou `null`) |
| `PUT /api/admin/pessoas/:id/nota` | `{texto}` até 1000 caracteres, texto puro; vazio apaga. Devolve `{nota}`. Auditoria `nota` (alvo `<id>:editada`/`<id>:apagada`, sem o texto) |
| `POST /api/admin/pessoas/:id/extras` | `{quantidade}` de 1 a 100; perguntas extras só para o dia de São Paulo, somadas à cota do plano (teto de 500 por dia). Devolve `{extrasHoje,pessoa}`. Auditoria `extras` (alvo `<id>:<n>`) |
| `POST /api/admin/pessoas/:id/senha` | Manda o link de “esqueci a senha” para o e-mail da própria conta. `503` sem SMTP/`AUTH_URL`, `400` para conta Google, `429` acima de 3 por pessoa a cada 15 min ou 10 por admin por hora, `502` se o SMTP recusar (registra `email-falha: reset`). Devolve `{enviado:true}`; o token nunca sai do servidor. Auditoria `reset-senha` |
| `POST /api/admin/pessoas/lote` | `{acao,ids,...}` para até 100 pessoas (ver abaixo). Devolve `{resultados:[{id,status:"ok"\|"pulada"\|"erro",mensagem?}],ok,puladas,erros}` |
| `GET /api/admin/exportar?recurso=pessoas\|pagamentos\|registros` | CSV com o filtro da tela (`q`; em registros também `tipo`). Auditoria `exportar` (alvo `csv:<recurso>:<linhas>`) |

**Registro de uso de modelo** (`tipo: "modelo"`, `lib/admin/log.ts`): cada tentativa do gateway, ok ou falha (cancelamento não conta), grava uma linha com `userId` da pessoa e `detalhe` exatamente `${funcao}|${modeloKafox}|${ms}|${"ok"|"falha"}|${nivel ou "-"}`, por exemplo `escrita|openai/gpt-oss-120b (free)|2314|ok|yoka-agil` ou `triagem|openai/gpt-oss-20b (free)|812|falha|-`. `funcao` é uma das funções de `Funcao` em `lib/tutor/types.ts`; `ms` é inteiro; o nível só aparece nas funções que usam a cadeia do nível (bastidor leva `-`); a escrita da conversa por voz leva o rótulo `voz` no lugar do nível (ex.: `escrita|openai/gpt-oss-120b (free)|1630|ok|voz`) e não entra na soma por nível do painel. Nunca contém texto do pedido ou da resposta. Para ler, use `lerDetalheDeUso(detalhe)` do mesmo módulo; `lib/admin/uso-modelos.ts` soma por nível e modelo. Há teto de 40 registros `modelo` por pessoa e minuto, para uma rajada não empurrar os outros registros para fora da retenção.

**Métricas** (`lib/admin/metricas.ts`, `calcularMetricas`). O período são os últimos `dias` dias de São Paulo (UTC−3 fixo), de meia-noite do primeiro até agora; o anterior tem o mesmo tamanho e termina no mesmo horário de `dias` dias atrás, para o dia de hoje pela metade não distorcer a seta. A rota lê só os registros desde o começo do período anterior (busca binária em `DiarioRegistros.desde`), numa passada. Resposta: `{dias,inicio,fim,inicioAnterior,comparavel,kpis,assinantes,porPlano,porDia,porHora,topErros,modelos}`. Cada KPI é `{atual,anterior}`: `pessoasAtivas` (IDs distintos com ao menos uma pergunta reservada), `cadastros` (registros `cadastro`; a primeira entrada com Google agora registra `cadastro: conta Google`), `perguntas` (reservadas menos devolvidas), `taxaErro` (falhas do tutor ÷ perguntas reservadas, em %, uma casa; `null` sem perguntas), `receitaCentavos` (pagamentos confirmados) e `conversao` (% dos cadastrados na janela que pagaram até o fim dela). Quando o período anterior começa antes do histórico guardado (90 dias, ou o mais antigo se o teto de 20 mil cortou), `comparavel` é `false` e os `anterior` vindos de registros ficam `null`; a receita sempre compara. `assinantes` (`{estudo,foco,tutor,total}`) e `porPlano` são o retrato de agora. `porDia` = `{dia,perguntas,cadastros,receitaCentavos,pagamentos,erros}`; `porHora` = 24 contagens de perguntas pela hora de Brasília; `topErros` = até 8 `{tipo,detalhe,n}` de `tutor-falha`, `gateway`, `email-falha` e `webhook-recusado`; `modelos` = `{chamadas,falhas,msMedio,porDia:[{dia,chamadas,falhas,msMedio}],porModelo:[...]}` lido dos registros `modelo` do período. Nenhum campo traz e-mail, nome ou ID de pessoa.

**Lote** (`lib/admin/lote.ts`). `acao` e campos: `plano` (`plano` = `estudo`\|`foco`\|`tutor`, `dias` 1–365, validade contada de agora), `estender` (`dias` 1–365; quem está no Livre fica `pulada`), `pausar` (`motivo?`, `horas?` 1–8760; a própria conta fica `pulada`), `retomar` (quem não está pausado fica `pulada`), `recado` (`texto` 4–140, `horas` 1–168, `nivel`) e `zerar`. IDs repetidos contam uma vez; mais de 100 ou ação/campo inválido dá `400` antes de qualquer gravação. A rota segura a fila do painel e a de cada pessoa (IDs ordenados), aplica item a item, grava uma vez e, se o disco falhar, desfaz o lote inteiro (`503`). Cada pessoa alterada ganha a própria linha de auditoria; `pulada` e `erro` não geram auditoria.

**CSV**. UTF-8 com BOM, vírgula e CRLF, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="yoka-<recurso>-<AAAA-MM-DD>.csv"`, `Cache-Control: private, no-store`, teto de 10 exportações por minuto por admin. Células que começam com `=`, `+`, `-` ou `@` (também depois de espaços) ou com tab/CR ganham `'` na frente. Colunas: pessoas `id,nome,email,origem,plano_vigente,plano_contratado,plano_ate,pausada,motivo_pausa,pausada_ate,perguntas_hoje,teto_hoje`; pagamentos `id,em,pessoa_id,pessoa_nome,plano,valor_centavos,checkout_id`; registros `id,em,tipo,rotulo,detalhe,pessoa_id,pessoa_nome`. Nunca entram senha, hash, token de redefinição, chave de checkout ou nota interna.

**Ficha da pessoa**. A nota interna e as perguntas extras moram no caderno (`notas`, `extras`), fora do objeto `Pessoa`, e saem junto quando a conta é excluída; nenhuma rota da própria pessoa as devolve, mas `restantes()` (e portanto `GET /api/inicio` e `/api/planos`) já soma as extras de hoje. `GET /api/admin` acrescenta `servicos: {emailReset}` para o painel desligar o botão de senha quando não há SMTP. A redefinição pela equipe usa o mesmo token e a mesma carta do fluxo público; não existe link de entrada direta.

As ações administrativas são auditadas pelo caderno. Antes de desenhar formulários, leia os validadores das rotas: algumas ações usam `planoAteEsperado` para detectar outra alteração e devolvem `409` em conflito. Não exponha `GET /api/admin` a componentes públicos nem copie seus dados para HTML que outros usuários possam acessar.

## Limites atuais e próximos contratos

- O armazenamento é um arquivo cifrado em memória e disco, com escrita confirmada e fila por usuário/painel. Rate limits são por processo. Antes de escalar horizontalmente, é preciso trocar armazenamento e coordenação de limites/turnos.
- `GET /api/planos` fornece a vitrine e os checkouts da própria conta. A cobrança definitiva continua sendo calculada e validada no servidor ao criar o checkout; o frontend deve atualizar a consulta antes de exibir uma oferta antiga.
- `GET /api/inicio` cobre a hidratação básica. Não contém o chat completo: abra o selecionado com `GET /api/chats/:id`. A antiga página fazia essas leituras diretamente no servidor.
- O progresso por chat está em `/api/progresso`; ainda não há consolidação entre todos os chats nem linha do tempo de revisão individual dos cartões. Não interprete a média das provas como medida causal de aprendizagem.
- As listas administrativas têm paginação. A lista de chats ainda precisa de paginação antes de crescimento significativo.
- Os fluxos de pagamento, SMTP, navegador autenticado e avaliação pedagógica precisam de verificação com integrações reais antes de declarar o backend pronto para produção.
