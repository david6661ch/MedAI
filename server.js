import { createServer } from 'node:http';
import { warmMedicalKnowledge } from './services/medicalKnowledge.js';
import { loadEnvFile } from 'node:process';
import { getProviders } from './services/providerConfig.js';
import { publicMode, accessConfigured, listenHost } from './services/publicAccess.js';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { route } from './routes/pageRoutes.js';

export const server = createServer(async (request, response) => {
    try {
        await route(request, response);
    } catch (error) {
        console.error('Error interno al procesar la solicitud.');
        if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('No se pudo cargar la página.');
    }
});

// Abre el navegador predeterminado sin instalar dependencias adicionales.
function openBrowser(url) {
    const commands = {
        win32: ['rundll32.exe', ['url.dll,FileProtocolHandler', url]],
        darwin: ['open', [url]],
        linux: ['xdg-open', [url]]
    };
    const command = commands[process.platform];
    if (!command) {
        console.log('Abre manualmente: ' + url);
        return;
    }

    const [program, args] = command;
    const child = spawn(program, args, { stdio: 'ignore', windowsHide: true });
    child.on('error', () => console.log('No se pudo abrir el navegador. Accede a ' + url));
    child.on('exit', code => {
        if (code !== 0) console.log('Abre manualmente: ' + url);
    });
    child.unref();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try { loadEnvFile(new URL('./.env', import.meta.url)); }
    catch (error) {
        if (error.code !== 'ENOENT') {
            console.error('No se pudo leer .env. Revisa el formato del archivo.');
            process.exit(1);
        }
    }
    const isPublic=publicMode();
    const port = Number(process.env.PORT || (isPublic?10000:3000));
    const host=listenHost();
    if(isPublic&&!accessConfigured())console.warn('Modo público protegido: solicitudes POST bloqueadas hasta configurar MEDAI_DEMO_ACCESS_CODE (32 caracteres o más).');
    server.requestTimeout=30000;
    server.headersTimeout=15000;
    server.listen(port, host, () => {
        const url = `http://127.0.0.1:${server.address().port}/`;
        console.log(`MedAI escuchando en ${host}:${server.address().port} (${isPublic?'modo público protegido':'modo local'}).`);
        if(!isPublic)console.log(`MedAI disponible en ${url}`);
        console.log((!isPublic||accessConfigured())&&getProviders('transcribe').length ? 'Transcripción: configurada (conexión real aún sin probar).' : 'Transcripción: no habilitada. Ejecuta npm run setup:groq.');
        if(isPublic)warmMedicalKnowledge();
        if (!isPublic && process.argv.includes('--open')) openBrowser(url);
    });
}
