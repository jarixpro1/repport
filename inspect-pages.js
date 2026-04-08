const puppeteer = require('puppeteer');

async function inspectPages() {
  console.log('🔍 Inspecting WhatsApp and Instagram report pages...');

  const browser = await puppeteer.launch({ headless: true });

  // WhatsApp
  console.log('\n📱 Inspecting WhatsApp report page...');
  const page1 = await browser.newPage();
  await page1.goto('https://www.whatsapp.com/contact/?subject=abuse', { waitUntil: 'networkidle2' });
  await new Promise(resolve => setTimeout(resolve, 2000));

  const whatsappForms = await page1.$$eval('form', forms => forms.map(f => ({
    action: f.action,
    method: f.method,
    inputs: Array.from(f.querySelectorAll('input, textarea, select')).map(i => ({
      name: i.name,
      type: i.type,
      placeholder: i.placeholder,
      id: i.id
    }))
  })));

  console.log('WhatsApp forms found:', whatsappForms.length);
  if (whatsappForms.length > 0) {
    console.log('First form inputs:', JSON.stringify(whatsappForms[0], null, 2));
  }

  // Instagram
  console.log('\n📸 Inspecting Instagram report page...');
  const page2 = await browser.newPage();
  await page2.goto('https://help.instagram.com/contact/1652567838289083', { waitUntil: 'networkidle2' });
  await new Promise(resolve => setTimeout(resolve, 2000));

  const instagramForms = await page2.$$eval('form', forms => forms.map(f => ({
    action: f.action,
    method: f.method,
    inputs: Array.from(f.querySelectorAll('input, textarea, select')).map(i => ({
      name: i.name,
      type: i.type,
      placeholder: i.placeholder,
      id: i.id
    }))
  })));

  console.log('Instagram forms found:', instagramForms.length);
  if (instagramForms.length > 0) {
    console.log('First form inputs:', JSON.stringify(instagramForms[0], null, 2));
  }

  await browser.close();
  console.log('\n✅ Page inspection complete');
}

inspectPages().catch(console.error);