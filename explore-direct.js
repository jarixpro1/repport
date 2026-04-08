const puppeteer = require('puppeteer');

async function exploreDirectReporting() {
  console.log('🔍 Exploring Direct Reporting Alternatives...');

  const browser = await puppeteer.launch({ headless: true });

  try {
    // Alternative 1: WhatsApp Web reporting through contact
    console.log('\n📱 Testing WhatsApp Web approach...');
    const page1 = await browser.newPage();
    await page1.goto('https://web.whatsapp.com/', { waitUntil: 'networkidle2' });
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Check if we can access reporting features
    const whatsappFeatures = await page1.evaluate(() => {
      const reportButtons = Array.from(document.querySelectorAll('[data-testid*="report"], [title*="report"], button')).filter(btn =>
        btn.textContent.toLowerCase().includes('report') ||
        btn.getAttribute('title')?.toLowerCase().includes('report')
      );
      return {
        reportButtons: reportButtons.length,
        hasContactForm: document.querySelectorAll('form, input[type="tel"], input[placeholder*="phone"]').length > 0,
        isLoggedIn: document.querySelectorAll('[data-testid*="chat"], [data-testid*="conversation"]').length > 0
      };
    });

    console.log('WhatsApp Web analysis:', whatsappFeatures);

    // Alternative 2: Third-party reporting services
    console.log('\n🔍 Testing third-party reporting services...');

    const reportingServices = [
      'https://reportwhatsappnumber.com/',
      'https://www.reportwhatsapp.com/',
      'https://www.stopbadbots.com/report-whatsapp/',
      'https://www.instagram.com/accounts/report/'
    ];

    for (const service of reportingServices) {
      try {
        console.log(`Testing ${service}...`);
        const page = await browser.newPage();
        await page.goto(service, { waitUntil: 'networkidle2', timeout: 10000 });
        await new Promise(resolve => setTimeout(resolve, 2000));

        const analysis = await page.evaluate(() => {
          const forms = document.querySelectorAll('form');
          const inputs = document.querySelectorAll('input, textarea');
          const buttons = document.querySelectorAll('button, input[type="submit"]');

          return {
            url: window.location.href,
            hasForm: forms.length > 0,
            inputCount: inputs.length,
            buttonCount: buttons.length,
            title: document.title,
            hasCaptcha: document.querySelectorAll('[class*="captcha"], [id*="captcha"], iframe').length > 0
          };
        });

        console.log(`  ✅ ${analysis.title}: ${analysis.hasForm ? 'Has form' : 'No form'}, ${analysis.inputCount} inputs, ${analysis.buttonCount} buttons, Captcha: ${analysis.hasCaptcha}`);

        await page.close();
      } catch (error) {
        console.log(`  ❌ ${service}: ${error.message}`);
      }
    }

  } catch (error) {
    console.error('❌ Exploration error:', error);
  } finally {
    await browser.close();
  }

  console.log('\n✅ Direct reporting exploration complete');
}

exploreDirectReporting().catch(console.error);