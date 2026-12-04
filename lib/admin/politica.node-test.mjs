import assert from "node:assert/strict";
import test from "node:test";
import { adminAutorizado, emailReservadoParaAdmin } from "./politica.ts";

function comConfiguracao(emails, ids, verificar) {
  const anteriorEmails = process.env.ADMIN_EMAILS;
  const anteriorIds = process.env.ADMIN_USER_IDS;
  if (emails === null) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = emails;
  if (ids === null) delete process.env.ADMIN_USER_IDS;
  else process.env.ADMIN_USER_IDS = ids;
  try {
    verificar();
  } finally {
    if (anteriorEmails === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = anteriorEmails;
    if (anteriorIds === undefined) delete process.env.ADMIN_USER_IDS;
    else process.env.ADMIN_USER_IDS = anteriorIds;
  }
}

test("e-mail de admin não concede acesso a uma identidade local diferente", () => {
  comConfiguracao(" dona@yoka.dev ", "google-owner-123", () => {
    assert.equal(adminAutorizado("dona@yoka.dev", "google-owner-123"), true);
    assert.equal(adminAutorizado("dona@yoka.dev", "local-shadow-456"), false);
    assert.equal(adminAutorizado("dona@yoka.dev", null), false);
  });
});

test("ID de admin basta quando não há restrição adicional de e-mail", () => {
  comConfiguracao(null, "owner-123, outro-456", () => {
    assert.equal(adminAutorizado("alguem@exemplo.com", "owner-123"), true);
    assert.equal(adminAutorizado("alguem@exemplo.com", "atacante-789"), false);
  });
});

test("sem identidade provisionada, e-mail de admin não abre o painel", () => {
  comConfiguracao("dona@yoka.dev", null, () => {
    assert.equal(adminAutorizado("dona@yoka.dev", "local-shadow-456"), false);
  });
});

test("cadastro local não pode reivindicar e-mail reservado a admin", () => {
  comConfiguracao(" Dona@Yoka.dev ", "owner-123", () => {
    assert.equal(emailReservadoParaAdmin("dona@yoka.dev"), true);
    assert.equal(emailReservadoParaAdmin("aluno@yoka.dev"), false);
  });
});
