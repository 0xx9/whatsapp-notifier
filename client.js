const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

let clientInstance = null;
let isReady = false;
let initPromise = null;
let reconnectAttempts = 0;
let reconnectTimer = null;
const MAX_RECONNECT = 10;
const RECONNECT_DELAY_MS = 5000;

function createClient() {
    return new Client({
        authStrategy: new LocalAuth({ dataPath: '.wwebjs_auth' }),
        puppeteer: {
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
            ],
        },
        webVersionCache: {
            type: 'local',
        },
    });
}

function cleanupLock() {
    const fs = require('fs');
    const lockPath = '.wwebjs_auth/session/SingletonLock';
    try { fs.unlinkSync(lockPath); } catch (_) {}
}

function scheduleReconnect() {
    if (reconnectTimer) return;
    if (reconnectAttempts >= MAX_RECONNECT) {
        console.error('[WhatsApp] Max reconnect attempts reached. Giving up.');
        return;
    }
    reconnectAttempts++;
    console.log(`[WhatsApp] Reconnecting in ${RECONNECT_DELAY_MS / 1000}s (attempt ${reconnectAttempts}/${MAX_RECONNECT})...`);
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        getClient().catch(() => {});
    }, RECONNECT_DELAY_MS);
}

function getClient() {
    if (clientInstance && isReady) return Promise.resolve(clientInstance);
    if (initPromise) return initPromise;

    cleanupLock();

    initPromise = new Promise((resolve, reject) => {
        clientInstance = createClient();

        clientInstance.on('qr', (qr) => {
            console.log('\n[WhatsApp] Scan QR code:\n');
            qrcode.generate(qr, { small: true });
            console.log('\nWhatsApp > Linked Devices > Link a Device\n');
        });

        clientInstance.on('authenticated', () => {
            console.log('[WhatsApp] Authenticated successfully.');
            reconnectAttempts = 0; // reset on successful auth
        });

        clientInstance.on('loading_screen', (percent, message) => {
            console.log(`[WhatsApp] Loading... ${percent}% - ${message}`);
        });

        clientInstance.on('ready', () => {
            console.log('[WhatsApp] Client is ready!');
            isReady = true;
            reconnectAttempts = 0;
            initPromise = null;
            resolve(clientInstance);
        });

        clientInstance.on('auth_failure', (msg) => {
            console.error('[WhatsApp] Auth failed:', msg);
            isReady = false;
            clientInstance = null;
            initPromise = null;
            reject(new Error('Auth failure: ' + msg));
        });

        clientInstance.on('disconnected', (reason) => {
            console.warn('[WhatsApp] Disconnected:', reason);
            isReady = false;
            clientInstance = null;
            initPromise = null;
            scheduleReconnect();
        });

        clientInstance.initialize().catch((err) => {
            console.error('[WhatsApp] Init error:', err.message);
            isReady = false;
            clientInstance = null;
            initPromise = null;
            // frame destruction errors should trigger reconnect
            if (err.message && err.message.includes('detached Frame')) {
                scheduleReconnect();
            }
            reject(err);
        });
    });

    return initPromise;
}

function formatNumber(phone) {
    return phone.replace(/\D/g, '') + '@c.us';
}

function withTimeout(promise, ms, label) {
    return Promise.race([
        promise,
        new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`Timeout: ${label} took longer than ${ms}ms`)), ms)
        ),
    ]);
}

async function sendNotification(to, text, retries = 2) {
    const recipients = Array.isArray(to) ? to : [to];

    for (const phone of recipients) {
        let lastErr;
        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                const client = await getClient();
                await withTimeout(
                    client.sendMessage(formatNumber(phone), text),
                    30000,
                    `sendMessage to ${phone}`
                );
                console.log(`[WhatsApp] Sent to ${phone}: "${text}"`);
                lastErr = null;
                break;
            } catch (err) {
                lastErr = err;
                const msg = err.message || '';
                console.error(`[WhatsApp] Send error (attempt ${attempt + 1}/${retries + 1}): ${msg}`);

                // frame detached or timeout — force re-init on next attempt
                if (msg.includes('detached Frame') ||
                    msg.includes('Execution context was destroyed') ||
                    msg.includes('Timeout')) {
                    isReady = false;
                    if (clientInstance) {
                        try { await clientInstance.destroy(); } catch (_) {}
                    }
                    clientInstance = null;
                    initPromise = null;
                    // brief pause before retry
                    await new Promise((r) => setTimeout(r, 2000));
                }
            }
        }
        if (lastErr) {
            throw lastErr;
        }
    }
}

async function shutdown() {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    if (clientInstance) {
        try { await clientInstance.destroy(); } catch (_) {}
        clientInstance = null;
        isReady = false;
        initPromise = null;
        console.log('[WhatsApp] Shut down.');
    }
}

module.exports = { getClient, sendNotification, shutdown, isReady: () => isReady };