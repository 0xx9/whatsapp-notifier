/**
 * example.js — Programmatic usage of the notification client
 *
 * Shows how to import sendNotification into your own application.
 * Replace the phone numbers with real ones before running.
 */

const { sendNotification, shutdown } = require('./client');

async function main() {
    // --- Single recipient ---
    await sendNotification('+15551234567', 'Hello! This is a test notification.');

    // --- Multiple recipients ---
    await sendNotification(
        ['+15551234567', '+447911123456'],
        'Alert: Scheduled maintenance starts in 10 minutes.'
    );

    // --- Dynamic notification (e.g. from a monitoring script) ---
    const cpuUsage = 94; // pretend this came from your system
    if (cpuUsage > 90) {
        await sendNotification(
            '+15551234567',
            `WARNING: CPU usage is at ${cpuUsage}% on prod-server-01`
        );
    }
}

(async () => {
    try {
        await main();
    } catch (err) {
        console.error('Error:', err.message);
        process.exit(1);
    } finally {
        await shutdown();
        process.exit(0);
    }
})();
