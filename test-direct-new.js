require('dotenv').config();
const DirectReportService = require('./services/direct-report-service');
const ProxyService = require('./services/proxy-service');

async function testDirectReporting() {
    console.log('🧪 Test Direct Reporting (New Implementation)');
    console.log('===========================================');

    const proxyService = new ProxyService();

    // Wait for proxy initialization
    console.log('⏳ Waiting for proxy service...');
    await new Promise(resolve => setTimeout(resolve, 10000));

    const directService = new DirectReportService(proxyService);
    await directService.initialize();

    console.log('\n📱 Testing WhatsApp Direct Report...');
    try {
        const whatsappResult = await directService.reportWhatsAppDirect(
            '+1234567890',
            'Spam',
            'This number is sending unwanted spam messages repeatedly.'
        );
        console.log('WhatsApp Result:', whatsappResult);
    } catch (error) {
        console.error('WhatsApp Test Error:', error.message);
    }

    console.log('\n📸 Testing Instagram Direct Report...');
    try {
        const instagramResult = await directService.reportInstagramDirect(
            'instagram',
            'Harassment / Spam',
            'This account is harassing other users with spam content.'
        );
        console.log('Instagram Result:', instagramResult);
    } catch (error) {
        console.error('Instagram Test Error:', error.message);
    }

    console.log('\n📊 Final Stats:', directService.getStats());

    await directService.close();
    process.exit(0);
}

testDirectReporting().catch(console.error);