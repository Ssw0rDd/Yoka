import assert from "node:assert/strict";
import test from "node:test";
import { ATIVIDADE_PADRAO, frasePensando, limparAtividadeVisual, limparMensagensEspera } from "./presenca.ts";

test("admin personaliza a espera sem perder o contexto da pergunta", () => {
  const mensagens = limparMensagensEspera({ fala: "Estou preparando a resposta", voz: "Já ouvi você" });
  assert.deepEqual(mensagens, { fala: "Estou preparando a resposta", voz: "Já ouvi você" });
  assert.equal(frasePensando("fala", 3, "frações", mensagens), "Estou preparando a resposta: frações");
  assert.equal(frasePensando("voz", 3, "Bastilha", mensagens), "Já ouvi você: Bastilha");
  assert.equal(frasePensando("prova", 3, "frações", mensagens), "Estou montando a prova com o que já vimos");
});

test("mensagens de espera aceitam apenas texto curto e tipos conhecidos", () => {
  assert.deepEqual(limparMensagensEspera({ fala: "  Uma resposta está vindo  ", voz: "" }), { fala: "Uma resposta está vindo" });
  assert.equal(limparMensagensEspera({ fala: "<script>alert(1)</script>" }), null);
  assert.equal(limparMensagensEspera({ fala: "x".repeat(91) }), null);
  assert.equal(limparMensagensEspera({ desconhecido: "qualquer coisa" }), null);
});

test("aparência da atividade aceita apenas indicador e ritmo conhecidos", () => {
  assert.deepEqual(ATIVIDADE_PADRAO, { indicador: "barras", movimento: "padrao" });
  assert.deepEqual(limparAtividadeVisual({ indicador: "pontos", movimento: "suave" }), { indicador: "pontos", movimento: "suave" });
  assert.equal(limparAtividadeVisual({ indicador: "barras", movimento: "rápido" }), null);
  assert.equal(limparAtividadeVisual({ indicador: "pontos" }), null);
  assert.equal(limparAtividadeVisual({ indicador: "barras", movimento: "sem", script: "alert(1)" }), null);
});
