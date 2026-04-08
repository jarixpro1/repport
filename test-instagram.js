require('dotenv').config();
const InstagramService = require('./services/instagram-service');

async function runTest() {
    console.log('🧪 Test Instagram report');
    const service = new InstagramService();

    // Wait a short time for proxy initialization
    await new Promise(resolve => setTimeout(resolve, 8000));

    const reportData = {
        username: 'test_account_123',
        reason: 'Harassment / Spam',
        description: 'This account is sending repeated spam and harassment messages. Please investigate and take action.',
        reporterEmail: process.env.SMTP_EMAIL || 'no-reply@example.com'
    };

    try {
        const result = await service.sendInstagramReport(reportData);
        console.log('✅ Test result:', result);
    } catch (error) {
        console.error('❌ Test failed:', error);
    }
}

runTest();