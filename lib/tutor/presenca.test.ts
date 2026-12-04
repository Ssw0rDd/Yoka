import { describe, expect, it } from "vitest";
import { assuntoCurto, AVISO_PARADA, anunciarFase, classeDaFala, classeDaFaixa, classeDaLateral, classeDaQuestao, classeDasBoasVindas, classeDoGiro, classeDoPainel, classeDosCartoes, comFalaInterrompida, deveCorrerLetreiro, duracaoDoLetreiro, fraseDaEtapa, fraseDoBalao, frasePensando, regiaoDoFio, textoDaFase, textoDeVoz, textoNaConversa, textoVisivelDaFase } from "./presenca";

describe("presença da conversa", () => {
  it("diz o que está fazendo, e admite a demora sem mudar de assunto", () => {
    expect(frasePensando("prova", 3)).toBe("Estou montando a prova com o que já vimos");
    expect(frasePensando("desafio", 3)).toBe("Estou montando perguntas rápidas");
    expect(frasePensando("resumo", 3)).toBe("Estou relendo o chat para resumir");
    expect(frasePensando("explicar_de_volta", 3)).toBe("Estou comparando com o que o chat já cobriu");
    expect(frasePensando("tentativa", 20)).toBe("Estou lendo as suas respostas. Corrigir questão por questão leva um pouco mais");
    expect(frasePensando("fala", 90)).toContain("sigo tentando");
    expect(frasePensando("fala", 3, "fotossíntese")).toBe("Estou lendo a sua pergunta: fotossíntese");
    expect(frasePensando("voz", 4, assuntoCurto("era a Bastilha"))).toBe("Estou pensando no que você disse: era a Bastilha");
    expect(frasePensando("fala", 20, "fotossíntese")).toBe("Estou lendo a sua pergunta: fotossíntese. Uma explicação com cuidado leva alguns segundos");
    expect(frasePensando("fala", 20, "fotossíntese", { fala: "Estou na sua dúvida" })).toBe("Estou na sua dúvida: fotossíntese");
    expect(frasePensando("fala", 90, "fotossíntese", { fala: "Estou na sua dúvida" })).toBe("Estou na sua dúvida: fotossíntese. Os modelos estão lentos, e eu sigo tentando");
    expect(fraseDoBalao("voz", 20, "era a Bastilha", { voz: "Estou na frase", fala: "Estou na escrita" })).toBe("Estou na frase: era a Bastilha");
    expect(fraseDoBalao("fala", 20, "era a Bastilha", { voz: "Estou na frase", fala: "Estou na escrita" })).toBe("Estou na escrita: era a Bastilha");
    expect(regiaoDoFio(true)).toBe("off");
    expect(regiaoDoFio(false)).toBe("polite");
    expect(classeDoGiro("sem")).toBe("girando movimento-sem");
    expect(classeDoGiro("suave")).toBe("girando movimento-suave");
    expect(classeDosCartoes("sem")).toBe("cartoes movimento-sem");
    expect(classeDosCartoes("padrao")).toBe("cartoes movimento-padrao");
    expect(classeDoPainel(false, "sem")).toBe("painel movimento-sem");
    expect(classeDoPainel(true, "suave")).toBe("painel largo movimento-suave");
    expect(classeDaQuestao("sem")).toBe("questao movimento-sem");
    expect(classeDaQuestao("padrao", "certa")).toBe("questao movimento-padrao certa");
    expect(classeDaFaixa("sem")).toBe("faixa faixa-info movimento-sem");
    expect(classeDaFaixa("suave", "urgente")).toBe("faixa faixa-urgente movimento-suave");
    expect(classeDasBoasVindas("sem")).toBe("boas-vindas movimento-sem");
    expect(classeDasBoasVindas("suave")).toBe("boas-vindas movimento-suave");
    expect(deveCorrerLetreiro(true, "sem", false)).toBe(false);
    expect(deveCorrerLetreiro(true, "padrao", true)).toBe(false);
    expect(deveCorrerLetreiro(true, "suave", false)).toBe(true);
    expect(deveCorrerLetreiro(false, "padrao", false)).toBe(false);
    expect(duracaoDoLetreiro(30, "padrao")).toBe(10);
    expect(duracaoDoLetreiro(30, "suave")).toBe(20);
    expect(classeDaLateral(false, "sem")).toBe("lateral movimento-sem");
    expect(classeDaLateral(true, "suave")).toBe("lateral aberta movimento-suave");
    expect(anunciarFase(true)).toBe("off");
    expect(anunciarFase(false)).toBe("polite");
    expect(textoVisivelDaFase("A transcrição falhou.", "Pode falar")).toBe("");
    expect(textoVisivelDaFase("  ", "Pode falar")).toBe("Pode falar");
    expect(frasePensando("prova", 3, "fotossíntese")).toBe("Estou montando a prova com o que já vimos");
    expect(assuntoCurto("a")).toBe("");
    expect(assuntoCurto("x".repeat(50))).toMatch(/…$/);
    expect(AVISO_PARADA).toBe("Parei. Essa pergunta não entrou na conta de hoje.");
    expect(AVISO_PARADA).not.toMatch(/não responderam|falhou/i);
  });

  it("frases de espera não prometem progresso que ninguém mediu", () => {
    const tipos = ["fala", "escolha", "prova", "tentativa", "cartoes", "desafio", "resumo", "explicar_de_volta", "voz"];
    for (const tipo of tipos) {
      for (const segundos of [0, 20]) {
        expect(frasePensando(tipo, segundos)).not.toMatch(/saindo|quase|já vai|pronto|\d+ ?%/i);
      }
    }
  });

  it("com etapa, o balão diz o passo real do turno", () => {
    expect(fraseDaEtapa({ id: "buscar", detalhe: "gás nobre" })).toBe("Estou buscando fontes sobre gás nobre");
    expect(fraseDaEtapa({ id: "buscar" })).toBe("Estou buscando fontes");
    expect(fraseDaEtapa({ id: "escrever", detalhe: "com 3 fontes" })).toBe("Estou escrevendo a explicação com 3 fontes");
    expect(fraseDaEtapa({ id: "escrever", detalhe: "sem fonte externa" })).toBe("Estou escrevendo a explicação, sem fonte externa");
    expect(fraseDaEtapa({ id: "escrever" }, "prova")).toBe("Estou escrevendo as questões");
    expect(fraseDaEtapa({ id: "escrever" }, "tentativa")).toBe("Estou corrigindo cada questão");
    expect(fraseDaEtapa({ id: "desenhar" })).toBe("Estou montando o exemplo visual");
    expect(fraseDaEtapa({ id: "revisar" })).toBe("Estou conferindo a resposta");
    // entender continua com a frase do pedido e a mensagem do admin.
    expect(fraseDoBalao("fala", 3, "fotossíntese agora", {}, { id: "entender" })).toBe("Estou lendo a sua pergunta: fotossíntese agora");
    expect(fraseDoBalao("fala", 3, "fotossíntese agora", { fala: "Estou na sua dúvida" }, { id: "entender" })).toBe("Estou na sua dúvida: fotossíntese agora");
    expect(fraseDoBalao("fala", 20, "fotossíntese agora", {}, { id: "escrever", detalhe: "com 2 fontes" })).toBe("Estou escrevendo a explicação com 2 fontes");
    expect(fraseDoBalao("fala", 90, "fotossíntese agora", {}, { id: "revisar" })).toBe("Estou conferindo a resposta. Os modelos estão lentos, e eu sigo tentando");
    expect(fraseDoBalao("fala", 3, "fotossíntese agora", {}, null)).toBe("Estou lendo a sua pergunta: fotossíntese agora");
  });

  it("uma fala cortada leva o motivo para o próximo turno", () => {
    expect(textoDeVoz("não era isso")).toBe("não era isso");
    expect(textoDeVoz("  era a Bastilha  ")).toBe("era a Bastilha");
    expect(textoNaConversa({ type: "voz", text: "era a Bastilha", cortou: true })).toBe("era a Bastilha");
    expect(comFalaInterrompida([], "  A Bastilha caiu em mil setecentos.  ")).toEqual([
      { role: "tutor", text: "No ar, antes do corte: A Bastilha caiu em mil setecentos." },
    ]);
    expect(comFalaInterrompida([{ role: "tutor", text: "A Bastilha caiu em mil setecentos." }], "A Bastilha caiu em mil setecentos.")).toEqual([
      { role: "tutor", text: "A Bastilha caiu em mil setecentos." },
    ]);
    expect(comFalaInterrompida([{ role: "tutor", text: "aula longa" }], "   ")).toEqual([{ role: "tutor", text: "aula longa" }]);
    expect(textoDaFase("ouvindo", 0, "", {}, "")).toBe("Pode falar");
    expect(textoDaFase("ouvindo", 0, "", {}, "", true)).toBe("Pode corrigir");
    expect(textoDaFase("ouvindo", 0, "", {}, AVISO_PARADA, true)).toBe(AVISO_PARADA);
    expect(textoDaFase("ouvindo", 0, "", {}, AVISO_PARADA)).toBe(AVISO_PARADA);
    expect(textoDaFase("falando", 3, "", {}, AVISO_PARADA)).toBe("Fale por cima para corrigir");
    expect(textoDaFase("pensando", 4, "era a Bastilha", {}, "")).toBe("Estou pensando no que você disse: era a Bastilha");
    expect(textoDaFase("pensando", 20, "Bastilha", { voz: "Estou na sua frase" }, "")).toBe("Estou na sua frase: Bastilha");
    expect(textoDaFase("pensando", 90, "Bastilha", { voz: "Estou na sua frase" }, "")).toBe("Estou na sua frase: Bastilha. Os modelos estão lentos, e eu sigo tentando");
    expect(classeDaFala(true, true)).toBe("msg-tutor falando chegou");
    expect(classeDaFala(true, false)).toBe("msg-tutor chegou");
    expect(classeDaFala(false, true)).toBe("msg-tutor falando");
    expect(classeDaFala(true, true, { indicador: "pontos", movimento: "sem" })).toBe("msg-tutor falando chegou indicador-pontos movimento-sem");
    expect(classeDaFala(true, false, { indicador: "pontos", movimento: "sem" })).toBe("msg-tutor chegou");
  });
});
