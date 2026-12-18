# Repartir la cuenta

App de iPhone para repartir una cuenta cuando paga una sola persona. Apuntas quién tomó qué (o haces una foto al ticket) y te dice cuánto le debe cada uno al que pagó.

- **Foto del ticket con OCR en el propio iPhone** (Apple Vision): sin conexión, gratis, sin enviar nada a internet.
- Reparto **por consumo** o **a partes iguales**, con **propina** proporcional.
- Todo en céntimos: la suma de lo que pone cada uno cuadra exactamente con el total.
- Comprueba que lo leído cuadra con el **TOTAL impreso** en el ticket.
- **Enviar al grupo** con el menú de compartir de iOS (WhatsApp, Telegram…) o copiar el texto.
- **Cobrar** (cada uno paga lo suyo): pantalla con el total de cada persona en grande para enseñársela al camarero; se marca quién ya ha pagado.
- **Pedir Bizum** por persona: mensaje individual listo para WhatsApp/Mensajes (la app no mueve dinero).
- **Redondeo** a 0,50 € o 1 € e **invitar** a alguien (su parte la reparte el resto); quien pagó compensa para que la suma cuadre.
- **Grupos guardados**: los de siempre, para empezar la siguiente cuenta en segundos.
- Deshacer, cuenta nueva y guardado automático en el móvil.

## Estructura

```
App.tsx                         Pantalla principal
src/split.ts                    Lógica de reparto (céntimos, propina, resumen)
src/receiptParser.ts            Texto del ticket -> conceptos, cantidades, total
src/scan.ts                     Cámara/galería -> imagen enderezada -> OCR -> conceptos
modules/receipt-ocr/            Módulo nativo propio en Swift (Apple Vision)
tests/logic.test.ts             Tests del parser y del reparto
app.json / eas.json             Configuración de la app y de las compilaciones en la nube
```

Por qué un módulo nativo propio: las librerías de OCR disponibles para Expo devuelven solo el texto, sin su posición. En un ticket el nombre del producto y el precio salen como trozos separados, así que el módulo devuelve la caja de cada trozo y `rowsFromBoxes` reconstruye las filas antes de interpretarlas.

## Comandos

```bash
npm install
npm test            # tests del parser y del reparto
npm run typecheck   # TypeScript
npx expo start      # desarrollo (en Expo Go funciona todo menos la foto del ticket)
```

La foto del ticket usa código nativo propio, así que **no funciona en Expo Go**. Para probarla en tu iPhone necesitas una compilación de desarrollo (`development`) o una de TestFlight (ver abajo).

---

# Cómo subirla al App Store sin Mac

Todo se compila y se firma en la nube con **EAS** (el servicio de Expo). Desde Windows o Linux basta con Node.js.

## 1. Cuentas que necesitas

1. **Apple Developer Program**: https://developer.apple.com/programs/enroll/ (99 USD al año). Date de alta como *individual* con tu Apple ID. Apple tiene que verificar tu identidad: puede tardar de horas a unos días.
2. **Cuenta de Expo** (gratis): https://expo.dev/signup. El plan gratuito incluye un número limitado de compilaciones al mes, de sobra para esto.

## 2. Preparar el proyecto

```bash
npm install
npx eas-cli@latest login
npx eas-cli@latest init        # enlaza el proyecto con tu cuenta de Expo (añade el projectId a app.json)
```

Revisa en `app.json`:
- `ios.bundleIdentifier`: `com.javiertriguero.repartircuenta`. Es el identificador único de la app; una vez publicada no se puede cambiar.
- `name`: «Repartir la cuenta». En el App Store el nombre tiene que ser único. Si está cogido, en App Store Connect puedes usar otro (p. ej. «Repartir la cuenta · Ticket») sin tocar el código.

## 3. Compilar para iPhone en la nube

```bash
npx eas-cli@latest build --platform ios --profile production
```

La primera vez te pide iniciar sesión con tu Apple ID y **crea automáticamente** el certificado, el perfil de aprovisionamiento y el identificador de la app en tu cuenta de Apple. Di que sí a todo. La compilación tarda unos 15–25 minutos y te deja un enlace para seguirla.

## 4. Subirla a App Store Connect

```bash
npx eas-cli@latest submit --platform ios --latest
```

Si no existe la ficha de la app en App Store Connect, la crea. Cuando Apple termine de procesarla (10–30 min), aparece en **TestFlight**.

## 5. Probarla en tu iPhone con TestFlight

1. Instala **TestFlight** desde el App Store en tu iPhone.
2. En https://appstoreconnect.apple.com → tu app → TestFlight → *Pruebas internas*, añádete como probador.
3. Abre la invitación en el iPhone e instala.

**Prueba de verdad la foto con varios tickets reales** (bar, restaurante, súper) antes de enviarla a revisión. Si algún formato no se lee bien, el ajuste se hace en `src/receiptParser.ts` y añadiendo el caso a `tests/logic.test.ts`.

## 6. Rellenar la ficha en App Store Connect

En https://appstoreconnect.apple.com → tu app. El texto ya está preparado en [`APP_STORE.md`](APP_STORE.md).

- **Información de la app**: nombre, subtítulo, categoría (*Finanzas*, secundaria *Utilidades*).
- **Precio y disponibilidad**: Gratis.
- **Privacidad de la app**: marca **«No recopilamos datos de esta app»** (es verdad: todo se queda en el móvil).
- **URL de la política de privacidad**: obligatoria. Sube el texto de [`PRIVACIDAD.md`](PRIVACIDAD.md) a tu web, por ejemplo `https://javiertrigueropomares.com/repartir-la-cuenta/privacidad`.
- **URL de soporte**: puede ser una página de tu web con tu correo.
- **Clasificación por edades**: responde «No» a todo → 4+.
- **Capturas de pantalla**: hazlas desde tu iPhone con la versión de TestFlight. App Store Connect te dice qué tamaños pide; si tu iPhone no es del tamaño requerido, usa un simulador en la nube o una herramienta para adaptarlas.
- **Versión**: selecciona la compilación que subiste.
- **Notas para la revisión**: copia las de `APP_STORE.md`. Explican que el OCR es nativo y en el dispositivo; ayuda a evitar el rechazo por la regla 4.2 (apps que parecen una web).

## 7. Enviar a revisión

Pulsa **Añadir para revisión** → **Enviar a revisión**. Suele tardar entre unas horas y un par de días. Si la rechazan, el mensaje dice el motivo y la regla; contesta desde el mismo panel.

## Publicar una actualización

1. Sube `version` en `app.json` si es una versión nueva para el usuario (1.0.1, 1.1.0…). El número de compilación se incrementa solo (`autoIncrement`).
2. `npx eas-cli@latest build --platform ios --profile production`
3. `npx eas-cli@latest submit --platform ios --latest`
4. En App Store Connect crea la nueva versión, elige la compilación y envíala a revisión.

## Compilación de desarrollo (opcional)

Para iterar rápido en tu iPhone con recarga en caliente y la foto funcionando:

```bash
npx eas-cli@latest device:create                      # registra tu iPhone (abre un enlace en el móvil)
npx eas-cli@latest build --platform ios --profile development
npx expo start --dev-client
```
