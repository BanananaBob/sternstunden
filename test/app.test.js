// Ablauf im Browser: Ort, Moment mit Foto, Teilen zwischen zwei Handys, Mitleuchten, Löschen, offline, Weiser.
// Aufruf: node test/app.test.js [Ordner für Bilder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), supa = require('./supa');
const PHOTON = (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ features: [{ geometry: { coordinates: [9.93228, 51.53397] }, properties: { name: 'Altes Rathaus', street: 'Markt', housenumber: '9', postcode: '37073', city: 'Göttingen', state: 'Niedersachsen', countrycode: 'DE', country: 'Deutschland' } }, { geometry: { coordinates: [9.9, 51.5] }, properties: { street: 'Markt', housenumber: '1', name: '', postcode: '37073', city: 'Göttingen', countrycode: 'DE' } }] }) });
const ROOT = path.join(__dirname, '../web'), OUT = process.argv[2], MIME = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };
let bad = 0; const ok = (b, t) => { console.log((b ? 'ok    ' : 'FEHLT ') + t); if (!b) bad++; };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url.split(/[?#]/)[0].replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(8124);
  const b = await chromium.launch(), errs = [];
  const phone = async (name, extra = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', ...extra }), p = await c.newPage(); p.setDefaultTimeout(6000);
    await c.route(supa.HOST, supa.route);
    await c.route('https://photon.komoot.io/**', PHOTON);
    await c.route('https://api.open-meteo.com/**', (r) => { const t0 = Math.floor(Date.now() / 864e5) * 86400, time = [...Array(72)].map((_, i) => t0 + i * 3600); r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ hourly: { time, cloud_cover: time.map((_, i) => (i % 24 >= 19 && i % 24 <= 21 ? 10 : 90)) } }) }); });
    p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|status of (40[01]|503)/.test(m.text()) && errs.push(name + ': ' + m.text()));
    await p.goto('http://localhost:8124/'); await p.waitForTimeout(700); p.pic = (n) => OUT && p.screenshot({ path: path.join(OUT, n + '.png') }); return p;
  };
  const tab = (p, t) => p.click('#t-' + t), txt = (p, s) => p.innerText(s), until = (p, f, a) => p.waitForFunction(f, a, { timeout: 9000 }).then(() => true, () => false);

  const anna = await phone('Anna', { geolocation: { latitude: 51.5412, longitude: 9.9158 }, permissions: ['geolocation', 'accelerometer', 'gyroscope', 'magnetometer'] });
  await anna.pic('01-start');
  // Ort
  await tab(anna, 'himmel'); await anna.fill('#ort', 'gottingen'); ok(await until(anna, () => /Göttingen/.test(document.querySelector('#ortl').innerText)), 'Ortssuche findet Göttingen auch ohne Umlaut');
  ok(await until(anna, () => /Altes Rathaus/.test(document.querySelector('#ortl').innerText)), 'Adressen erscheinen dazu'); await anna.locator('#ort').scrollIntoViewIfNeeded(); await anna.pic('02-ort');
  await anna.context().route('https://photon.komoot.io/**', (r) => r.fulfill({ status: 503, body: '' })); await anna.fill('#ort', 'gottingen'); ok(await until(anna, () => /Göttingen[^]*antwortet gerade nicht/.test(document.querySelector('#ortl').innerText)), 'Ausfall der Adresssuche wird gesagt, Orte bleiben');
  await anna.context().unroute('https://photon.komoot.io/**'); await anna.context().route('https://photon.komoot.io/**', PHOTON); await anna.fill('#ort', 'gottingen '); await until(anna, () => /Altes Rathaus/.test(document.querySelector('#ortl').innerText));
  await anna.click('#ortl button:has-text("Altes Rathaus")'); await anna.waitForTimeout(200); ok(/51,5340° N, 9,9323° O/.test(await txt(anna, '#coord')), 'Adresse genau übernommen: ' + await txt(anna, '#coord'));
  for (const [q, w] of [['51.4934, 0.0098', '51,4934° N, 0,0098° O'], ['51,5 9,9', '51,5000° N, 9,9000° O'], ['33°51\'31"S 151°12\'50"E', '33,8586° S, 151,2139° O']]) { await anna.fill('#ort', q); await anna.waitForTimeout(150); await anna.press('#ort', 'Enter'); await anna.waitForTimeout(500); ok(await txt(anna, '#coord') === w, 'Koordinaten ' + q + ' → ' + await txt(anna, '#coord') + ' ' + await txt(anna, '#placeb')); }
  await anna.click('#gps'); await anna.waitForTimeout(900); ok(/51,5412° N/.test(await txt(anna, '#coord')) && /Göttingen/.test(await txt(anna, '#placeb')), 'GPS: ' + await txt(anna, '#placeb') + ' ' + await txt(anna, '#coord'));
  await anna.reload(); await anna.waitForTimeout(700); ok(/Göttingen/.test(await anna.textContent('#placeb')), 'Ort bleibt nach Neustart');
  // Kreis gründen
  await tab(anna, 'kreis'); await anna.pic('03-kreis-leer'); await anna.click('#kjoin'); ok(/Namen/.test(await txt(anna, '#kerr')), 'Name wird verlangt');
  await anna.fill('#kn', 'Anna'); await anna.fill('#kcode', 'AAAAA-BBBBB'); await anna.click('#kjoin'); ok(await until(anna, () => /gibt es nicht/.test(document.querySelector('#kerr').innerText)), 'Falscher Code: verständliche Meldung');
  await anna.click('#s-kreis summary'); await anna.fill('#kname', 'Familie Test'); await anna.click('#kmake'); ok(await until(anna, () => /Familie Test/.test(document.querySelector('#s-kreis h2')?.innerText)), 'Kreis gegründet');
  const code = await anna.evaluate(() => Kreis.st.circles[0].code);
  // Moment mit Foto, geteilt
  await tab(anna, 'heute'); ok(await anna.getAttribute('#whoc button', 'aria-checked') === 'true', 'Vorgabe ist „Nur ich“');
  await anna.fill('#text', 'Nur für mich: <b>geheim</b>'); await anna.click('#save'); await anna.waitForTimeout(400);
  await tab(anna, 'heute'); await anna.fill('#text', 'Rehe am Waldrand, ganz nah'); await anna.click('#themes [data-k=natur]');
  await anna.setInputFiles('#camf', path.join(ROOT, 'icons/icon-512.png')); await until(anna, () => !document.querySelector('#shot').hidden); await anna.click('#whoc button:has-text("Familie Test")'); await anna.locator('#save').scrollIntoViewIfNeeded(); await anna.pic('04-teilen');
  await anna.click('#save'); ok(await until(anna, () => !document.querySelector('#cimg')?.hidden), 'Karte zeigt das Foto'); await anna.waitForTimeout(1800); await anna.pic('05-karte');
  ok(supa.sql("select count(*) from st_records where family_id=(select id from sk_families where join_code='" + code + "')") === '1', 'Nur der geteilte Moment liegt auf dem Server');
  ok(+supa.sql('select length(data) from st_images order by changed_at desc limit 1') > 5000, 'Foto übertragen');
  // Ben tritt per Link bei
  const ben = await phone('Ben'); await ben.goto('http://localhost:8124/#kreis=' + code); await ben.reload(); await ben.waitForTimeout(800);
  await ben.evaluate((c) => { location.hash = 'kreis=' + c; location.reload(); }, code); await ben.waitForTimeout(1200);
  ok(await ben.inputValue('#kcode') === code.slice(0, 5) + '-' + code.slice(5), 'Einladungslink füllt den Code aus'); await ben.fill('#kn', 'Ben'); await ben.click('#kjoin');
  ok(await until(ben, () => /Rehe am Waldrand/.test(document.querySelector('#klist')?.innerText)), 'Ben sieht Annas geteilten Moment'); ok(!/geheim/.test(await txt(ben, '#s-kreis')), 'Der private Moment bleibt privat'); ok(/Anna, Ben/.test(await txt(ben, '#s-kreis')), 'Mitglieder ohne Zusatz'); await ben.waitForTimeout(600); await ben.pic('06-kreis');
  await ben.click('#klist button'); ok(await until(ben, () => !document.querySelector('#cimg')?.hidden), 'Ben sieht das Foto'); ok(!(await ben.$('[data-a=edit]')), 'Fremder Moment nicht bearbeitbar'); await ben.click('[data-a=licht]'); ok(await until(ben, () => /du leuchtest mit/i.test(document.querySelector('#soc').innerText)), 'Mitleuchten'); await ben.waitForTimeout(900); await ben.pic('07-mitleuchten');
  await anna.evaluate(() => Kreis.sync(true)); ok(await until(anna, () => /Ben leuchtet mit/.test(document.querySelector('#say').innerText)), 'Anna wird benachrichtigt'); ok(/Ben leuchtet mit/.test(await txt(anna, '#soc')), 'Anna sieht es auf der Karte');
  // Ben teilt, Anna offline, ändert, kommt zurück
  await tab(ben, 'heute'); await ben.fill('#text', 'Zimtschnecken frisch vom Blech'); await ben.click('#themes [data-k=genuss]'); await ben.click('#whoc button:has-text("Familie Test")'); await ben.click('#save'); await ben.waitForTimeout(900);
  await tab(anna, 'heute'); await anna.evaluate(() => Kreis.sync(true)); await anna.waitForTimeout(300); ok(await anna.evaluate(() => document.querySelector('#t-kreis').classList.contains('new')), 'Punkt am Reiter „Kreis“'); await anna.waitForTimeout(500); await anna.pic('08-gast-am-himmel');
  await tab(anna, 'kreis'); ok(/Ben, /.test(await txt(anna, '#klist')), 'Anna sieht Bens Stern'); await anna.waitForTimeout(500); await anna.pic('09-kreis-anna');
  supa.state.offline = true; await anna.click('#klist button:has-text("Rehe")'); await anna.click('#card [data-a=edit]'); await anna.fill('#text', 'Drei Rehe am Waldrand'); await anna.click('#save'); await anna.waitForTimeout(500);
  supa.state.offline = false; await anna.evaluate(() => Kreis.sync(true)); await ben.evaluate(() => Kreis.sync(true)); await tab(ben, 'kreis'); ok(await until(ben, () => /Drei Rehe/.test(document.querySelector('#klist').innerText)), 'Offline-Änderung kommt nach');
  // Rückschau, Anmeldung verloren, Teilen zurücknehmen, löschen
  await ben.click('#kplay'); await ben.waitForTimeout(3200); await ben.pic('10-rueckschau'); ok(/Anna/.test(await txt(ben, '#fstar')) || /Du|Mensch|/.test(await txt(ben, '#fstar')), 'Gemeinsame Rückschau läuft'); await ben.click('#endfilm'); ok(await ben.isVisible('#s-kreis'), 'Zurück im Kreis');
  supa.state.lost = await anna.evaluate(() => Kreis.st.s.uid); await anna.evaluate(() => Kreis.sync(true)); await anna.waitForTimeout(600); ok(await anna.evaluate(() => Kreis.st.uids.length === 2 && !Kreis.st.circles[0].lost), 'Neue Anmeldung findet zurück in den Kreis'); ok(supa.sql("select count(*) from sk_members m join sk_families f on f.id=m.family_id where join_code='" + code + "'") === '2', 'Kein doppeltes Gerät im Kreis');
  await tab(anna, 'kreis'); await anna.click('#klist button:has-text("Drei Rehe")'); await anna.click('#soc button:has-text("Nur ich")'); await anna.waitForTimeout(700); await ben.evaluate(() => Kreis.sync(true)); ok(await until(ben, () => !/Drei Rehe/.test(document.querySelector('#klist').innerText)), 'Teilen zurückgenommen: bei Ben verschwunden'); ok(supa.sql("select count(*) from st_images i join sk_families f on f.id=i.family_id where join_code='" + code + "'") === '0', 'Foto auf dem Server gelöscht');
  // Draußen, Wetter, Weiser
  await tab(anna, 'raus'); ok(await until(anna, () => /Wolkenlücken|Klare|Bewölkt|Lockere/.test(document.querySelector('#wx').innerText)), 'Wolken: ' + await txt(anna, '#wx')); await anna.pic('11-draussen');
  await anna.evaluate(() => { window.__fake = setInterval(() => { const n = window.__pose || [200, 120, 0]; dispatchEvent(Object.assign(new Event('deviceorientationabsolute'), { alpha: n[0], beta: n[1], gamma: n[2], absolute: true })); }, 30); });
  await anna.click('#wpoint'); await anna.waitForTimeout(1500); await anna.pic('12-weiser'); console.log('       Weiser:', await txt(anna, '#ftext'), '|', await txt(anna, '#fstar')); await anna.evaluate(() => { window.__pose = [200, 130, 25]; }); await anna.waitForTimeout(1200); await anna.pic('13-weiser-schraeg'); await anna.click('#endfilm'); ok(await anna.isVisible('#s-raus'), 'Weiser beendet');
  await tab(anna, 'sterne'); await anna.click('#ml button'); await anna.click('[data-a=find]'); await anna.waitForTimeout(1200); await anna.pic('14-weiser-ziel'); console.log('       Ziel:', await txt(anna, '#ftext'), '|', await txt(anna, '#fstar')); await anna.click('#endfilm');
  await tab(anna, 'sterne'); await anna.pic('15-sterne');
  // Verlassen
  await tab(ben, 'kreis'); await ben.click('#kmore summary'); await ben.click('#kleave'); await ben.click('#kleave'); ok(await until(ben, () => /Himmel für euch/.test(document.querySelector('#s-kreis').innerText)), 'Ben verlässt den Kreis'); await anna.evaluate(() => Kreis.sync(true)); ok(await anna.evaluate(() => Kreis.moments().filter((m) => !m.mine).length === 0), 'Bens Sterne sind mit ihm gegangen');
  // Ändern und löschen direkt aus der Liste
  const ml = () => txt(anna, '#ml'), row = (t, a) => anna.click(`#ml li:has-text("${t}") [data-a=${a}]`), store = () => anna.evaluate(() => Object.values(JSON.parse(JSON.stringify(Kreis.st.recs))).filter((r) => r.k === 'moment').length);
  await tab(anna, 'sterne'); await row('Drei Rehe', 'edit'); ok(await txt(anna, '#ask') === 'Moment ändern' && await anna.isVisible('#editrow') && await until(anna, () => !document.querySelector('#shot').hidden), 'Bearbeiten aus der Liste öffnet Text und Foto'); await anna.locator('#editrow').scrollIntoViewIfNeeded(); await anna.pic('16-aendern');
  await anna.fill('#text', 'Verworfen'); await anna.click('#ecancel'); ok(/Drei Rehe/.test(await txt(anna, '#card')), 'Abbrechen ändert nichts'); await tab(anna, 'heute'); ok(await txt(anna, '#ask') === 'Was war heute schön?' && !(await anna.isVisible('#editrow')) && !(await anna.inputValue('#text')), 'Eingabe danach wieder leer');
  await tab(anna, 'sterne'); await row('Drei Rehe', 'edit'); await anna.fill('#text', 'Vier Rehe'); await anna.fill('#day', '2026-01-05'); await anna.click('#save'); await tab(anna, 'sterne'); ok(/Vier Rehe[^]*5\. Januar/.test(await ml()) && !/Drei Rehe/.test(await ml()), 'Text und Tag geändert');
  await row('Vier Rehe', 'del'); ok(!/Vier Rehe/.test(await ml()), 'Aus der Liste gelöscht'); await anna.click('#say button'); ok(/Vier Rehe/.test(await ml()), 'Rückgängig holt ihn zurück');
  await row('Vier Rehe', 'edit'); await anna.click('#edel'); ok(await anna.isVisible('#s-sterne') && !/Vier Rehe/.test(await ml()), 'Löschen beim Bearbeiten'); await anna.click('#say button'); ok(/Vier Rehe/.test(await txt(anna, '#card')), 'Auch das lässt sich zurücknehmen');
  // Eigener geteilter Moment, der auf dem Gerät fehlt
  const lose = async () => { await anna.click('#soc button:has-text("Familie Test")'); await anna.evaluate(() => Kreis.sync(true)); await anna.waitForTimeout(500); await anna.evaluate(() => { const k = Object.keys(localStorage).find((x) => { try { return JSON.parse(localStorage[x]).moments; } catch { return 0; } }), j = JSON.parse(localStorage[k]); for (const i in j.moments) if (/Rehe/.test(j.moments[i].text)) delete j.moments[i]; localStorage[k] = JSON.stringify(j); }); await anna.reload(); await anna.waitForTimeout(700); await tab(anna, 'kreis'); };
  await lose(); await anna.click('#klist li:has-text("Vier Rehe") [data-a=del]'); await anna.waitForTimeout(500); ok(!/Vier Rehe/.test(await txt(anna, '#klist')) && await store() === 0, 'Fehlender eigener Moment im Kreis löschbar'); await anna.click('#say button'); await anna.evaluate(() => Kreis.sync(true)); ok(/Vier Rehe/.test(await txt(anna, '#klist')), 'und wiederherstellbar');
  await anna.click('#klist li:has-text("Vier Rehe") [data-a=edit]'); await until(anna, () => !document.querySelector('#editrow').hidden); await anna.fill('#text', 'Fünf Rehe'); await anna.click('#save'); ok(await until(anna, () => !document.querySelector('#cimg')?.hidden), 'und änderbar, Foto bleibt'); await tab(anna, 'sterne'); ok(/Fünf Rehe/.test(await ml()) && await store() === 1, 'wieder unter „Sterne“, nur einmal geteilt'); await anna.pic('17-liste');
  // Sicherung mit Foto, 360 px
  await anna.setViewportSize({ width: 360, height: 640 }); for (const t of ['heute', 'sterne', 'kreis', 'raus', 'himmel']) { await tab(anna, t); await anna.waitForTimeout(120); const w = await anna.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('#body').scrollWidth - document.querySelector('#body').clientWidth]); ok(w[0] <= 360 && w[1] <= 0, '360 px ohne Seitwärtsrollen: ' + t); }
  ok(!errs.length, 'Keine Fehler in der Konsole ' + errs.slice(0, 5).join(' / ')); await b.close(); srv.close(); console.log(bad ? bad + ' Prüfungen fehlgeschlagen' : 'Alles bestanden'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
