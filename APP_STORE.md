# Textos para App Store Connect

## Nombre (máx. 30 caracteres)
Repartir la cuenta

## Subtítulo (máx. 30 caracteres)
Foto al ticket y cada uno paga

## Texto promocional (máx. 170 caracteres)
Haz una foto al ticket, marca quién tomó qué y manda al grupo cuánto debe cada uno. Sin registro, sin anuncios y sin enviar nada a internet.

## Descripción
¿Has pagado tú la cena y ahora toca hacer cuentas? Repartir la cuenta te dice al céntimo cuánto te debe cada uno.

HAZ UNA FOTO AL TICKET
La app lee los productos y los precios directamente en tu iPhone. Entiende cantidades («3 CAÑA 7,50»), abreviaturas, descuentos, e ignora el IVA, el cambio y la forma de pago. Además comprueba que la suma cuadra con el total del ticket.

CADA UNO PAGA LO SUYO
Marca quién tomó cada cosa. Lo que se comparte se divide entre quienes lo tomaron, y lo que es de todos, entre todos. ¿Preferís a partes iguales? También.

PROPINA JUSTA
Añade un porcentaje de propina y se reparte en proporción a lo que gastó cada uno.

MÁNDALO AL GRUPO
Un toque y envías el resumen por WhatsApp o cualquier otra app: «Lucía le debe 21,20 € a Javier».

PRIVADA DE VERDAD
Sin cuentas, sin anuncios y sin rastreo. Las fotos se leen en tu iPhone y nunca salen de él.

## Palabras clave (máx. 100 caracteres, separadas por comas)
dividir,cuenta,gastos,ticket,restaurante,cena,amigos,pagar,propina,deudas,escanear,dividir gastos,grupo

## Categoría
Principal: Finanzas · Secundaria: Utilidades

## Privacidad de la app
«No recopilamos datos de esta app».

## Notas para la revisión (en inglés)
This app splits a restaurant bill when one person pays for everyone. It works fully offline and natively on the device:

- Receipt scanning: the user takes a photo of a receipt with the camera (or picks one from Photos). Text is recognized on-device with Apple's Vision framework (VNRecognizeTextRequest) through a native Swift module, and parsed into line items, quantities, discounts and the printed total. No data leaves the device.
- The user assigns each item to the people who consumed it; shared items and tips are split proportionally, with cent-exact rounding.
- The result can be sent through the native iOS share sheet or copied to the clipboard.
- Haptic feedback and local persistence of the current bill.

No account or login is required. To test scanning, photograph any printed restaurant or supermarket receipt.
