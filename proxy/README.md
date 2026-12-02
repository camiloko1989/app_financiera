# Proxy del LLM

Cloudflare Worker que redacta los consejos y responde el chat de "¿Lo compro?" con Claude
(`docs/arquitectura.md` §7). Recibe números ya calculados por la app; no guarda nada.

## Contrato

```
POST /v1/advice-text
Authorization: Bearer <token de instalación>
{ "kind": "advice" | "purchase" | "chat",
  "items": [{ "ruleId": "C01", "data": { "months": 1.5, "min": 4, "missingCop": 24400000 } }],
  "question"?: "solo en chat",
  "history"?: [{ "role": "user" | "assistant", "text": "..." }],
  "locale": "es-CO" }
→ 200 { "texts": ["..."] }      advice: un texto por ítem · purchase y chat: uno
→ 400 | 401 | 429 | 502 | 503 | 504 { "error": "<código>" }
GET /health → 200 { "ok": true }
```

Los nombres (cuentas, deudas, metas) llegan como marcadores `«nombreN»` y la app los restaura.
Cualquier error deja a la app con sus mensajes modelo.

## Desplegar

Necesitas una cuenta de Cloudflare (el plan gratuito basta) y una llave de la API de Claude.

```bash
cd proxy
npm install
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY   # tu llave de la API de Claude
npx wrangler secret put APP_TOKENS          # uno o más tokens separados por coma, p. ej. una cadena aleatoria larga
npm run deploy                              # imprime la URL: https://app-financiera-proxy.<cuenta>.workers.dev
```

Para generar un token: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

En la app: **Ajustes › Asistente con IA**, pega la URL y el token, y toca "Guardar y probar".

## Configuración (`wrangler.toml`)

| Variable | Default | Uso |
|---|---|---|
| `MODEL` | `claude-haiku-5-5` | Modelo que redacta. Uno rápido y económico basta |
| `RATE_LIMIT_PER_HOUR` | `60` | Solicitudes por token y por hora. Vive en la memoria de cada instancia: es un freno, no una garantía |

## Desarrollo

```bash
npm test           # vitest: auth, límite, contrato, prompt (sin llamar a la API)
npm run typecheck
npm run dev        # wrangler dev; los secretos locales van en .dev.vars (ignorado por git)
```
