# whatsapp-notifier

HTTP API for sending WhatsApp messages. Uses whatsapp-web.js under the hood — scan the QR code once on startup and you're good.

Built this because I needed a simple way to push alerts from other scripts/services without dealing with the WhatsApp Business API.

## Quick start

```bash
npm install
cp .env.example .env
node server.js
```

On first run you'll get a QR code in the terminal. Scan it with WhatsApp → Linked Devices.

## Config

| Variable | Default | Notes |
|----------|---------|-------|
| `WHATSAPP_API_SECRET` | — | Required. Used as `X-Api-Key` header |
| `PORT` | 5000 | |
| `HOST` | 127.0.0.1 | Bind to localhost if you're putting nginx in front |

## API

**GET /status** — returns `{ ready: true/false }`

**POST /send**
```json
{
  "to": "+9647xxxxxxxxx",
  "message": "hello"
}
```

**POST /send-bulk** — send different messages to multiple numbers in one request.

All POST endpoints need the header `X-Api-Key: <your secret>`.

## PM2

```bash
pm2 start server.js --name whatsapp-notifier
```

Session data lives in `.wwebjs_auth/` — back it up if you don't want to re-scan the QR after a restart.
