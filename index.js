require('dotenv').config();
const TelegramService = require('./services/telegram-service');

console.log('🚀 Starting WhatsApp Mass Reporter Bot...');
console.log('='.repeat(50));

/* ===============================
   🧠 ENV CHECK
================================ */
const requiredEnvVars = ['TELEGRAM_BOT_TOKEN', 'SMTP_EMAIL', 'SMTP_PASSWORD'];
const missingVars = requiredEnvVars.filter(v => !process.env[v]);

if (missingVars.length > 0) {
  console.error('❌ Missing ENV variables:', missingVars);
  process.exit(1);
}

let telegramService;

try {
  telegramService = new TelegramService();
  console.log('✅ Telegram service initialized');
} catch (err) {
  console.error('❌ Telegram init failed:', err.message);
  process.exit(1);
}

/* ===============================
   ❗ GLOBAL ERROR HANDLING
================================ */
process.on('unhandledRejection', (error) => {
  console.error('🔴 Unhandled Promise Rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('🔴 Uncaught Exception:', error);
  shutdown(1);
});

function shutdown(code = 0) {
  try {
    if (telegramService) telegramService.close();
  } catch (e) {
    console.error('Shutdown error:', e);
  } finally {
    process.exit(code);
  }
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('🎉 Bot started successfully!');
console.log('⚡ Waiting for users...');