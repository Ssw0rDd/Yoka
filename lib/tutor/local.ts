// Modelo de mentira para desenvolver sem chave (KAFOX_API_KEY=local). Reconhece a função por
// trechos do prompt de sistema e devolve um JSON fixo no formato que ela espera.
import { textoDaMensagem, type MensagemModelo } from "./types";
import { consultaDaFala } from "@/lib/busca/consulta";
import { Cancelado } from "./cancelamento";

// Cede uma volta do event loop para um cancelamento já pedido chegar antes da resposta.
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

// O pedido do aluno vem entre <aluno> e </aluno> na mensagem do usuário.
function alunoDe(usuario: string) {
  const miolo = usuario.split("<aluno>")[1]?.split("</aluno>")[0] ?? usuario;
  return miolo.trim();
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
