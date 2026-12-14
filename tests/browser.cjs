const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const root = process.env.ATLAS_URL || 'http://127.0.0.1:18743';
const engine = process.env.ENGINE === 'webkit' ? webkit : chromium;
const width = Number(process.env.WIDTH) || 900;
const errors = [];
const snapshots = process.env.SNAPSHOTS;
const mode = process.argv[2] || 'atlas';
async function test(browser) {
  const page = await browser.newPage({ locale: 'es-ES', viewport: { width, height: 760 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(60000);
  const el = key => page.getByTestId(key);
  const wait = selector => page.waitForSelector(selector);
  const check = (condition, label) => { assert.ok(condition, label); console.log('OK', label); };
  const capture = async name => { if (snapshots) await page.screenshot({path:snapshots + '/' + name + width + '.png', timeout:60000}); };
  const go = async route => {
    await page.goto(root + route);
    await page.waitForFunction(() => window.__atlas?.ready);
  };
  const query = () => new URL(page.url()).searchParams;
  const state = () => page.evaluate(() => window.__atlas.state());
  const type = async (id,text) => { await el(id).fill(text); await el(id).press('Enter'); };
  const click = key => el(key).click();
  const settle = () => page.waitForTimeout(600);
  page.on('pageerror', e => { errors.push(e.message); console.error('ERROR', e); });
  await page.route('https://analytics.websalia.com/**',r => r.fulfill({ body:'' }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{ value:{ writeText: async text => { window.copied=text; } } });
    Object.defineProperty(navigator,'share',{ value:undefined });
  });
  if (mode === 'atlas') {
    await go('/');
    check(await page.locator('html').getAttribute('lang') === 'es','Idioma del navegador');
    await click('notice-ok');
    let interrupt = true;
    await page.route('**/data/search/index.json*',r => interrupt ? r.abort() : r.continue());
    await el('search-input').fill('Colón');
    await page.getByText('Faltan datos por cargar. Reintentar',{exact:true}).filter({visible:true}).first().waitFor();
    interrupt = false;
    await page.locator('#search-results li').first().click();
    await wait('#search-results .search-option');
    check((await el('search-results').innerText()).includes('Colón'),'Índice interrumpido y reintento');
    await el('search-input').fill('Madrid');
    await page.locator('#search-results .search-option').first().getByText(/Madrid/).first().waitFor();
    await type('search-input','París');
    await wait('[data-testid=entry][data-id=Q90][data-loaded]');
    check((await state()).id === 'Q90','Intro con resultados antiguos');
    await type('year-input','1500');
    await type('search-input','Madrid');
    await wait('[data-testid=place-results][data-loaded]');
    await settle();
    const madrid = await state();
    check(Math.abs(madrid.lon+3.7)<1,'Madrid centrado');
    await type('search-input','París');
    await wait('[data-testid=entry][data-id=Q90][data-loaded]');
    await settle();
    await page.goBack();
    await wait('[data-testid=place-results][data-loaded]');
    await settle();
    const back = await state();
    check(query().get('pn')==='Madrid' && madrid.year===1500 && back.year===madrid.year && Math.abs(back.lon-madrid.lon)<.03 && Math.abs(back.lat-madrid.lat)<.03,'Atrás restaura año, lugar y ficha');
    await page.goForward();
    await wait('[data-testid=entry][data-id=Q90][data-loaded]');
    await type('year-input','1800');
    await click('action-cite');
    await type('year-input','1901');
    await click('action-share');
    const urls = await Promise.all([page.evaluate(()=>window.copied),el('cite-text').inputValue(),el('action-report').getAttribute('href')]);
    check(urls.every(u=>decodeURIComponent(u).includes('y=1901')),'Cita, informe y enlace actuales');
    await click('menu-button'); await click('menu-stories'); await click('story-columbus');
    await click('story-next');
    await type('year-input','2020');
    await el('resume').waitFor();
    await settle();
    check(query().get('pause')==='1' && (await state()).year===2020,'Pausa de historia');
    await go(page.url().slice(root.length));
    await click('resume');
    check((await state()).year===1492,'Reanudar tras recargar');
    await page.locator('.story-entries button').first().click();
    await click('back-story');
    await wait('[data-step="2"]');
    check((await state()).year===1492,'Regreso al paso 2');
    await capture('story');
    await go('/?id=Q3485378&lang=es');
    await el('before-map').waitFor();
    check((await state()).year===-3400,'Fecha anterior al límite');
    await page.reload(); await page.waitForFunction(()=>window.__atlas?.ready);
    check((await state()).year===-3400,'Límite tras recarga');
    await go('/?id=Q87648388&lang=es');
    check((await el('entry').innerText()).includes('COVID-19 en Nueva Caledonia'),'Nueva Caledonia');
    await click('panel-close');
    await click('legend-toggle');
    await el('theme').selectOption('borders');
    await settle();
    check(query().get('theme')==='borders','Filtro compartido');
  }
  if (mode === 'private') {
    const leaks = [];
    await page.addInitScript(() => Object.defineProperty(navigator,'geolocation',{value:{
      getCurrentPosition(cb){cb({coords:{longitude:2.178961,latitude:41.389777}});}
    }}));
    page.on('request',req=>{if(/2\.179|41\.39|2\.17896|41\.38977/.test(req.url())) leaks.push(req.url());});
    await go('/?page=place&lang=es');
    await click('use-location');
    for (const id of ['moment-here','here-place','moment-here']) {
      await click(id); await settle();
      const session = await page.evaluate(()=>JSON.stringify(history.state));
      check(!/lon|lat|here=|place=|2\.17896|41\.38977/.test(page.url()+session),'Ubicación privada '+id);
    }
    await page.goBack();
    await el('radius').selectOption('100');
    await settle();
    check(await el('compare-place').count()===0 && !query().has('place'),'Radio privado');
    await page.reload(); await page.waitForFunction(()=>window.__atlas?.ready);
    check(!leaks.length && !query().has('here') && !query().has('place'),'Recarga sin coordenadas');
    await type('place-input','Barcelona');
    await el('radius').selectOption('50');
    await wait('[data-testid=place-results][data-loaded]');
    await settle();
    check(query().get('km')==='50' && !!query().get('place'),'Población elegida y radio');
    await capture('place');
  }
  if (mode === 'reader') {
    await page.addInitScript(() => {
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){ return type.startsWith('webgl') ? null : original.call(this,type,...args); };
    });
    await page.goto(root+'/');
    await page.locator('.fallback a').click();
    await page.locator('input').fill('España');
    await page.locator('details summary').first().click();
    await wait('details h3');
    check(await page.locator('details').count()===13 && (await page.locator('#work li').first().innerText()).includes('España'),'Lectura y búsqueda sin gráficos');
    await page.goto(root+'/es/e/Q29/');
    check((await page.locator('blockquote').getAttribute('cite')).includes('oldid=176494648'),'Revisión de España');
  }
  if (mode === 'classroom') {
    await page.goto(root+'/classroom/?lang=es');
    await click('sample');
    await wait('[data-testid=stops] li:nth-child(4)');
    await type('lookup','Napoleón');
    await page.locator('#work [aria-live] button').first().click();
    await wait('[data-testid=stops] li:nth-child(5)');
    await click('copy');
    check((await page.evaluate(()=>window.copied)).includes('Q517'),'Itinerario compartido');
    await page.reload();
    await wait('[data-testid=stops] li:nth-child(5)');
    for (const i of [1,2,0]) { await click('answer-'+i); await click('next'); }
    check((await page.locator('#work').innerText()).includes('3 / 3'),'Aula y recuperación de ruta');
    await capture('classroom');
  }
  if (mode === 'compare') {
    await page.goto(root+'/compare/?lang=es');
    await wait('.card h2');
    check((await page.locator('.card h2').allTextContents()).join().includes('1919'),'Comparador de fechas');
    await click('overlay');
    await wait('.maps.split');
    await el('date-1').fill('1945'); await el('date-1').press('Tab');
    await page.waitForFunction(()=>document.querySelectorAll('.card h2')[1]?.textContent.includes('1945'));
    await capture('compare');
    await el('mode').selectOption('places');
    await type('date-0','1492'); await el('date-0').press('Tab');
    await page.waitForFunction(()=>[...document.querySelectorAll('.card h2')].filter(e=>e.textContent.includes('1492')).length===2);
    check(query().has('b') && query().get('mode')==='places','Dos lugares en 1492');
  }
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await engine.launch(engine===chromium?{args:['--enable-unsafe-swiftshader']}:{});
  try { await test(browser); } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
