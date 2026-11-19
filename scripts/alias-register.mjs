// Permite ejecutar los scripts .mts con `node` puro: resuelve el alias "@/..." (src/) y las extensiones .ts/.tsx.
// Uso: node --env-file=.env.local --import ./scripts/alias-register.mjs scripts/seed.mts
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolvePath(dirname(fileURLToPath(import.meta.url)), "..");
const EXT = [".ts", ".tsx", ".mts", ".js", ".mjs", "/index.ts", "/index.tsx"];

function tryFile(base) {
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of EXT) if (existsSync(base + ext)) return base + ext;
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    // Solo código TypeScript del proyecto (los paquetes de node_modules usan su propia resolución).
    const parent = context.parentURL ?? "";
    if (!/\.(mts|ts|tsx)$/.test(parent) && !specifier.startsWith("@/")) return nextResolve(specifier, context);
    if (!context.conditions?.includes("import")) return nextResolve(specifier, context);
    if (specifier.startsWith("@/")) {
      const file = tryFile(resolvePath(root, "src", specifier.slice(2)));
      if (file) return nextResolve(pathToFileURL(file).href, context);
    } else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      const file = tryFile(resolvePath(dirname(fileURLToPath(context.parentURL)), specifier));
      if (file) return nextResolve(pathToFileURL(file).href, context);
    }
    return nextResolve(specifier, context);
  },
});
