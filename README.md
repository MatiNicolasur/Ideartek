# Ideartek

Web React con Anime.js 4.5, TypeScript y rutas compatibles con Next.js a través de Vinext.

## Desarrollo

```sh
npm ci
npm run dev
```

Vista local: http://127.0.0.1:5173/

```sh
npx tsc --noEmit
npm run build
```

## Páginas

- `/`: landing, cierre con el bloque de contacto.
- `/agenda`: agendar una reunión por Google Meet y, si corresponde, pedir una cotización.
- `/servicios/desarrollo-web`, `/servicios/ecommerce`, `/servicios/captacion-digital`, `/servicios/paid-media`: páginas individuales con contenido propio.
- `/diagnostico`: formulario de cuatro pasos. Acepta `?objetivo=web`, `tienda` o `clientes` para entrar desde un servicio.

El diagnóstico usa reglas locales de `lib/diagnostic.ts`. Sus respuestas viven en memoria y se pueden descargar como texto. No envía leads, correos ni datos a un CRM. No simula una auditoría del negocio.

Los textos comerciales son una primera propuesta basada en el contexto disponible. No se incluyen resultados de clientes, certificaciones ni testimonios sin respaldo.

La skill está en `../skills/ideartek-awwwards` y también instalada en `~/.codex/skills/ideartek-awwwards`.

## Contacto, agenda y cotización

El cierre de la landing dejó de ser una frase con un botón: ahora abre las tres puertas reales del estudio, en su orden. Agendar la reunión por Google Meet es la vía principal y aparece con horarios concretos leídos del calendario.

- `components/contact-section.tsx`: el bloque de cierre en `/`. No es una escena anclada al viewport: sus tres accesos tienen que verse y poder tocarse desde que aparecen, no después de media pantalla más de scroll.
- `components/agenda-flow.tsx` y `components/quotation-request.tsx`: el recorrido completo en `/agenda`, en tres bloques numerados más la cotización.
- `lib/agenda/`: motor de franjas (`slots.ts`), conversión de hora chilena (`time.ts`), adaptador de Google Calendar (`google.ts`) y orquestación de la reserva (`service.ts`).
- `lib/cotizacion/`: regla de elegibilidad (`policy.ts`), tarifario (`rates.ts`), documento en HTML y PDF (`document.ts`, `pdf.ts`) y emisión (`service.ts`).
- Rutas: `GET /api/agenda/disponibilidad`, `POST /api/agenda`, `POST /api/cotizacion`.

Reglas que el código hace cumplir, no solo declara:

- **No hay éxito sin confirmación del servidor.** La franja se reclama en la base de datos antes de crear el evento —el índice único sobre `start_at` impide que dos personas tomen la misma hora—, y si el evento falla se libera la franja. Si el evento se crea pero falla el guardado, se borra el evento. Si falla el correo, la reunión sigue en pie y la pantalla lo dice.
- **La agenda no se inventa.** Si falta el acceso a Google Calendar, la interfaz lo declara y ofrece el diagnóstico en lugar de mostrar horarios que nadie puede confirmar. Lo mismo si falta la tabla en la base de datos.
- **La cotización con montos solo se emite a quien ya invierte.** La regla vive en `lib/cotizacion/policy.ts`: inversión mensual declarada activa y sobre el umbral (`MINIMUM_MONTHLY_INVESTMENT_CLP`), servicio elegido, contexto suficiente y autorización. Cuando no se cumple, la respuesta explica el motivo, ofrece la reunión y la solicitud queda registrada para que el estudio la vea.
- La zona horaria se guarda como epoch UTC y se muestra en hora de pared de `America/Santiago`. El motor está probado contra los cambios de hora reales de Chile, incluida la hora que no existe en septiembre.
- El folio se reserva **antes** de enviar el correo, para que nadie reciba un documento con un número que ya pertenece a otra persona.

### Puesta en marcha

```sh
npm run db:generate   # genera drizzle/*.sql a partir de db/schema.ts
npm run db:local      # aplica las migraciones a la base D1 local (--reset para rehacerla)
```

`.openai/hosting.json` declara el binding `d1` como `DB`. Los secretos van en `.dev.vars` (ignorado por git) en desarrollo y como bindings del Worker en producción:

| Variable | Para qué |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | Crear la reunión y leer la disponibilidad. Se eligió OAuth con refresh token y no una cuenta de servicio: la cuenta de servicio solo reserva en un calendario de Workspace con delegación de dominio. |
| `GOOGLE_CALENDAR_ID` | Calendario del estudio. Por defecto `primary`. |
| `RESEND_API_KEY`, `MAIL_FROM` | Confirmación al visitante y envío de la cotización con el PDF adjunto. |
| `BOOKING_NOTIFY_TO` | Copia interna de cada reunión y cada cotización. |
| `MOCK_INTEGRATIONS` | `"true"` deja Google y Resend en modo verificación: respuestas deterministas, sin correos reales, y la interfaz lo anuncia en pantalla. |
| `RATE_LIMIT_RESERVAS`, `RATE_LIMIT_COTIZACIONES`, `RATE_LIMIT_DISPONIBILIDAD` | Cuotas antifraude. |

⚠️ **El tarifario es una propuesta.** Los alcances de `lib/cotizacion/rates.ts` salen de `lib/services.ts`, pero los montos los puso el agente, no el estudio. Mientras `ratesReviewed` siga en `false`, cada cotización enviada llega con una advertencia a la copia interna —nunca al cliente—. Al revisar los montos, cambiar ese valor a `true`.

El rango del horario, la duración, el preaviso mínimo y el tope diario viven en `agendaConfig`, en `lib/agenda/slots.ts`.

## Verificación realizada

- TypeScript y compilación de producción.
- 256 combinaciones del diagnóstico y casos de prioridad comercial.
- Validación de pasos vacíos, conservación de respuestas al volver y resultado visible en navegador.
- Entrada contextual desde e-commerce y expansión de preguntas frecuentes.
- Revisión a 390 px y 1440 px sin desbordamiento horizontal en las vistas comprobadas.
- Herramienta WebMCP de lectura del diagnóstico: caso válido y rechazo de argumentos inesperados.

Comprobaciones del contacto y la agenda, sin dependencias nuevas:

```sh
npm run check              # motor de agenda (9) y cotización (19)
npm run check:flujo        # 48 comprobaciones contra el servidor y la base local
node scripts/check-navegador.mjs   # 26 comprobaciones en Chrome headless
```

- El motor de agenda se prueba contra los cambios de hora reales: verano en UTC-3, invierno en UTC-4, la hora inexistente de septiembre y que ninguna franja se corra al cambiar el reloj.
- El documento de cotización se audita leyendo su propio PDF: ningún texto se sale de los márgenes, ninguno pisa a otro, y ni el texto ni los marcadores usan caracteres que la fuente estándar no sepa dibujar. Dos defectos reales aparecieron así: el asterisco de ocho puntas de la marca y la flecha «→» de la forma de pago se imprimían como «?».
- El recorrido completo se verifica contra el servidor real: validación de cada campo, rechazo de una franja fuera de la agenda, reserva, desaparición de la franja, rechazo de la segunda reserva, cotización bloqueada por umbral, cotización emitida, avance del folio y persistencia en D1.
- En Chrome headless se comprueba la interacción de verdad: elegir horario, enviar, ver la confirmación con el enlace de Meet, pedir la cotización, los tres accesos del cierre visibles al aparecer, navegación por teclado, movimiento reducido y ausencia de desbordamiento a 390 px.
- Chrome headless no tiene GPU, así que las escenas 3D no crean contexto. Se comprueba que en ese caso queda el respaldo visual del hero y que los avisos de WebGL no se cuentan como errores de la web.


## Recursos y movimiento

- Identidad oficial en `public/brand`; originales suministrados por el usuario.
- Casos configurados en `lib/projects.ts`; capturas en `public/cases`.
- Tornagaleón espera video; Concepto Atelier y Refit esperan previews. No se inventaron clips.
- Para incorporar clips, guardar MP4/WebM en `public/cases` y completar `video` en el caso correspondiente. Solo se reproduce la tarjeta activa y visible, sin audio y en loop.
- Three.js renderiza escenas; Anime.js anima los modelos. Web, carrito y átomo se modelaron en `components/service-scene.tsx`.
- La galería recorre seis proyectos verticalmente por el centro del viewport, con nombre a la izquierda y descripción a la derecha. En móvil muestra los cuatro casos principales en un grid con imágenes 16:10; el scroll sigue siendo el de la página.
- El fondo ASCII está contenido en la galería y no se superpone a los servicios.
- ResuelveLegal, Divina Pausa y Mondano usan previews locales. Tornagaleón conserva un respaldo hasta recibir su video; Concepto Atelier y Refit aparecen como próximos proyectos hasta recibir sus imágenes. Las imágenes de los casos publicados enlazan a sus sitios.
- Estudio, servicios y cierre ocupan el viewport en escritorio: primero entra el título completo y después el contenido con Anime.js, una vez por visita. En móvil y con movimiento reducido se conserva el flujo natural.
- El cierre «Tu próximo gran paso.» cambia a «Empieza aquí.» al pasar sobre el diagnóstico, con un giro simultáneo y reversible de letras, y «paso» / «aquí» en morado. El footer reduce el logo a un cuarto y añade un brillo morado inferior.
- Un blur fijo y discreto ocupa el borde inferior de la ventana sin interceptar controles.
- El vidrio vive en `app/glass.css`. El panel es transparente y lo que se ve a través de un control es la página, doblada por la lente SVG de `components/glass-filter.tsx` y suavizada por un frost muy leve. El filtro (`feTurbulence` + `feGaussianBlur` + `feDisplacementMap`) se aplica con `backdrop-filter: url(#glass-refract)`, así que se desplaza el fondo y no los píxeles del control. El desenfoque previo del campo es lo que hace que se lea como vidrio grueso: sin él la turbulencia desgarra el control y se ve estática en vez de cristal.
- Lo que marca el vidrio como objeto son sus bordes: canto iluminado arriba a la izquierda, reflejo breve al hover y una silueta SVG. El color de marca aparece solo con el puntero.
- Sobre un panel transparente el contraste no lo puede dar el panel, así que lo lleva el texto: cada control declara `--glass-scrim` con un halo de tinta (`--glass-halo-dark` / `--glass-halo-light`) y cambia de tinta según la superficie. Aviso medido: detrás del CTA del hero la escena 3D alcanza la luminancia de la etiqueta blanca, así que su peor borde de lectura es ~1,9:1; transparencia total y AA son incompatibles ahí.
- Barra flotante en `components/glass-nav.tsx`: el header editorial de arriba se va con la página y esta isla de vidrio aparece cuando el documento se ha movido, con entrada suave de arriba abajo. Es `fixed` y se centra con el modelo de caja —no con un `transform`, porque el interruptor de movimiento reducido los elimina a todos—. Su silueta es un `clip-path` SVG real, con cuatro radios distintos y las dos aristas largas ligeramente arqueadas; la ruta se regenera desde la caja medida. Sondea la superficie que tiene debajo y cambia de tinta y de marca (oscura o clara) para seguir legible sobre la galería clara y sobre el manifiesto oscuro. Con el puntero fuera de juego los controles de la web siguen el mismo material.
- `prefers-reduced-transparency` y la ausencia de soporte de blur usan una superficie sólida; movimiento reducido y la pausa global desactivan el reflejo y el desplazamiento. El teclado mantiene foco visible.
- Los modelos 3D responden suavemente al cursor; Paid Media usa un teléfono con un corazón flotante. El parallax mide su contenedor para evitar realimentación y respeta la pausa.
- El CTA muestra la mano del logo en lugar de una flecha: `HandMark` en `components/brand.tsx`, clara sobre el hero oscuro y oscura sobre el cierre. El skip link no es vidrio: aparece sobre contenido arbitrario al enfocar, así que se queda sólido.

## Publicación

Identidad privada de Sites en `.openai/hosting.json`. Reutilizar su project_id, sin registrar otro sitio. Consultar el estado de la publicación antes de afirmar que existe una URL de producción.
