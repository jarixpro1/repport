const axios = require('axios');
const config = require('../config');

class ProxyService {
    constructor() {
        this.proxies = [];
        this.currentIndex = 0;
        this.lastFetch = 0;
        this.fetchInterval = 30 * 60 * 1000; // 30 minutes
        this.isInitialized = false;
        this.testTimeout = 2000; // 2 seconds timeout for proxy testing (reduced for speed)
        this.maxConcurrentTests = 20; // Test 20 proxies at once (increased for speed)
        this.minSuccessRate = 0.7; // Keep proxies with 70% success rate
        this.maxUsageCount = 50; // Max uses per proxy before re-testing

        // Auto-initialize and refresh proxies
        this.initialize();
    }

    async initialize() {
        try {
            console.log('🌐 Initializing Enhanced Proxy Service...');
            await this.fetchAndValidateProxies();
            this.isInitialized = true;

            // Auto-refresh and re-validate proxies every 30 minutes
            setInterval(() => {
                this.fetchAndValidateProxies().then(() => {
                    // Clean up bad proxies after refresh
                    this.cleanupBadProxies();
                }).catch(err =>
                    console.warn('⚠️ Auto-refresh proxies failed:', err.message)
                );
            }, this.fetchInterval);

            console.log(`✅ Enhanced Proxy Service Initialized with ${this.proxies.length} validated proxies`);
        } catch (error) {
            console.warn('⚠️ Proxy Service init failed, will continue without proxies:', error.message);
        }
    }

    async fetchAndValidateProxies() {
        console.log('🔄 Fetching and validating proxies...');

        // First fetch raw proxies
        const rawProxies = await this.fetchProxies();

        if (rawProxies.length === 0) {
            console.warn('⚠️ No proxies fetched from sources');
            return this.proxies;
        }

        // Then validate them concurrently (test only first 20 for speed)
        const proxiesToTest = rawProxies.slice(0, 20);
        console.log(`🧪 Testing ${proxiesToTest.length} proxies (max ${this.maxConcurrentTests} concurrent)...`);
        const validatedProxies = await this.validateProxies(proxiesToTest);

        // Add remaining proxies as untested (will be tested on demand)
        const untestedProxies = rawProxies.slice(20).map(proxy => ({
            ...proxy,
            responseTime: 9999,
            successCount: 0,
            failureCount: 0,
            usageCount: 0,
            isHealthy: true, // Assume healthy until tested
            lastUsed: 0
        }));

        // Update proxy list with health data
        this.proxies = [...validatedProxies.map(proxy => ({
            ...proxy,
            successCount: 0,
            failureCount: 0,
            usageCount: 0,
            isHealthy: true,
            lastUsed: 0
        })), ...untestedProxies];

        console.log(`✅ Validated ${this.proxies.length} working proxies`);
        this.lastFetch = Date.now();

        return this.proxies;
    }

    async validateProxies(proxies) {
        const validated = [];
        const batches = this.chunkArray(proxies, this.maxConcurrentTests);

        for (const batch of batches) {
            const promises = batch.map(proxy => this.testProxy(proxy));
            const results = await Promise.allSettled(promises);

            results.forEach((result, index) => {
                if (result.status === 'fulfilled' && result.value) {
                    validated.push({
                        ...batch[index],
                        responseTime: result.value.responseTime
                    });
                }
            });

            // Small delay between batches to avoid overwhelming
            if (batches.indexOf(batch) < batches.length - 1) {
                await this.delay(100);
            }
        }

        return validated;
    }

    async testProxy(proxy) {
        const startTime = Date.now();

        try {
            // Test the proxy with a simple HTTP request to a reliable endpoint
            const testUrl = 'http://httpbin.org/get'; // Use HTTP instead of HTTPS for simpler testing

            const response = await axios.get(testUrl, {
                proxy: {
                    host: proxy.host,
                    port: proxy.port
                },
                timeout: this.testTimeout,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                },
                validateStatus: () => true // Accept any status code
            });

            const responseTime = Date.now() - startTime;

            // If we get any response, consider it working
            if (response.status >= 200 && response.status < 500) {
                return { success: true, responseTime };
            }

        } catch (error) {
            // Proxy failed - this is normal, many proxies don't work
        }

        return null;
    }

    chunkArray(array, size) {
        const chunks = [];
        for (let i = 0; i < array.length; i += size) {
            chunks.push(array.slice(i, i + size));
        }
        return chunks;
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async fetchProxies() {
        try {
            console.log('🔄 Fetching proxies from multiple sources...');

            // Essayer plusieurs sources de proxies
            const sources = [
                {
                    url: 'https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=10000&country=all&ssl=all&anonymity=all',
                    format: 'newline'
                },
                {
                    url: 'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt',
                    format: 'newline'
                },
                {
                    url: 'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/http.txt',
                    format: 'newline'
                },
                {
                    url: 'https://www.free-proxy-list.net/',
                    format: 'html'
                }
            ];

            let allProxies = [];

            for (const source of sources) {
                try {
                    console.log(`🔍 Trying source: ${source.url.split('/')[2]}`);

                    const response = await axios.get(source.url, {
                        timeout: 15000,
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                        }
                    });

                    let proxies = [];

                    if (source.format === 'newline') {
                        // Format: ip:port par ligne
                        proxies = response.data.toString().split('\n')
                            .map(line => line.trim())
                            .filter(line => line && line.includes(':'))
                            .map(line => {
                                const [host, port] = line.split(':');
                                return {
                                    host: host.trim(),
                                    port: parseInt(port),
                                    url: `http://${host.trim()}:${port}`
                                };
                            });
                    } else if (source.format === 'html') {
                        // Extraire les proxies du HTML de free-proxy-list.net
                        const html = response.data;
                        const tableMatch = html.match(/<tbody>(.*?)<\/tbody>/s);
                        if (tableMatch) {
                            const rows = tableMatch[1].match(/<tr>(.*?)<\/tr>/gs);
                            if (rows) {
                                proxies = rows.map(row => {
                                    const ipMatch = row.match(/<td[^>]*>([^<]+)<\/td>/);
                                    const portMatch = row.match(/<td[^>]*>(\d+)<\/td>/);
                                    if (ipMatch && portMatch) {
                                        const host = ipMatch[1].trim();
                                        const port = parseInt(portMatch[1]);
                                        return {
                                            host: host,
                                            port: port,
                                            url: `http://${host}:${port}`
                                        };
                                    }
                                    return null;
                                }).filter(p => p);
                            }
                        }
                    }

                    console.log(`✅ Found ${proxies.length} proxies from ${source.url.split('/')[2]}`);
                    allProxies = allProxies.concat(proxies);

                    // Si on a assez de proxies, arrêter
                    if (allProxies.length >= 100) break;

                } catch (error) {
                    console.log(`⚠️ Failed to fetch from ${source.url.split('/')[2]}: ${error.message}`);
                }
            }

            // Valider et filtrer les proxies
            this.proxies = allProxies.filter(proxy => {
                return proxy.host &&
                       proxy.port &&
                       proxy.port > 0 &&
                       proxy.port < 65536 &&
                       /^(\d{1,3}\.){3}\d{1,3}$/.test(proxy.host); // IPv4 valide
            });

            this.lastFetch = Date.now();
            console.log(`✅ Fetched ${this.proxies.length} valid proxies from ${sources.length} sources`);

            return this.proxies;

        } catch (error) {
            console.error('❌ Failed to fetch proxies from all sources:', error.message);

            // Retourner les proxies existants ou tableau vide
            if (this.proxies.length === 0) {
                console.warn('⚠️ No proxies available, emails will be sent without proxies');
            }

            return this.proxies;
        }
    }

    getProxy() {
        if (this.proxies.length === 0) {
            return null;
        }

        // Filter healthy proxies with good success rate
        const healthyProxies = this.proxies.filter(proxy => {
            const totalUses = proxy.successCount + proxy.failureCount;
            const successRate = totalUses > 0 ? proxy.successCount / totalUses : 1;
            return proxy.isHealthy && successRate >= this.minSuccessRate && proxy.usageCount < this.maxUsageCount;
        });

        if (healthyProxies.length === 0) {
            // Fallback to any available proxy if no healthy ones
            console.warn('⚠️ No healthy proxies available, using any available proxy');
            const proxy = this.proxies[this.currentIndex];
            this.currentIndex = (this.currentIndex + 1) % this.proxies.length;
            return proxy;
        }

        // Use round-robin with healthy proxies
        const proxy = healthyProxies[this.currentIndex % healthyProxies.length];
        this.currentIndex = (this.currentIndex + 1) % healthyProxies.length;

        proxy.lastUsed = Date.now();
        proxy.usageCount++;

        return proxy;
    }

    getRandomProxy() {
        if (this.proxies.length === 0) {
            return null;
        }

        // Filter healthy proxies
        const healthyProxies = this.proxies.filter(proxy => {
            const totalUses = proxy.successCount + proxy.failureCount;
            const successRate = totalUses > 0 ? proxy.successCount / totalUses : 1;
            return proxy.isHealthy && successRate >= this.minSuccessRate && proxy.usageCount < this.maxUsageCount;
        });

        if (healthyProxies.length === 0) {
            return this.getProxy(); // Fallback
        }

        const randomIndex = Math.floor(Math.random() * healthyProxies.length);
        const proxy = healthyProxies[randomIndex];

        proxy.lastUsed = Date.now();
        proxy.usageCount++;

        return proxy;
    }

    getFastestProxy() {
        if (this.proxies.length === 0) {
            return null;
        }

        // Get healthy proxies sorted by response time
        const healthyProxies = this.proxies
            .filter(proxy => {
                const totalUses = proxy.successCount + proxy.failureCount;
                const successRate = totalUses > 0 ? proxy.successCount / totalUses : 1;
                return proxy.isHealthy && successRate >= this.minSuccessRate && proxy.usageCount < this.maxUsageCount;
            })
            .sort((a, b) => a.responseTime - b.responseTime);

        if (healthyProxies.length === 0) {
            return this.getProxy(); // Fallback
        }

        const proxy = healthyProxies[0];
        proxy.lastUsed = Date.now();
        proxy.usageCount++;

        return proxy;
    }

    reportProxySuccess(proxy) {
        if (!proxy) return;

        const proxyObj = this.proxies.find(p => p.url === proxy.url);
        if (proxyObj) {
            proxyObj.successCount++;
            proxyObj.isHealthy = true;
        }
    }

    reportProxyFailure(proxy) {
        if (!proxy) return;

        const proxyObj = this.proxies.find(p => p.url === proxy.url);
        if (proxyObj) {
            proxyObj.failureCount++;

            // Mark as unhealthy if failure rate is too high
            const totalUses = proxyObj.successCount + proxyObj.failureCount;
            const successRate = proxyObj.successCount / totalUses;

            if (successRate < this.minSuccessRate || totalUses >= 10) {
                proxyObj.isHealthy = false;
                console.log(`🚫 Proxy ${proxyObj.url} marked as unhealthy (success rate: ${(successRate * 100).toFixed(1)}%)`);
            }
        }
    }

    cleanupBadProxies() {
        const initialCount = this.proxies.length;

        this.proxies = this.proxies.filter(proxy => {
            const totalUses = proxy.successCount + proxy.failureCount;
            if (totalUses < 5) return true; // Keep new proxies

            const successRate = proxy.successCount / totalUses;
            return successRate >= this.minSuccessRate;
        });

        const removed = initialCount - this.proxies.length;
        if (removed > 0) {
            console.log(`🧹 Cleaned up ${removed} bad proxies`);
        }
    }

    getProxyString() {
        const proxy = this.getProxy();
        return proxy ? proxy.url : null;
    }

    getProxyAgent() {
        const proxy = this.getProxy();
        if (!proxy) return null;

        const HttpProxyAgent = require('http-proxy-agent');
        const HttpsProxyAgent = require('https-proxy-agent');

        return {
            http: new HttpProxyAgent(proxy.url),
            https: new HttpsProxyAgent(proxy.url)
        };
    }

    getProxyCount() {
        return this.proxies.length;
    }

    isAvailable() {
        return this.proxies.length > 0;
    }

    getStats() {
        const healthyProxies = this.proxies.filter(proxy => {
            const totalUses = proxy.successCount + proxy.failureCount;
            const successRate = totalUses > 0 ? proxy.successCount / totalUses : 1;
            return proxy.isHealthy && successRate >= this.minSuccessRate;
        });

        const avgResponseTime = this.proxies.length > 0
            ? this.proxies.reduce((sum, p) => sum + (p.responseTime || 0), 0) / this.proxies.length
            : 0;

        return {
            total: this.proxies.length,
            healthy: healthyProxies.length,
            unhealthy: this.proxies.length - healthyProxies.length,
            isInitialized: this.isInitialized,
            lastFetch: this.lastFetch ? new Date(this.lastFetch).toLocaleString() : 'Never',
            avgResponseTime: Math.round(avgResponseTime),
            successRate: this.proxies.length > 0
                ? Math.round((healthyProxies.length / this.proxies.length) * 100)
                : 0
        };
    }

    getHealthReport() {
        return this.proxies.map(proxy => {
            const totalUses = proxy.successCount + proxy.failureCount;
            const successRate = totalUses > 0 ? (proxy.successCount / totalUses * 100).toFixed(1) : 'N/A';
            return {
                url: proxy.url,
                healthy: proxy.isHealthy,
                successRate: successRate,
                totalUses: totalUses,
                responseTime: proxy.responseTime,
                lastUsed: proxy.lastUsed ? new Date(proxy.lastUsed).toLocaleString() : 'Never'
            };
        }).sort((a, b) => b.successRate - a.successRate);
    }

    forceRefresh() {
        console.log('🔄 Forcing proxy refresh...');
        return this.fetchAndValidateProxies().then(() => {
            this.cleanupBadProxies();
            return this.getStats();
        });
    }

    getTopProxies(limit = 5) {
        return this.proxies
            .filter(proxy => {
                const totalUses = proxy.successCount + proxy.failureCount;
                return totalUses > 0; // Only proxies that have been used
            })
            .map(proxy => {
                const totalUses = proxy.successCount + proxy.failureCount;
                const successRate = totalUses > 0 ? (proxy.successCount / totalUses) * 100 : 0;
                return {
                    ...proxy,
                    successRate,
                    totalUses
                };
            })
            .sort((a, b) => {
                // Sort by success rate first, then by usage count, then by response time
                if (Math.abs(a.successRate - b.successRate) > 1) {
                    return b.successRate - a.successRate;
                }
                if (a.totalUses !== b.totalUses) {
                    return b.totalUses - a.totalUses;
                }
                return (a.responseTime || 9999) - (b.responseTime || 9999);
            })
            .slice(0, limit);
    }
}

module.exports = ProxyService;
