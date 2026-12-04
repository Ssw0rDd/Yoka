# Política de segurança

## Versões com suporte

A Yoka ainda não tem versões numeradas. Correções de segurança vão para o ramo principal (`main`). Mantenha sua instalação atualizada com ele.

## Como relatar uma vulnerabilidade

**Não abra issue ou pull request público** para relatar uma falha de segurança.

para reportar use:

1. **GitHub Security Advisories**
2. Discord: **y.shu**

Inclua, se puder:

- descrição da falha e o impacto esperado;
- passos para reproduzir (rota, payload, versão/commit);
- prova de conceito mínima;
- sugestão de correção, se tiver.

Não inclua dados reais de pessoas, chaves ou senhas.

## Escopo

Interessam especialmente:

- fuga do sandbox do playground (`lib/tutor/artefato.ts`, `lib/tutor/playground-document.ts`, `app/estudo/playground.tsx`);
- acesso a chats, provas ou dados de outra conta;
- contorno da checagem de admin (`lib/admin/`, `app/api/admin/`);
- falsificação do webhook da ZPay (`app/api/zpay/webhook/route.ts`) ou ativação de plano sem pagamento;
- XSS, CSRF, SSRF (ex.: `app/api/imagem`) e injeção de prompt que vaze chaves, prompts internos ou gabaritos;
- falhas na cifra do caderno, nas senhas ou nos tokens de recuperação.


## Boas práticas para quem vai hospedar

- Gere `AUTH_SECRET` e `DATA_KEY` aleatórios e guarde-os fora do repositório.
- Mantenha o arquivo do caderno (`YOKA_CADERNO`) num volume com acesso restrito e faça backup cifrado.
