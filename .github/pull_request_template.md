## O que muda

<!-- Descreva o que este PR faz e por quê. Link para a issue, se houver: Closes #123 -->

## Como testar

<!-- Passos para conferir a mudança. Para interface, anexe capturas (celular e desktop). -->

## Checklist

- [ ] `npx tsc --noEmit` sem erros
- [ ] `npx eslint . --max-warnings 0` sem avisos
- [ ] `npm test` passando
- [ ] `node --import ./lib/test-loader.mjs --test "lib/**/*.node-test.mjs"` passando (se mexi em `lib/`)
- [ ] `npm run build` passando
- [ ] Sem degradê, sem `innerHTML`/`dangerouslySetInnerHTML` com conteúdo dinâmico, playground continua só com `sandbox="allow-scripts"`
- [ ] Variáveis novas documentadas em `.env.example`; rotas novas em `docs/GUIA-BACKEND.md`
- [ ] Nenhuma chave, `.env`, arquivo de `data/` ou dado pessoal real no diff
