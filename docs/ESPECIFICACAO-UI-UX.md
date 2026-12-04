# Yoka · Especificação de UI/UX para Pranchas do Figma e Engenharia Frontend

Este documento estabelece a especificação completa de design, arquitetura de informação, hierarquia visual, microinterações, fluxos e textos para a construção das pranchas no Figma e implementação no ecossistema Yoka.

---

## 1. Fundamentos Visuais e Design System

### 1.1 Filosofia Visual
- **Clareza Absoluta e Acolhimento**: Superfícies escuras profundas sem excesso de brilho ou ruído visual.
- **ZERO DEGRADÊS**: Proibido qualquer uso de gradientes (`linear-gradient`, `radial-gradient`, etc.) em botões, fundos, bordas ou textos. Toda a cromia é puramente sólida.
- **Microinterações Não Intrusivas**: Resposta física aos gestos do usuário, sem loops de animação sem fim e respeitando `prefers-reduced-motion`.
- **Autoexplicativo**: Estados vazios instruem diretamente a primeira ação; não há tutoriais complexos ou manuais.

### 1.2 Paleta de Cores & Tokens

| Nome do Token | Valor Hex / RGBA | Uso e Semântica |
| :--- | :--- | :--- |
| `--preto` | `#000000` | Fundo principal da aplicação (Preto absoluto) |
| `--s1` | `#0A0A0A` | Fundo da Sidebar, cabeçalhos secundários |
| `--s2` | `#111111` | Fundo de inputs, cards neutros, balões de código |
| `--s3` | `#171717` | Balões de mensagem do aluno, hover de linhas |
| `--s4` | `#1F1F1F` | Dropdowns, menus de contexto, tooltips |
| `--s5` | `#2A2A2A` | Superfícies elevadas e botões secundários ativos |
| `--linha` | `#1C1C1C` | Divisores e bordas estruturais de 1px |
| `--linha-2` | `#2A2A2A` | Bordas com contraste intermediário e contornos de cards |
| `--branco` | `#FFFFFF` | Papel autêntico da folha de prova e texto primário em botões |
| `--t1` | `#F4F4F5` | Texto primário de leitura na UI |
| `--t2` | `#A3A3A3` | Texto secundário, legendas, metadados |
| `--t3` | `#8A8A8A` | Texto terciário, placeholders |
| `--roxo` | `#7C3AED` | Ação primária sólida (Enviar, Criar, Salvar, Novo Chat) |
| `--roxo-hover` | `#6D28D9` | Estado hover de botões primários |
| `--roxo-texto` | `#A78BFA` | Foco de acessibilidade, links roxos e destaque leve |
| `--roxo-suave`| `rgba(124, 58, 237, 0.16)` | Fundo de botões secundários temáticos (ex: + Novo Chat) |
| `--rosa` | `#EC4899` | Ponto da marca, avisos urgentes, erros, acentos de crítica |
| `--rosa-texto` | `#F472B6` | Texto de feedback de erro ou advertência |
| `--rosa-suave`| `rgba(236, 72, 153, 0.12)` | Fundo sutil de cards com alerta |

#### Ladrilhos Google (Ferramentas de Estudo)
Cada ferramenta do Yoka possui uma cor pura e exclusiva, usada estritamente nos ícones/ladrilhos e acentos, sem colorir fundos inteiros da interface:
1. 🟡 **Resumo**: Amarelo `#FBBC04` (Ícone `ScrollText` Lucide)
2. 🔵 **Fontes**: Azul `#4285F4` (Ícone `Library` Lucide)
3. 🌸 **Mapa Mental**: Rosa `#EC4899` (Ícone `Waypoints` Lucide)
4. 🟣 **Prova**: Roxo `#7C3AED` (Ícone `ClipboardList` Lucide)
5. 🔴 **Cartões (Flashcards)**: Vermelho `#EA4335` (Ícone `Layers` Lucide)
6. 🟢 **Progresso**: Verde `#34A853` (Ícone `TrendingUp` Lucide)
7. 🏆 **Desafio**: Laranja `#F97316` (Ícone `Trophy` Lucide) — Quiz solo ou sala multiplayer de 5 a 10 perguntas rápidas com gabarito na revisão.

#### Folha de Prova
- Fundo do Papel: `#FFFFFF` (Branco puro sólido).
- Borda de corte: 1px `#E4E4E7`.
- Texto do Enunciado: `#09090B` e `#27272A` em tipografia Literata.
- Rascunho de Desenho: Grade métrica em SVG nativo cinza `#E4E4E7` (não gradiente).

### 1.3 Tipografia

| Família | Aplicação | Pesos Utilizados |
| :--- | :--- | :--- |
| **Figtree** | Interface geral, botões, inputs, tabelas, rótulos e sidebar | Regular (400), Medium (500), SemiBold (600) |
| **Syne** | Logotipo Yoka, títulos de destaque e cabeçalho de pranchas | Bold (700), ExtraBold (800) |
| **Literata** | Leitura contínua do Tutor, enunciados e textos de prova | Regular (400), Italic (400i), SemiBold (600) |
| **IBM Plex Mono** | Trechos de código, JSON, atalhos de teclado e badges de status | Regular (400), Medium (500) |

---

## 2. Prancha 01: Tela de Entrada e Acesso (Login com Progressive Disclosure)

### 2.1 Visão Geral e Proposta de Valor
Acesso fluido estilo Crunchyroll, onde a interface não expõe de imediato múltiplos campos intimidados. O e-mail é o primeiro foco, e os campos subsequentes surgem de forma expansiva, sem recarregar a tela nem trocar de rota.

### 2.2 Estrutura de Layout (Split-Screen)
- **Desktop (>= 960px)**: Duas colunas (60% vitrine viva à esquerda / 40% cartão de acesso à direita).
- **Mobile (< 960px)**: Coluna única focada no formulário de acesso.

```
+------------------------------------+--------------------------------+
| Vitrine de Estudo Viva (60%)       | Card de Acesso (40%)           |
|                                    |                                |
|  [Simulação do Tutor ao Vivo]      |  [Logo Yoka: Livro + Rosa]     |
|  Aluno: "O que causou a queda de   |  "Bem-vindo ao Yoka"           |
|  Roma Ocidental?"                  |                                |
|                                    |  [ Botão Google Continuar ]    |
|  Yoka: Explicação elegante com     |  ----------- ou -------------  |
|  fonte azul: [Wikipédia - Império] |                                |
|                                    |  [ Alternador: Entrar | Criar] |
|  [Minicard de Prova com nota 10]   |  E-mail: [ voce@exemplo.com  ] |
|                                    |  ----------------------------- |
|  (Pausa automática ao focar form)  |  (Expansão fluida de Senha     |
|                                    |   ao digitar e-mail válido)    |
+------------------------------------+--------------------------------+
```

### 2.3 Componentes Exatos e Hierarquia Visual
1. **Lado Esquerdo (Vitrine Viva)**:
   - Fundo `#0A0A0A`, borda direita 1px `#1C1C1C`.
   - Amostra em miniatura de um estudo real:
     - Balão do aluno: "Explique como funciona a fotossíntese vegetal".
     - Balão do Yoka em `Literata`: Síntese estruturada com diagrama SVG minimalista.
     - Ladrilho de Fonte: Badge azul Google `#4285F4` com link seguro.
   - Animação suave inicial de apresentação que congela totalmente assim que o usuário move o cursor ou foca no formulário da direita.
2. **Lado Direito (Card de Acesso)**:
   - Fundo `#000000`, card centralizado (largura máxima 420px).
   - Cabeçalho:
     - Marca Yoka: Ícone vetorial com livro aberto branco e ponto rosa `#EC4899`.
     - Kicker: `YOKA · ESTUDO PROFUNDO` em `IBM Plex Mono` 11px cinza `#A3A3A3`.
     - Título: "Acesse seu espaço de estudo" em `Syne` 24px branco.
   - Botão Social (Google):
     - Fundo `#111111`, borda 1px `#2A2A2A`, texto `#F4F4F5`, ícone colorido Google oficial. Hover em `#171717`.
   - Divisor:
     - Linha de 1px `#1C1C1C` com label centralizada "ou continue com e-mail".
   - Pílula Segmentada de Modo:
     - Botões `[ Entrar ]` e `[ Criar conta ]`. Fundo ativo `#2A2A2A` com texto branco. Alternância instantânea e estável que não desloca o foco involuntariamente.
   - **Mecanismo de Progressive Disclosure Fluido & Estável**:
     - **Modo Entrar**:
       - **Passo 1**: Campo de E-mail amplo (altura 48px, fundo `#111111`, borda 1px `#2A2A2A`, placeholder "voce@exemplo.com", foco inicial).
       - **Passo 2 (Expansão de Senha)**: Quando o e-mail atinge formato válido (`name@domain.ext`) ou ao pressionar Tab/Enter, o campo de Senha desliza para baixo com transição fluida:
         - Altura do container transiciona de 0 para 80px (`transition: all 240ms cubic-bezier(0.25, 0, 0.3, 1)`).
         - Opacidade transiciona de 0 para 1.
         - Campo de Senha com botão de visualização em ícone Lucide (`Eye` / `EyeOff`).
     - **Modo Criar Conta**:
       - Estrutura estável pré-dimensionada para evitar que o campo Nome "empurre" o e-mail para baixo:
         1. Campo "Seu Nome" (altura 48px, placeholder "Como quer ser chamado?") posicionado no topo.
         2. Campo "E-mail" (altura 48px).
         3. Campo "Senha" com indicador minimalista de força (barra de 3 segmentos: Fraca, Boa, Forte) logo abaixo da senha, sem checklist pedante.
   - Ações de Rodapé:
     - Link "Esqueceu a senha?" discreto em cinza `#A3A3A3` alinhado à direita (exibido apenas no modo Entrar).
     - Botão Primário de Ação: Fundo roxo sólido `#7C3AED`, hover `#6D28D9`, foco com anel `#A78BFA`. Altura 48px, texto "Entrar no Yoka" ou "Criar conta".
     - Alerta de erro: Caixa com borda rosa `#EC4899`, fundo `rgba(236, 72, 153, 0.12)`, texto `#F472B6` com `role="alert"`.

---

## 3. Prancha 02: Chat do Tutor (Workspace de 3 Colunas)

### 3.1 Visão Geral e Grid
Layout ergonômico projetado para sessões longas de foco, dividindo a navegação, a interação conversacional e a bancada de estudo.

```
+------------+------------------------------------------+---------------------+
| Coluna 1   | Coluna 2                                 | Coluna 3            |
| Sidebar    | Chat Central do Tutor                    | Painel de Estudo    |
| (268px)    | (Flexível, Centralizado máx 860px)       | (440px a 940px)     |
|            |                                          |                     |
| [+ Novo]   | [Header: Título Chat · Cota · Painel]    | [Abas Ladrilhos]    |
|            |                                          | [🟡 🔵 🌸 🟣 🔴 🟢] |
| Chats:     |  Aluno: Dúvida ou Pergunta               |                     |
| · Hoje     |  Yoka: Explicação Literata com Citação   | [Conteúdo Dinâmico: |
| · Semana   |                                          |  Folha de Prova /   |
|            |  [ Card Playground: Visualizar | Código] |  Deck de Cartões /  |
|            |                                          |  Mapa Mental /      |
| [Perfil &  |  [ Pensando há 6s... (Busca Wikipédia) ] |  Progresso Atual ]  |
|  Planos]   |  [ Compositor: Pílulas + Input + Mic ]   |                     |
+------------+------------------------------------------+---------------------+
```

### 3.2 Detalhamento das Colunas

#### Coluna 1: Sidebar de Navegação (268px)
- **Fundo**: `#0A0A0A`, borda direita 1px `#1C1C1C`.
- **Botão Superior "+ Novo Chat"**:
  - Largura total, altura 40px, fundo `rgba(124, 58, 237, 0.16)`, borda 1px `#7C3AED`, texto `#A78BFA` com ícone `Plus`.
  - Hover: Fundo roxo sólido `#7C3AED`, texto branco `#FFFFFF`.
- **Lista de Histórico de Chats**:
  - Agrupamentos temporais com texto de suporte em caixa alta sóbria: "HOJE", "ESTA SEMANA", "ANTERIORES".
  - Item de Chat:
    - Altura 38px, cantos arredondados 8px, padding horizontal 10px.
    - Fundo inativo: transparente. Hover: `#171717`. Ativo: `#1F1F1F` com borda lateral esquerda de 2px roxo `#7C3AED`.
    - Título truncado em 80 caracteres.
    - Menu de opções rápidas (`...`): Renomear, Esquecer memória (reseta resumo e mapa sem apagar mensagens), Excluir chat.
- **Card de Perfil & Status no Rodapé**:
  - Fundo `#111111`, borda 1px `#1C1C1C`, raio 10px.
  - Avatar do aluno (com fallback para inicial), Nome do usuário, Badge do Plano Atual (`Livre`, `Estudo`, `Foco`, `Tutor`).
  - Botão de atalho para Planos/Checkout e Configurações de Perfil.

#### Coluna 2: Chat Central Espaçoso
- **Header Superior do Chat**:
  - Altura 56px, fundo `#000000`, borda inferior 1px `#1C1C1C`.
  - Botão de colapsar Sidebar à esquerda.
  - Título do Chat com clique duplo para renomear em linha.
  - Medidor de Cota Diária: Pílula discreta (ex: `24/30 perguntas restantes hoje`).
  - Botão de alternar Painel Lateral à direita (com badge indicando pendências se houver cartões para revisar).
- **Área de Conversa (Scroll Suave)**:
  - **Mensagem do Aluno**:
    - Alinhada à direita, fundo `#171717`, borda 1px `#2A2A2A`, raio 16px 16px 4px 16px, texto `#F4F4F5`, tipografia `Figtree`.
  - **Mensagem do Tutor (Yoka)**:
    - Alinhada à esquerda, layout aberto com ícone da marca Yoka ao topo.
    - Tipografia de leitura: `Literata` 17px/1.65, garantindo leitura imersiva e sem cansaço visual.
    - Citações de busca com badges azuis Google `#4285F4`, trazendo trecho autêntico da fonte e link externo seguro.
    - Barra de Ações Rápidas no Rodapé da Mensagem:
      - Botão discreto "Ouvir explicação" (ícone `Volume2` Lucide cinza `#A3A3A3`, hover roxo `#A78BFA`): aciona síntese de voz (Fish Audio / ElevenLabs).
      - Botão "Copiar síntese" (ícone `Copy` Lucide).
  - **Cards de Playground Interativo**:
    - Container isolado com fundo `#0A0A0A`, borda 1px `#2A2A2A`, raio 12px.
    - Header do card: Título da simulação didática (ex: "Circuito Oscilante RLC" ou "Equivalência de Frações").
    - Toggle de abas: `[ Visualizar | Código ]`.
    - Botão "Expandir Modal" (ícone `Maximize2` Lucide) que abre a simulação em tela cheia com fundo `#000000` para estudo imersivo.
    - Conteúdo em iframe com CSP opaca, controles táteis nativos (sliders, toggles e botões acessíveis).
  - **Faixa de Recorte Pedagógico (Modo `perguntar`)**:
    - Exibida quando o aluno faz uma solicitação inicial ampla (ex: "Quero aprender física quântica").
    - O tutor responde com uma pergunta precisa e gera de 2 a 4 opções temáticas estruturadas com total consistência visual (sem carnaval de cores):
      - Todas as opções usam container limpo: fundo `#111111`, borda 1px `#2A2A2A`, raio 10px, padding vertical 10px, padding horizontal 14px, texto `#F4F4F5` em `Figtree` 14px.
      - Marcador de opção: Badge circular com letra "A", "B", "C", "D" em cinza `#A3A3A3`.
      - Efeito Hover / Teclado: Borda destaca em roxo puro `#7C3AED`, fundo passa a `#171717`, badge vira roxo sólido com letra branca.
  - **Feedback Dinâmico de IA Pensando**:
    - A fala do aluno já é fixada no chat imediatamente.
    - Caixa do tutor exibe cronômetro suave em segundos (ex: `Pensando há 3s...`).
    - Após 12 segundos: exibe dica contextual do processo (ex: `Consultando fontes na Wikipédia em português...`, `Organizando tópicos da prova...`).
    - Indicador de barras ou pontos com animação pura respeitando acessibilidade.
- **Compositor Dinâmico Acolhedor**:
  - Posicionado na base do chat, centralizado (largura máxima 768px).
  - Container com fundo `#111111`, borda 1px `#2A2A2A`, raio 16px, anel de foco em `#7C3AED`.
  - **Pílulas de Atalho Contextuais (Dinamismo Real)**:
    - *Em Chat Vazio (0 mensagens)*: Nenhuma pílula de artefato é exibida no compositor para não gerar sobrecarga cognitiva (o Empty State com 3 cartões no centro é o protagonista).
    - *Após 1ª Resposta do Tutor*: Deslizam suavemente sobre o campo as ações de aprofundamento sugeridas:
      - 🟣 "Gerar Prova deste tópico" (`#7C3AED`)
      - 🔴 "Criar 5 Cartões" (`#EA4335`)
      - 🌸 "Ver no Mapa Mental" (`#EC4899`)
      - 🟡 "Resumo dos Pontos" (`#FBBC04`)
  - **Campo de Entrada de Texto**:
    - Textarea autoexpansível (44px a 160px), placeholder: "Faça uma pergunta, tire uma dúvida ou peça uma prova..."
  - **Controles Laterais**:
    - Botão Microfone: Redondo, fundo `#1F1F1F`, hover `#2A2A2A`, grava até 60s e envia áudio para transcrição via Fish Audio.
    - Botão Enviar: Círculo 38px, roxo sólido `#7C3AED`, hover `#6D28D9`, ícone de seta para cima em branco.

#### Coluna 3: Painel Lateral de Estudo (440px a 940px)
- **Fundo**: `#0A0A0A`, borda esquerda 1px `#1C1C1C`.
- **Alça de Redimensionamento**: Permite arrastar para expandir a largura entre 440px e 940px para telas largas.
- **Barra de Abas com os Ladrilhos Google (7 Ferramentas)**:
  - 7 abas horizontais com ícones nativos e contadores de pendência (barra sóbria sem gritar):
    - 🟡 **Resumo** (`ScrollText`): Síntese dos tópicos aprendidos no chat atual.
    - 🔵 **Fontes** (`Library`): Lista de links, artigos e referências consultadas.
    - 🌸 **Mapa Mental** (`Waypoints`): Visualização gráfica dos nós de conhecimento.
    - 🟣 **Prova** (`ClipboardList`): Avaliação em papel branco puro com questões.
    - 🔴 **Cartões** (`Layers`): Pilha de revisão ativa Leitner.
    - 🟢 **Progresso** (`TrendingUp`): Métricas de acerto, histórico e evolução.
    - 🏆 **Desafio** (`Trophy`): Quiz rápido com tempo por pergunta (solo ou sala multiplayer para até 16 alunos).

---

## 4. Prancha 03: Sistemas de Estudo (Prova, Cartões e Mapa Mental)

### 4.1 Prova de Estudo em Papel Branco Autêntico
- **Filosofia**: A sensação autêntica de resolver uma prova em folha sulfite, com máxima concentração e sem distrações visuais.
- **Container da Folha**:
  - Fundo `#FFFFFF` sólido, cantos arredondados sutis de 6px, borda 1px `#E4E4E7`, sombra plana limpa, centralizada na área de estudo.
- **Cabeçalho da Prova**:
  - Tipografia `Syne` em caixa alta: "PROVA DE FIXAÇÃO DE CONTEÚDO · YOKA".
  - Metadados: Data, Matéria, Número de Questões (4 a 8 itens).
  - Barra de Ferramentas:
    - Alternador de Modo: `[ Responder | Desenhar / Rascunho ]`.
    - Botão "Baixar PDF" (gera PDF limpo sem gabarito para impressão).
    - Botão "Compartilhar Link" (gera link público `/p/:token` válido por 7 dias).
- **Modo Desenhar / Rascunho**:
  - Em vez de sobrepor a grade em cima da questão inteira (o que cobriria o enunciado e dificultaria o raciocínio), a grade métrica em SVG nativo cinza claro `#E4E4E7` fica contida na "Área de Rascunho e Cálculos" dedicada logo abaixo do enunciado (ou em aba retrátil ao lado da folha). O aluno lê a questão com clareza máxima no papel sulfite e faz suas contas na área pautada/milimetrada sem obstrução visual.
  - Caneta preta sólida `#000000`, marca-texto amarelo semitransparente, borracha vetorial por aproximação e suporte total a `Ctrl+Z` / `⌘Z` para desfazer traços.
- **Tipos de Questões & Enunciados**:
  - Enunciados renderizados em `Literata` 16px preto `#09090B`.
  - Fórmulas matemáticas TeX renderizadas como fração gráfica nativa (`\frac{a}{b}`) e expoentes (`x^2`).
  - Múltipla Escolha: Alternativas em Radio buttons customizados limpos com letras A, B, C, D.
  - Escrita: Campo de texto pautado elegante para resposta fundamentada.
  - Rascunho de cálculo: O modelo avalia a área desenhada com foco na linha final de resultado.
- **Estado Pós-Entrega e Correção**:
  - Gabarito nunca vaza antes da entrega.
  - Ao entregar, cada questão recebe selo cromático nítido:
    - ✓ **Correta**: Borda verde `#34A853`, pontuação integral (+1.0).
    - ½ **Parcial**: Borda âmbar `#FBBC04`, pontuação média (+0.5).
    - ✗ **Incorreta**: Borda vermelha `#EA4335`, pontuação nula (0.0).
  - Explicação imediata: Bloco "Resposta Esperada" e "Por quê detalhado" explicando o fundamento da resposta.
  - Carimbo final no topo da folha com a nota (ex: `8.5 / 10.0`), acompanhado de Elogio e Crítica formativa.

### 4.2 Cartões de Revisão Espaçada (Leitner 3D)
- **Filosofia**: Prática de recuperação ativa (Retrieval Practice) sem atrito mental.
- **Métrica da Sessão**: Contador de topo "Fila de hoje: 6 cartões para revisar".
- **O Cartão 3D**:
  - Dimensões: 520px de largura por 340px de altura.
  - Fundo `#111111`, borda 1px `#2A2A2A`, raio 16px.
  - Frente: Pergunta em `Literata` 22px centralizada com instrução sutil no rodapé: "Pressione Espaço ou clique para virar".
  - Transição de Giro: Virada 3D `rotateY(180deg)` fluida com aceleração de hardware.
  - Verso: Resposta fundamentada com destaque nos conceitos-chave.
- **Barra de Julgamento Tátil**:
  - Botão Vermelho `[ 1 ] Errei`: Fundo `#EA4335`, texto branco. Volta o cartão imediatamente para a Caixa 1 e para o fim da fila de hoje.
  - Botão Verde `[ 2 ] Acertei`: Fundo `#34A853`, texto branco. Promove o cartão para a próxima caixa de Leitner (Caixas 1 a 5, com intervalos de 0, 1, 3, 7 e 16 dias).
  - Atalhos físicos de teclado mapeados: Teclas `Espaço`, `1` e `2` ativas sempre que o foco não estiver em um campo de texto.

### 4.3 Mapa Mental em Árvore Equilibrada
- **Filosofia**: Visão holística das conexões conceituais aprendidas durante a conversa.
- **Canvas Infinito**:
  - Fundo `#000000`, navegação por arrastar (pan) e zoom com scroll do mouse ou pinça no trackpad. Botão "Centralizar / Ajustar" para enquadrar a árvore inteira.
- **Estrutura dos Nós**:
  - Nó Raiz central com o assunto do estudo.
  - Ramos equilibrados automaticamente à esquerda e à direita.
  - Cor dos nós indica o nível de domínio do aluno (com estrita garantia de contraste WCAG AA):
    - 🟢 Verde `#34A853`: Conceito dominado / firme (Texto branco `#FFFFFF`, contraste 4.6:1).
    - 🟡 Amarelo `#FBBC04`: Conceito em estudo / revisão (Texto preto puro `#000000`, contraste 10.5:1 — proibido texto branco sobre amarelo).
    - 🟣 Roxo `#7C3AED`: Conceito novo recém-apresentado (Texto branco `#FFFFFF`, contraste 5.7:1).
  - Nós criados manualmente pelo aluno possuem borda tracejada de 1.5px.
- **Interações ao Clicar no Nó**:
  - Popover com ações contextuais:
    - "Explicar este ponto no chat": Envia comando direto ao tutor.
    - "Adicionar subtópico": Cria ramo filho manual.
    - "Remover ramo": Disponível exclusivamente para ramos criados pelo aluno.

---

## 5. Prancha 04: Painel Administrativo (/admin)

### 5.1 Regras de Acesso e Segurança
- O acesso a `/admin` e `/api/admin` exige estritamente identificação em `ADMIN_USER_IDS` (e opcionalmente `ADMIN_EMAILS`).
- Qualquer usuário não autorizado recebe resposta HTTP `404 Not Found` (não revela a existência do painel).
- O administrador não pode pausar a própria conta.

### 5.2 Estrutura de Navegação em 4 Abas Diretas
Interface sóbria e altamente operacional, dividida em quatro abas com ações rápidas em linha:
1. `[ Pessoas & Planos ]`
2. `[ Transações Z.PAY ]`
3. `[ Anúncio & Frases ]`
4. `[ Atividade & Manutenção ]`

```
+-----------------------------------------------------------------------------+
| YOKA · ADMIN                                                                |
| Painel de Gestão e Operação                                                 |
|                                                                             |
| [ Pessoas & Planos ]  [ Transações Z.PAY ]  [ Anúncio & Frases ]  [ Atividade ]
+-----------------------------------------------------------------------------+
| (Conteúdo da Aba Selecionada com Ações Rápidas em Linha)                    |
+-----------------------------------------------------------------------------+
```

### 5.3 Especificação Detalhada de Cada Aba

#### Aba 1: [ Pessoas & Planos ]
- **Barra de Busca e Filtros**: Campo de busca em tempo real por Nome, E-mail ou User ID.
- **Tabela de Usuários**:
  - Colunas:
    1. Usuário: Nome e e-mail com identificador truncado.
    2. Plano: Badge colorido (`Livre` cinza, `Estudo` azul, `Foco` rosa, `Tutor` roxo).
    3. Cota Hoje: Barra de progresso com contagem (ex: `18/80`).
    4. Validade: Data de término do plano ou indicador de plano livre.
    5. Status: Badge verde `Ativo` ou vermelho `Pausado`.
    6. Ações na Linha (Otimizadas para evitar sobrecarga visual):
       - Ações Primárias Visíveis em Linha:
         - Dropdown "Mudar Plano": Seleção instantânea de novo plano.
         - Botão "+30 dias": Extensão de validade com trava de concorrência (`planoAteEsperado`).
       - Menu de Ações Rápidas (`...`):
         - "Zerar Cota Hoje": Restaura cota diária do aluno para zero perguntas consumidas.
         - "Pausar / Despausar": Modal para definir motivo do bloqueio e prazo em horas/dias.
         - "Revogar Sessão": Invalida tokens JWT antigos forçando novo login.
         - "Recado Individual": Envia aviso exclusivo para a tela desse aluno.

#### Aba 2: [ Transações Z.PAY ]
- **Visão Geral Financeira**:
  - 3 Cards métricos: Faturamento Mensal (R$), Assinantes Ativos por Plano, Checkouts Abertos vs Pagos.
- **Tabela de Checkouts e Conciliação**:
  - Colunas: ID Checkout, Usuário/E-mail, Valor (R$), Status (`PAGO` verde, `PENDENTE` amarelo, `EXPIRADO` cinza, `FALHOU` vermelho), Data/Hora.
  - Ação em Linha:
    - Botão "Conciliar Agora": Executa verificação autenticada em `POST /api/planos/conciliacao` contra a API da Z.PAY, promovendo pagamentos confirmados sem aguardar webhook.
    - Seletor de Desconto Administrativo: Permite aplicar desconto de 0% a 90% em planos garantindo o piso mínimo de R$ 2,00.

#### Aba 3: [ Anúncio & Frases ]
- **Gerenciador de Anúncio Global**:
  - Campo de texto (4 a 140 caracteres, sem tags HTML permitidas).
  - Seletor de Severidade Visual:
    - 🟣 `info` (Roxo `#7C3AED`): Novidades e comunicados gerais.
    - 🟡 `aviso` (Âmbar `#FBBC04`): Alertas operacionais ou avisos de fila.
    - 🌸 `urgente` (Rosa `#EC4899`): Notificações críticas que exigem clique de confirmação explícito pelo aluno para dispensar.
  - Duração: Seletor de validade em horas (ex: 2h, 6h, 24h, 48h).
  - Botão Primário: "Publicar Anúncio Global" / Botão Secundário: "Remover Anúncio Ativo".
- **Editor de Frases de Espera do Tutor**:
  - Configuração das frases exibidas nos 6 contextos de processamento da IA:
    1. Geral: "Organizando raciocínio didático..."
    2. Pesquisa: "Buscando fontes confiáveis na Wikipédia..."
    3. Prova: "Elaborando questões com base no chat..."
    4. Correção: "Analisando acertos e fundamentação..."
    5. Mapa: "Estruturando árvore de conhecimento..."
    6. Cartões: "Gerando perguntas de recuperação ativa..."
  - Botão "Restaurar Textos Padrão".

#### Aba 4: [ Atividade & Manutenção ]
- **Controle de Manutenção do Sistema**:
  - Toggle de Manutenção Geral com diálogo de segurança.
  - Campo de Mensagem de Manutenção: Texto exibido aos usuários durante a indisponibilidade.
  - Previsão de Retorno: Data/Hora calculada.
  - Comportamento: Mutações de estudo e compras passam a responder com `503 MANUTENCAO`, mantendo Auth e exclusão de conta intactas para garantia de privacidade.
- **Configuração da Atividade Visual**:
  - Tipo de Indicador da IA: Seletor entre `Barras` ou `Pontos`.
  - Ritmo de Movimento: `Padrão`, `Suave` ou `Estático`.
- **Feed de Auditoria em Tempo Real**:
  - Lista das últimas 50 operações sensíveis: Timestamp, Administrador, Ação executada, Alvo e Resultado (com sanitização completa: sem senhas, sem prompts e sem chaves expostas).

---

## 6. Pranchas de Estado e Microinterações Especiais

### 6.1 Estados Vazios (Empty States) que Guiam a Ação
1. **Chat Novo sem Mensagens**:
   - Título acolhedor: "Sobre o que vamos estudar hoje?"
   - Três cartões de sugestão interativa que demonstram as ferramentas do ecossistema Yoka em 1 clique:
     - 🧪 **"Explicar Fotossíntese"** + *Gera 3 cartões de fixação imediata*
     - 📐 **"Fórmula de Bhaskara"** + *Abre folha de prova para praticar*
     - 🏛️ **"Revolução Francesa"** + *Monta árvore conceitual no Mapa Mental*
   - Clicar em qualquer cartão preenche o compositor e inicia a sessão completa com a ferramenta correspondente ativa no painel lateral.
2. **Nenhuma Prova Gerada**:
   - Desenho de uma prancheta limpa com a frase: "Você ainda não fez uma prova neste tópico."
   - Botão direto: "Gerar Primeira Prova Agora".
3. **Nenhum Cartão para Revisar Hoje**:
   - Ícone verde comemorativo: "Tudo limpo por hoje! Você dominou todos os cartões agendados."
   - Texto de apoio informando a data da próxima revisão espaçada.

### 6.2 Acessibilidade e Teclado
- Foco visível com anel de 2px sólido roxo `#A78BFA` com deslocamento de 2px (`outline-offset: 2px`).
- Navegação completa por teclado via Tab, Shift+Tab, Enter e setas para cima/baixo em menus.
- Atalhos rápidos documentados:
  - `Espaço`: Vira o cartão Leitner 3D.
  - `1`: Registra "Errei" no cartão Leitner.
  - `2`: Registra "Acertei" no cartão Leitner.
  - `Ctrl + Z` / `⌘ + Z`: Desfaz último traço na área de desenho da prova ou mapa.
  - `Esc`: Fecha modais de playground, gaveta de sidebar e painel de estudos.
