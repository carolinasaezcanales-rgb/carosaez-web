// Permite que un script de verificación importe CUALQUIER módulo del servidor con `node` puro:
//  - transpila el TypeScript del proyecto con el `typescript` instalado (node solo quita tipos y no acepta, por ejemplo,
//    las propiedades declaradas en el constructor de `WebpayError`);
//  - `server-only` (que Next resuelve por su cuenta) queda como módulo vacío;
//  - las fotos y hojas de estilo importadas quedan como un objeto de relleno.
// Va junto a alias-register.mjs (que resuelve "@/..."):
//   node --env-file=.env.local --import ./scripts/ts-register.mjs --import ./scripts/alias-register.mjs scripts/verify-mercadopago.mts
import { readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const ts = createRequire(import.meta.url)("typescript");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,export{}", shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && /\.(ts|tsx|mts)$/.test(url) && !url.includes("/node_modules/")) {
      const fileName = fileURLToPath(url);
      const output = ts.transpileModule(readFileSync(fileName, "utf8"), {
        fileName,
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, isolatedModules: true },
      });
      return { format: "module", source: output.outputText, shortCircuit: true };
    }
    if (/\.(jpe?g|png|webp|avif|gif|svg|css)$/.test(url)) {
      return { format: "module", source: 'export default { src: "/relleno", width: 1, height: 1, blurDataURL: "" };', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
