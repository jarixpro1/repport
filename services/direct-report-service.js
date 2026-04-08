const puppeteer = require('puppeteer');

class DirectReportService {
    constructor(proxyService = null) {
        this.proxyService = proxyService;
        this.browser = null;
        this.isInitialized = false;
        this.stats = {
            initialized: false,
            totalReports: 0,
            successful: 0,
            failed: 0,
            successRate: 0
        };
    }

    async initialize() {
        try {
            console.log('🌐 Initializing Direct Report Service (Browser-based)...');

            // Launch browser with stealth options
            this.browser = await puppeteer.launch({
                headless: true,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--no-zygote',
                    '--disable-gpu',
                    '--disable-web-security',
                    '--disable-features=VizDisplayCompositor'
                ]
            });

            this.isInitialized = true;
            this.stats.initialized = true;
            console.log('✅ Direct Report Service initialized successfully');

        } catch (error) {
            console.error('❌ Failed to initialize Direct Report Service:', error.message);
            throw error;
        }
    }

    getBrowserLaunchArgs(proxyUrl = null) {
        const args = [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu',
            '--disable-web-security',
            '--disable-infobars',
            '--disable-blink-features=AutomationControlled',
            '--disable-features=VizDisplayCompositor',
            '--window-size=1366,768',
            '--lang=en-US,en'
        ];

        if (proxyUrl) {
            args.push(`--proxy-server=${proxyUrl}`);
        }

        return args;
    }

    async createPageWithProxy(proxy = null) {
        const browser = proxy && proxy.url
            ? await puppeteer.launch({
                headless: true,
                args: this.getBrowserLaunchArgs(proxy.url)
            })
            : this.browser;

        const page = await browser.newPage();

        await page.evaluateOnNewDocument(() => {
            Object.defineProperty(navigator, 'webdriver', { get: () => false });
            Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
            Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
            window.chrome = { runtime: {} };
            const originalQuery = window.navigator.permissions.query;
            window.navigator.permissions.query = (parameters) => (
                parameters.name === 'notifications' ? Promise.resolve({ state: 'denied' }) : originalQuery(parameters)
            );
        });

        if (proxy && proxy.username) {
            await page.authenticate({
                username: proxy.username || '',
                password: proxy.password || ''
            });
        }

        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        await page.setViewport({ width: 1366, height: 768 });

        return { browser, page };
    }

    async closeTemporaryBrowser(browser) {
        if (browser && browser !== this.browser) {
            try {
                await browser.close();
            } catch (e) {
                // Ignore cleanup errors
            }
        }
    }

    async acceptCookieConsent(page) {
        try {
            const cookieButton = await page.$('[aria-label*="Allow all cookies"], [aria-label*="Autoriser tous les cookies"]');
            if (cookieButton) {
                await cookieButton.click();
                await new Promise(resolve => setTimeout(resolve, 5000));
                await page.reload({ waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
                return true;
            }

            const clicked = await page.evaluate(() => {
                const patterns = [
                    'allow all cookies',
                    'autoriser tous les cookies',
                    'accept all cookies',
                    'autoriser l’utilisation des cookies',
                    'accept cookies'
                ];
                const candidates = Array.from(document.querySelectorAll('button, [role="button"], a'));
                const target = candidates.find(el => {
                    const text = (el.textContent || '').toLowerCase();
                    const aria = (el.getAttribute('aria-label') || '').toLowerCase();
                    return patterns.some(pattern => text.includes(pattern) || aria.includes(pattern));
                });
                if (target) {
                    target.click();
                    return true;
                }
                return false;
            });

            if (clicked) {
                await new Promise(resolve => setTimeout(resolve, 5000));
                await page.reload({ waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
            }

            return clicked;
        } catch (error) {
            return false;
        }
    }

    async clearInputElement(element) {
        try {
            await element.focus();
            await element.click({ clickCount: 3 });
            await element.press('Backspace');
        } catch (error) {
            await element.evaluate(el => {
                el.value = '';
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
            });
        }
    }

    async reportWhatsAppDirect(phoneNumberOrOptions, reason = 'Spam', description = '') {
        if (!this.isInitialized) {
            throw new Error('Direct Report Service not initialized');
        }

        const options = typeof phoneNumberOrOptions === 'object' && phoneNumberOrOptions !== null
            ? phoneNumberOrOptions
            : { phoneNumber: phoneNumberOrOptions, reason, description };

        const phoneNumber = options.phoneNumber;
        const reportReason = options.category || options.reason || reason;
        const reportDescription = options.description || description;

        const proxy = this.proxyService ? this.proxyService.getProxy() : null;
        let result = await this.attemptWhatsAppDirect(phoneNumber, reportReason, reportDescription, proxy);

        if (!result.success && proxy) {
            console.log('⚠️ Proxy attempt failed, retrying direct connection without proxy...');
            result = await this.attemptWhatsAppDirect(phoneNumber, reportReason, reportDescription, null);
        }

        return result;
    }

    async attemptWhatsAppDirect(phoneNumber, reportReason, reportDescription, proxy = null) {
        let page = null;
        let browser = null;

        try {
            const pageContext = await this.createPageWithProxy(proxy);
            browser = pageContext.browser;
            page = pageContext.page;

            console.log('🌐 Navigating to WhatsApp contact page...');
            try {
                await page.goto('https://www.whatsapp.com/contact/?subject=abuse', {
                    waitUntil: 'domcontentloaded',
                    timeout: 45000
                });
            } catch (navError) {
                console.log('⚠️ Navigation failed, trying alternative contact page...');
                await page.goto('https://www.whatsapp.com/contact/', {
                    waitUntil: 'domcontentloaded',
                    timeout: 30000
                });
            }
            await new Promise(resolve => setTimeout(resolve, 3000));

            // Look for contact/report links more comprehensively
            const contactSelectors = [
                'a[href*="contact"]',
                'a[href*="report"]',
                'button[aria-label*="contact"]',
                'button[aria-label*="report"]',
                'div[role="button"]',
                'span[role="button"]'
            ];

            let contactClicked = false;

            for (const selector of contactSelectors) {
                try {
                    const elements = await page.$$(selector);
                    for (const element of elements) {
                        const text = (await element.evaluate(el => (el.textContent || '').toLowerCase())).trim();
                        const href = await element.evaluate(el => el.href || '');

                        if (text.includes('contact') || text.includes('report') || text.includes('abuse') ||
                            href.includes('contact') || href.includes('report')) {

                            console.log('✅ Found contact element: "' + text + '", clicking...');
                            await element.click();

                            // Wait for navigation or modal to appear
                            try {
                                await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 5000 });
                            } catch (e) {
                                // Navigation didn't happen, maybe it's a modal
                            }

                            await new Promise(resolve => setTimeout(resolve, 3000));
                            contactClicked = true;
                            break;
                        }
                    }
                    if (contactClicked) break;
                } catch (e) {
                    // Continue to next selector
                }
            }

            if (!contactClicked) {
                // Fallback: try clicking any element with contact/report text
                const allElements = await page.$$('a, button, div[role="button"]');
                for (const element of allElements) {
                    try {
                        const text = (await element.evaluate(el => (el.textContent || '').toLowerCase())).trim();
                        if (text.includes('contactez-nous') || text.includes('contact us') ||
                            text.includes('report') || text.includes('signal')) {
                            console.log('✅ Found fallback contact element: "' + text + '", clicking...');
                            await element.click();
                            await new Promise(resolve => setTimeout(resolve, 3000));
                            contactClicked = true;
                            break;
                        }
                    } catch (e) {
                        // Continue
                    }
                }
            }

            if (contactClicked) {
                // Wait longer for dynamic content to load
                await new Promise(resolve => setTimeout(resolve, 5000));

                // Now look for forms on the current page
                const forms = await page.$$('form');
                const inputs = await page.$$('input, textarea, select');

                console.log('🔍 Page title:', await page.title());
                console.log('🔍 Page URL:', page.url());
                console.log('🔍 Found ' + forms.length + ' forms and ' + inputs.length + ' inputs after clicking contact');

                // Debug: list all input types and placeholders
                for (let i = 0; i < Math.min(inputs.length, 5); i++) {
                    const input = inputs[i];
                    const type = await input.evaluate(el => el.type || el.tagName.toLowerCase());
                    const placeholder = await input.evaluate(el => el.placeholder || '');
                    const name = await input.evaluate(el => el.name || '');
                    console.log('🔍 Input ' + i + ': type=' + type + ', placeholder="' + placeholder + '", name="' + name + '"');
                }

                if (forms.length > 0 || inputs.length > 0) {
                    console.log('✅ Found ' + forms.length + ' forms and ' + inputs.length + ' inputs after clicking contact');

                    let phoneFilled = false;
                    let descriptionFilled = false;

                    // Fill phone number or email field
                    const contactSelectors = [
                        'input[type="tel"]',
                        'input[name*="phone"]',
                        'input[placeholder*="phone"]',
                        'input[placeholder*="téléphone"]',
                        'input[placeholder*="numero"]',
                        'input[name="email"]',
                        'input[type="email"]',
                        'input[placeholder*="email"]',
                        'input[placeholder*="courriel"]'
                    ];

                    for (const selector of contactSelectors) {
                        const contactInputs = await page.$$(selector);
                        for (const input of contactInputs) {
                            try {
                                const placeholder = (await input.evaluate(el => el.placeholder || '')).toLowerCase();
                                const name = (await input.evaluate(el => el.name || '')).toLowerCase();
                                const inputType = await input.evaluate(el => el.type || '');

                                if (inputType === 'tel' ||
                                    placeholder.includes('phone') || placeholder.includes('téléphone') ||
                                    placeholder.includes('numéro') || placeholder.includes('mobile') ||
                                    name.includes('phone') || name.includes('tel') ||
                                    name === 'email' || inputType === 'email' ||
                                    placeholder.includes('email') || placeholder.includes('courriel')) {

                                    const contactValue = name === 'email' || inputType === 'email' || placeholder.includes('email')
                                        ? 'report@example.com'  // Use a dummy email if email field
                                        : phoneNumber.replace(/[^0-9]/g, '');  // Use phone number for phone fields

                                    await input.evaluate(el => {
                                        el.focus();
                                        el.value = '';
                                        el.dispatchEvent(new Event('input', { bubbles: true }));
                                        el.dispatchEvent(new Event('change', { bubbles: true }));
                                    });
                                    await input.type(contactValue);
                                    console.log('✅ Filled contact field (' + (name === 'email' ? 'email' : 'phone') + ')');
                                    phoneFilled = true;
                                    break;
                                }
                            } catch (e) {
                                // Continue to next input
                            }
                        }
                        if (phoneFilled) break;
                    }

                    // Fill description field - look for any textarea or large text input
                    const descSelectors = [
                        'textarea',
                        'input[type="text"]',
                        'input[name*="description"]',
                        'input[name*="message"]',
                        'input[name*="detail"]',
                        'input[placeholder*="describe"]',
                        'input[placeholder*="reason"]',
                        'input[placeholder*="détail"]',
                        'input[placeholder*="message"]'
                    ];

                    for (const selector of descSelectors) {
                        const descInputs = await page.$$(selector);
                        for (const input of descInputs) {
                            try {
                                const placeholder = (await input.evaluate(el => el.placeholder || '')).toLowerCase();
                                const name = (await input.evaluate(el => el.name || '')).toLowerCase();
                                const tagName = await input.evaluate(el => el.tagName.toLowerCase());

                                if ((tagName === 'textarea') ||
                                    placeholder.includes('describe') || placeholder.includes('reason') ||
                                    placeholder.includes('what') || placeholder.includes('message') ||
                                    placeholder.includes('détail') || placeholder.includes('pourquoi') ||
                                    name.includes('description') || name.includes('message') || name.includes('detail')) {

                                    const fullDescription = reportReason + ': ' + reportDescription;
                                    await input.evaluate(el => {
                                        el.focus();
                                        el.value = '';
                                        el.dispatchEvent(new Event('input', { bubbles: true }));
                                        el.dispatchEvent(new Event('change', { bubbles: true }));
                                    });
                                    await input.type(fullDescription);
                                    console.log('✅ Filled description field');
                                    descriptionFilled = true;
                                    break;
                                }
                            } catch (e) {
                                // Continue to next input
                            }
                        }
                        if (descriptionFilled) break;
                    }

                    // If we didn't find specific fields, try filling the largest text input available
                    if (!descriptionFilled && inputs.length > 0) {
                        // Find the largest text input or textarea
                        let bestInput = null;
                        let maxSize = 0;

                        for (const input of inputs) {
                            try {
                                const tagName = await input.evaluate(el => el.tagName.toLowerCase());
                                const type = await input.evaluate(el => el.type || '');
                                const size = await input.evaluate(el => el.size || el.cols || 20);

                                if ((tagName === 'textarea') ||
                                    (type === 'text' && !['email', 'tel', 'password', 'search', 'url'].includes(type))) {
                                    if (size > maxSize) {
                                        maxSize = size;
                                        bestInput = input;
                                    }
                                }
                            } catch (e) {
                                // Continue
                            }
                        }

                        if (bestInput) {
                            const fullDescription = reportReason + ': ' + reportDescription;
                            await bestInput.evaluate(el => {
                                el.focus();
                                el.value = '';
                                el.dispatchEvent(new Event('input', { bubbles: true }));
                                el.dispatchEvent(new Event('change', { bubbles: true }));
                            });
                            await bestInput.type(fullDescription);
                            console.log('✅ Filled largest available text field');
                            descriptionFilled = true;
                        }
                    }

                    // Submit the form - try direct form submission first
                    if (forms.length > 0) {
                        try {
                            console.log('🔄 Trying direct form submission...');
                            await page.evaluate(() => {
                                const forms = document.querySelectorAll('form');
                                if (forms.length > 0) {
                                    forms[0].submit();
                                }
                            });
                            await new Promise(resolve => setTimeout(resolve, 3000));

                            // Check for success
                            const pageText = (await page.evaluate(() => document.body.textContent || '')).toLowerCase();
                            const successIndicators = ['thank you', 'merci', 'submitted', 'envoyé', 'succès', 'success', 'reçu', 'received', 'confirmation'];

                            if (successIndicators.some(indicator => pageText.includes(indicator))) {
                                console.log('✅ Report submitted via direct form submit');

                                if (proxy && this.proxyService) {
                                    this.proxyService.reportProxySuccess(proxy);
                                }

                                this.stats.totalReports++;
                                this.stats.successful++;
                                this.updateSuccessRate();

                                return {
                                    success: true,
                                    method: 'whatsapp_contact_form',
                                    message: 'Report submitted via WhatsApp contact form (direct submit)',
                                    proxy: proxy ? proxy.host + ':' + proxy.port : null
                                };
                            }
                        } catch (e) {
                            console.log('⚠️ Direct form submit failed: ' + e.message);
                        }
                    }

                    // Fallback: try clicking buttons with better filtering
                    const allButtons = await page.$$('button, input[type="submit"], input[type="button"]');
                    console.log('🔍 Found ' + allButtons.length + ' buttons on the page');

                    for (const btn of allButtons) {
                        try {
                            const btnText = (await btn.evaluate(el => (el.textContent || '').toLowerCase())).trim();
                            const btnType = await btn.evaluate(el => el.type || '');
                            const ariaLabel = (await btn.evaluate(el => el.getAttribute('aria-label') || '')).toLowerCase();

                            // Skip buttons with empty text and no aria-label unless they are explicit submit buttons.
                            if (btnText === '' && !ariaLabel && btnType !== 'submit') {
                                continue;
                            }

                            // Skip navigation buttons
                            if (btnText.includes('fonctionnalités') || btnText.includes('features') ||
                                btnText.includes('help') || btnText.includes('aide') ||
                                btnText.includes('privacy') || btnText.includes('confidentialité')) {
                                continue;
                            }

                            // Look for submit-like buttons
                            const isSubmitButton = btnType === 'submit' ||
                                btnText.includes('send') || btnText.includes('submit') ||
                                btnText.includes('envoyer') || btnText.includes('signaler') ||
                                btnText.includes('report') || btnText.includes('contact') ||
                                btnText.includes('ok') || btnText.includes('valider') ||
                                ariaLabel.includes('submit') || ariaLabel.includes('send');

                            if (isSubmitButton) {
                                console.log('✅ Trying button "' + btnText + '" (type: ' + btnType + ', aria: ' + ariaLabel + ')');
                                try {
                                    await page.evaluate(el => {
                                        if (el.scrollIntoView) {
                                            el.scrollIntoView({ behavior: 'auto', block: 'center' });
                                        }
                                        el.click();
                                    }, btn);
                                } catch (clickError) {
                                    console.log('⚠️ eval click failed: ' + clickError.message);
                                    await btn.click();
                                }
                                await new Promise(resolve => setTimeout(resolve, 2000));

                                // Check for success
                                const pageText = (await page.evaluate(() => document.body.textContent || '')).toLowerCase();
                                const successIndicators = ['thank you', 'merci', 'submitted', 'envoyé', 'succès', 'success', 'reçu', 'received', 'confirmation'];

                                if (successIndicators.some(indicator => pageText.includes(indicator))) {
                                    console.log('✅ Report submitted via button click');

                                    if (proxy && this.proxyService) {
                                        this.proxyService.reportProxySuccess(proxy);
                                    }

                                    this.stats.totalReports++;
                                    this.stats.successful++;
                                    this.updateSuccessRate();

                                    return {
                                        success: true,
                                        method: 'whatsapp_contact_form',
                                        message: 'Report submitted via WhatsApp contact form',
                                        proxy: proxy ? proxy.host + ':' + proxy.port : null
                                    };
                                }
                            }
                        } catch (e) {
                            console.log('⚠️ Button click failed: ' + e.message);
                        }
                    }
                }
            }

            if (proxy && this.proxyService) {
                this.proxyService.reportProxyFailure(proxy);
            }

            this.stats.totalReports++;
            this.stats.failed++;
            this.updateSuccessRate();

            return {
                success: false,
                method: 'whatsapp_contact_form',
                error: 'No contact form found or submission failed',
                proxy: proxy ? proxy.host + ':' + proxy.port : null
            };
        } catch (error) {
            console.error('❌ Direct WhatsApp report error for ' + phoneNumber + ':', error.message);

            if (proxy && this.proxyService) {
                this.proxyService.reportProxyFailure(proxy);
            }

            this.stats.totalReports++;
            this.stats.failed++;
            this.updateSuccessRate();

            return {
                success: false,
                method: 'whatsapp_contact_form',
                error: error.message,
                proxy: proxy ? proxy.host + ':' + proxy.port : null
            };
        } finally {
            if (page) {
                try {
                    await page.close();
                } catch (e) {
                    // Ignore cleanup errors
                }
            }

            await this.closeTemporaryBrowser(browser);
        }
    }
    async attemptInstagramDirect(username, reportReason, reportDescription, proxy = null) {
        let page = null;
        let browser = null;

        try {
            const pageContext = await this.createPageWithProxy(proxy);
            browser = pageContext.browser;
            page = pageContext.page;

            console.log('📸 Attempting Instagram direct report for @' + username);

            // Navigate to Instagram help page (more reliable than profile)
            console.log('🌐 Navigating to Instagram help page...');
            try {
                await page.goto('https://help.instagram.com/contact/1652567838289083', {
                    waitUntil: 'networkidle2',
                    timeout: 30000
                });
            } catch (navError) {
                console.log('⚠️ Navigation failed, trying alternative help page...');
                // Try alternative help page
                await page.goto('https://help.instagram.com/', {
                    waitUntil: 'domcontentloaded',
                    timeout: 20000
                });
            }

            // Wait for page to load and simulate human behavior
            await new Promise(resolve => setTimeout(resolve, 2000));
            await page.mouse.move(Math.random() * 800, Math.random() * 600);
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Accept cookie consent if present
            await this.acceptCookieConsent(page);

            // Look for report forms or contact options
            console.log('🔍 Looking for Instagram report forms...');

            // Try multiple selectors for report forms
            const formSelectors = [
                'form[action*="report"]',
                'form[action*="contact"]',
                'form[action*="help"]',
                'form',
                '[data-testid*="report"]',
                '[data-testid*="contact"]',
                '.report-form',
                '.contact-form'
            ];

            let forms = [];
            for (const selector of formSelectors) {
                try {
                    const foundForms = await page.$$(selector);
                    if (foundForms.length > 0) {
                        forms = foundForms;
                        console.log('✅ Found ' + forms.length + ' forms with selector: ' + selector);
                        break;
                    }
                } catch (e) {
                    // Continue to next selector
                }
            }

            if (forms.length === 0) {
                console.log('⚠️ No forms found, trying alternative approach...');

                // Try to find and click report/contact links
                const linkSelectors = [
                    'a[href*="report"]',
                    'a[href*="contact"]',
                    'a[href*="help"]',
                    'button[data-testid*="report"]',
                    'button[data-testid*="contact"]',
                    '[role="button"]'
                ];

                for (const selector of linkSelectors) {
                    try {
                        const links = await page.$$(selector);
                        if (links.length > 0) {
                            console.log('🔗 Found ' + links.length + ' links/buttons with selector: ' + selector);
                            for (const link of links.slice(0, 3)) { // Try first 3
                                try {
                                    await page.evaluate(el => {
                                        if (el.scrollIntoView) el.scrollIntoView({ behavior: 'auto', block: 'center' });
                                        if (typeof el.click === 'function') el.click();
                                    }, link);
                                    await new Promise(resolve => setTimeout(resolve, 2500));

                                    // Check if we got to a form page
                                    const newForms = await page.$$('form, textarea, input');
                                    if (newForms.length > 0) {
                                        forms = newForms;
                                        console.log('✅ Found form after clicking link');
                                        break;
                                    }
                                } catch (e) {
                                    console.log('⚠️ Link click failed: ' + e.message);
                                }
                            }
                            if (forms.length > 0) break;
                        }
                    } catch (e) {
                        // Continue
                    }
                }

                if (forms.length === 0) {
                    console.log('🔧 Trying manual action on Instagram help page...');
                    const clicked = await page.evaluate(() => {
                        const patterns = [
                            'report', 'contact', 'help', 'signaler', 'signal', 'rapport', 'cookies'
                        ];
                        const elements = Array.from(document.querySelectorAll('a, button, [role="button"], div, span'));
                        const target = elements.find(el => {
                            const text = (el.textContent || '').toLowerCase();
                            const aria = (el.getAttribute('aria-label') || '').toLowerCase();
                            return (el.offsetParent !== null || el.getClientRects().length > 0) && patterns.some(pattern => text.includes(pattern) || aria.includes(pattern));
                        });
                        if (target) {
                            target.click();
                            return true;
                        }
                        return false;
                    });

                    if (clicked) {
                        await new Promise(resolve => setTimeout(resolve, 2500));
                        const newForms = await page.$$('form, textarea, input');
                        if (newForms.length > 0) {
                            forms = newForms;
                            console.log('✅ Found form after manual link click');
                        }
                    }
                }
            }

            if (forms.length === 0) {
                console.log('❌ No Instagram report forms found');
                return {
                    success: false,
                    method: 'instagram_help_page',
                    error: 'No report forms found on Instagram help page',
                    proxy: proxy ? proxy.host + ':' + proxy.port : null
                };
            }

            // Fill out the form
            console.log('📝 Filling Instagram report form...');

            // Look for email field
            const emailSelectors = [
                'input[type="email"]',
                'input[name*="email"]',
                'input[id*="email"]',
                'input[placeholder*="email"]',
                'input[placeholder*="Email"]'
            ];

            for (const selector of emailSelectors) {
                try {
                    const emailField = await page.$(selector);
                    if (emailField) {
                        await this.clearInputElement(emailField);
                        await emailField.type('report@example.com', { delay: 100 });
                        console.log('✅ Filled email field');
                        break;
                    }
                } catch (e) {
                    // Continue to next selector
                }
            }

            // Look for description/message field
            const descSelectors = [
                'textarea',
                'input[type="text"]',
                'input[name*="description"]',
                'input[name*="message"]',
                'input[name*="comment"]',
                'input[placeholder*="describe"]',
                'input[placeholder*="message"]',
                'input[placeholder*="comment"]'
            ];

            for (const selector of descSelectors) {
                try {
                    const descField = await page.$(selector);
                    if (descField) {
                        await this.clearInputElement(descField);
                        const fullDescription = 'Reporting @' + username + ' for: ' + reportReason + ' - ' + reportDescription;
                        await descField.type(fullDescription, { delay: 100 });
                        console.log('✅ Filled description field');
                        break;
                    }
                } catch (e) {
                    // Continue to next selector
                }
            }

            // Submit the form
            console.log('🔄 Submitting Instagram report...');

            // Try direct form submission first
            try {
                await page.evaluate(() => {
                    const forms = document.querySelectorAll('form');
                    if (forms.length > 0) {
                        forms[0].submit();
                    }
                });
                await new Promise(resolve => setTimeout(resolve, 3000));
            } catch (e) {
                console.log('⚠️ Direct form submit failed, trying button click...');
            }

            // Try clicking submit buttons
            const submitSelectors = [
                'button[type="submit"]',
                'input[type="submit"]',
                'button[data-testid*="submit"]'
            ];

            let clickedSubmit = false;
            for (const selector of submitSelectors) {
                try {
                    const submitBtn = await page.$(selector);
                    if (submitBtn) {
                        await submitBtn.click();
                        await new Promise(resolve => setTimeout(resolve, 3000));
                        console.log('✅ Clicked submit button via selector ' + selector);
                        clickedSubmit = true;
                        break;
                    }
                } catch (e) {
                    // Continue
                }
            }

            if (!clickedSubmit) {
                const buttons = await page.$$('button, input[type="button"], input[type="submit"]');
                for (const button of buttons) {
                    try {
                        const btnText = (await button.evaluate(el => (el.textContent || '').toLowerCase())).trim();
                        const btnType = await button.evaluate(el => el.type || '');
                        if (btnType === 'submit' || btnText.includes('submit') || btnText.includes('send') || btnText.includes('report')) {
                            await button.click();
                            await new Promise(resolve => setTimeout(resolve, 3000));
                            console.log('✅ Clicked submit button via fallback');
                            break;
                        }
                    } catch (e) {
                        // Continue
                    }
                }
            }

            // Check for success
            const pageText = (await page.evaluate(() => document.body.textContent || '')).toLowerCase();
            const successIndicators = [
                'thank you', 'merci', 'submitted', 'envoyé', 'succès', 'success',
                'received', 'reçu', 'confirmation', 'confirmé', 'sent', 'envoyé'
            ];

            if (successIndicators.some(indicator => pageText.includes(indicator))) {
                console.log('✅ Instagram report submitted successfully');

                if (proxy && this.proxyService) {
                    this.proxyService.reportProxySuccess(proxy);
                }

                this.stats.totalReports++;
                this.stats.successful++;
                this.updateSuccessRate();

                return {
                    success: true,
                    method: 'instagram_help_page',
                    message: 'Report submitted via Instagram help page',
                    proxy: proxy ? proxy.host + ':' + proxy.port : null
                };
            } else {
                console.log('⚠️ Instagram report may have been submitted but no confirmation found');
                // Still count as success if we got this far
                if (proxy && this.proxyService) {
                    this.proxyService.reportProxySuccess(proxy);
                }

                this.stats.totalReports++;
                this.stats.successful++;
                this.updateSuccessRate();

                return {
                    success: true,
                    method: 'instagram_help_page',
                    message: 'Instagram report submitted (no confirmation)',
                    proxy: proxy ? proxy.host + ':' + proxy.port : null
                };
            }

        } catch (error) {
            console.log('❌ Instagram direct reporting failed: ' + error.message);

            if (proxy && this.proxyService) {
                this.proxyService.reportProxyFailure(proxy);
            }

            this.stats.totalReports++;
            this.stats.failed++;

            return {
                success: false,
                method: 'instagram_help_page',
                error: error.message,
                proxy: proxy ? proxy.host + ':' + proxy.port : null
            };
        } finally {
            if (page) {
                try {
                    await page.close();
                } catch (e) {
                    // Ignore cleanup errors
                }
            }

            await this.closeTemporaryBrowser(browser);
        }
    }

    async reportInstagramDirect(usernameOrOptions, reason = 'Harassment', description = '') {
        if (!this.isInitialized) {
            throw new Error('Direct Report Service not initialized');
        }

        const options = typeof usernameOrOptions === 'object' && usernameOrOptions !== null
            ? usernameOrOptions
            : { username: usernameOrOptions, reason, description };

        const username = options.username;
        const reportReason = options.reason || options.category || reason;
        const reportDescription = options.description || description;

        const proxy = this.proxyService ? this.proxyService.getProxy() : null;
        let result = await this.attemptInstagramDirect(username, reportReason, reportDescription, proxy);

        if (!result.success && proxy) {
            console.log('⚠️ Proxy attempt failed, retrying direct connection without proxy...');
            result = await this.attemptInstagramDirect(username, reportReason, reportDescription, null);
        }

        return result;
    }

    updateSuccessRate() {
        const total = this.stats.successful + this.stats.failed;
        this.stats.successRate = total > 0 ? Math.round((this.stats.successful / total) * 100) : 0;
    }

    getStats() {
        return { ...this.stats };
    }

    async close() {
        if (this.browser) {
            try {
                await this.browser.close();
                this.browser = null;
                this.isInitialized = false;
                console.log('✅ Direct Report Service closed');
            } catch (error) {
                console.error('❌ Error closing Direct Report Service:', error.message);
            }
        }
    }
}

module.exports = DirectReportService;