// Loader dos testes em Node puro (*.node-test.mjs): resolve o alias "@/" a partir da pasta atual
// (rode da raiz do projeto) e completa ".ts" em imports sem extensão, como o bundler faria.
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { existsSync } from "node:fs";

registerHooks({
  resolve(specifier, context, nextResolve) {
    let resolved = specifier;
    if (specifier.startsWith("@/")) resolved = pathToFileURL(path.resolve(specifier.slice(2))).href;
    if (resolved.startsWith("file:") && !path.extname(fileURLToPath(resolved)) && existsSync(fileURLToPath(resolved) + ".ts")) {
      resolved += ".ts";
    }
    if (resolved.startsWith("./") || resolved.startsWith("../")) {
      const absolute = new URL(resolved, context.parentURL);
      if (!path.extname(fileURLToPath(absolute)) && existsSync(fileURLToPath(absolute) + ".ts")) resolved += ".ts";
    }
    return nextResolve(resolved, context);
  },
});
