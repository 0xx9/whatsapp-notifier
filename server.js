/**
 * server.js — WhatsApp Notification HTTP API
 *
 * Endpoints:
 *   GET  /status          — Check if WhatsApp client is ready
 *   POST /send            — Send a notification to one or more recipients
 *   POST /send-bulk       — Send different messages to multiple recipients
 *
 * Start:
 *   node server.js
 *   PORT=5000 WHATSAPP_API_SECRET=... node server.js
 */

const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

const crypto = require('crypto');
const express = require('express');
const { getClient, sendNotification, shutdown, isReady } = require('./client');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '127.0.0.1';
const API_SECRET = process.env.WHATSAPP_API_SECRET || '';

const verifyApiSecret = (req, res, next) => {
  if (!API_SECRET) {
    console.error('[Server] WHATSAPP_API_SECRET is not set — rejecting request');
    return res.status(503).json({ error: 'WhatsApp API is not configured.' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  const expected = Buffer.from(API_SECRET);
  const received = Buffer.from(token);
  const valid = received.length === expected.length
    && crypto.timingSafeEqual(received, expected);

  if (!valid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  return next();
};

// Kick off WhatsApp connection on startup
getClient()
  .then(() => console.log('[Server] WhatsApp ready — API accepting requests.'))
  .catch((err) => console.error('[Server] Failed to connect WhatsApp:', err.message));

// ---------------------------------------------------------------------------
// GET /status
// ---------------------------------------------------------------------------
app.get('/status', (req, res) => {
  const ready = isReady();
  res.json({
    status: ready ? 'ready' : 'connecting',
    message: ready
      ? 'WhatsApp client is connected and ready.'
      : 'WhatsApp client is still connecting. Scan the QR code if prompted.',
  });
});

// ---------------------------------------------------------------------------
// POST /send
// Body: { "to": "+15551234567", "message": "Hello!" }
//       { "to": ["+15551234567", "+447911123456"], "message": "Alert!" }
// ---------------------------------------------------------------------------
app.post('/send', verifyApiSecret, async (req, res) => {
  const { to, message } = req.body;

  if (!to || !message) {
    return res.status(400).json({ error: '`to` and `message` are required.' });
  }

  const recipients = Array.isArray(to) ? to : [to];
  if (recipients.length === 0) {
    return res.status(400).json({ error: '`to` must not be empty.' });
  }

  try {
    await sendNotification(recipients, message);
    res.json({
      success: true,
      sent_to: recipients,
      message,
    });
  } catch (err) {
    console.error('[Server] Send error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// POST /send-bulk
// Body: { "notifications": [ { "to": "+1...", "message": "..." }, ... ] }
// ---------------------------------------------------------------------------
app.post('/send-bulk', verifyApiSecret, async (req, res) => {
  const { notifications } = req.body;

  if (!Array.isArray(notifications) || notifications.length === 0) {
    return res.status(400).json({ error: '`notifications` must be a non-empty array.' });
  }

  const results = [];

  for (const item of notifications) {
    const { to, message } = item;
    if (!to || !message) {
      results.push({ to, success: false, error: '`to` and `message` are required.' });
      continue;
    }
    try {
      await sendNotification(to, message);
      results.push({ to, success: true });
    } catch (err) {
      results.push({ to, success: false, error: err.message });
    }
  }

  const allOk = results.every((r) => r.success);
  res.status(allOk ? 200 : 207).json({ results });
});

// ---------------------------------------------------------------------------
// Start server (localhost only by default)
// ---------------------------------------------------------------------------
const server = app.listen(PORT, HOST, () => {
  console.log(`[Server] WhatsApp Notification API running on http://${HOST}:${PORT}`);
  console.log('[Server] Waiting for WhatsApp connection...');
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n[Server] Shutting down...');
  server.close();
  await shutdown();
  process.exit(0);
});

// Prevent unhandled rejections from crashing the server
process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err.message);
});
