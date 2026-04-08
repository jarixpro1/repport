const puppeteer = require('puppeteer');

async function findBetterReportingMethods() {
  console.log('🔍 Finding Better Direct Reporting Methods...');

  const browser = await puppeteer.launch({ headless: true });

  try {
    // 1. Test different WhatsApp reporting approaches
    console.log('\n📱 Testing WhatsApp reporting alternatives...');

    const whatsappUrls = [
      'https://www.whatsapp.com/contact/?subject=abuse',
      'https://faq.whatsapp.com/1142481766358032',
      'https://www.whatsapp.com/contact'
    ];

    for (const url of whatsappUrls) {
      try {
        console.log(`Testing: ${url}`);
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 10000 });
        await new Promise(resolve => setTimeout(resolve, 2000));

        const analysis = await page.evaluate(() => {
          const forms = document.querySelectorAll('form');
          const inputs = document.querySelectorAll('input, textarea');
          const buttons = document.querySelectorAll('button, a');
          const reportElements = Array.from(buttons).filter(btn =>
            btn.textContent.toLowerCase().includes('report') ||
            btn.textContent.toLowerCase().includes('abuse') ||
            btn.textContent.toLowerCase().includes('contact')
          );

          return {
            url: window.location.href,
            title: document.title,
            forms: forms.length,
            inputs: inputs.length,
            buttons: buttons.length,
            reportElements: reportElements.length,
            hasCaptcha: document.querySelectorAll('[class*="captcha"], iframe').length > 0
          };
        });

        console.log(`  ✅ ${analysis.title}: ${analysis.forms} forms, ${analysis.inputs} inputs, ${analysis.reportElements} report elements, Captcha: ${analysis.hasCaptcha}`);

        await page.close();
      } catch (error) {
        console.log(`  ❌ ${url}: ${error.message}`);
      }
    }

    // 2. Test Instagram reporting URLs
    console.log('\n📸 Testing Instagram reporting alternatives...');

    const instagramUrls = [
      'https://help.instagram.com/contact/1652567838289083',
      'https://help.instagram.com/477434105947433',
      'https://www.instagram.com/accounts/report/',
      'https://help.instagram.com/'
    ];

    for (const url of instagramUrls) {
      try {
        console.log(`Testing: ${url}`);
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 10000 });
        await new Promise(resolve => setTimeout(resolve, 2000));

        const analysis = await page.evaluate(() => {
          const forms = document.querySelectorAll('form');
          const inputs = document.querySelectorAll('input, textarea, select');
          const buttons = document.querySelectorAll('button, input[type="submit"]');

          return {
            url: window.location.href,
            title: document.title,
            forms: forms.length,
            inputs: inputs.length,
            buttons: buttons.length,
            hasCaptcha: document.querySelectorAll('[class*="captcha"], iframe').length > 0,
            hasLoginRequired: document.body.textContent.toLowerCase().includes('log in') ||
                             document.body.textContent.toLowerCase().includes('sign in')
          };
        });

        console.log(`  ✅ ${analysis.title}: ${analysis.forms} forms, ${analysis.inputs} inputs, ${analysis.buttons} buttons, Login required: ${analysis.hasLoginRequired}, Captcha: ${analysis.hasCaptcha}`);

        await page.close();
      } catch (error) {
        console.log(`  ❌ ${url}: ${error.message}`);
      }
    }

  } catch (error) {
    console.error('❌ Exploration error:', error);
  } finally {
    await browser.close();
  }

  console.log('\n✅ Better methods exploration complete');
}

findBetterReportingMethods().catch(console.error);