# Centro de ayuda (tickets)

Sistema propio de atención: chat con Luma (Gemini), estado de pedido y consultas con seguimiento. Todo en AWS, sin terceros.

## Para la clienta
- Botón flotante **Ayuda** en toda la tienda (menos checkout) → panel lateral con tres pestañas: *Pregúntale a Luma*, *Mi pedido*, *Escríbenos*.
- Página pública `/ayuda` (la URL para Google Merchant Center → "Servicio de atención al cliente").
- Cada consulta recibe un número `AY-00001` y un **enlace mágico** `/ayuda/t/AY-00001?k=…` (HMAC con `SESSION_SECRET`; no se guarda nada). Desde ahí sigue, responde, adjunta y califica sin contraseña.
- Correos: `ticket_opened`, `ticket_reply`, `ticket_resolved`, `ticket_link` (plantillas en `src/server/mail/templates/support.ts`).
- El formulario de `/contacto` también crea tickets (canal `contacto`); si la tabla fallara, cae al correo directo de antes.

## Para el equipo
- `/admin/soporte`: bandeja por estado (*Por responder* → *Esperando a la clienta* → *Resuelta*), métricas (fuera de plazo, mediana de primera respuesta, calificación).
- `/admin/soporte/AY-00001`: hilo, respuesta (correo a la clienta), nota interna, resolver/reabrir, **Sugerir respuesta con IA** (Gemini con políticas + pedidos de la clienta; siempre se revisa antes de enviar).
- Aviso interno `ticket_admin` a `ADMIN_NOTIFY_EMAIL` en cada consulta nueva, respuesta o calificación.

## Datos
- Tabla `carosaez-tickets` (pk `T#<n>` / sk `T` o `M#<fecha>#<id>`; GSI `byStatus`, `byCustomer`; PITR). Script: `deploy/aws/infra/create-support-table.sh`.
- Contador `tickets` en `carosaez-counters`. Adjuntos en el bucket de medios bajo `private/support/…`, servidos solo con enlace firmado vía `/api/ayuda/adjunto`.
- Tope diario del asistente: 600 llamadas (`ayuda#d#<día>` en counters). Límites por IP en las acciones públicas.

## Decisiones
- Horario y compromiso: lun–vie 10:00–19:00, respuesta en 24 h hábiles (`RESPONSE_SLA_HOURS` en `src/lib/support.ts`).
- "Asistencia por chat en directo" en Merchant Center: marcar solo si una persona responde en tiempo real; "Compatibilidad con bots de chat": sí (Luma).

## Pendiente (fase 2)
- Respuestas de la clienta por correo directo al hilo (SES entrante ya archiva en S3: falta el parser).
- WhatsApp e Instagram en la misma bandeja (API de Meta).
- Insignia con consultas sin leer en el menú del admin.
