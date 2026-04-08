const DirectReportService = require('./services/direct-report-service');

async function quickTest() {
    console.log('🧪 Quick WhatsApp Test...');

    const service = new DirectReportService();
    await service.initialize();

    try {
        console.log('📱 Testing WhatsApp...');
        const result = await service.attemptWhatsAppDirect('+1234567890', 'Test Reason', 'Test Description');
        console.log('WhatsApp Result:', JSON.stringify(result, null, 2));
    } catch (error) {
        console.error('Error:', error.message);
    }

    await service.close();
}

quickTest().catch(console.error);