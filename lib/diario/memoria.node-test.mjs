import assert from "node:assert/strict";
import test from "node:test";
import "../test-loader.mjs";

const { Diario, mensagensParaTutor } = await import("./diario.ts");

test("esquecer corta o contexto anterior e mantém as mensagens visíveis", () => {
  const diario = new Diario([]);
  const chat = diario.criar("aluno");
  chat.memory.subject = "Frações";
  chat.messages.push({ id: "1", role: "aluno", text: "Estudo frações" });
  chat.messages.push({ id: "2", role: "tutor", text: "Vamos estudar frações" });

  const esquecido = diario.esquecer("aluno", chat.id);

  assert.equal(esquecido?.memory.subject, "");
  assert.equal(esquecido?.memoryCutoff, 2);
  assert.equal(esquecido?.memoryRevision, 1);
  assert.equal(esquecido?.messages.length, 2);
  assert.deepEqual(mensagensParaTutor(esquecido), []);
  esquecido.messages.push({ id: "3", role: "aluno", text: "Quero aprender álgebra" });
  assert.deepEqual(mensagensParaTutor(esquecido).map((mensagem) => mensagem.text), ["Quero aprender álgebra"]);
});

test("lista inclui memória removível mesmo sem resumo textual", () => {
  const diario = new Diario([]);
  const chat = diario.criar("aluno");
  chat.cartoes.push({ id: "cartao", frente: "Frente", verso: "Verso", caixa: 1, proxima: "2026-10-18" });
  assert.equal(diario.listar("aluno")[0].temMemoria, true);
  diario.esquecer("aluno", chat.id);
  assert.equal(diario.listar("aluno")[0].temMemoria, false);
});
