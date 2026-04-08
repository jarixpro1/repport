const nodemailer = require('nodemailer');
const config = require('../config');
const ProxyService = require('./proxy-service');
const { v4: uuidv4 } = require('uuid');

class InstagramService {
    constructor() {
        this.proxyService = new ProxyService();
        this.userReports = new Map();
        this.sentReports = new Map();
        this.reportCount = 0;

        // Instagram Support Emails
        this.instagramEmails = [
            'support@instagram.com',
            'abuse@instagram.com',
            'report@instagram.com',
            'safety@instagram.com'
        ];

        console.log('✅ Instagram Service initialized');
    }

    async sendInstagramReport(reportData, attempt = 1) {
        const { username, reason, description, reporterEmail } = reportData;

        try {
            console.log(`📸 Sending Instagram report attempt ${attempt} for: @${username}`);

            // Get a proxy for this request
            const proxy = this.proxyService.getProxy();
            const proxyInfo = proxy ? ` via ${proxy.url}` : '';

            // Create email content
            const subject = `URGENT: Instagram Account Violation Report - @${username}`;
            const content = this.generateInstagramReportTemplate(reportData);

            // Get random WhatsApp support email
            const recipientEmail = this.instagramEmails[Math.floor(Math.random() * this.instagramEmails.length)];

            // Create transporter with proxy if available
            let transporter;
            if (proxy) {
                const HttpProxyAgentPackage = require('http-proxy-agent');
                const HttpsProxyAgentPackage = require('https-proxy-agent');
                const HttpProxyAgent = HttpProxyAgentPackage.HttpProxyAgent || HttpProxyAgentPackage.default || HttpProxyAgentPackage;
                const HttpsProxyAgent = HttpsProxyAgentPackage.HttpsProxyAgent || HttpsProxyAgentPackage.default || HttpsProxyAgentPackage;

                transporter = nodemailer.createTransport({
                    host: config.SMTP_HOST,
                    port: config.SMTP_PORT,
                    secure: config.SMTP_SECURE,
                    auth: {
                        user: config.SMTP_EMAIL,
                        pass: config.SMTP_PASSWORD
                    },
                    httpAgent: new HttpProxyAgent(proxy.url),
                    httpsAgent: new HttpsProxyAgent(proxy.url)
                });
            } else {
                transporter = nodemailer.createTransport({
                    host: config.SMTP_HOST,
                    port: config.SMTP_PORT,
                    secure: config.SMTP_SECURE,
                    auth: {
                        user: config.SMTP_EMAIL,
                        pass: config.SMTP_PASSWORD
                    }
                });
            }

            // Send email
            const info = await transporter.sendMail({
                from: config.SMTP_EMAIL,
                to: recipientEmail,
                subject: subject,
                html: content,
                headers: {
                    'X-Priority': '1',
                    'Importance': 'high',
                    'X-Mailer': config.EMAIL_X_MAILER
                }
            });

            const reportRecord = {
                id: uuidv4(),
                type: 'instagram',
                username: username,
                reason: reason,
                sentTo: recipientEmail,
                timestamp: new Date(),
                attempt: attempt,
                proxy: proxy ? proxy.url : 'none',
                messageId: info.messageId,
                success: true
            };

            this.sentReports.set(reportRecord.id, reportRecord);
            this.reportCount++;

            console.log(`✅ Instagram report sent${proxyInfo} - Message ID: ${info.messageId}`);

            return reportRecord;

        } catch (error) {
            console.error('❌ Instagram report sending error:', error.message);

            if (attempt < config.MAX_EMAIL_ATTEMPTS) {
                console.log(`🔄 Queueing for retry (attempt ${attempt + 1})`);
                return {
                    success: false,
                    retry: true,
                    attempt: attempt,
                    message: error.message
                };
            }

            return {
                success: false,
                retry: false,
                attempt: attempt,
                message: error.message
            };
        }
    }

    async sendMultipleInstagramReports(reportData, count) {
        const results = {
            successful: 0,
            failed: 0,
            reports: []
        };

        console.log(`📸 Starting batch of ${count} Instagram reports...`);

        for (let i = 0; i < count; i++) {
            try {
                const uniqueReportData = {
                    ...reportData,
                    description: this.addReportVariation(reportData.description, i)
                };

                const reportResult = await this.sendInstagramReport(uniqueReportData);

                if (reportResult.success) {
                    results.successful++;
                } else {
                    results.failed++;
                }

                results.reports.push(reportResult);

                // Delay between reports
                if (i < count - 1) {
                    await new Promise(resolve => setTimeout(resolve, config.EMAIL_SEND_DELAY));
                }

            } catch (error) {
                console.error('❌ Error in batch reporting:', error);
                results.failed++;
                results.reports.push({
                    success: false,
                    message: error.message
                });

                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }

        console.log(`📊 Instagram batch complete: ${results.successful}/${count} successful`);
        return results;
    }

    generateInstagramReportTemplate(data) {
        const { username, reason, description, reporterEmail } = data;
        const timestamp = new Date().toLocaleString();

        return `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .header { background: linear-gradient(135deg, #833AB4 0%, #FD1D1D 100%); color: white; padding: 20px; text-align: center; }
        .container { max-width: 600px; margin: 20px auto; border: 1px solid #ddd; }
        .content { padding: 20px; }
        .field { margin: 15px 0; padding: 10px; background: #f5f5f5; border-left: 4px solid #833AB4; }
        .label { font-weight: bold; color: #833AB4; }
        .footer { background: #f9f9f9; padding: 15px; text-align: center; font-size: 12px; border-top: 1px solid #ddd; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>🚨 URGENT: Instagram Account Violation Report</h2>
            <p>Report Reference: IGR-${Date.now()}</p>
        </div>
        
        <div class="content">
            <p>Dear Instagram Trust & Safety Team,</p>
            
            <p>I am submitting a formal report regarding a serious violation of Instagram's Community Guidelines:</p>
            
            <div class="field">
                <span class="label">Username Reported:</span><br>
                @${username}
            </div>
            
            <div class="field">
                <span class="label">Violation Category:</span><br>
                ${reason}
            </div>
            
            <div class="field">
                <span class="label">Description of Violation:</span><br>
                ${description}
            </div>
            
            <div class="field">
                <span class="label">Report Timestamp:</span><br>
                ${timestamp}
            </div>

            <p><strong>Requested Action:</strong></p>
            <ul>
                <li>Immediate investigation of the reported account</li>
                <li>Review of posted content for violations</li>
                <li>Account suspension or removal if violations confirmed</li>
            </ul>

            <p>This report is submitted in good faith and in accordance with Instagram's reporting procedures. I trust you will take appropriate action against this violation.</p>
            
            <p>Thank you for your attention to this serious matter.</p>
            
            <p style="color: #888; font-size: 12px;">
                Report submitted from: ${reporterEmail || 'Anonymous'}<br>
                Report Type: Instagram Abuse Report
            </p>
        </div>
        
        <div class="footer">
            <p>This is an automated report from Instagram's abuse reporting system.</p>
            <p>&copy; 2026 Instagram Safety Report System</p>
        </div>
    </div>
</body>
</html>
        `;
    }

    addReportVariation(description, index) {
        const variations = [
            ' This behavior has been ongoing for several weeks.',
            ' Multiple users have reported similar behavior from this account.',
            ' This is causing significant harm to the community.',
            ' The content clearly violates Instagram\'s terms of service.',
            ' I have documented evidence of this violation.',
            ' This account appears to be engaging in coordinated abuse.',
            ' Immediate action is required to protect other users.',
            ' This activity has been reported to appropriate authorities.',
            ' The account owner has ignored previous warning messages.',
            ' This is a repeat offender targeting other users.'
        ];

        const variation = variations[index % variations.length];
        return description + variation;
    }

    canUserReport(userId) {
        const userData = this.userReports.get(userId) || { count: 0, lastReport: 0 };
        const now = Date.now();

        if (now - userData.lastReport > config.REPORT_COOLDOWN) {
            userData.count = 0;
        }

        return userData.count < config.MAX_REPORTS_PER_HOUR;
    }

    updateUserReportCount(userId, count) {
        const userData = this.userReports.get(userId) || { count: 0, lastReport: 0 };
        userData.count += count;
        userData.lastReport = Date.now();
        this.userReports.set(userId, userData);
    }

    getUserReportStats(userId) {
        const userData = this.userReports.get(userId) || { count: 0, lastReport: 0 };
        const now = Date.now();

        if (now - userData.lastReport > config.REPORT_COOLDOWN) {
            userData.count = 0;
        }

        return {
            reportsToday: userData.count,
            lastReport: userData.lastReport ? new Date(userData.lastReport) : null,
            canReport: this.canUserReport(userId),
            remaining: Math.max(0, config.MAX_REPORTS_PER_HOUR - userData.count)
        };
    }

    getStats() {
        return {
            totalReports: this.reportCount,
            proxiesAvailable: this.proxyService.getProxyCount(),
            proxyStats: this.proxyService.getStats()
        };
    }
}

module.exports = InstagramService;
