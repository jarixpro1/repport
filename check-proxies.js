require('dotenv').config();
const ProxyService = require('./services/proxy-service');

async function checkProxyStatus() {
    console.log('🔍 Checking proxy system status...');

    // Wait a bit for initialization
    await new Promise(resolve => setTimeout(resolve, 5000));

    const proxyService = new ProxyService();
    await new Promise(resolve => setTimeout(resolve, 10000)); // Wait for validation

    const stats = proxyService.getStats();
    console.log('📊 Proxy Statistics:');
    console.log(`   Total proxies: ${stats.total}`);
    console.log(`   Healthy proxies: ${stats.healthy}`);
    console.log(`   Unhealthy proxies: ${stats.unhealthy}`);
    console.log(`   Health rate: ${stats.successRate}%`);
    console.log(`   Average response time: ${stats.avgResponseTime}ms`);
    console.log(`   Last fetch: ${stats.lastFetch}`);

    process.exit(0);
}

checkProxyStatus();