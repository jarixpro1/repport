const TelegramBot = require('node-telegram-bot-api');
const config = require('../config');
const ReportService = require('./report-service');
const EmailService = require('./email-service');
const InstagramService = require('./instagram-service');
const ProxyService = require('./proxy-service');
const DirectReportService = require('./direct-report-service');

class TelegramService {
    constructor() {
        if (!config.TELEGRAM_BOT_TOKEN) {
            throw new Error('TELEGRAM_BOT_TOKEN is required in environment variables');
        }

        this.bot = new TelegramBot(config.TELEGRAM_BOT_TOKEN, {
            polling: true,
            request: {
                timeout: 60000
            }
        });
        this.reportService = new ReportService();
        this.emailService = new EmailService();
        this.instagramService = new InstagramService();
        this.proxyService = new ProxyService();
        this.directReportService = null; // Initialize on demand due to browser overhead
        this.userSessions = new Map();
        
        this.initializeHandlers();
        console.log('✅ Telegram service initialized successfully');
    }

    initializeHandlers() {
        // Use arrow functions to preserve 'this' context
        this.bot.onText(/\/start/, (msg) => this.handleStart(msg));
        this.bot.onText(/\/report/, (msg) => this.handleReport(msg));
        this.bot.onText(/\/instreport/, (msg) => this.handleInstagramReport(msg));
        this.bot.onText(/\/directreport/, (msg) => this.handleDirectReport(msg));
        this.bot.onText(/\/instdirect/, (msg) => this.handleInstagramDirectReport(msg));
        this.bot.onText(/\/mystats/, (msg) => this.handleStats(msg));
        this.bot.onText(/\/emailstats/, (msg) => this.handleEmailStats(msg));
        this.bot.onText(/\/proxystats/, (msg) => this.handleProxyStats(msg));
        this.bot.onText(/\/help/, (msg) => this.handleHelp(msg));
        this.bot.on('message', (msg) => this.handleMessage(msg));

        // Error handlers
        this.bot.on('polling_error', (error) => {
            console.error('🔴 Telegram polling error:', error.message);
        });

        this.bot.on('webhook_error', (error) => {
            console.error('🔴 Telegram webhook error:', error.message);
        });

        console.log('✅ Telegram bot handlers initialized');
    }

    handleStart(msg) {
        const chatId = msg.chat.id;
        const message = `🚨 *WhatsApp & Instagram Mass Reporter Bot* 🚨

Send reports automatically to WhatsApp and Instagram support.

*✨ Features:*
- Send ${config.MIN_REPORTS_PER_SESSION}-${config.MAX_REPORTS_PER_SESSION} WhatsApp reports per session
- Send ${config.MIN_REPORTS_PER_SESSION}-${config.MAX_REPORTS_PER_SESSION} Instagram reports per session
- Real email delivery via proxies
- Real-time progress updates
- Automatic retry system
- 🌐 Proxy rotation support

*📊 Limits:*
- ${config.MIN_REPORTS_PER_SESSION}-${config.MAX_REPORTS_PER_SESSION} reports per session
- ${config.MAX_REPORTS_PER_HOUR} reports per hour
- ${config.MAX_REPORTS_PER_DAY} reports per day

*📍 Commands:*
/report - WhatsApp mass reporting 📱
/instreport - Instagram reporting 📸
/directreport - Direct WhatsApp browser reporting 🌐
/instdirect - Direct Instagram browser reporting 🌐
/mystats - Check your statistics  
/emailstats - View email performance
/help - Get help information

Use /report, /instreport, /directreport, or /instdirect to start!`;

        this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' })
            .catch(error => console.error('Error sending start message:', error));
    }

    handleReport(msg) {
        const chatId = msg.chat.id;
        const stats = this.reportService.getUserReportStats(chatId);
        
        if (!stats.canReport) {
            this.bot.sendMessage(chatId, 
                `❌ *Rate Limit Exceeded*\n\nYou've sent ${stats.reportsToday}/${config.MAX_REPORTS_PER_HOUR} reports this hour.\n\nPlease try again in about an hour.`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error sending rate limit message:', error));
            return;
        }

        this.userSessions.set(chatId, { 
            step: 'awaiting_number',
            lastActivity: Date.now(),
            type: 'whatsapp'
        });
        
        this.bot.sendMessage(chatId, 
            '📱 *Step 1/5:* Enter the WhatsApp number you want to report\n\nPlease include country code:\n\n*Example:* +1234567890',
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for number:', error));
    }

    handleInstagramReport(msg) {
        const chatId = msg.chat.id;
        const stats = this.instagramService.getUserReportStats(chatId);
        
        if (!stats.canReport) {
            this.bot.sendMessage(chatId, 
                `❌ *Rate Limit Exceeded*\n\nYou've sent ${stats.reportsToday}/${config.MAX_REPORTS_PER_HOUR} Instagram reports this hour.\n\nPlease try again in about an hour.`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error sending rate limit message:', error));
            return;
        }

        this.userSessions.set(chatId, { 
            step: 'awaiting_username',
            lastActivity: Date.now(),
            type: 'instagram'
        });
        
        this.bot.sendMessage(chatId, 
            '📸 *Step 1/5:* Enter the Instagram username you want to report\n\n*Example:* `suspiciousaccount`\n\n*Note:* Do NOT include the @ symbol',
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for username:', error));
    }

    handleStats(msg) {
        const chatId = msg.chat.id;
        const stats = this.reportService.getUserReportStats(chatId);
        
        const statsMessage = `📊 *Your Reporting Statistics*

- Reports sent this hour: ${stats.reportsToday}/${config.MAX_REPORTS_PER_HOUR}
- Reports remaining this hour: ${stats.remaining}
- Can submit new reports: ${stats.canReport ? '✅ Yes' : '❌ No'}
- Last report: ${stats.lastReport ? stats.lastReport.toLocaleString() : 'Never'}

*Note:* Hourly limits reset automatically.`;

        this.bot.sendMessage(chatId, statsMessage, { parse_mode: 'Markdown' })
            .catch(error => console.error('Error sending stats:', error));
    }

    handleEmailStats(msg) {
        const chatId = msg.chat.id;
        const stats = this.emailService.getStats();
        
        const statsMessage = `📧 *Email Service Statistics*

*📊 Performance:*
- Total emails sent: ${stats.total}
- ✅ Successful deliveries: ${stats.successful}
- ❌ Failed attempts: ${stats.failed}
- 🔄 Pending retry: ${stats.pendingRetry}
- 📈 Success rate: ${stats.successRate}

*⚡ System Status:*
Email system is ${stats.total > 0 ? 'active' : 'ready'}`;

        this.bot.sendMessage(chatId, statsMessage, { parse_mode: 'Markdown' })
            .catch(error => console.error('Error sending email stats:', error));
    }

    handleHelp(msg) {
        const chatId = msg.chat.id;
        const helpMessage = `🆘 *Mass Report Help Guide*

*📋 How It Works:*
1. Use /report to start
2. Enter WhatsApp number with country code
3. Select violation category
4. Describe the incident in detail
5. Choose how many reports to send
6. Bot sends emails to WhatsApp support
7. Receive delivery confirmation

*📊 Report Categories:*
${config.REPORT_CATEGORIES.map((cat, index) => `${index + 1}. ${cat}`).join('\n')}

*⏰ Time Estimates:*
- 10 reports: ~30 seconds
- 50 reports: ~2-3 minutes

*🔧 Commands:*
/report - Start WhatsApp reporting
/instreport - Start Instagram reporting
/directreport - Start direct WhatsApp browser reporting
/instdirect - Start direct Instagram browser reporting
/mystats - General statistics
/emailstats - Email sending statistics
/proxystats - Proxy system status
/help - Show this help

*❓ Need Help?*
Ensure your SMTP settings are configured in the .env file.`;

        this.bot.sendMessage(chatId, helpMessage, { parse_mode: 'Markdown' })
            .catch(error => console.error('Error sending help:', error));
    }

    handleProxyStats(msg) {
        const chatId = msg.chat.id;
        const proxyStats = this.proxyService.getStats();

        // Get top performing proxies
        const topProxies = this.proxyService.getTopProxies(5);
        const topProxiesText = topProxies.map((p, i) => 
            `${i+1}. ${p.host}:${p.port} (${p.successRate.toFixed(1)}% success, ${p.avgResponseTime}ms)`
        ).join('\n');

        const statsMessage = `🌐 *Proxy System Status*

*📊 Overview:*
Total Proxies: ${proxyStats.total}
Healthy Proxies: ${proxyStats.healthy} ✅
Unhealthy Proxies: ${proxyStats.unhealthy} ❌
Health Rate: ${proxyStats.successRate.toFixed(1)}%

*⚡ Performance:*
Average Response Time: ${proxyStats.avgResponseTime}ms
Last Refresh: ${proxyStats.lastFetch}

*🏆 Top 5 Performing Proxies:*
${topProxiesText || 'No proxies available yet'}

*🔧 System:*
Status: ${proxyStats.isInitialized ? 'Active' : 'Initializing'}
Auto-refresh: Every 30 minutes
Concurrent Testing: Up to 20 proxies at once

*💡 Tips:*
- Healthy proxies have >70% success rate
- Bad proxies are automatically removed
- System rotates through healthy proxies for best performance
- Use /emailstats to see how proxies affect email delivery`;

        this.bot.sendMessage(chatId, statsMessage, { parse_mode: 'Markdown' })
            .catch(error => console.error('Error sending proxy stats:', error));
    }

    async initializeDirectReportService() {
        if (!this.directReportService) {
            try {
                this.directReportService = new DirectReportService(this.proxyService);
                await this.directReportService.initialize();
                console.log('✅ Direct Report Service initialized for user request');
            } catch (error) {
                console.error('❌ Failed to initialize Direct Report Service:', error.message);
                throw error;
            }
        }
        return this.directReportService;
    }

    handleDirectReport(msg) {
        const chatId = msg.chat.id;
        const stats = this.reportService.getUserReportStats(chatId);
        
        if (!stats.canReport) {
            this.bot.sendMessage(chatId, 
                `❌ *Rate Limit Exceeded*\n\nYou've sent ${stats.reportsToday}/${config.MAX_REPORTS_PER_HOUR} reports this hour.\n\nPlease try again in about an hour.`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error sending rate limit message:', error));
            return;
        }

        this.userSessions.set(chatId, { 
            step: 'awaiting_number',
            lastActivity: Date.now(),
            type: 'whatsapp_direct'
        });

        this.bot.sendMessage(chatId, 
            `🌐 *Direct WhatsApp Reporting* 🌐

Send reports directly to WhatsApp contact forms (browser-based).

*📱 Step 1:* Enter the WhatsApp number with country code
*Example:* +1234567890

*⚡ Advantages:*
- Direct browser submission
- No email delays
- Real-time feedback
- Proxy rotation included

*⚠️ Note:* This method uses browser automation and may take longer per report.`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error sending direct report start:', error));
    }

    handleInstagramDirectReport(msg) {
        const chatId = msg.chat.id;
        const stats = this.instagramService.getUserReportStats(chatId);
        
        if (!stats.canReport) {
            this.bot.sendMessage(chatId, 
                `❌ *Rate Limit Exceeded*\n\nYou've sent ${stats.reportsToday}/${config.MAX_REPORTS_PER_HOUR} reports this hour.\n\nPlease try again in about an hour.`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error sending rate limit message:', error));
            return;
        }

        this.userSessions.set(chatId, { 
            step: 'awaiting_username',
            lastActivity: Date.now(),
            type: 'instagram_direct'
        });

        this.bot.sendMessage(chatId, 
            `🌐 *Direct Instagram Reporting* 🌐

Send reports directly to Instagram help forms (browser-based).

*📸 Step 1:* Enter the Instagram username
*Example:* @bad_account_123

*⚡ Advantages:*
- Direct browser submission  
- No email delays
- Real-time feedback
- Multiple form attempts
- Proxy rotation included

*⚠️ Note:* This method uses browser automation and may take longer per report.`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error sending direct instagram report start:', error));
    }

    handleMessage(msg) {
        const chatId = msg.chat.id;
        const text = msg.text;
        
        // Ignore commands and non-text messages
        if (!text || text.startsWith('/')) return;

        const session = this.userSessions.get(chatId);
        if (!session) return;

        console.log(`📩 User ${chatId} at step ${session.step}: ${text.substring(0, 50)}...`);

        // Update last activity
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        // WhatsApp Report Flow
        if (session.type === 'whatsapp') {
            switch (session.step) {
                case 'awaiting_number':
                    this.handlePhoneNumber(chatId, text, session);
                    break;
                case 'awaiting_category':
                    this.handleCategory(chatId, text, session);
                    break;
                case 'awaiting_description':
                    this.handleDescription(chatId, text, session);
                    break;
                case 'awaiting_contact':
                    this.handleContactInfo(chatId, text, session);
                    break;
                case 'awaiting_quantity':
                    this.handleReportQuantity(chatId, text, session);
                    break;
            }
        }
        // Instagram Report Flow
        else if (session.type === 'instagram') {
            switch (session.step) {
                case 'awaiting_username':
                    this.handleInstagramUsername(chatId, text, session);
                    break;
                case 'awaiting_insta_reason':
                    this.handleInstagramReason(chatId, text, session);
                    break;
                case 'awaiting_insta_description':
                    this.handleInstagramDescription(chatId, text, session);
                    break;
                case 'awaiting_insta_contact':
                    this.handleInstagramContact(chatId, text, session);
                    break;
                case 'awaiting_insta_quantity':
                    this.handleInstagramQuantity(chatId, text, session);
                    break;
            }
        }
        // Direct WhatsApp Report Flow
        else if (session.type === 'whatsapp_direct') {
            switch (session.step) {
                case 'awaiting_number':
                    this.handleDirectPhoneNumber(chatId, text, session);
                    break;
                case 'awaiting_category':
                    this.handleDirectCategory(chatId, text, session);
                    break;
                case 'awaiting_description':
                    this.handleDirectDescription(chatId, text, session);
                    break;
                case 'awaiting_quantity':
                    this.handleDirectReportQuantity(chatId, text, session);
                    break;
            }
        }
        // Direct Instagram Report Flow
        else if (session.type === 'instagram_direct') {
            switch (session.step) {
                case 'awaiting_username':
                    this.handleDirectInstagramUsername(chatId, text, session);
                    break;
                case 'awaiting_insta_reason':
                    this.handleDirectInstagramReason(chatId, text, session);
                    break;
                case 'awaiting_insta_description':
                    this.handleDirectInstagramDescription(chatId, text, session);
                    break;
                case 'awaiting_insta_quantity':
                    this.handleDirectInstagramQuantity(chatId, text, session);
                    break;
            }
        }
    }

    handlePhoneNumber(chatId, text, session) {
        if (!this.reportService.isValidPhoneNumber(text)) {
            this.bot.sendMessage(chatId, '❌ Invalid phone number format. Please enter a valid WhatsApp number with country code:\n\n*Example:* +1234567890', { parse_mode: 'Markdown' })
                .catch(error => console.error('Error validating number:', error));
            return;
        }

        session.phoneNumber = text;
        session.step = 'awaiting_category';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        const categories = config.REPORT_CATEGORIES.map((cat, index) => `${index + 1}. ${cat}`).join('\n');
        
        this.bot.sendMessage(chatId, 
            `📋 *Step 2/5:* Select violation category:\n\n${categories}\n\nReply with the number (1-${config.REPORT_CATEGORIES.length})`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for category:', error));
    }

    handleCategory(chatId, text, session) {
        const categoryIndex = parseInt(text) - 1;
        
        if (isNaN(categoryIndex) || categoryIndex < 0 || categoryIndex >= config.REPORT_CATEGORIES.length) {
            this.bot.sendMessage(chatId, `❌ Invalid selection. Please choose a number between 1 and ${config.REPORT_CATEGORIES.length}:`)
                .catch(error => console.error('Error validating category:', error));
            return;
        }

        session.category = config.REPORT_CATEGORIES[categoryIndex];
        session.step = 'awaiting_description';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        this.bot.sendMessage(chatId, 
            '📝 *Step 3/5:* Describe the incident in detail:\n\n• What happened?\n• When did it occur?\n• Any specific messages or behavior?\n• Include any relevant details\n\n*Minimum 20 characters required*',
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for description:', error));
    }

    handleDescription(chatId, text, session) {
        if (text.length < config.VALIDATION.DESCRIPTION_MIN_LENGTH) {
            this.bot.sendMessage(chatId, `❌ Description too short. Minimum ${config.VALIDATION.DESCRIPTION_MIN_LENGTH} characters required. Please provide more details:`)
                .catch(error => console.error('Error validating description:', error));
            return;
        }

        if (text.length > config.VALIDATION.DESCRIPTION_MAX_LENGTH) {
            this.bot.sendMessage(chatId, `❌ Description too long. Maximum ${config.VALIDATION.DESCRIPTION_MAX_LENGTH} characters allowed. Please shorten your description:`)
                .catch(error => console.error('Error validating description length:', error));
            return;
        }

        session.description = text;
        session.step = 'awaiting_contact';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        this.bot.sendMessage(chatId, 
            '📞 *Step 4/5* (Optional): Provide your contact information for follow-up or type "skip" to remain anonymous:',
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for contact:', error));
    }

    handleContactInfo(chatId, text, session) {
        session.reporterContact = text.toLowerCase() === 'skip' ? 'Anonymous' : text;
        session.step = 'awaiting_quantity';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        const stats = this.reportService.getUserReportStats(chatId);
        const maxAllowed = Math.min(config.MAX_REPORTS_PER_SESSION, stats.remaining);

        this.bot.sendMessage(chatId, 
            `📊 *Step 5/5:* How many reports do you want to send?\n\n*Available:* ${maxAllowed} reports\n*Minimum:* ${config.MIN_REPORTS_PER_SESSION} reports\n*Maximum:* ${config.MAX_REPORTS_PER_SESSION} reports\n\nPlease enter a number between ${config.MIN_REPORTS_PER_SESSION} and ${maxAllowed}:`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for quantity:', error));
    }

    handleReportQuantity(chatId, text, session) {
        const quantity = parseInt(text);
        const stats = this.reportService.getUserReportStats(chatId);
        const maxAllowed = Math.min(config.MAX_REPORTS_PER_SESSION, stats.remaining);

        if (isNaN(quantity) || quantity < config.MIN_REPORTS_PER_SESSION || quantity > maxAllowed) {
            this.bot.sendMessage(chatId, `❌ Invalid quantity. Please enter a number between ${config.MIN_REPORTS_PER_SESSION} and ${maxAllowed}:`)
                .catch(error => console.error('Error validating quantity:', error));
            return;
        }

        if (quantity > stats.remaining) {
            this.bot.sendMessage(chatId, `❌ Not enough reports remaining. You have ${stats.remaining} reports left this hour, but requested ${quantity}.`)
                .catch(error => console.error('Error validating quota:', error));
            return;
        }

        session.quantity = quantity;
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);
        
        this.handleMassReporting(chatId, session);
    }

    async handleMassReporting(chatId, session) {
        try {
            const reportTemplate = this.reportService.generateReportTemplate(session);
            const estimatedTime = Math.ceil((session.quantity * config.EMAIL_SEND_DELAY) / 1000);
            
            const progressMsg = await this.bot.sendMessage(chatId,
                `⏳ *Starting ${session.quantity} Reports*\n\n📧 Preparing to send ${session.quantity} emails to WhatsApp support...\n⏰ Estimated time: ${estimatedTime} seconds\n\n*Please wait, this may take a while...*`,
                { parse_mode: 'Markdown' }
            );

            // Send multiple reports
            const results = await this.sendMultipleReports(chatId, reportTemplate, session.quantity, progressMsg);
            
            // Send final summary
            await this.sendDetailedSummary(chatId, results, session, progressMsg);
            
            // Update user report count
            this.reportService.updateUserReportCount(chatId, session.quantity);

        } catch (error) {
            console.error('Mass reporting error:', error);
            this.bot.sendMessage(chatId, `❌ Error: ${error.message}\n\nPlease try with fewer reports or check your SMTP configuration.`)
                .catch(err => console.error('Error sending error message:', err));
        }
        
        // Clear session
        this.userSessions.delete(chatId);
    }

    async sendMultipleReports(chatId, reportTemplate, quantity, progressMsg) {
        const results = { successful: 0, failed: 0, emails: [] };
        const startTime = Date.now();
        
        for (let i = 0; i < quantity; i++) {
            // Update progress every 5 reports or every 10 seconds
            const currentTime = Date.now();
            if (i % 5 === 0 || i === quantity - 1 || currentTime - startTime > 10000) {
                await this.updateProgress(chatId, progressMsg, i, quantity, results, startTime);
            }

            try {
                const emailResult = await this.emailService.sendWhatsAppReport(reportTemplate);
                if (emailResult.sendResult && emailResult.sendResult.success) {
                    results.successful++;
                } else {
                    results.failed++;
                }
                results.emails.push(emailResult);
                
                // Delay between emails
                await new Promise(resolve => setTimeout(resolve, config.EMAIL_SEND_DELAY));
            } catch (error) {
                console.error('Error sending report:', error);
                results.failed++;
                // Short delay even on error
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
        
        return results;
    }

    async updateProgress(chatId, progressMsg, current, total, results, startTime) {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const estimatedTotal = Math.ceil((total * config.EMAIL_SEND_DELAY) / 1000);
        const remaining = Math.max(0, estimatedTotal - elapsed);
        
        const progressText = `📧 *Progress: ${current + 1}/${total}*\n\n✅ Successful: ${results.successful}\n❌ Failed: ${results.failed}\n⏰ Elapsed: ${elapsed}s\n🕐 Remaining: ~${remaining}s\n\n🔄 Processing...`;

        try {
            await this.bot.editMessageText(progressText, {
                chat_id: chatId,
                message_id: progressMsg.message_id,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            console.error('Error updating progress:', error);
        }
    }

    async sendDetailedSummary(chatId, results, session, progressMsg) {
        const successRate = results.successful > 0 ? 
            Math.round((results.successful / session.quantity) * 100) : 0;
        
        const stats = this.emailService.getStats();
        
        const summaryMessage = `✅ *Mass Report Operation Complete!*

*📊 Results:*
- Total attempted: ${session.quantity}
- ✅ Successful: ${results.successful}
- ❌ Failed: ${results.failed}
- 📈 Success rate: ${successRate}%

*📋 Report Details:*
- Number: ${session.phoneNumber}
- Category: ${session.category}
- Quantity: ${session.quantity}
- Timestamp: ${new Date().toLocaleString()}

*🎯 Impact:*
Your ${results.successful} reports have been sent to WhatsApp support. Each report increases visibility and priority.

*Note:* WhatsApp support reviews all reports. Thank you for helping maintain community safety!`;

        try {
            await this.bot.editMessageText(summaryMessage, {
                chat_id: chatId,
                message_id: progressMsg.message_id,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            // Fallback: send as new message
            this.bot.sendMessage(chatId, summaryMessage, { parse_mode: 'Markdown' })
                .catch(err => console.error('Error sending fallback summary:', err));
        }
    }

    // Clean up old sessions
    cleanupSessions() {
        const now = Date.now();
        const oneHourAgo = now - 3600000;
        let cleanedCount = 0;
        
        for (const [chatId, session] of this.userSessions.entries()) {
            if (session.lastActivity && session.lastActivity < oneHourAgo) {
                this.userSessions.delete(chatId);
                cleanedCount++;
            }
        }
        
        if (cleanedCount > 0) {
            console.log(`🧹 Cleaned up ${cleanedCount} stale sessions`);
        }
    }

    // Close resources
    close() {
        if (this.emailService) {
            this.emailService.close();
        }
        console.log('Telegram service closed');
    }

    // Instagram Handlers
    handleInstagramUsername(chatId, text, session) {
        const username = text.trim().replace(/^@/, ''); // Remove @ if present
        
        if (username.length < 3 || username.length > 30) {
            this.bot.sendMessage(chatId, 
                '❌ Invalid username. Instagram usernames must be 3-30 characters long. Please try again:',
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating username:', error));
            return;
        }

        session.username = username;
        session.step = 'awaiting_insta_reason';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        const reasons = [
            '1. Harassment or Bullying',
            '2. Hate Speech',
            '3. Spam or Scam',
            '4. Adult or NSFW Content',
            '5. Violence or Threats',
            '6. Impersonation',
            '7. Misinformation',
            '8. Intellectual Property Violation',
            '9. Self-Harm Content',
            '10. Other Violation'
        ];

        this.bot.sendMessage(chatId, 
            `📋 *Step 2/5:* Select violation reason:\n\n${reasons.join('\n')}\n\nReply with the number (1-10)`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for reason:', error));
    }

    handleInstagramReason(chatId, text, session) {
        const reasons = [
            'Harassment or Bullying',
            'Hate Speech',
            'Spam or Scam',
            'Adult or NSFW Content',
            'Violence or Threats',
            'Impersonation',
            'Misinformation',
            'Intellectual Property Violation',
            'Self-Harm Content',
            'Other Violation'
        ];

        const reasonIndex = parseInt(text) - 1;
        
        if (isNaN(reasonIndex) || reasonIndex < 0 || reasonIndex >= reasons.length) {
            this.bot.sendMessage(chatId, 
                `❌ Invalid selection. Please choose a number between 1 and ${reasons.length}:`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating reason:', error));
            return;
        }

        session.reason = reasons[reasonIndex];
        session.step = 'awaiting_insta_description';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        this.bot.sendMessage(chatId, 
            '📝 *Step 3/5:* Describe the violation in detail:\n\n• What specific content or behavior violates the policy?\n• When did it occur?\n• Any links or additional details?\n\n*Minimum 20 characters required*',
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for description:', error));
    }

    handleInstagramDescription(chatId, text, session) {
        if (text.length < 20) {
            this.bot.sendMessage(chatId, 
                '❌ Description too short. Minimum 20 characters required. Please provide more details:',
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating description:', error));
            return;
        }

        if (text.length > 5000) {
            this.bot.sendMessage(chatId, 
                '❌ Description too long. Maximum 5000 characters allowed. Please shorten your description:',
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating description length:', error));
            return;
        }

        session.description = text;
        session.step = 'awaiting_insta_contact';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        this.bot.sendMessage(chatId, 
            '📧 *Step 4/5* (Optional): Provide your email or type "skip" to remain anonymous:',
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for contact:', error));
    }

    handleInstagramContact(chatId, text, session) {
        session.reporterEmail = text.toLowerCase() === 'skip' ? null : text;
        session.step = 'awaiting_insta_quantity';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        const stats = this.instagramService.getUserReportStats(chatId);
        const maxAllowed = Math.min(config.MAX_REPORTS_PER_SESSION, stats.remaining);

        this.bot.sendMessage(chatId, 
            `📊 *Step 5/5:* How many reports do you want to send?\n\n*Available:* ${maxAllowed} reports\n*Minimum:* ${config.MIN_REPORTS_PER_SESSION} reports\n*Maximum:* ${config.MAX_REPORTS_PER_SESSION} reports\n\nPlease enter a number between ${config.MIN_REPORTS_PER_SESSION} and ${maxAllowed}:`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for quantity:', error));
    }

    handleInstagramQuantity(chatId, text, session) {
        const quantity = parseInt(text);
        const stats = this.instagramService.getUserReportStats(chatId);
        const maxAllowed = Math.min(config.MAX_REPORTS_PER_SESSION, stats.remaining);

        if (isNaN(quantity) || quantity < config.MIN_REPORTS_PER_SESSION || quantity > maxAllowed) {
            this.bot.sendMessage(chatId, 
                `❌ Invalid quantity. Please enter a number between ${config.MIN_REPORTS_PER_SESSION} and ${maxAllowed}:`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating quantity:', error));
            return;
        }

        if (quantity > stats.remaining) {
            this.bot.sendMessage(chatId, 
                `❌ Not enough reports remaining. You have ${stats.remaining} reports left this hour.`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating quota:', error));
            return;
        }

        session.quantity = quantity;
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);
        
        this.handleInstagramMassReporting(chatId, session);
    }

    async handleInstagramMassReporting(chatId, session) {
        try {
            const estimatedTime = Math.ceil((session.quantity * config.EMAIL_SEND_DELAY) / 1000);
            
            const progressMsg = await this.bot.sendMessage(chatId,
                `⏳ *Starting ${session.quantity} Instagram Reports*\n\n📸 Preparing to send ${session.quantity} reports to Instagram...\n⏰ Estimated time: ${estimatedTime} seconds\n\n*Please wait, this may take a while...*`,
                { parse_mode: 'Markdown' }
            );

            // Send multiple reports
            const results = await this.sendMultipleInstagramReports(chatId, session, progressMsg);
            
            // Send final summary
            await this.sendInstagramSummary(chatId, results, session, progressMsg);
            
            // Update user report count
            this.instagramService.updateUserReportCount(chatId, session.quantity);

        } catch (error) {
            console.error('Instagram mass reporting error:', error);
            this.bot.sendMessage(chatId, 
                `❌ Error: ${error.message}\n\nPlease try with fewer reports or check your email setup.`,
                { parse_mode: 'Markdown' }
            ).catch(err => console.error('Error sending error message:', err));
        }
        
        // Clear session
        this.userSessions.delete(chatId);
    }

    async sendMultipleInstagramReports(chatId, session, progressMsg) {
        const results = { successful: 0, failed: 0, reports: [] };
        const startTime = Date.now();
        
        for (let i = 0; i < session.quantity; i++) {
            // Update progress every 5 reports
            if (i % 5 === 0 || i === session.quantity - 1) {
                await this.updateInstagramProgress(chatId, progressMsg, i, session.quantity, results, startTime);
            }

            try {
                const reportResult = await this.instagramService.sendInstagramReport({
                    username: session.username,
                    reason: session.reason,
                    description: session.description,
                    reporterEmail: session.reporterEmail
                });

                if (reportResult.success) {
                    results.successful++;
                } else {
                    results.failed++;
                }
                
                results.reports.push(reportResult);
                
                // Delay between reports
                await new Promise(resolve => setTimeout(resolve, config.EMAIL_SEND_DELAY));

            } catch (error) {
                console.error('Error sending Instagram report:', error);
                results.failed++;
                
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
        
        return results;
    }

    async updateInstagramProgress(chatId, progressMsg, current, total, results, startTime) {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const estimatedTotal = Math.ceil((total * config.EMAIL_SEND_DELAY) / 1000);
        const remaining = Math.max(0, estimatedTotal - elapsed);
        
        const progressText = `📸 *Progress: ${current + 1}/${total}*\n\n✅ Successful: ${results.successful}\n❌ Failed: ${results.failed}\n⏰ Elapsed: ${elapsed}s\n🕐 Remaining: ~${remaining}s\n\n🔄 Processing...`;

        try {
            await this.bot.editMessageText(progressText, {
                chat_id: chatId,
                message_id: progressMsg.message_id,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            console.error('Error updating Instagram progress:', error);
        }
    }

    async sendInstagramSummary(chatId, results, session, progressMsg) {
        const successRate = results.successful > 0 ? 
            Math.round((results.successful / session.quantity) * 100) : 0;
        
        const summaryMessage = `✅ *Instagram Report Operation Complete!*

*📊 Results:*
- Total attempted: ${session.quantity}
- ✅ Successful: ${results.successful}
- ❌ Failed: ${results.failed}
- 📈 Success rate: ${successRate}%

*📋 Report Details:*
- Username: \`@${session.username}\`
- Violation Type: ${session.reason}
- Reports Sent: ${session.quantity}
- Timestamp: ${new Date().toLocaleString()}

*🎯 Impact:*
Your ${results.successful} reports have been sent to Instagram's Safety Team. Reports are reviewed by specialists and confidential.

*Note:* Instagram processes all reports. Thank you for helping keep the platform safe!`;

        try {
            await this.bot.editMessageText(summaryMessage, {
                chat_id: chatId,
                message_id: progressMsg.message_id,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            // Fallback: send as new message
            this.bot.sendMessage(chatId, summaryMessage, { parse_mode: 'Markdown' })
                .catch(err => console.error('Error sending fallback summary:', err));
        }
    }

    cleanupSessions() {
        const now = Date.now();
        const oneHourAgo = now - 3600000;
        let cleanedCount = 0;
        
        for (const [chatId, session] of this.userSessions.entries()) {
            if (session.lastActivity && session.lastActivity < oneHourAgo) {
                this.userSessions.delete(chatId);
                cleanedCount++;
            }
        }
        
        if (cleanedCount > 0) {
            console.log(`🧹 Cleaned up ${cleanedCount} stale sessions`);
        }
    }

    // Direct WhatsApp Reporting Handlers
    handleDirectPhoneNumber(chatId, text, session) {
        if (!this.reportService.isValidPhoneNumber(text)) {
            this.bot.sendMessage(chatId, '❌ Invalid phone number format. Please enter a valid WhatsApp number with country code:\n\n*Example:* +1234567890', { parse_mode: 'Markdown' })
                .catch(error => console.error('Error validating number:', error));
            return;
        }

        session.phoneNumber = text;
        session.step = 'awaiting_category';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        const categories = config.REPORT_CATEGORIES.map((cat, index) => `${index + 1}. ${cat}`).join('\n');
        
        this.bot.sendMessage(chatId, 
            `📋 *Step 2/4:* Select violation category:\n\n${categories}\n\nReply with the number (1-${config.REPORT_CATEGORIES.length})`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for category:', error));
    }

    handleDirectCategory(chatId, text, session) {
        const categoryIndex = parseInt(text) - 1;
        
        if (isNaN(categoryIndex) || categoryIndex < 0 || categoryIndex >= config.REPORT_CATEGORIES.length) {
            this.bot.sendMessage(chatId, `❌ Invalid selection. Please choose a number between 1 and ${config.REPORT_CATEGORIES.length}:`)
                .catch(error => console.error('Error validating category:', error));
            return;
        }

        session.category = config.REPORT_CATEGORIES[categoryIndex];
        session.step = 'awaiting_description';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        this.bot.sendMessage(chatId, 
            '📝 *Step 3/4:* Describe the incident in detail:\n\n• What happened?\n• When did it occur?\n• Any specific messages or behavior?\n• Include any relevant details\n\n*Minimum 20 characters required*',
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for description:', error));
    }

    handleDirectDescription(chatId, text, session) {
        if (text.length < config.VALIDATION.DESCRIPTION_MIN_LENGTH) {
            this.bot.sendMessage(chatId, `❌ Description too short. Minimum ${config.VALIDATION.DESCRIPTION_MIN_LENGTH} characters required. Please provide more details:`)
                .catch(error => console.error('Error validating description:', error));
            return;
        }

        if (text.length > config.VALIDATION.DESCRIPTION_MAX_LENGTH) {
            this.bot.sendMessage(chatId, `❌ Description too long. Maximum ${config.VALIDATION.DESCRIPTION_MAX_LENGTH} characters allowed. Please shorten your description:`)
                .catch(error => console.error('Error validating description length:', error));
            return;
        }

        session.description = text;
        session.step = 'awaiting_quantity';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        const stats = this.reportService.getUserReportStats(chatId);
        const maxAllowed = Math.min(config.MAX_REPORTS_PER_SESSION, stats.remaining);

        this.bot.sendMessage(chatId, 
            `📊 *Step 4/4:* How many reports do you want to send?\n\n*Available:* ${maxAllowed} reports\n*Minimum:* ${config.MIN_REPORTS_PER_SESSION} reports\n*Maximum:* ${config.MAX_REPORTS_PER_SESSION} reports\n\nPlease enter a number between ${config.MIN_REPORTS_PER_SESSION} and ${maxAllowed}:`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for quantity:', error));
    }

    handleDirectReportQuantity(chatId, text, session) {
        const quantity = parseInt(text);
        const stats = this.reportService.getUserReportStats(chatId);
        const maxAllowed = Math.min(config.MAX_REPORTS_PER_SESSION, stats.remaining);

        if (isNaN(quantity) || quantity < config.MIN_REPORTS_PER_SESSION || quantity > maxAllowed) {
            this.bot.sendMessage(chatId, `❌ Invalid quantity. Please enter a number between ${config.MIN_REPORTS_PER_SESSION} and ${maxAllowed}:`)
                .catch(error => console.error('Error validating quantity:', error));
            return;
        }

        if (quantity > stats.remaining) {
            this.bot.sendMessage(chatId, `❌ Not enough reports remaining. You have ${stats.remaining} reports left this hour, but requested ${quantity}.`)
                .catch(error => console.error('Error validating quota:', error));
            return;
        }

        session.quantity = quantity;
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);
        
        this.handleDirectMassReporting(chatId, session);
    }

    async handleDirectMassReporting(chatId, session) {
        try {
            // Initialize Direct Report Service
            const directService = await this.initializeDirectReportService();
            
            const estimatedTime = Math.ceil(session.quantity * 30); // ~30 seconds per direct report
            
            const progressMsg = await this.bot.sendMessage(chatId,
                `🌐 *Starting ${session.quantity} Direct WhatsApp Reports*\n\n📱 Preparing browser automation...\n⏰ Estimated time: ${estimatedTime} seconds\n\n*Please wait, this may take a while...*`,
                { parse_mode: 'Markdown' }
            );

            // Send multiple direct reports
            const results = await this.sendMultipleDirectReports(chatId, session, progressMsg, directService);
            
            // Send final summary
            await this.sendDirectSummary(chatId, results, session, progressMsg);
            
            // Update user report count
            this.reportService.updateUserReportCount(chatId, session.quantity);

        } catch (error) {
            console.error('Direct mass reporting error:', error);
            this.bot.sendMessage(chatId, `❌ Error: ${error.message}\n\nPlease try with fewer reports or check your setup.`)
                .catch(err => console.error('Error sending error message:', err));
        }
        
        // Clear session
        this.userSessions.delete(chatId);
    }

    async sendMultipleDirectReports(chatId, session, progressMsg, directService) {
        const results = { successful: 0, failed: 0, reports: [] };
        const startTime = Date.now();
        
        for (let i = 0; i < session.quantity; i++) {
            // Update progress every report
            await this.updateDirectProgress(chatId, progressMsg, i, session.quantity, results, startTime);

            try {
                const reportResult = await directService.reportWhatsAppDirect(
                    session.phoneNumber,
                    session.category,
                    session.description
                );

                if (reportResult.success) {
                    results.successful++;
                } else {
                    results.failed++;
                }
                
                results.reports.push(reportResult);
                
                // Delay between reports (longer for direct reports)
                await new Promise(resolve => setTimeout(resolve, 30000));

            } catch (error) {
                console.error('Error sending direct report:', error);
                results.failed++;
                
                await new Promise(resolve => setTimeout(resolve, 5000));
            }
        }
        
        return results;
    }

    async updateDirectProgress(chatId, progressMsg, current, total, results, startTime) {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const estimatedTotal = total * 30;
        const remaining = Math.max(0, estimatedTotal - elapsed);
        
        const progressText = `🌐 *Progress: ${current + 1}/${total}*\n\n✅ Successful: ${results.successful}\n❌ Failed: ${results.failed}\n⏰ Elapsed: ${elapsed}s\n🕐 Remaining: ~${remaining}s\n\n🔄 Processing...`;

        try {
            await this.bot.editMessageText(progressText, {
                chat_id: chatId,
                message_id: progressMsg.message_id,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            console.error('Error updating direct progress:', error);
        }
    }

    async sendDirectSummary(chatId, results, session, progressMsg) {
        const successRate = results.successful > 0 ? 
            Math.round((results.successful / session.quantity) * 100) : 0;
        
        const summaryMessage = `✅ *Direct WhatsApp Report Operation Complete!*

*📊 Results:*
- Total attempted: ${session.quantity}
- ✅ Successful: ${results.successful}
- ❌ Failed: ${results.failed}
- 📈 Success rate: ${successRate}%

*📋 Report Details:*
- Number: ${session.phoneNumber}
- Category: ${session.category}
- Quantity: ${session.quantity}
- Method: Direct Browser Submission
- Timestamp: ${new Date().toLocaleString()}

*🎯 Impact:*
Your ${results.successful} direct reports have been submitted to WhatsApp contact forms. Direct submissions may have higher priority.

*Note:* Direct reports use browser automation to submit forms directly. Thank you for helping maintain community safety!`;

        try {
            await this.bot.editMessageText(summaryMessage, {
                chat_id: chatId,
                message_id: progressMsg.message_id,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            // Fallback: send as new message
            this.bot.sendMessage(chatId, summaryMessage, { parse_mode: 'Markdown' })
                .catch(err => console.error('Error sending fallback summary:', err));
        }
    }

    // Direct Instagram Reporting Handlers
    handleDirectInstagramUsername(chatId, text, session) {
        const username = text.trim().replace(/^@/, ''); // Remove @ if present
        
        if (username.length < 3 || username.length > 30) {
            this.bot.sendMessage(chatId, 
                '❌ Invalid username. Instagram usernames must be 3-30 characters long. Please try again:',
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating username:', error));
            return;
        }

        session.username = username;
        session.step = 'awaiting_insta_reason';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        const reasons = [
            '1. Harassment or Bullying',
            '2. Hate Speech',
            '3. Spam or Scam',
            '4. Adult or NSFW Content',
            '5. Violence or Threats',
            '6. Impersonation',
            '7. Misinformation',
            '8. Intellectual Property Violation',
            '9. Self-Harm Content',
            '10. Other Violation'
        ];

        this.bot.sendMessage(chatId, 
            `📋 *Step 2/4:* Select violation reason:\n\n${reasons.join('\n')}\n\nReply with the number (1-10)`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for reason:', error));
    }

    handleDirectInstagramReason(chatId, text, session) {
        const reasons = [
            'Harassment or Bullying',
            'Hate Speech',
            'Spam or Scam',
            'Adult or NSFW Content',
            'Violence or Threats',
            'Impersonation',
            'Misinformation',
            'Intellectual Property Violation',
            'Self-Harm Content',
            'Other Violation'
        ];

        const reasonIndex = parseInt(text) - 1;
        
        if (isNaN(reasonIndex) || reasonIndex < 0 || reasonIndex >= reasons.length) {
            this.bot.sendMessage(chatId, 
                `❌ Invalid selection. Please choose a number between 1 and ${reasons.length}:`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating reason:', error));
            return;
        }

        session.reason = reasons[reasonIndex];
        session.step = 'awaiting_insta_description';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        this.bot.sendMessage(chatId, 
            '📝 *Step 3/4:* Describe the violation in detail:\n\n• What specific content or behavior violates the policy?\n• When did it occur?\n• Any links or additional details?\n\n*Minimum 20 characters required*',
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for description:', error));
    }

    handleDirectInstagramDescription(chatId, text, session) {
        if (text.length < 20) {
            this.bot.sendMessage(chatId, 
                '❌ Description too short. Minimum 20 characters required. Please provide more details:',
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating description:', error));
            return;
        }

        if (text.length > 5000) {
            this.bot.sendMessage(chatId, 
                '❌ Description too long. Maximum 5000 characters allowed. Please shorten your description:',
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating description length:', error));
            return;
        }

        session.description = text;
        session.step = 'awaiting_insta_quantity';
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);

        const stats = this.instagramService.getUserReportStats(chatId);
        const maxAllowed = Math.min(config.MAX_REPORTS_PER_SESSION, stats.remaining);

        this.bot.sendMessage(chatId, 
            `📊 *Step 4/4:* How many reports do you want to send?\n\n*Available:* ${maxAllowed} reports\n*Minimum:* ${config.MIN_REPORTS_PER_SESSION} reports\n*Maximum:* ${config.MAX_REPORTS_PER_SESSION} reports\n\nPlease enter a number between ${config.MIN_REPORTS_PER_SESSION} and ${maxAllowed}:`,
            { parse_mode: 'Markdown' }
        ).catch(error => console.error('Error asking for quantity:', error));
    }

    handleDirectInstagramQuantity(chatId, text, session) {
        const quantity = parseInt(text);
        const stats = this.instagramService.getUserReportStats(chatId);
        const maxAllowed = Math.min(config.MAX_REPORTS_PER_SESSION, stats.remaining);

        if (isNaN(quantity) || quantity < config.MIN_REPORTS_PER_SESSION || quantity > maxAllowed) {
            this.bot.sendMessage(chatId, 
                `❌ Invalid quantity. Please enter a number between ${config.MIN_REPORTS_PER_SESSION} and ${maxAllowed}:`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating quantity:', error));
            return;
        }

        if (quantity > stats.remaining) {
            this.bot.sendMessage(chatId, 
                `❌ Not enough reports remaining. You have ${stats.remaining} reports left this hour.`,
                { parse_mode: 'Markdown' }
            ).catch(error => console.error('Error validating quota:', error));
            return;
        }

        session.quantity = quantity;
        session.lastActivity = Date.now();
        this.userSessions.set(chatId, session);
        
        this.handleDirectInstagramMassReporting(chatId, session);
    }

    async handleDirectInstagramMassReporting(chatId, session) {
        try {
            // Initialize Direct Report Service
            const directService = await this.initializeDirectReportService();
            
            const estimatedTime = Math.ceil(session.quantity * 25); // ~25 seconds per direct Instagram report
            
            const progressMsg = await this.bot.sendMessage(chatId,
                `🌐 *Starting ${session.quantity} Direct Instagram Reports*\n\n📸 Preparing browser automation...\n⏰ Estimated time: ${estimatedTime} seconds\n\n*Please wait, this may take a while...*`,
                { parse_mode: 'Markdown' }
            );

            // Send multiple direct reports
            const results = await this.sendMultipleDirectInstagramReports(chatId, session, progressMsg, directService);
            
            // Send final summary
            await this.sendDirectInstagramSummary(chatId, results, session, progressMsg);
            
            // Update user report count
            this.instagramService.updateUserReportCount(chatId, session.quantity);

        } catch (error) {
            console.error('Direct Instagram mass reporting error:', error);
            this.bot.sendMessage(chatId, 
                `❌ Error: ${error.message}\n\nPlease try with fewer reports or check your setup.`,
                { parse_mode: 'Markdown' }
            ).catch(err => console.error('Error sending error message:', err));
        }
        
        // Clear session
        this.userSessions.delete(chatId);
    }

    async sendMultipleDirectInstagramReports(chatId, session, progressMsg, directService) {
        const results = { successful: 0, failed: 0, reports: [] };
        const startTime = Date.now();
        
        for (let i = 0; i < session.quantity; i++) {
            // Update progress every report
            await this.updateDirectInstagramProgress(chatId, progressMsg, i, session.quantity, results, startTime);

            try {
                const reportResult = await directService.reportInstagramDirect(
                    session.username,
                    session.reason,
                    session.description
                );

                if (reportResult.success) {
                    results.successful++;
                } else {
                    results.failed++;
                }
                
                results.reports.push(reportResult);
                
                // Delay between reports (longer for direct reports)
                await new Promise(resolve => setTimeout(resolve, 25000));

            } catch (error) {
                console.error('Error sending direct Instagram report:', error);
                results.failed++;
                
                await new Promise(resolve => setTimeout(resolve, 5000));
            }
        }
        
        return results;
    }

    async updateDirectInstagramProgress(chatId, progressMsg, current, total, results, startTime) {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const estimatedTotal = total * 25;
        const remaining = Math.max(0, estimatedTotal - elapsed);
        
        const progressText = `🌐 *Progress: ${current + 1}/${total}*\n\n✅ Successful: ${results.successful}\n❌ Failed: ${results.failed}\n⏰ Elapsed: ${elapsed}s\n🕐 Remaining: ~${remaining}s\n\n🔄 Processing...`;

        try {
            await this.bot.editMessageText(progressText, {
                chat_id: chatId,
                message_id: progressMsg.message_id,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            console.error('Error updating direct Instagram progress:', error);
        }
    }

    async sendDirectInstagramSummary(chatId, results, session, progressMsg) {
        const successRate = results.successful > 0 ? 
            Math.round((results.successful / session.quantity) * 100) : 0;
        
        const summaryMessage = `✅ *Direct Instagram Report Operation Complete!*

*📊 Results:*
- Total attempted: ${session.quantity}
- ✅ Successful: ${results.successful}
- ❌ Failed: ${results.failed}
- 📈 Success rate: ${successRate}%

*📋 Report Details:*
- Username: \`@${session.username}\`
- Violation Type: ${session.reason}
- Reports Sent: ${session.quantity}
- Method: Direct Browser Submission
- Timestamp: ${new Date().toLocaleString()}

*🎯 Impact:*
Your ${results.successful} direct reports have been submitted to Instagram help forms. Direct submissions may have higher priority.

*Note:* Direct reports use browser automation to submit forms directly. Thank you for helping keep the platform safe!`;

        try {
            await this.bot.editMessageText(summaryMessage, {
                chat_id: chatId,
                message_id: progressMsg.message_id,
                parse_mode: 'Markdown'
            });
        } catch (error) {
            // Fallback: send as new message
            this.bot.sendMessage(chatId, summaryMessage, { parse_mode: 'Markdown' })
                .catch(err => console.error('Error sending fallback summary:', err));
        }
    }
}

// Export the class
module.exports = TelegramService;
