/**
 * send.js — CLI script to send a WhatsApp notification
 *
 * Usage:
 *   node send.js <phone> <message>
 *
 * Example:
 *   node send.js +15551234567 "Hello from my notifier!"
 *
 * On first run, a QR code will appear — scan it with WhatsApp.
 * Subsequent runs reuse the saved session (no QR needed).
 */

const { sendNotification, shutdown } = require('./client');

const [,, phone, ...msgParts] = process.argv;
const message = msgParts.join(' ');

if (!phone || !message) {
    console.error('Usage: node send.js <phone_with_country_code> <message>');
    console.error('Example: node send.js +15551234567 "Deployment complete!"');
    process.exit(1);
}

(async () => {
    try {
        console.log(`Connecting to WhatsApp...`);
        await sendNotification(phone, message);
        console.log('Done!');
    } catch (err) {
        console.error('Error:', err.message);
        process.exit(1);
    } finally {
        await shutdown();
        process.exit(0);
    }
})();
