import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve as resolvePath } from "node:path";

const root = resolvePath(dirname(fileURLToPath(import.meta.url)), "../../../..");
const exts = [".ts", ".tsx", "/index.ts", ".json"];

function tryFile(base) {
  if (existsSync(base) && !base.endsWith("/")) {
    try {
      if (!existsSync(base + "/")) return base;
    } catch {}
  }
  for (const e of exts) if (existsSync(base + e)) return base + e;
  return null;
}

export async function resolve(specifier, context, next) {
  let target = null;
  if (specifier.startsWith("@/")) target = tryFile(resolvePath(root, "src", specifier.slice(2)));
  else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    target = tryFile(resolvePath(dirname(fileURLToPath(context.parentURL)), specifier));
  }
  if (target) {
    const url = pathToFileURL(target).href;
    return next(url, context).catch(() => ({ url, shortCircuit: true, format: target.endsWith(".json") ? "json" : "module" }));
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.endsWith(".json")) return next(url, { ...context, importAttributes: { type: "json" } });
  return next(url, context);
}
