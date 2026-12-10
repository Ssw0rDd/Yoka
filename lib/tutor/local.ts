import { textoDaMensagem, type MensagemModelo } from "./types";
import { consultaDaFala } from "@/lib/busca/consulta";
import { Cancelado } from "./cancelamento";

function darChanceAoCorte(signal?: AbortSignal): Promise<void> {
  if (!signal) return Promise.resolve();
  if (signal.aborted) return Promise.reject(new Cancelado());
  return new Promise((resolver, rejeitar) => {
    const aoCancelar = () => {
      clearTimeout(timer);
      rejeitar(new Cancelado());
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", aoCancelar);
      resolver();
    }, 0);
    signal.addEventListener("abort", aoCancelar, { once: true });
  });
}

function nomeLocal(aluno: string) {
  const palavras = consultaDaFala(aluno);
  if (!palavras) return "";
  return palavras.charAt(0).toUpperCase() + palavras.slice(1);
}

function alunoDe(usuario: string) {
  const miolo = usuario.split("<aluno>")[1]?.split("</aluno>")[0] ?? usuario;
  return miolo.trim();
}

let contadorLocal = 0;
const TEMAS_LOCAIS = [
  "Desafios para ampliar o hábito de leitura entre jovens no Brasil",
  "Caminhos para a mobilidade urbana sustentável nas grandes cidades",
  "Desafios para garantir o acesso à água potável no semiárido brasileiro",
  "Caminhos para combater a desinformação nas redes sociais",
  "Desafios para a inclusão digital de pessoas idosas no Brasil",
  "Caminhos para reduzir o desperdício de alimentos no país",
  "Desafios para a valorização do trabalho de cuidado no Brasil",
];
function respostaDoPreparo(sistema: string, usuario: string): string | null {
  if (sistema.includes("Função: conserto")) {
    return JSON.stringify({ html: usuario.split("<playground>")[1]?.split("</playground>")[0]?.trim() ?? "" });
  }
  if (sistema.includes("Função: simulado")) {
    const vagas = [...usuario.matchAll(/materia "(\w+)" \(([^)]*)\), estilo (\S+)/g)];
    return JSON.stringify({
      items: vagas.map((vaga) => {
        const n = (contadorLocal += 1);
        return {
          materia: vaga[1], estilo: vaga[3], tema: `${vaga[2]} (teste)`,
          stem: `Questão de teste número ${n} de ${vaga[2]}, no estilo ${vaga[3]}, feita sem a Kafox. Um trem percorre ${n * 10} km em 2 horas, em velocidade constante. Qual é a velocidade média dele?`,
          choices: [`${n * 5} km/h`, `${n * 10} km/h`, `${n * 20} km/h`, `${n * 2} km/h`, `${n * 40} km/h`].map((label, i) => ({ key: "ABCDE"[i], label })),
          answer: "A",
          why: `Velocidade média é distância dividida pelo tempo: ${n * 10} km em 2 h dá ${n * 5} km/h.`,
        };
      }),
    });
  }
  if (sistema.includes("Função: acervo_edital")) {
    return JSON.stringify({ temas: { matematica: ["Funções", "Geometria plana"], historia: ["Era Vargas"] }, obras: ["Dom Casmurro, Machado de Assis"] });
  }
  if (sistema.includes("Função: acervo_paginas")) {
    const paginas = [...usuario.matchAll(/<pagina numero="(\d+)">/g)].map((achado) => Number(achado[1]));
    return JSON.stringify({
      items: paginas.map((pagina) => ({
        numero: pagina, pagina, materia: "matematica", tema: "Tema de teste", figura: false,
        stem: `Enunciado de teste da página ${pagina}, lido sem a Kafox.`,
        choices: "ABCDE".split("").map((key) => ({ key, label: `Alternativa ${key} de teste` })),
      })),
    });
  }
  if (sistema.includes("Função: acervo")) {
    const materia = /<materias>\s*([a-z]+)/.exec(usuario)?.[1] ?? "matematica";
    const questoes = [...usuario.matchAll(/<questao numero="(\d+)"(?: lingua="(\w+)")?>/g)];
    return JSON.stringify({
      items: questoes.map((achado) => ({
        numero: Number(achado[1]), lingua: achado[2] ?? "", materia, tema: "Tema de teste", figura: false,
        stem: `Enunciado de teste da questão ${achado[1]}, organizado sem a Kafox.`,
        choices: "ABCDE".split("").map((key) => ({ key, label: `Alternativa ${key} da questão ${achado[1]}` })),
      })),
    });
  }
  if (sistema.includes("Função: redacao_tema")) {
    const [, dia = "0", mes = "0"] = /(\d{2})\/(\d{2})\/\d{4}/.exec(usuario) ?? [];
    const evitar = usuario.split("<evitar>")[1]?.split("</evitar>")[0] ?? "";
    const inicio = (Number(dia) + Number(mes) * 31) % TEMAS_LOCAIS.length;
    const ordem = TEMAS_LOCAIS.map((_, i) => TEMAS_LOCAIS[(inicio + i) % TEMAS_LOCAIS.length]!);
    const titulo = ordem.find((tema) => !evitar.includes(tema)) ?? ordem[0]!;
    return JSON.stringify({ titulo, textos: ["Texto motivador de teste, sem a Kafox.", "Segundo texto motivador de teste."] });
  }
  if (sistema.includes("Função: redacao")) {
    return JSON.stringify({
      competencias: [120, 120, 120, 120, 80].map((nota) => ({ nota, comentario: "Comentário de teste, sem a Kafox." })),
      resumo: "Correção de teste feita neste computador, sem a Kafox.",
    });
  }
  if (sistema.includes("Função: calendario")) {
    const [de] = /\d{4}-\d{2}-\d{2}/.exec(usuario.split("<periodo>")[1] ?? "") ?? [];
    if (!de) return JSON.stringify({ resumo: "", itens: [] });
    const materias = ["matematica", "historia", "biologia", "portugues", "fisica"];
    const itens = Array.from({ length: 7 }, (_, i) => ({
      dia: new Date(Date.parse(`${de}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10),
      materia: materias[i % materias.length],
      titulo: i === 6 ? "Simulado da semana" : "Estudo de teste",
      tipo: i === 6 ? "simulado" : "estudo",
      minutos: 45,
    }));
    return JSON.stringify({ resumo: "Plano de teste montado sem a Kafox.", itens });
  }
  return null;
}

export async function chamadaLocal(
  _modelo: string,
  mensagens: MensagemModelo[],
  opcoes?: { signal?: AbortSignal },
): Promise<string> {
  await darChanceAoCorte(opcoes?.signal);
  const sistema = textoDaMensagem(mensagens.find((mensagem) => mensagem.role === "system"));
  const usuario = textoDaMensagem(mensagens.find((mensagem) => mensagem.role === "user"));
  const aluno = alunoDe(usuario);

  if (sistema.includes("Função: visao")) {
    return JSON.stringify({
      legivel: true,
      transcricao: "Resolva: 2x + 3 = 11",
      descricao: "Foto de um caderno com uma equação do primeiro grau escrita à mão (descrição de teste, sem a Kafox).",
    });
  }

  const preparo = respostaDoPreparo(sistema, usuario);
  if (preparo !== null) return preparo;

  if (sistema.includes("Função: triagem")) {
    const escolha = aluno.startsWith("Escolhi");
    const vago = /ensin|estudar/i.test(aluno) && !/revolu|bastilha|queda|o que/i.test(aluno);
    if (vago && !escolha) {
      return JSON.stringify({
        mode: "perguntar",
        question: "Quer que eu comece de que nível?",
        title: nomeLocal(aluno),
        options: [
          { key: "A", label: "Do início" },
          { key: "B", label: "Intermediário" },
          { key: "C", label: "Um ponto específico" },
        ],
      });
    }
    return JSON.stringify({ mode: "explicar", question: "", options: [] });
  }

  if (sistema.includes("Escreva uma consulta curta")) {
    return JSON.stringify({ query: aluno.slice(0, 80) || "estudo", needImages: false });
  }

  if (sistema.includes("Escolha no máximo 3 documentos")) {
    return JSON.stringify({ sourceIds: ["local-1"], imageIds: [] });
  }

  if (sistema.includes("Função: escrita")) {
    const tema = aluno.replace(/^Escolhi\s+\S+:\s*/, "").slice(0, 160) || "o que você pediu";
    return JSON.stringify({
      explanation: `Você quer estudar ${tema}. Sem a Kafox, eu não abro fonte externa. A aula fica neste recorte, curta, até a chave do modelo estar no servidor.`,
      speechText: `Você quer estudar ${tema}. Esta fala saiu deste computador, sem fonte externa.`,
      sourceIds: [],
    });
  }

  if (sistema.includes("Função: prova")) {
    return JSON.stringify({
      ready: false,
      reason: "Sem o modelo remoto, ainda não monto prova. Peça de novo quando a chave estiver no servidor.",
      items: [],
    });
  }

  if (sistema.includes("Função: correcao")) {
    return JSON.stringify({ praise: "", critique: "" });
  }

  if (sistema.includes("Função: memoria")) {
    const tema = aluno.replace(/^Escolhi\s+\S+:\s*/, "").slice(0, 80);
    return JSON.stringify({
      unchanged: false,
      subject: tema || "estudo",
      level: aluno.startsWith("Escolhi") ? tema || "início" : "",
      goal: `estudar ${tema || "o pedido"}`,
      summary: `O último pedido foi: ${aluno.slice(0, 180)}`,
      title: nomeLocal(aluno),
      strengths: [],
      gaps: ["Ainda sem fonte externa neste modo."],
    });
  }

  const tema = aluno.replace(/^Escolhi\s+\S+:\s*/, "").slice(0, 48) || "Estudo";
  return JSON.stringify({
    nodes: [{ id: "pedido", title: tema, parentId: null, mastery: "estudando" }],
  });
}
