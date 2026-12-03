# Pruebas E2E con Maestro

Flujos críticos de la arquitectura (§10): onboarding mínimo, cierre de mes, ¿Lo compro? y
descartar un consejo. Cada flujo empieza con `subflows/onboarding-minimo.yaml`, que borra los datos
de la app (`clearState`), así que se pueden correr en cualquier orden.

## Correr

1. Instala Maestro: https://docs.maestro.dev/getting-started/installing-maestro
2. Instala en el emulador o el celular un build con el paquete `co.appfinanciera` (Expo Go no sirve:
   los flujos usan el `appId` de la app):
   - local: `npx expo run:android`
   - en la nube: `npx eas-cli@latest build --profile preview --platform android` e instala el APK
3. Con el emulador abierto: `maestro test e2e/` (o un flujo: `maestro test e2e/lo-compro.yaml`).

Si el bloqueo con huella está activo, apágalo antes: `clearState` lo apaga al borrar los datos.
