import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../server.js';

let base;
before(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(resolve => server.close(resolve)));

const paths = ['/', '/sintomas', '/bienestar', '/medicamentos', '/prevencion', '/habitos', '/historial', '/favoritos', '/calculadora', '/trayecto3', '/configuracion', '/ayuda', '/soporte', '/educacion', '/orientacion'];
for (const path of paths) {
    test(`GET ${path}`, async () => {
        const response = await fetch(base + path);
        assert.equal(response.status, 200);
        const html = await response.text();
        assert.match(html, /<html lang="es"/);
        assert.match(html, /<h1[ >]/);
        assert.match(html, /<\/html>/);
        assert.doesNotMatch(html, /\{\{\w+\}\}/);
        if (path === '/calculadora') {
            assert.match(html, /class="[^"]*calculator-standalone/);
            assert.doesNotMatch(html, /class="sidebar"/);
            assert.match(html, /href="\/">Volver a MedAI/);
        } else {
            assert.match(html, /Soy una IA, puedo cometer errores/);
            assert.match(html, /No sustituye el diagnóstico/);
            assert.match(html, /href="\/soporte"/);
        }
        if (!['/educacion', '/orientacion', '/calculadora'].includes(path)) {
            assert.match(html, /aria-current="page"/);
        }
    });
}
test('CSS y logo disponibles', async () => {
    for (const path of ['/css/styles.css', '/css/output.css', '/css/vendor/bootstrap.min.css', '/img/logo.svg', '/js/composer.js']) {
        assert.equal((await fetch(base + path)).status, 200);
    }
});
test('404 y archivos privados', async () => {
    for (const path of ['/no-existe', '/server.js', '/models/pageModel.js']) {
        const response = await fetch(base + path);
        assert.equal(response.status, 404);
        assert.match(await response.text(), /Página no encontrada/);
    }
});
test('POST no permitido y HEAD sin cuerpo', async () => {
    assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
    assert.equal(await (await fetch(base + '/', { method: 'HEAD' })).text(), '');
});

test('Aviso compartido y acceso a soporte técnico', async () => {
    const chat = await (await fetch(base + '/')).text();
    assert.equal((chat.match(/id="aviso-medico"/g) || []).length, 1);
    assert.match(chat, /aria-describedby="aviso-medico"/);
    const help = await (await fetch(base + '/ayuda')).text();
    assert.match(help, /href="\/soporte">Contactar con soporte técnico/);
    const support = await (await fetch(base + '/soporte')).text();
    assert.match(support, /<h1>Soporte técnico<\/h1>/);
    assert.match(support, /<fieldset disabled>/); // JavaScript habilita el formulario con validación.
    assert.match(support, /Enviar solicitud · Próximamente/);
});

test('Advertencia destacada y respuesta futura de respaldo', async () => {
    const chat = await (await fetch(base + '/')).text();
    assert.ok(chat.indexOf('id="aviso-medico"') < chat.indexOf('id="consulta"'));
    assert.match(chat, /class="medical-notice-description"/);
    assert.match(chat, /<template id="respuesta-sin-informacion">/);
    assert.match(chat, /No tengo esa información/);
});

test('Campo de consulta adaptable y recurso JavaScript', async () => {
    const html = await (await fetch(base + '/')).text();
    assert.match(html, /<script src="\/js\/composer\.js" defer><\/script>/);
    const css = await (await fetch(base + '/css/styles.css')).text();
    assert.match(css, /\.composer-area\s*\{\s*position: sticky;\s*bottom: 0;/);
    assert.match(css, /field-sizing: content/);
    const script = await fetch(base + '/js/composer.js');
    assert.equal(script.status, 200);
    assert.match(script.headers.get('content-type'), /text\/javascript/);
    assert.match(await script.text(), /scrollHeight/);
});

test('Recursos interactivos y API sin configuración', async () => {
    for (const path of ['/js/app.js','/js/audio.js','/js/api-config.js','/js/grok-token-calculator.js','/js/grok-calculator-ui.js']) assert.equal((await fetch(base+path)).status,200);
    assert.match(await (await fetch(base+'/')).text(), /src="\/js\/app\.js"/);
    assert.equal((await fetch(base+'/api/status')).status,200);
    assert.equal((await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://untrusted.example'},body:JSON.stringify({message:'prueba'})})).status,403);
});

test('El botón del menú lleva a la calculadora independiente', async () => {
    const home = await (await fetch(base + '/')).text();
    assert.match(home, /href="\/calculadora" class="nav-item[^"]*"[^>]*title="Calculadora IA"/);
    const response = await fetch(base + '/calculadora');
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<h1>Calculadora de <em>tokens y costos<\/em><\/h1>/);
    assert.match(html, /class="[^"]*calculator-standalone/);
    assert.doesNotMatch(html, /<aside class="sidebar"/);
    assert.doesNotMatch(html, /src="\/js\/app\.js"/);
    assert.match(html, /href="\/">Volver a MedAI/);
    assert.match(html, /grok-load-example/);
    assert.match(html, /grok-user-cap/);
    assert.match(html, /grok-cop-rate[^>]*step="0\.01"/);
    assert.match(html, /grok-calculator-ui\.js/);
    assert.match(html, /docs\.x\.ai\/developers\/pricing/);
});

test('Chat con compositor fijo y advertencia compactable',async()=>{const css=await(await fetch(base+'/css/styles.css')).text();const js=await(await fetch(base+'/js/composer.js')).text();assert.match(css,/\.chat-panel > \.main-content\s*\{[\s\S]*?overflow-y: auto/);assert.match(css,/\.notice-compact/);assert.match(js,/visualViewport/);assert.match(js,/aria-expanded/);});

test('Contacto seguro y seguimiento accesibles desde el chat',async()=>{const js=await(await fetch(base+'/js/app.js')).text();const ethics=await(await fetch(base+'/js/ethics.js')).text();assert.match(ethics,/https:\/\/wa\.me\/573013264211/);assert.match(js,/appendFollowup/);assert.match(js,/Explorar secciones de MedAI/);assert.match(js,/noopener noreferrer/);assert.match(js,/\['EMERGENCIA','CONTACTO_PROFESIONAL'\]/);});
test('Compactación no oscila al cambiar la altura del aviso',async()=>{const js=await(await fetch(base+'/js/composer.js')).text();assert.match(js,/!userChoice&&!compact&&content\.scrollTop>32/);assert.doesNotMatch(js,/visualViewport\?\.addEventListener\('scroll'/);assert.doesNotMatch(js,/window\.scrollY/);const css=await(await fetch(base+'/css/styles.css')).text();assert.match(css,/grid-template-rows:minmax\(0,1fr\) auto/);});

test('Consultas propias en todas las secciones e historial voluntario',async()=>{const js=await(await fetch(base+'/js/app.js')).text();assert.match(js,/Haz tu propia pregunta/);assert.match(js,/queue\(field\.value\)/);assert.match(js,/input\.value=redactPersonalData\(draft\)/);assert.match(js,/recordHistory\(localStorage/);assert.match(js,/historyControl/);assert.equal((await fetch(base+'/js/historyStore.js')).status,200);});

test('Favoritos de consultas disponibles en chat e historial',async()=>{const js=await(await fetch(base+'/js/app.js')).text();assert.match(js,/favoriteQueryButton\(\{question,answer:result.text/);assert.match(js,/favoriteQueryButton\(item\)/);assert.match(js,/readQueryFavorites\(localStorage\)/);assert.match(js,/queryFavorites/);});

test('Documentos para consulta permanecen locales y requieren decisión explícita',async()=>{
 const js=await(await fetch(base+'/js/app.js')).text();
 assert.match(js,/documentPicker\.multiple=true/);assert.match(js,/documentConsent=consentCheck\.checked/);assert.match(js,/shareLink\.hidden=!\(documentConsent&&referralFiles\.length\)/);
 assert.match(js,/adjuntar manualmente los archivos originales/);assert.match(js,/navigator\.share\(\{files:/);assert.match(js,/navigator\.canShare/);assert.match(js,/clearAudio\(\);clearDocuments\(\)/);
 assert.doesNotMatch(js,/api\([^)]*referralFiles/);
});

test('El botón principal abre el selector unificado y separa documentos de audio',async()=>{
    const js=await(await fetch(base+'/js/app.js')).text();
    assert.match(js,/attach\.addEventListener\('click',\(\)=>attachmentPicker\.click\(\)\)/);
    assert.match(js,/selection\.kind==='documents'\)selectDocuments\(files\)/);
    assert.match(js,/selection\.kind==='audio'\)await selectedAudio\(files\[0\]\)/);
    assert.equal((await fetch(base+'/js/attachments.js')).status,200);
});
