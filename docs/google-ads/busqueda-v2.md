# Google Ads · Campaña de búsqueda v2 (8-nov-2026)

Cuenta de Ads **543-954-4854**. Esta campaña **no usa Merchant Center**: solo anuncios de texto en la Búsqueda de Google.
Reemplaza los textos de `campana-v1.md`, que traían afirmaciones que el sitio ya no hace: "Diseño propio, hecho en Chile",
"cambios en 30 días" en aros, "piel sensible" o "no se oscurecen", "collar y aros a juego" (los kits son tres pares de topos), "elige tu letra" (el collar inicial solo viene en A, C, J, L y S)
y "recíbelo en 3 a 5 días" (eso es solo el viaje; con la preparación son 4 a 7 días hábiles). Los kits son de oro blanco.
Cada frase de abajo está en el sitio o en las fichas: baño de oro 18k de 5 micras, acero 316L o plata 925, hipoalergénico (solo
acero), envío gratis sobre $40.000 (si no, $3.990), despacho en 1 a 2 días hábiles (más 3 a 5 de viaje), caja de regalo en todos los pedidos, garantía de
6 meses, cambios en 30 días (solo collares), Webpay y Luma. `anuncios.csv`, `palabras-clave.csv` y `negativas.txt` son la misma
versión en formato para Google Ads Editor.

## Paso 0 · Medir las compras (10 minutos, antes de gastar)
1. Ads → **Herramientas** → **Administrador de datos** → **Google Analytics (GA4)** → vincular la propiedad de carosaez.cl.
2. GA4 → **Administrar** → **Eventos clave**: `purchase` debe estar marcado.
3. Ads → **Objetivos** → **Conversiones** → **+ Crear acción de conversión** → **Importar** → **Propiedades de GA4** → `purchase`.

Sin esto los anuncios igual corren, pero Google Ads no sabrá cuáles venden.

## Paso 1 · Crear la campaña «Search · Joyas»
1. **+ Nueva campaña** → objetivo **Ventas**. Si todavía no hay conversión, elige **Crear una campaña sin un objetivo**.
2. Tipo **Búsqueda** → sitio web `https://carosaez.cl` → nombre `Search · Joyas`.
3. Puja: centrarte en **Clics** → marca **Definir un límite máximo de puja de CPC** → **$300**.
4. Redes: **desmarca** "Socios de búsqueda de Google" y "Red de Display".
5. Ubicación: **Chile**. En *Opciones de ubicación* elige **Presencia: personas que están en tus ubicaciones o que las visitan con
   regularidad**. Idioma: **español**.
6. Si aparecen, **apaga** AI Max, la concordancia amplia, los recursos generados automáticamente y la expansión de URL final.
   Así Google no escribe textos propios ni manda tráfico a otras páginas.
7. Presupuesto: **$6.000 diarios**, unos $84.000 en dos semanas de prueba.
8. Crea los **4 grupos de anuncios** de abajo, con su URL, palabras clave, 15 titulares y 4 descripciones cada uno.
   No fijes titulares.
9. **Recursos** de la campaña:
   - Enlaces a sitio: `Envíos y cambios` → https://carosaez.cl/envios-y-cambios · `Guía de tallas` → https://carosaez.cl/guia-de-tallas
     · `Kits de regalo` → https://carosaez.cl/joyas/categoria/sets · `Centro de ayuda` → https://carosaez.cl/ayuda
   - Textos destacados: `Envío gratis sobre 40 mil` · `Caja de regalo incluida` · `Garantía de 6 meses` · `Pago seguro con Webpay` ·
     `Envíos a todo Chile` · `Baño de oro 18k`
   - Fragmento estructurado, encabezado **Tipos**: `Aros`, `Collares`, `Kits de aros`
10. **Publicar**. Google revisa los anuncios en aproximadamente un día hábil. Si pide verificar al anunciante, lo hace Carolina,
    igual que en Merchant Center.

## Paso 2 · Palabras negativas
Herramientas → **Biblioteca compartida** → **Listas de palabras clave negativas** → **+** → nombre `Negativas generales`. Pega el
contenido de `negativas.txt` (una por línea) y aplícala a la campaña. Incluye anillos y pulseras, que hoy no tienen productos.

## Paso 3 (opcional) · «Search · Marca»
Es otra campaña igual, con **$1.000 diarios** y CPC máximo **$150**, y solo el grupo «Marca». Sirve para que quien vea a la marca
en Instagram y la busque en Google llegue a la tienda.

## Seguimiento
- Días 3 y 7: **Palabras clave → Términos de búsqueda**. Lo irrelevante va a la lista de negativas.
- Día 14: pausar las palabras con 200 impresiones o más y CTR bajo 1 %, y subir el CPC del grupo que venda.
- Con unas 15 compras, cambiar la puja a **Maximizar conversiones**.

## Grupos de anuncios
### Search · Joyas → grupo «Collares»

- **URL final:** https://carosaez.cl/joyas/categoria/collares
- **Ruta visible:** Collares / Bano-de-Oro

**Palabras clave** (pegar tal cual en el cuadro; las comillas son concordancia de frase y los corchetes exacta):

```
"collar con baño de oro 18k"
[collar con baño de oro 18k]
"collar baño de oro mujer"
[collar baño de oro mujer]
"collar acero quirúrgico mujer"
[collar acero quirúrgico mujer]
"collar acero quirúrgico dorado"
[collar acero quirúrgico dorado]
"collar hipoalergénico"
[collar hipoalergénico]
"collar plata 925 baño de oro"
[collar plata 925 baño de oro]
"collar dorado mujer"
[collar dorado mujer]
"collar corazón dorado"
[collar corazón dorado]
"collar estrella mujer"
[collar estrella mujer]
"collar minimalista mujer"
[collar minimalista mujer]
"collar delicado mujer"
[collar delicado mujer]
"collar con dije mujer"
[collar con dije mujer]
```

**Titulares (15)**

```
Collares con Baño de Oro 18k
Collares de Acero Quirúrgico
Acero 316L Hipoalergénico
También en Plata 925
Baño de Oro 18k de 5 Micras
Collares Desde $14.990
Corazón, Estrellas, Gota y Más
Cambios en 30 Días
Compra Online Hoy
Envío Gratis Sobre $40.000
Caja de Regalo Incluida
Garantía de 6 Meses
Pago Seguro con Webpay
Envíos a Todo Chile
Caro Sáez Joyas
```

**Descripciones (4)**

```
Collares con baño de oro 18k de 5 micras, en acero quirúrgico 316L o plata 925.
Envío gratis sobre $40.000, caja de regalo incluida y cambios en 30 días.
Despacho en 1 a 2 días hábiles a todo Chile. Paga seguro con Webpay.
Corazones, estrellas, gotas y cruces delicadas para usar todos los días.
```

### Search · Joyas → grupo «Aros»

- **URL final:** https://carosaez.cl/joyas/categoria/aros
- **Ruta visible:** Aros / Bano-de-Oro

**Palabras clave** (pegar tal cual en el cuadro; las comillas son concordancia de frase y los corchetes exacta):

```
"aros de acero quirúrgico"
[aros de acero quirúrgico]
"aros acero quirúrgico dorados"
[aros acero quirúrgico dorados]
"aros hipoalergénicos"
[aros hipoalergénicos]
"aros hipoalergénicos mujer"
[aros hipoalergénicos mujer]
"aros con baño de oro 18k"
[aros con baño de oro 18k]
"aros dorados mujer"
[aros dorados mujer]
"aros pequeños mujer"
[aros pequeños mujer]
"aros topos acero"
[aros topos acero]
"argollas pequeñas acero"
[argollas pequeñas acero]
"argollas doradas mujer"
[argollas doradas mujer]
"aros estrella mujer"
[aros estrella mujer]
"aros corazón mujer"
[aros corazón mujer]
```

**Titulares (15)**

```
Aros con Baño de Oro 18k
Aros de Acero Quirúrgico
Aros Hipoalergénicos
Acero Quirúrgico 316L
Topos, Argollas y Colgantes
Aros Pequeños y Delicados
Aros Desde $12.990
Baño de Oro 18k de 5 Micras
Compra Online Hoy
Envío Gratis Sobre $40.000
Caja de Regalo Incluida
Garantía de 6 Meses
Pago Seguro con Webpay
Envíos a Todo Chile
Caro Sáez Joyas
```

**Descripciones (4)**

```
Aros de acero quirúrgico 316L con baño de oro 18k de 5 micras. Hipoalergénicos.
Topos, argollas y colgantes con circonias y cristales. Desde $12.990.
Envío gratis sobre $40.000 y caja de regalo incluida. Garantía de 6 meses.
Paga seguro con Webpay. Despacho en 1 a 2 días hábiles a todo Chile.
```

### Search · Joyas → grupo «Kits de aros y regalos»

- **URL final:** https://carosaez.cl/joyas/categoria/sets
- **Ruta visible:** Kits / Regalo

**Palabras clave** (pegar tal cual en el cuadro; las comillas son concordancia de frase y los corchetes exacta):

```
"set de aros"
[set de aros]
"kit de aros"
[kit de aros]
"set de aros regalo"
[set de aros regalo]
"set de topos"
[set de topos]
"aros de cristal mujer"
[aros de cristal mujer]
"regalo joya mujer"
[regalo joya mujer]
"joya para regalar"
[joya para regalar]
"regalo para mamá joya"
[regalo para mamá joya]
"regalo para amiga joyas"
[regalo para amiga joyas]
"regalo cumpleaños mujer joya"
[regalo cumpleaños mujer joya]
"kit de joyas regalo"
[kit de joyas regalo]
"joyas para regalar mujer"
[joyas para regalar mujer]
```

**Titulares (15)**

```
Kits de 3 Pares de Aros
3 Pares de Topos de Cristal
Plata 925 y Oro Blanco 18k
Kits Desde $19.990
Llega Lista para Regalar
Sin Precios en la Caja
Regalo para Mamá o Amiga
Luma Te Ayuda a Elegir
Compra Online Hoy
Envío Gratis Sobre $40.000
Caja de Regalo Incluida
Garantía de 6 Meses
Pago Seguro con Webpay
Envíos a Todo Chile
Caro Sáez Joyas
```

**Descripciones (4)**

```
Kits de tres pares de topos de cristal, en plata 925 con baño de oro blanco 18k.
Llega en nuestra caja firma, sin precios: la boleta va solo a tu correo.
¿No sabes qué regalar? Luma, nuestra asesora con IA, te ayuda a elegir.
Envío gratis sobre $40.000. Paga con Webpay; despacho en 1 a 2 días hábiles.
```

### Search · Joyas → grupo «Joyería online»

- **URL final:** https://carosaez.cl/joyas
- **Ruta visible:** Joyas / Chile

**Palabras clave** (pegar tal cual en el cuadro; las comillas son concordancia de frase y los corchetes exacta):

```
"joyería online chile"
[joyería online chile]
"joyas de acero quirúrgico chile"
[joyas de acero quirúrgico chile]
"joyas acero quirúrgico mujer"
[joyas acero quirúrgico mujer]
"tienda de joyas online"
[tienda de joyas online]
"comprar joyas online chile"
[comprar joyas online chile]
"joyas para mujer online"
[joyas para mujer online]
"joyas baño de oro 18k"
[joyas baño de oro 18k]
"joyas doradas mujer"
[joyas doradas mujer]
```

**Titulares (15)**

```
Joyas con Baño de Oro 18k
Joyería Online en Chile
Acero Quirúrgico y Plata 925
Acero 316L Hipoalergénico
Aros, Collares y Kits
Desde $12.990
Baño de Oro 18k de 5 Micras
Luma Te Ayuda a Elegir
Compra Online Hoy
Envío Gratis Sobre $40.000
Caja de Regalo Incluida
Garantía de 6 Meses
Pago Seguro con Webpay
Envíos a Todo Chile
Caro Sáez Joyas
```

**Descripciones (4)**

```
Aros, collares y kits con baño de oro 18k, en acero quirúrgico 316L o plata 925.
Envío gratis sobre $40.000, caja de regalo incluida y garantía de 6 meses.
Paga seguro con Webpay. Despachamos en 1 a 2 días hábiles a todo Chile.
¿Dudas con el regalo? Luma, nuestra asesora con IA, te ayuda a elegir.
```

### Search · Marca (opcional) → grupo «Marca»

- **URL final:** https://carosaez.cl/
- **Ruta visible:** Joyas / Oficial

**Palabras clave** (pegar tal cual en el cuadro; las comillas son concordancia de frase y los corchetes exacta):

```
"caro saez"
[caro saez]
"caro sáez"
[caro sáez]
"caro saez joyas"
[caro saez joyas]
"carosaez"
[carosaez]
"carosaez joyas"
[carosaez joyas]
"caro saez cl"
[caro saez cl]
```

**Titulares (12)**

```
Caro Sáez Joyas
Tienda Oficial
Joyas con Baño de Oro 18k
Aros, Collares y Kits
Acero Quirúrgico y Plata 925
Desde $12.990
Luma Te Ayuda a Elegir
Envío Gratis Sobre $40.000
Caja de Regalo Incluida
Garantía de 6 Meses
Pago Seguro con Webpay
Envíos a Todo Chile
```

**Descripciones (4)**

```
Aros, collares y kits con baño de oro 18k, en acero quirúrgico 316L o plata 925.
Envío gratis sobre $40.000, caja de regalo incluida y garantía de 6 meses.
Paga seguro con Webpay. Despachamos en 1 a 2 días hábiles a todo Chile.
¿Dudas con el regalo? Luma, nuestra asesora con IA, te ayuda a elegir.
```
