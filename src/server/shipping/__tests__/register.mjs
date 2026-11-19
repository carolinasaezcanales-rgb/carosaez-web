// Hook de resolución para correr las pruebas con `node --test` sin build: soporta el alias "@/" y rutas sin extensión.
import { register } from "node:module";
register("./resolve-hook.mjs", import.meta.url);
