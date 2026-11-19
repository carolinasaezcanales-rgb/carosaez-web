# Google Ads · Campaña v1 (noviembre 2026)

> **8-nov-2026: los textos de esta v1 quedaron obsoletos.** Usar `busqueda-v2.md` (y los CSV regenerados de esta carpeta): la v1
> decía «hecho en Chile», «diseño propio», «collar y aros a juego» y «cambios en 30 días» en aros, cosas que el sitio ya no afirma.


Cuenta de Ads **543-954-4854** · Merchant Center **5898172669** · GA4 **G-8TBSHMFJF2**. Objetivo: primeras ventas medibles con un
presupuesto acotado y una estructura que después escale a Performance Max. Archivos de apoyo en esta carpeta:
`palabras-clave.csv`, `anuncios.csv`, `negativas.txt` (todo validado: titulares ≤30, descripciones ≤90, rutas ≤15).

## 0. Antes de gastar un peso (prerrequisitos, 20 minutos en la interfaz)
1. **Facturación** en Ads activa (ya actualizada el 5-nov).
2. **Vincular GA4 ↔ Ads**: Ads → Herramientas → Administrador de datos → Google Analytics (GA4) → vincular la propiedad de carosaez.cl.
   En GA4, marcar `purchase` como evento clave; en Ads → Objetivos → Conversiones → Importar desde GA4: `purchase` como **principal**
   (valor = valor del pedido, recuento "una"), `begin_checkout` y `add_to_cart` como **secundarias** (solo observación).
   El sitio ya envía estos eventos con valor y número de pedido; el modo de consentimiento está activo.
3. **Vincular Merchant Center ↔ Ads**: MC → Configuración → Cuentas vinculadas → Google Ads → 543-954-4854 → aceptar en Ads.
4. **Completar MC**: servicio al cliente (https://carosaez.cl/ayuda, hola@carosaez.cl), teléfono verificado, dirección con calle.
   Sin esto Shopping puede limitar la entrega.

## 1. Estructura (3 campañas, nombres exactos)
| Campaña | Tipo | Presupuesto/día | Puja inicial | Para qué |
|---|---|---|---|---|
| `Shopping · Chile` | Shopping estándar (feed MC) | $8.000 | CPC manual mejorado: Collares $250 · Aros $200 · Sets $300 | Vender: muestra la foto, el precio y el envío en Google |
| `Search · Categorías` | Búsqueda | $6.000 | Maximizar clics con CPC máx. $300 | Captar intención ("collar plata 925", "aros hipoalergénicos", regalos) |
| `Search · Marca` | Búsqueda | $1.500 | Maximizar clics con CPC máx. $150 | Que nadie se cuele cuando buscan "caro saez" |

Total ≈ **$15.500/día (≈ $465.000/mes)**. Mínimo viable si se quiere partir más bajo: $6.000 + $3.000 + $1.000.
Cuando `Search · Categorías` acumule ~15 compras, cambiar su puja a **Maximizar conversiones**; `Shopping` a **Maximizar valor de
conversión** con ROAS objetivo cuando pase de 30 compras. Con 30+ compras en 30 días, abrir una **Performance Max** con el feed y
dejar Shopping estándar como respaldo.

### Ajustes comunes
- Ubicación: **Chile**, opción "Presencia: personas que están en…" (no "interés"). Idioma: **español**.
- Solo Red de Búsqueda (sin partners de búsqueda ni Display). Rotación de anuncios: optimizar. Todos los dispositivos.
- Programación 24/7 las dos primeras semanas; después ajustar −20 % entre 00:00 y 07:00 si los datos lo confirman.
- Negativas de `negativas.txt` como **lista compartida** aplicada a las tres campañas.

## 2. `Shopping · Chile`
- Prioridad de campaña: media. País de venta: Chile. Inventario: todos los productos del feed (34).
- Grupo de anuncios único "Joyas" → subdividir "Todos los productos" por **Tipo de producto**:
  `Joyas > Collares` (17 fichas, CPC $250) · `Joyas > Aros` (14, $200) · `Joyas > Sets` (3, $300) · excluir "Todo lo demás".
- Revisar a los 7 días el informe de términos de búsqueda y mover a negativas lo irrelevante.

## 3. `Search · Categorías` (5 grupos, concordancia frase + exacta)
| Grupo | Página de destino | Qué cubre |
|---|---|---|
| Collares plata y acero | /joyas/categoria/collares | collar plata 925, baño de oro, hipoalergénico, corazón, gota, delicado |
| Collares con inicial | /joyas/collar-inicial | collar con inicial / letra |
| Aros acero hipoalergénicos | /joyas/categoria/aros | aros acero quirúrgico, hipoalergénicos, topos, argollas, piel sensible |
| Sets y regalos | /joyas/categoria/sets | set de joyas, regalo mujer / mamá / amiga, kit regalo |
| Joyería online Chile | /joyas | joyas plata 925 chile, joyería online, joyas hipoalergénicas |

Cada grupo lleva **un anuncio adaptable** con los 15 titulares y 4 descripciones de `anuncios.csv` (fijar "Caro Sáez Joyas" en la
posición 3 del titular). Palabras clave en `palabras-clave.csv` (48 términos × frase y exacta). Sin concordancia amplia hasta
tener conversiones.

## 4. `Search · Marca`
Grupo "Marca": caro saez / caro sáez joyas / carosaez (frase y exacta). Anuncio "Marca" de `anuncios.csv`. CPC bajo: aquí la
competencia es casi nula y el CTR altísimo mejora el nivel de calidad de toda la cuenta.

## 5. Recursos (extensiones), a nivel de cuenta
- **Enlaces de sitio**: Envíos y cambios → /envios-y-cambios · Guía de tallas → /guia-de-tallas · Sets de regalo →
  /joyas/categoria/sets · Centro de ayuda → /ayuda.
- **Textos destacados**: Envío gratis sobre $40.000 · Plata 925 y acero quirúrgico · Hipoalergénicas · Caja de regalo incluida ·
  Cambios en 30 días · Pago seguro con Webpay.
- **Fragmentos estructurados** (Tipos): Aros, Collares, Sets de regalo.
- **Precios**: Collares desde $12.990 · Aros desde $12.990 · Sets desde el precio del set más barato.
- **Imagen**: 4 fotos cuadradas de producto (las del feed) para que Búsqueda muestre imagen.

## 6. Ritual de optimización
- Diario (semana 1): informe de **términos de búsqueda** → negativas nuevas; comprobar que la conversión `purchase` registra.
- Semana 2: pausar palabras con 0 impresiones o CTR < 1 % tras 200 impresiones; subir 10–15 % el CPC del grupo que convierte.
- Semana 4: pasar `Search · Categorías` a Maximizar conversiones; evaluar ampliar presupuesto donde el costo por compra < $8.000.
- Mes 2: Performance Max con feed + audiencias de GA4 (visitantes 30 días, carrito abandonado) y campaña de remarketing.

## 7. Acceso por API (para que Claude cree y ajuste todo esto directamente)
1. Crear una **cuenta de administrador (MCC)** en https://ads.google.com/home/tools/manager-accounts/ con hola@carosaez.cl y
   vincular la cuenta 543-954-4854.
2. En el MCC: Herramientas → **Centro de API** → solicitar **token de desarrollador**. El acceso de prueba sale al instante pero
   solo sirve con cuentas de prueba; pedir **Acceso básico** (formulario con el caso de uso: "gestionar las campañas de nuestra
   propia tienda carosaez.cl"). Suele aprobarse en 1–3 días hábiles.
3. Autorizar el permiso `adwords` con el mismo cliente OAuth de escritorio ya creado (Claude levanta el receptor local otra vez).
4. Guardar fuera del repositorio, en `~/.config/carosaez/ads.json`: ID de cliente, ID del MCC y el token de desarrollador.
Con eso las campañas se crean **en pausa**, se revisan en la interfaz y se activan con un clic.
