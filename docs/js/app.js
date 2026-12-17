import { API_BASE } from './api-config.js';
import { DOCUMENT_ACCEPT, ATTACHMENT_ACCEPT, attachmentKind, attachmentSelection, documentSelectionError, withDemoAccess } from './attachments.js';
import { historyPreferences, setHistoryPreference, readHistory, recordHistory, readQueryFavorites, saveQueryFavorite, removeQueryFavorite } from './historyStore.js';
import { prepareAudio, audioMime, audioExtension, sniffAudio, recorderFormats, fetchWithTimeout } from './audio.js';
import { redactPersonalData, localGuidance, safeRevision, POLICY_VERSION, sourceNotice, DISCLOSURE, CONTACT_URL, retrieveEvidence } from './ethics.js';

const $ = id => document.getElementById(id);
const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
};
const button = (text, fn, cls = 'action-button') => {
    const el = node('button', text, cls);
    el.type = 'button';
    el.addEventListener('click', fn);
    return el;
};
const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem('medai:' + key)) ?? fallback; }
    catch { return fallback; }
};
const save = (key, value) => {
    try { localStorage.setItem('medai:' + key, JSON.stringify(value)); return true; }
    catch { return false; }
};
const prefs = () => historyPreferences(localStorage);
const list = key => { const value = read(key, []); return Array.isArray(value) ? value : []; };
// Depurar identificadores detectables de registros antiguos sin transmitirlos.
for(const key of ['history','goals']){
    const items=list(key);
    const cleaned=items.filter(x=>x&&typeof x==='object').map(x=>key==='history'?{...x,question:redactPersonalData(x.question),answer:redactPersonalData(x.answer)}:{...x,text:redactPersonalData(x.text)});
    if(JSON.stringify(cleaned)!==JSON.stringify(items))save(key,cleaned);
}
const id = () => globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random();
const home = document.querySelector('.nav-item[title="Chat"]')?.href ?? './';
const notice = 'No tengo esa información. No dispongo de datos suficientes o fiables para responder con seguridad. Consulta a un profesional de la salud.';
const status = node('p', '', 'app-status');
status.setAttribute('role', 'status');
status.setAttribute('aria-live', 'polite');
const show = (text) => { status.textContent = text; };
const main = $('contenido');
if (main) main.prepend(status);
function applyTheme() {
    const light = prefs().theme === 'Claro';
    document.documentElement.dataset.medaiTheme = light ? 'light' : 'dark';
    document.documentElement.dataset.bsTheme = light ? 'light' : 'dark';
}
applyTheme();
let demoCode='';
function apiBase() {
    if (['localhost','127.0.0.1','[::1]'].includes(location.hostname) && !location.pathname.endsWith('.html')) return location.origin;
    if (API_BASE) {
        const url = new URL(API_BASE);
        if (url.protocol !== 'https:') throw Error('El servidor remoto debe usar HTTPS.');
        return url.href.replace(/\/$/, '');
    }
    return '';
}
async function requestDemoCode(retry=false){
    if(demoCode)return demoCode;
    const dialog=node('dialog',undefined,'demo-access');
    if(typeof dialog.showModal!=='function')throw Error('Actualiza el navegador para ingresar el código de acceso.');
    const label=node('label',retry?'Código rechazado. Introduce el valor de MEDAI_DEMO_ACCESS_CODE de Render (no la API key).':'Código de acceso a la demo (no es la API key de Groq)');
    const field=node('input',undefined,'form-control');field.type='password';field.autocomplete='off';field.required=true;field.minLength=32;field.maxLength=505;field.id='demo-code';label.htmlFor=field.id;
    const form=node('form');form.method='dialog';
    const submit=node('button','Continuar','action-button');submit.type='submit';submit.value='ok';
    const cancel=button('Cancelar',()=>dialog.close('cancel'));
    form.addEventListener('submit',event=>{event.preventDefault();if(field.value.trim().length>=32)dialog.close('ok');else{field.setCustomValidity('Introduce un código de al menos 32 caracteres.');field.reportValidity();}});
    field.addEventListener('input',()=>field.setCustomValidity(''));
    form.append(label,field,submit,cancel);dialog.append(form);document.body.append(dialog);
    return new Promise(resolve=>{dialog.addEventListener('close',()=>{const value=dialog.returnValue==='ok'?field.value.trim():'';field.value='';dialog.remove();demoCode=value;resolve(value);},{once:true});dialog.showModal();field.focus();});
}
async function api(operation, payload, type = 'application/json', extraConsent={}) {
    const base = apiBase();
    if (!base) throw Error('No hay un servidor API configurado.');
    // Render también exige autorización cuando se usa su propia interfaz.
    const remote=!['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname);
    const response = await withDemoAccess({remote,ask:requestDemoCode,clear:()=>{demoCode='';},request:code=>fetchWithTimeout(base + '/api/' + operation, {
        method: 'POST', headers: { 'Content-Type': type, 'X-MedAI-Consent': JSON.stringify({version:POLICY_VERSION,operation,accepted:true,...extraConsent}), ...(remote?{Authorization:'Bearer '+code}:{}) },
        body: type === 'application/json' ? JSON.stringify(payload) : payload,
        cache: 'no-store', redirect: 'error'
    })});
    if (!response.ok) {
        if(response.status===401)throw Error('El servidor rechazó la autorización.');
        if(response.status===429)throw Error('Límite temporal de solicitudes de la demo. Intenta más tarde.');
        const detail = await response.json().catch(()=>({}));
        const messages = { PROVIDER_KEY:'La clave del proveedor no está configurada o fue rechazada.', PROVIDER_QUOTA:'El proveedor alcanzó su límite de uso. Intenta más tarde.', PROVIDER_AUDIO:'El proveedor rechazó el formato o contenido del audio.', PROVIDER_SILENCE:'Whisper detectó probable silencio. Escucha el audio y prueba otro micrófono.', PROVIDER_EMPTY:'El proveedor no devolvió texto. Habla claramente y prueba una grabación más larga.', PROVIDER_TIMEOUT:'El proveedor tardó demasiado en responder.', PROVIDER_UNAVAILABLE:'No se pudo contactar con el proveedor.', PROVIDER_FORBIDDEN:'El proveedor denegó el acceso al modelo.' };
        if(messages[detail.code]) throw Error(messages[detail.code]);
        if (response.status === 503) throw Error('Servicio no configurado o sin aprobación de privacidad. Revisa /api/status y .env.');
        throw Error('No se pudo completar la solicitud (' + response.status + ').');
    }
    return response.json();
}
function localRevision(value) {
    // No modifica palabras, números, dosis, negaciones ni nombres de medicamentos.
    return value.replace(/\r\n?/g, '\n').split('\n')
        .map(line => line.trim().replace(/[ \t]+/g, ' ')).join('\n').trim();
}
function queue(text) {
    if (!text.trim()) { show('Escribe una consulta primero.'); return; }
    if(text.length>12000)return show('La consulta supera 12.000 caracteres.');
    try {
        // Transferencia de un borrador, nunca envío automático ni persistencia en URL.
        sessionStorage.setItem('medai:draft', redactPersonalData(text));
        location.href = home;
    } catch { show('No se pudo transferir el borrador. Copia el texto y abre Chat.'); }
}
function changeHistory(enabled){
    if(enabled&&!prefs().history&&!confirm('¿Guardar las consultas y respuestas de esta demo en este navegador? Pueden contener información sensible; utiliza solo casos ficticios. Puedes desactivar y borrar el historial en cualquier momento.'))return false;
    if(!setHistoryPreference(localStorage,enabled)){show('No se pudo guardar la preferencia de historial.');return false;}
    show(enabled?'Historial activado en este navegador.':'Historial desactivado. No se guardarán consultas nuevas.');return true;
}
function historyControl(onChange=()=>{}){
    const wrap=node('label',undefined,'history-control');const check=node('input');check.type='checkbox';check.checked=prefs().history;
    wrap.append(check,node('span','Guardar consultas en este navegador (opcional)'));
    check.addEventListener('change',()=>{changeHistory(check.checked);check.checked=prefs().history;onChange();});
    window.addEventListener('pageshow',()=>{check.checked=prefs().history;});
    window.addEventListener('storage',()=>{check.checked=prefs().history;onChange();});
    return {wrap,check};
}
function copy(text) {
    return navigator.clipboard?.writeText(text).then(() => show('Texto copiado.'), () => show('No se pudo copiar. Selecciona el texto manualmente.')) ?? Promise.resolve(show('Portapapeles no disponible.'));
}
function download(text, filename) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = node('a'); a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function favoriteQueryButton(item){
    const control=button('Guardar consulta en Favoritos',()=>{
        if(!confirm('¿Guardar esta pregunta y respuesta ficticia en este navegador? Puede contener datos sensibles. Puedes eliminarla desde Favoritos; no se sincroniza entre dispositivos.'))return;
        const result=saveQueryFavorite(localStorage,{...item,id:id(),date:item.date||new Date().toISOString()});
        if(result==='error')return show('No se pudo guardar la consulta.');
        control.textContent='Consulta guardada en Favoritos';control.disabled=true;
        show(result==='exists'?'La consulta ya estaba en Favoritos.':'Consulta guardada en Favoritos.');
    },'small-action');
    return control;
}
function addFavorite(item) {
    // Solo se guardan temas públicos, no síntomas ni conversaciones.
    const favorites = list('favorites');
    if (!favorites.some(x => x.title === item.title && x.page === item.page)) {
        if (!save('favorites', [...favorites, item])) return show('No se pudo guardar el favorito.');
    }
    show('Tema guardado en Favoritos.');
}
function reviseUI() {
    const input = $('consulta');
    if (!input) return;
    const composer = input.closest('.composer-area');
    const send = composer.querySelector('.send-button');
    const mic = composer.querySelector('[aria-label*="micrófono"]');
    const attach = composer.querySelector('.attach-button');
    const tools = node('div', undefined, 'chat-tools');
    const info = node('p', 'Orientación con reglas locales o agentes autorizados sobre fuentes acotadas. Ocultamos correos, celulares y documentos; elimina nombres y otros datos identificables. El envío externo requiere autorización específica. Usa solo consultas ficticias en la demo.', 'muted-copy');
    const review = node('section', undefined, 'content-panel transcript-review');
    review.hidden = true;
    review.append(node('h2','Revisar texto antes de enviar'));
    const originalLabel = node('label','Texto original o transcripción');
    const original = node('textarea',undefined,'form-control'); original.id='transcript-original'; original.readOnly=true; original.rows=3; originalLabel.htmlFor=original.id;
    const editedLabel = node('label','Texto revisado (editable)');
    const edited = node('textarea',undefined,'form-control'); edited.id='transcript-edited'; edited.rows=4; editedLabel.htmlFor=edited.id;
    review.append(originalLabel, original, editedLabel, edited);
    let revisionVersion = 0, busy = false, recorder, stream, recognition, recording = false, starting = false, leaving = false;
    const transcript = (text) => {
        revisionVersion++;
        original.value = text;
        edited.value = redactPersonalData(localRevision(text));
        review.hidden = false;
        edited.focus();
        show('Se ocultaron identificadores detectables. Revisa también nombres, direcciones y otros datos. No se ha enviado ninguna consulta al chat.');
    };
    const revised = button('Mejorar redacción con API', async () => {
        if (busy || recording || recognition) return show('Termina la operación en curso.');
        if (!edited.value.trim()) return show('No hay texto para revisar.');
        const before = redactPersonalData(edited.value);
        edited.value = before;
        if (!confirm('¿Autorizar el envío de este texto revisado al proveedor de corrección? Los patrones detectables de correo, celular y documento se ocultan; elimina otros datos identificables antes de aceptar. No se autoriza entrenamiento ni evaluación.')) return;
        const version = ++revisionVersion;
        revised.disabled = true;
        try {
            const r = await api('revise',{text: before});
            if (version === revisionVersion && edited.value === before && typeof r.text === 'string' && r.text.trim()) {
                const corrected = redactPersonalData(r.text);
                if(!safeRevision(before,corrected))throw Error('La revisión cambió números o negaciones. Se conservó el texto anterior.');
                edited.value = corrected; show('Texto generado con IA. Compara con el original y verifica que no cambie el significado.');
            }
        } catch(e) { show(e.message + ' Puedes editar el texto manualmente.'); }
        finally { revised.disabled = false; }
    });
    review.append(revised, button('Usar texto revisado', () => {
        if (!edited.value.trim()) return show('El texto está vacío.');
        revisionVersion++;
        input.value = redactPersonalData(edited.value); input.dispatchEvent(new Event('input'));
        review.hidden = true; original.value = ''; edited.value = ''; input.focus();
        show('Texto preparado. Pulsa Enviar cuando estés listo.');
    }), button('Descartar', () => { revisionVersion++; review.hidden=true; original.value=''; edited.value=''; show('Revisión descartada.'); }));
    const chatLog = node('section',undefined,'chat-log');
    chatLog.setAttribute('aria-label','Conversación'); chatLog.setAttribute('aria-live','polite');
    const content = main.querySelector('.main-content');
    content?.append(chatLog);
    const audioPreview=node('section',undefined,'content-panel');audioPreview.hidden=true;
    const player=node('audio',undefined,'audio-player');player.controls=true;player.preload='metadata';player.setAttribute('playsinline','');
    const audioDetail=node('p','','muted-copy');
    let pendingAudio=null,previewUrl='',previewVersion=0;
    function clearAudio(){previewVersion++;player.pause();player.removeAttribute('src');player.load();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl='';pendingAudio=null;audioPreview.hidden=true;}
    const sendAudio=button('Transcribir audio',async()=>{if(!pendingAudio)return;await transcribe(pendingAudio);});
    audioPreview.append(node('h2','Escuchar grabación antes de transcribir'),audioDetail,player,sendAudio,button('Descartar audio',()=>{if(!busy)clearAudio();}));
    content?.append(audioPreview);
    async function previewAudio(blob){
        if(busy||recording||starting||recognition||leaving)return show('Termina primero la operación de audio.');
        if(!blob.size||blob.size>10*1024*1024)return show('El audio está vacío o supera 10 MB.');
        clearAudio();const version=previewVersion;busy=true;sendAudio.disabled=true;show('Comprobando grabación…');
        let prepared=null;
        try{prepared=await prepareAudio(blob);}catch{/* Algunos navegadores no decodifican todos los contenedores. */}
        finally{busy=false;}
        if(version!==previewVersion||leaving)return;
        const stats=prepared?.stats;
        pendingAudio=prepared?.blob.size<=10*1024*1024?prepared.blob:blob;
        previewUrl=URL.createObjectURL(pendingAudio);player.src=previewUrl;audioPreview.hidden=false;
        const weak=stats&&(stats.peak<0.005||stats.rms<0.0005);
        const short=stats&&stats.seconds<0.8;
        sendAudio.disabled=!!(weak||short);
        audioDetail.textContent=stats?stats.seconds.toFixed(1)+' s · nivel de señal '+(stats.peak*100).toFixed(1)+'% · '+(pendingAudio.type==='audio/wav'?'WAV mono':'audio original'):'No se pudo medir el audio en este navegador. Escúchalo antes de enviar.';
        show(weak?'La grabación está casi en silencio. Comprueba el micrófono y vuelve a grabar.':short?'Grabación demasiado corta. Habla unos segundos y vuelve a grabar.':'Escucha la grabación. Si contiene tu frase completa, pulsa Transcribir audio. Aún no se envió nada.');
        audioPreview.scrollIntoView({block:'nearest'});
    }
    const audioFile = node('input'); audioFile.type='file'; audioFile.accept='audio/*,.webm,.mp4,.m4a,.mp3,.mpeg,.mpga,.wav,.ogg,.oga,.opus,.flac,.aac,.txt,text/plain'; audioFile.hidden=true;
    const documentPicker=node('input');documentPicker.type='file';documentPicker.accept=DOCUMENT_ACCEPT;documentPicker.multiple=true;documentPicker.hidden=true;
    const attachmentPicker=node('input');attachmentPicker.type='file';attachmentPicker.accept=ATTACHMENT_ACCEPT;attachmentPicker.multiple=true;attachmentPicker.hidden=true;
    // Solo selección local en memoria; no leer, subir, analizar ni persistir documentos.
    let referralFiles=[],documentConsent=false;
    const documentPanel=node('section',undefined,'content-panel document-referral');documentPanel.hidden=true;
    const documentList=node('div',undefined,'saved-items');const documentState=node('p','','muted-copy');
    const consentLabel=node('label',undefined,'history-control');const consentCheck=node('input');consentCheck.type='checkbox';
    consentLabel.append(consentCheck,node('span','Deseo preparar los documentos seleccionados para que un profesional verificado pueda revisarlos durante mi consulta.'));
    const shareLink=node('a','Abrir WhatsApp para coordinar la revisión','action-link contact-whatsapp');shareLink.target='_blank';shareLink.rel='noopener noreferrer';shareLink.hidden=true;
    const shareFiles=button('Compartir archivos seleccionados',async()=>{
        if(!documentConsent||!referralFiles.length)return;
        // El sistema operativo deja al usuario elegir la aplicación y destinatario.
        if(!navigator.share||!navigator.canShare?.({files:referralFiles}))return show('Esta opción no está disponible aquí. Abre WhatsApp y adjunta los archivos originales manualmente.');
        if(!confirm('Comparte únicamente archivos ficticios en esta demo. Elige un destinatario cuya identidad y autorización hayas verificado. MedAI no puede comprobar a quién se entregan los archivos. ¿Continuar al selector del dispositivo?'))return;
        try{await navigator.share({files:[...referralFiles]});show('El selector del dispositivo finalizó. MedAI no puede verificar el envío ni la recepción.');}
        catch(error){if(error.name!=='AbortError')show('No se pudo compartir. Puedes adjuntar los archivos manualmente.');}
    },'small-action');
    const directLink=node('a','Contactar sin documentos','small-action');directLink.href=CONTACT_URL;directLink.target='_blank';directLink.rel='noopener noreferrer';
    function refreshDocuments(){
        documentList.replaceChildren();
        referralFiles.forEach((file,index)=>{const row=node('div',undefined,'saved-row');row.append(node('span',file.name+' · '+(file.size/1024/1024).toFixed(2)+' MB'),button('Quitar',()=>{referralFiles.splice(index,1);documentConsent=false;refreshDocuments();},'small-action'));documentList.append(row);});
        consentCheck.checked=documentConsent;consentCheck.disabled=!referralFiles.length;
        shareLink.hidden=!(documentConsent&&referralFiles.length);
        shareFiles.hidden=!(documentConsent&&referralFiles.length&&navigator.share&&navigator.canShare?.({files:referralFiles}));
        // El texto prellenado es genérico: no incluye nombres, documentos, diagnóstico ni consulta.
        shareLink.href=CONTACT_URL+'?text='+encodeURIComponent('Hola, deseo coordinar una consulta y conocer el canal autorizado para compartir documentos con el profesional.');
        documentState.textContent=referralFiles.length?referralFiles.length+' documento(s) seleccionados localmente. Ninguno ha sido enviado.':'No hay documentos seleccionados.';
    }
    function clearDocuments(){referralFiles=[];documentConsent=false;documentPicker.value='';attachmentPicker.value='';refreshDocuments();documentPanel.hidden=true;}
    consentCheck.addEventListener('change',()=>{documentConsent=consentCheck.checked&&referralFiles.length>0;refreshDocuments();});
    function revealDocumentPanel(){
        documentPanel.hidden=false;refreshDocuments();
        if(content)content.scrollTop+=documentPanel.getBoundingClientRect().top-content.getBoundingClientRect().top;
    }
    function selectDocuments(files){
        if(!files.length)return;
        const error=documentSelectionError(files);
        if(error)return show(error);
        // Una selección nueva requiere autorización nueva; no acumular archivos ocultos.
        referralFiles=[...files];documentConsent=false;revealDocumentPanel();
        show('Documentos preparados localmente. Decide si deseas compartirlos con el profesional.');
    }
    documentPicker.addEventListener('change',()=>{
        const files=[...documentPicker.files];documentPicker.value='';selectDocuments(files);
    });
    function prepareDocuments(){if(busy||recording||starting||recognition)return show('Termina la operación actual antes de seleccionar documentos.');revealDocumentPanel();documentPicker.click();}
    documentPanel.append(node('h2','Documentos para consulta profesional'),node('p','¿Quieres que un profesional tenga en cuenta los documentos seleccionados? Selecciona únicamente archivos ficticios para esta demo. MedAI no asigna médicos ni transmite archivos a la IA o a WhatsApp automáticamente.','section-description'),documentList,documentState,consentLabel,shareLink,shareFiles,directLink,node('p','Verifica la identidad del destinatario y el canal autorizado antes de compartir. En WhatsApp puedes adjuntar manualmente los archivos originales. Si tu dispositivo lo permite, también puedes abrir el selector de aplicaciones para compartirlos con un destinatario que elijas. No se confirma una cita ni la recepción. Si es una urgencia, no esperes por WhatsApp.','muted-copy'),button('Seleccionar documentos',prepareDocuments,'small-action'),button('Descartar documentos',clearDocuments,'small-action'));
    content?.append(documentPanel);
    const nativeFile=node('input');nativeFile.type='file';nativeFile.accept='audio/*';nativeFile.setAttribute('capture','user');nativeFile.hidden=true;
    async function transcribe(blob) {
        if (busy || recording || starting || recognition || leaving) return show('Termina primero la operación de audio.');
        if (blob.size === 0 || blob.size > 10*1024*1024) return show('El audio debe tener entre 1 byte y 10 MB.');
        busy=true; send.disabled=true; mic.disabled=true; attach.disabled=true; record.disabled=true; localDictation.disabled=true; sendAudio.disabled=true;
        try {
            if (!await checkTranscription() || leaving) return;
            if (!confirm('El audio original puede contener tu voz y datos de salud. No puede anonimizarse completamente antes de transcribirlo. Solo un proveedor autorizado para audio y sin entrenamiento/evaluación podrá procesarlo. ¿Autorizas este envío específico?')) return;
            show('Transcribiendo audio con el proveedor configurado…');
            const mime = audioMime(blob.type)||sniffAudio(new Uint8Array(await blob.slice(0,64).arrayBuffer()));
            if(!mime||!audioExtension(mime))throw Error('Formato de audio no reconocido o no admitido sin conversión. Usa WAV, MP3, M4A, MP4, OGG o WebM.');
            const r = await api('transcribe',blob,mime);
            if (typeof r.text !== 'string' || !r.text.trim()) throw Error('No se recibió una transcripción utilizable.');
            if(leaving)return;
            clearAudio();transcript(redactPersonalData(r.text));
            if(r.qualityWarning)show('Whisper indica posible baja confianza o silencio. Compara la transcripción con lo que dijiste y corrige antes de usarla.');
        } catch(e) { show(e.message + ' Puedes volver a intentar o escribir la consulta.'); }
        finally { busy=false; send.disabled=false; mic.disabled=false; attach.disabled=false; record.disabled=false; localDictation.disabled=false; sendAudio.disabled=false; }
    }
    async function selectedFile(event){
        const picker=event.currentTarget,file=picker.files[0];picker.value='';
        if(!file) return;
        if(picker===audioFile&&file.name.toLowerCase().endsWith('.txt')){
            if(file.size>100000) return show('El archivo de texto supera 100 KB.');
            transcript(await file.text());
        } else if(attachmentKind(file)==='document')selectDocuments([file]);
        else await selectedAudio(file);
    }
    async function selectedAudio(file){
            if(!file.size||file.size>10*1024*1024)return show('El audio está vacío o supera 10 MB.');
            try{const mime=audioMime(file.type,file.name)||sniffAudio(new Uint8Array(await file.slice(0,64).arrayBuffer()));if(!mime)return show('Formato no reconocido. Usa WAV, MP3, M4A, MP4, OGG, FLAC o WebM.');await previewAudio(new Blob([file],{type:mime}));}catch{show('No se pudo leer el archivo.');}
    }
    attachmentPicker.addEventListener('change',async()=>{
        const files=[...attachmentPicker.files];attachmentPicker.value='';
        const selection=attachmentSelection(files);
        if(selection.kind==='documents')selectDocuments(files);
        else if(selection.kind==='audio')await selectedAudio(files[0]);
        else if(selection.kind==='invalid')show(selection.error);
    });
    audioFile.addEventListener('change',selectedFile);nativeFile.addEventListener('change',selectedFile);
    attach.disabled=false; attach.setAttribute('aria-label','Adjuntar documentos, imágenes o audio');
    attach.title='Adjuntar documentos, imágenes o audio';
    attach.addEventListener('click',()=>attachmentPicker.click());
    tools.append(attachmentPicker,audioFile,documentPicker,nativeFile,button('Adjuntar audio o importar TXT al chat',()=>{if(!busy&&!recording&&!starting&&!recognition)audioFile.click();},'small-action'),button('Preparar documentos para el profesional',prepareDocuments,'small-action'),button('Grabar con dispositivo',()=>{if(!busy&&!recording&&!starting&&!recognition)nativeFile.click();},'small-action'),button('Revisar redacción',()=>{if(input.value.trim())transcript(input.value);else show('Escribe un texto primero.');},'small-action'));
    const deviceSelect=node('select',undefined,'form-select');deviceSelect.setAttribute('aria-label','Micrófono de entrada');
    const defaultDevice=node('option','Micrófono predeterminado');defaultDevice.value='';deviceSelect.append(defaultDevice);
    async function refreshDevices(){
        try{const devices=await navigator.mediaDevices.enumerateDevices();const chosen=deviceSelect.value;deviceSelect.replaceChildren(defaultDevice);for(const [i,d] of devices.filter(d=>d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='default').entries()){const opt=node('option',d.label||'Micrófono '+(i+1));opt.value=d.deviceId;deviceSelect.append(opt);}if([...deviceSelect.options].some(o=>o.value===chosen))deviceSelect.value=chosen;}catch{}
    }
    tools.append(deviceSelect);refreshDevices();navigator.mediaDevices?.addEventListener?.('devicechange',refreshDevices);
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    mic.disabled=false; mic.setAttribute('aria-label','Grabar o detener audio para transcripción'); mic.title='Grabar audio para transcripción';
    const localDictation = button('Dictado local',()=>{
        if (recognition) {recognition.stop();return;}
        if (busy || recording || starting) return show('Termina primero la operación de audio.');
        if (!Speech) return show('Este navegador no admite dictado directo. Usa Grabar audio o adjunta un archivo.');
        // Sin reconocimiento local comprobable, no enviar voz a servicios del navegador.
        if (!('processLocally' in Speech.prototype)) return show('Dictado externo deshabilitado por privacidad. Usa texto o transcripción autorizada.');
        if (!confirm('¿Autorizar dictado exclusivamente local? No compartas información identificable.')) return;
        let finalText='', interim='', speechError='';
        recognition=new Speech(); recognition.processLocally=true; recognition.lang='es-CO'; recognition.continuous=true; recognition.interimResults=true;
        recognition.onresult=e=>{
            interim='';
            for(let i=e.resultIndex;i<e.results.length;i++){
                const part=e.results[i][0].transcript;
                if(e.results[i].isFinal)finalText+=part+' ';else interim+=part;
            }
            show('Dictando… '+interim);
        };
        recognition.onerror=e=>{speechError=e.error;show('Dictado local: '+speechError);};
        recognition.onend=()=>{ recognition=null; localDictation.textContent='Dictado local'; if(leaving)return; if(finalText.trim())transcript(finalText.trim());else show(speechError?'Dictado local no disponible: '+speechError+'. Usa Grabar audio con la API.':'El dictado local no reconoció palabras. Usa Grabar audio con la API.'); };
        try { recognition.start(); localDictation.textContent='Detener dictado local'; show('Escuchando localmente. Pulsa Detener dictado local para terminar.'); }
        catch(e){recognition=null;show('No se pudo iniciar el dictado local.');}
    },'small-action');
    tools.append(localDictation);
    async function checkTranscription(){
        try{
            const base=apiBase();
            if(!base){show('La transcripción externa todavía no está conectada en GitHub Pages. Puedes escuchar la grabación localmente o escribir tu consulta.');return false;}
            const response=await fetchWithTimeout(base+'/api/status',{cache:'no-store'},90000);
            if(!response.ok)throw Error('No se pudo consultar el estado del servidor.');
            const config=await response.json();
            if(config.accessRequired&&!config.accessConfigured){show('El servidor está en línea, pero falta configurar su código privado de acceso. Contacta al administrador de MedAI.');return false;}
            if(!config.transcribe){show('Transcripción deshabilitada. El administrador debe configurar Groq y aprobar el tratamiento de audio en el backend.');return false;}
            return true;
        }catch(e){show('No se pudo verificar el backend: '+e.message);return false;}
    }
    function resetRecording(){
        recording=false; starting=false;
        stream?.getTracks().forEach(t=>t.stop());
        stream=null;
        record.textContent='Grabar audio';
        mic.classList.remove('recording');mic.setAttribute('aria-pressed','false');
        send.disabled=false; mic.disabled=false; attach.disabled=false; record.disabled=false; localDictation.disabled=false;
    }
    async function toggleRecording(){
        if(recording){if(recorder?.state==='recording')recorder.stop();return;}
        if(busy||recognition||starting||leaving)return show('Termina primero la operación en curso.');
        if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){show('Grabación directa no disponible. Usa la grabadora del dispositivo o adjunta un audio.');nativeFile.click();return;}
        starting=true;record.disabled=true;mic.disabled=true;send.disabled=true;attach.disabled=true;localDictation.disabled=true;
        try{
            if(!confirm('¿Permitir grabación local? Podrás decidir después si envías el audio a transcripción.')){resetRecording();return;}
            try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:{ideal:true},noiseSuppression:{ideal:true},autoGainControl:{ideal:true},...(deviceSelect.value?{deviceId:{exact:deviceSelect.value}}:{})}});}catch(e){if(!['OverconstrainedError','TypeError'].includes(e.name))throw e;deviceSelect.value='';stream=await navigator.mediaDevices.getUserMedia({audio:true});}
            refreshDevices();
            if(leaving){resetRecording();return;}
            const chunks=[];let size=0,failed=false;const startedAt=performance.now();
            let capture;
            for(const mimeType of recorderFormats(window.MediaRecorder)){try{capture=new MediaRecorder(stream,mimeType?{mimeType}:undefined);break;}catch{}}
            if(!capture)throw Error('Formato de grabación no compatible');
            recorder=capture;
            capture.ondataavailable=e=>{if(!e.data.size)return;size+=e.data.size;if(size<=10*1024*1024)chunks.push(e.data);if((size>10*1024*1024||performance.now()-startedAt>=300000)&&capture.state==='recording')capture.stop();};
            capture.onerror=()=>{failed=true;resetRecording();show('Error al grabar el audio.');};
            capture.onstop=async()=>{
                if(failed||leaving){resetRecording();return;}
                let blob=new Blob(chunks,{type:capture.mimeType||chunks[0]?.type||''});
                if(blob.size&&!audioMime(blob.type)){const mime=sniffAudio(new Uint8Array(await blob.slice(0,64).arrayBuffer()));if(mime)blob=new Blob([blob],{type:mime});}
                resetRecording();
                if(size>10*1024*1024)return show('Grabación demasiado larga (máximo 10 MB).');
                if(!blob.size)return show('No se capturó audio. Comprueba el permiso y el micrófono.');
                await previewAudio(blob);
            };
            capture.start(250);starting=false;recording=true;record.disabled=false;mic.disabled=false;
            record.textContent='Detener grabación';mic.classList.add('recording');mic.setAttribute('aria-pressed','true');
            show('Grabando audio… habla y pulsa el micrófono otra vez para terminar. Mantén esta página abierta.');
        }catch(e){resetRecording();show(e.name==='NotAllowedError'?'Permiso de micrófono denegado. Revisa los permisos del navegador.':e.name==='NotFoundError'?'No se encontró un micrófono.':'No se pudo grabar directamente. Usa Grabar con dispositivo o adjunta un archivo.');}
    }
    const record=button('Grabar audio',toggleRecording,'small-action');
    mic.setAttribute('aria-pressed','false');mic.addEventListener('click',toggleRecording);
    tools.append(record);
    const chatStatus=node('p','','app-status');chatStatus.setAttribute('role','status');
    const history=historyControl();
    // Visible sin abrir Configuración. La decisión sigue siendo voluntaria.
    composer.append(history.wrap);
    // Mantener el estado de voz y errores junto a la barra persistente.
    composer.prepend(status);
    const options=node('details',undefined,'chat-options');options.append(node('summary','Opciones de archivos, audio y privacidad'),tools,info);
    composer.querySelector('.composer').after(options,chatStatus);
    content?.append(review);
    // Los enlaces se derivan de la navegación real, compatibles con Pages y Render.
    const sectionNames=['Síntomas','Salud y bienestar','Medicamentos','Prevención','Hábitos saludables','Educación en salud','Orientación general','Ayuda','Soporte técnico'];
    const sectionPaths={
        'Síntomas':'sintomas','Salud y bienestar':'bienestar','Medicamentos':'medicamentos','Prevención':'prevencion',
        'Hábitos saludables':'habitos','Educación en salud':'educacion','Orientación general':'orientacion','Ayuda':'ayuda','Soporte técnico':'soporte'
    };
    const sectionLinks=()=>{
        const links=[...document.querySelectorAll('.nav-item[href], .shortcuts a[href]')];
        return sectionNames.flatMap(label=>{
            const path=sectionPaths[label];
            const link=links.find(el=>new URL(el.href).pathname.replace(/\/$/,'').split('/').pop().replace(/\.html$/,'')===path);
            return link?[{label,href:link.href}]:[];
        });
    };
    function contactLink(){
        const link=node('a','Contactar por WhatsApp','action-link contact-whatsapp');
        link.href=CONTACT_URL;link.target='_blank';link.rel='noopener noreferrer';
        link.addEventListener('click',event=>{if(referralFiles.length){event.preventDefault();revealDocumentPanel();show('Elige si deseas coordinar la consulta con documentos o sin ellos.');}});
        return link;
    }
    let activeFollowup;
    function appendFollowup(item,metadata,question){
        if(activeFollowup){activeFollowup.querySelectorAll('button').forEach(b=>b.disabled=true);}
        if(metadata.rule==='EMERGENCIA')return;
        const panel=node('section',undefined,'chat-followup');panel.setAttribute('aria-label','Opciones para continuar');
        const referral=metadata.rule==='CONTACTO_PROFESIONAL';
        panel.append(node('p',referral?'¿Cómo prefieres continuar?':'¿Necesitas consultar con un profesional?','followup-title'));
        const choices=node('div',undefined,'followup-actions');
        choices.append(contactLink(),button('Preparar documentos para la consulta',prepareDocuments,'small-action followup-button'));
        if(!referral){
            const ask=button('Presento síntomas',()=>{
                choices.querySelectorAll('button').forEach(b=>b.disabled=true);
                bubble('Tú','Presento síntomas.');
                const next=bubble('MedAI','¿Presentas alguno de los síntomas mencionados o deseas orientación sobre otros? Puedes consultar la sección de síntomas o contactar a un profesional. No compartas datos identificables. Si tienes una urgencia, busca atención inmediata.');
                appendNavigation(next,['Síntomas','Orientación general'],true);
            },'small-action followup-button');
            const more=button('Solo busco información',()=>{
                choices.querySelectorAll('button').forEach(b=>b.disabled=true);
                bubble('Tú','Solo busco información.');
                const next=bubble('MedAI','¿Sobre qué tema te gustaría saber más? Puedes elegir una sección o escribir otra pregunta.');
                appendNavigation(next,sectionNames,false);
            },'small-action followup-button');
            choices.append(ask,more);
            if(retrieveEvidence(question)?.topic){
                choices.append(button('Quiero conocer los síntomas',()=>{
                    const topicLabels={hypertension:'hipertensión',diabetes:'diabetes',anxiety:'ansiedad',sleep:'problemas de sueño',antibiotics:'uso de antibióticos',asthma:'asma',anemia:'anemia'};
                    const topic=topicLabels[retrieveEvidence(question)?.topic];
                    if(!topic)return;
                    if(busy||recording||starting||recognition||!review.hidden||!audioPreview.hidden){show('Termina la operación actual antes de continuar.');return;}
                    if(input.value.trim()){show('Ya tienes una consulta escrita. Envíala o bórrala antes de continuar.');return;}
                    input.value='¿Cuáles son los síntomas relacionados con '+topic+'?';input.dispatchEvent(new Event('input'));input.focus();
                    show('Pregunta preparada. Revísala y pulsa Enviar.');
                },'small-action followup-button'));
            }
        }else{
            choices.append(button('Tengo síntomas',()=>{
                choices.querySelectorAll('button').forEach(b=>b.disabled=true);
                const next=bubble('MedAI','Puedes revisar información general sobre síntomas o contactar al canal de MedAI. Si presentas una urgencia, busca atención inmediata; no esperes por WhatsApp.');
                appendNavigation(next,['Síntomas','Orientación general'],true);
            },'small-action followup-button'));
        }
        panel.append(choices,node('p','WhatsApp es un canal de contacto externo, no un servicio de urgencias. No se enviará tu consulta automáticamente. No compartas información sensible sin verificar al destinatario.','muted-copy followup-privacy'));
        appendNavigation(panel,sectionNames,false);
        item.append(panel);activeFollowup=panel;
    }
    function appendNavigation(container,names,includeContact){
        const details=node('details',undefined,'followup-navigation');details.open=true;
        details.append(node('summary','Explorar secciones de MedAI'));
        const links=node('div',undefined,'followup-actions');
        for(const s of sectionLinks().filter(x=>names.includes(x.label))){
            const link=node('a',s.label,'small-action followup-button');link.href=s.href;links.append(link);
        }
        if(includeContact)links.append(contactLink());
        details.append(links);container.append(details);
    }
    function bubble(role,text,metadata){
        const item=node('article',undefined,'assistant-message '+(role==='Tú'?'user-message':''));
        item.append(node('strong',role),node('p',text));
        if(metadata){
            const details=node('details',undefined,'answer-details');details.append(node('summary','Fuentes y detalles de la respuesta'));
            details.append(node('p',metadata.disclosure,'muted-copy'),node('p','Regla aplicada: '+metadata.rule,'muted-copy'));
            if(metadata.rule==='CONTACTO_PROFESIONAL')details.append(node('p','Contacto configurado por MedAI; no se ha consultado evidencia clínica.','muted-copy'));
            else details.append(node('p',sourceNotice(metadata.sources),'muted-copy'));
            if(Array.isArray(metadata.models)&&metadata.models.length)details.append(node('p','Modelos: '+metadata.models.map(m=>m.agent+' — '+m.model).join(' · '),'muted-copy'));
            for(const [index,source] of metadata.sources.entries()){const link=node('a','['+(index+1)+'] '+source.name,'text-link');link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';details.append(link,node('br'));}
            if(metadata.sources.length)details.open=true;
            item.append(details);
        }
        chatLog.append(item);
        // Desplazar solo el panel, sin scrollIntoView sobre el documento ni animaciones.
        if(content)content.scrollTop=content.scrollHeight;
        return item;
    }
    send.disabled=false;send.setAttribute('aria-label','Enviar consulta');send.title='Enviar consulta';
    async function submit(){
        if(busy)return show('Ya hay una consulta en proceso.');
        if(recording||starting||recognition||!review.hidden||!audioPreview.hidden)return show('Termina la revisión o grabación antes de enviar.');
        const originalQuestion=input.value.trim();
        if(!originalQuestion)return show('Escribe una consulta.');
        if(originalQuestion.length>12000)return show('La consulta supera 12.000 caracteres.');
        const question=redactPersonalData(originalQuestion);
        if(question!==originalQuestion){
            input.value=question;input.dispatchEvent(new Event('input'));
            return show('Se ocultaron correos, celulares o documentos detectados. Revisa otros datos personales y pulsa Enviar nuevamente.');
        }
        if(!prefs().historyChoice){
            const enabled=confirm('¿Quieres guardar tus consultas y respuestas ficticias en el historial de este navegador? Aceptar guarda localmente; Cancelar continúa sin guardar. Puedes cambiarlo después.');
            if(!setHistoryPreference(localStorage,enabled))show('No se pudo guardar la preferencia de historial.');
            history.check.checked=prefs().history;
        }
        let result=localGuidance(question);
        composer.closest('.main-panel')?.classList.add('has-conversation');
        show('');
        busy=true;send.disabled=true;mic.disabled=true;attach.disabled=true;record.disabled=true;localDictation.disabled=true;
        bubble('Tú',question);
        const pending=bubble('MedAI','Procesando consulta…');
        pending.setAttribute('aria-busy','true');
        input.value='';input.dispatchEvent(new Event('input'));
        try{
            if(apiBase()&&!['EMERGENCIA','CONTACTO_PROFESIONAL'].includes(result.rule)&&!result.domains.some(d=>d!=='salud')){
                show('Comprobando disponibilidad de agentes…');
                const response=await fetchWithTimeout(apiBase()+'/api/status',{cache:'no-store'},25000);
                if(response.ok){
                    const config=await response.json(),providers=Array.isArray(config.agentProviders)?config.agentProviders.filter(x=>['Groq','Mistral','OpenRouter'].includes(x)):[];
                    if(config.accessRequired&&!config.accessConfigured)show('Servidor en línea: falta configurar el acceso privado. Se usará orientación local.');
                    const models=Array.isArray(config.agentModels)?config.agentModels.filter(x=>providers.includes(x.provider)&&typeof x.model==='string'):[];
                    const targets=models.length?models.map(x=>x.provider+' ('+x.model+')').join(', '):providers.join(' y ');
                    if(config.chatMode==='agents'&&providers.length&&confirm('¿Autorizar el envío de esta consulta ficticia, sin datos identificables, a '+targets+' para selección y verificación de evidencia? Revisa el texto antes de aceptar. Si rechazas, se responderá localmente.')){
                        show('Agentes buscando y verificando evidencia…');
                        const remote=await api('chat',{message:question},'application/json',{agents:true,agentProviders:providers});
                        if(remote&&typeof remote.text==='string'&&Array.isArray(remote.sources)&&typeof remote.disclosure==='string')result=remote;
                    }
                }
            }
        }catch(err){show('Agentes no disponibles: '+err.message+'. Se usó la orientación local.');}
        finally{busy=false;send.disabled=false;mic.disabled=false;attach.disabled=false;record.disabled=false;localDictation.disabled=false;}
        pending.remove();
        if(leaving)return;
        const agentMessages={PROVIDER_KEY:'El proveedor rechazó su credencial.',PROVIDER_QUOTA:'El proveedor alcanzó su cuota o límite de uso.',PROVIDER_FORBIDDEN:'El proveedor no autorizó el modelo.',PROVIDER_MODEL:'El modelo no está disponible o no acepta la configuración.',PROVIDER_TIMEOUT:'El proveedor agotó el tiempo de espera.',PROVIDER_FORMAT:'El proveedor devolvió una respuesta no válida.',PROVIDER_EMPTY:'El proveedor no devolvió contenido.',PROVIDER_UNAVAILABLE:'No se pudo conectar al proveedor.',INSUFFICIENT_EVIDENCE:'Los agentes no encontraron evidencia suficiente.'};
        if(result.generatedBy==='agents')show('');else if(agentMessages[result.agentStatus])show(agentMessages[result.agentStatus]+' Se presenta orientación de respaldo.');else if(status.textContent.startsWith('Comprobando')||status.textContent.startsWith('Agentes buscando'))show('Se usó orientación local o respaldo de seguridad.');
        const answer=bubble('MedAI',result.text,result);
        if(!result.domains.some(d=>d!=='salud'))appendFollowup(answer,result,question);
        answer.append(favoriteQueryButton({question,answer:result.text,disclosure:result.disclosure,sources:result.sources}));
        const saved=recordHistory(localStorage,{id:id(),question,answer:result.text,date:new Date().toISOString(),rule:result.rule,sources:result.sources,disclosure:result.disclosure,generatedBy:result.generatedBy});
        if(saved==='error')show('No se pudo guardar el historial.');
        if(saved==='saved')answer.append(node('p','Guardado en Historial.','muted-copy history-saved'));
        chatStatus.textContent=result.rule==='CONTACTO_PROFESIONAL'?'Canal de contacto disponible.':result.generatedBy==='agents'?'Respuesta con selección y verificación de agentes.':'Orientación mediante reglas locales o respaldo de seguridad.';
    }
    send.addEventListener('click',submit);
    input.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();submit();}});
    try{const draft=sessionStorage.getItem('medai:draft');if(draft){sessionStorage.removeItem('medai:draft');input.value=redactPersonalData(draft);input.dispatchEvent(new Event('input'));input.focus();show('Consulta preparada. Puedes editarla y pulsar Enviar.');}}catch{}
    window.addEventListener('pagehide',()=>{leaving=true;clearAudio();clearDocuments();recognition?.abort();if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());});
    window.addEventListener('pageshow',()=>{leaving=false;});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&recording&&recorder?.state==='recording')recorder.stop();});
}
function activate(id, handler, text) {
    const el=$(id); if(!el)return;
    const section=el.closest('.content-panel');
    section.querySelectorAll('input,textarea,select').forEach(e=>e.disabled=false);
    section.querySelector('.demo-label')?.remove();
    const desc=section.querySelector('.section-description');if(desc)desc.textContent='Completa los campos y revisa la consulta antes de enviarla.';
    const action=section.querySelector('.action-button');if(action){action.disabled=false;action.textContent=text;action.addEventListener('click',handler);}
}
const v=id=>$(id)?.value?.trim()??'';
function sections(){
    // Consultas propias disponibles en todas las secciones de información.
    const page=location.pathname.replace(/\/$/,'').split('/').pop().replace(/\.html$/,'');
    const examples={prevencion:'¿Qué chequeos de salud se suelen realizar en adultos?',bienestar:'¿Cómo influye el estrés en el descanso?',habitos:'¿Por qué es importante la actividad física?',educacion:'¿Cómo funciona el sistema inmunitario?',medicamentos:'¿Qué diferencia hay entre un analgésico y un antibiótico?',sintomas:'¿Qué puede significar un dolor de cabeza en general?',orientacion:'¿Qué información debo preparar para una consulta médica?'};
    if(Object.hasOwn(examples,page)){
        const panel=node('section',undefined,'content-panel free-question');
        panel.append(node('h2','Haz tu propia pregunta'),node('p','Escribe una consulta relacionada con esta sección. Se abrirá el chat con tu texto editable y podrás enviarlo a los agentes autorizados. Utiliza información ficticia.','section-description'));
        const label=node('label','Tu pregunta');label.htmlFor='section-question';
        const field=node('textarea',undefined,'form-control');field.id='section-question';field.rows=3;field.maxLength=12000;field.placeholder=examples[page];
        panel.append(label,field,button('Abrir consulta en Chat',()=>queue(field.value),'action-button'));
        field.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();queue(field.value);}});
        document.querySelector('.page-heading')?.after(panel);
    }
    activate('sintoma',()=>{if(!v('sintoma'))return show('Describe lo que sientes.');queue('Síntomas: '+v('sintoma')+'\nDuración: '+v('duracion')+'\nIntensidad: '+v('intensidad')+'\nSolicito orientación general, no un diagnóstico.');},'Preparar consulta');
    activate('medicamento',()=>{if(!v('medicamento'))return show('Escribe el nombre del medicamento.');queue('Información general y precauciones del medicamento '+v('medicamento')+'. No indicar cambios de tratamiento ni dosis personalizadas.');},'Consultar medicamento');
    activate('pregunta',()=>{if(!v('pregunta'))return show('Escribe tu pregunta.');queue('Tema: '+v('tema-consulta')+'\n'+v('pregunta'));},'Preparar orientación');
    document.querySelectorAll('.topic-card').forEach(card=>{
        const title=card.querySelector('h3')?.textContent;if(!title)return;
        const body=card.querySelector('div');if(!body)return;
        body.append(button('Consultar',()=>queue('Quiero información general y fuentes fiables sobre '+title+'.'),'small-action'),
            button('Guardar tema',()=>addFavorite({title,page:location.pathname}),'small-action'));
    });
    if(document.querySelector('.topic-card')){
        document.querySelectorAll('.content-panel .section-description').forEach(el=>{if(/futura biblioteca|futura versión|futuras consultas|aún no está conectada|podrá incluir/.test(el.textContent))el.textContent='Explora los temas y prepara una consulta o revisa una fuente de información fiable.';});
        const link=node('a','Biblioteca de salud de MedlinePlus (fuente externa)','text-link');
        link.href='https://medlineplus.gov/spanish/';link.target='_blank';link.rel='noopener noreferrer';
        document.querySelector('.topic-card').closest('.content-panel').append(link);
    }
    if($('objetivo')){
        const section=$('objetivo').closest('.content-panel'), output=node('div',undefined,'saved-items');
        section.append(output);
        function render(){output.replaceChildren();for(const goal of list('goals')){
            const row=node('div',undefined,'saved-row');const check=node('input');check.type='checkbox';check.checked=!!goal.done;check.setAttribute('aria-label','Marcar objetivo como completado');
            check.addEventListener('change',()=>{if(save('goals',list('goals').map(x=>x.id===goal.id?{...x,done:check.checked}:x)))render();else show('No se pudo guardar.');});
            row.append(check,node('span',goal.text),button('Eliminar',()=>{if(save('goals',list('goals').filter(x=>x.id!==goal.id)))render();},'small-action'));output.append(row);
        }if(!output.children.length)output.append(node('p','No hay objetivos guardados.','muted-copy'));}
        activate('objetivo',()=>{const text=redactPersonalData(v('objetivo'));if(!text)return show('Escribe un objetivo.');if(text.length>200)return show('Máximo 200 caracteres.');if(save('goals',[...list('goals'),{id:id(),text,done:false}])){$('objetivo').value='';render();show('Objetivo guardado localmente.');}else show('No se pudo guardar.');},'Guardar objetivo');
        section.querySelector('.section-description').textContent='Los objetivos se guardan en este navegador. Evita datos médicos sensibles.';render();
    }
    if($('buscar')){
        const heading=document.querySelector('.page-heading p');if(heading)heading.textContent='Busca y revisa las conversaciones guardadas con tu autorización.';
        const section=$('buscar').closest('.content-panel');section.querySelector('.empty-state')?.remove();section.querySelector('.demo-label')?.remove();$('buscar').disabled=false;
        section.querySelector('.section-description').textContent='Historial local opcional: solo en este navegador y dirección web. No se comparte entre dispositivos. Las consultas anteriores a la activación no pueden recuperarse.';
        const output=node('div',undefined,'saved-items');
        const control=historyControl(()=>render());section.append(control.wrap,button('Borrar historial',()=>{if(confirm('¿Eliminar todas las consultas guardadas en este navegador? No se borrarán tus favoritos.')){if(save('history',[])){render();show('Historial eliminado.');}else show('No se pudo borrar el historial.');}},'small-action'),output);
        function render(){output.replaceChildren();const q=v('buscar').toLocaleLowerCase('es');
            for(const item of readHistory(localStorage).filter(x=>(x.question+' '+x.answer).toLocaleLowerCase('es').includes(q))){
                const card=node('details',undefined,'saved-row');card.append(node('summary',item.question.slice(0,120)),node('p',item.date?new Date(item.date).toLocaleString('es-CO'):'Fecha no registrada','muted-copy'),node('p',item.question),node('p',item.answer),node('p',item.disclosure||'Respuesta anterior: no se verificaron sus fuentes.','muted-copy'),node('p','Regla: '+(item.rule||'no registrada')+' · '+sourceNotice(Array.isArray(item.sources)?item.sources:[]),'muted-copy'),button('Copiar respuesta',()=>copy(item.answer+'\n\n'+(item.disclosure||'Respuesta anterior sin fuentes verificadas.')+'\n'+sourceNotice(Array.isArray(item.sources)?item.sources:[])),'small-action'),favoriteQueryButton(item),button('Eliminar',()=>{if(save('history',list('history').filter(x=>x.id!==item.id)))render();},'small-action'));output.append(card);
            }if(!output.children.length)output.append(node('p',q?'No hay conversaciones que coincidan.':prefs().history?'Todavía no hay consultas guardadas. Envía una pregunta desde Chat.':'El historial está desactivado. Actívalo arriba para guardar las próximas consultas.','muted-copy'));}
        $('buscar').addEventListener('input',render);window.addEventListener('pageshow',render);render();
    }
    if(document.querySelector('h1')?.textContent==='Favoritos'){
        const section=document.querySelector('.content-panel');section.querySelector('.empty-state')?.remove();section.querySelector('.section-description').textContent='Temas y consultas guardados voluntariamente en este navegador. Las consultas pueden contener información sensible.';
        const output=node('div',undefined,'saved-items');section.append(output);
        function render(){output.replaceChildren();for(const item of list('favorites')){
            const row=node('div',undefined,'saved-row');row.append(node('strong',item.title),button('Consultar',()=>queue('Quiero información general sobre '+item.title+'.'),'small-action'),button('Eliminar',()=>{if(save('favorites',list('favorites').filter(x=>x.title!==item.title||x.page!==item.page)))render();},'small-action'));output.append(row);
        }
            for(const item of readQueryFavorites(localStorage)){
                const detail=node('details',undefined,'saved-row');detail.append(node('summary','Consulta: '+item.question.slice(0,120)),node('p',item.question),node('p',item.answer),node('p',item.disclosure||'Respuesta anterior: verifica las fuentes.','muted-copy'));
                for(const source of Array.isArray(item.sources)?item.sources:[]){if(!source||typeof source.url!=='string'||!source.url.startsWith('https://'))continue;const link=node('a',source.name,'text-link');link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';detail.append(link,node('br'));}
                detail.append(button('Volver a consultar',()=>queue(item.question),'small-action'),button('Eliminar consulta',()=>{if(removeQueryFavorite(localStorage,item.id))render();else show('No se pudo eliminar la consulta.');},'small-action'));output.append(detail);
            }
            if(!output.children.length)output.append(node('p','Aún no tienes favoritos.','muted-copy'));}render();
    }
    if($('tema')){
        const heading=document.querySelector('.page-heading p');if(heading)heading.textContent='Personaliza la apariencia y decide qué información se guarda localmente.';
        const s=$('tema').closest('.content-panel');s.querySelector('.demo-label')?.remove();s.querySelector('.section-description').textContent='Ajustes locales de apariencia y privacidad.';
        $('tema').disabled=false;$('tema').value=prefs().theme;$('tema').addEventListener('change',()=>{document.documentElement.dataset.medaiTheme=v('tema')==='Claro'?'light':'dark';document.documentElement.dataset.bsTheme=v('tema')==='Claro'?'light':'dark';});
        const field=$('notificaciones').closest('.field');field.querySelector('label').textContent='Guardar historial de consultas en este navegador (opcional)';
        const opt=$('notificaciones');opt.disabled=false;opt.value=prefs().history?'Activadas':'Desactivadas';
        const action=s.querySelector('.action-button');action.disabled=false;action.textContent='Guardar preferencias';
        action.addEventListener('click',()=>{if(opt.value==='Activadas'&&!prefs().history&&!confirm('El historial puede contener datos sensibles y quedará en este dispositivo. ¿Activar?')){opt.value='Desactivadas';return;}if(save('prefs',{...prefs(),theme:v('tema'),history:opt.value==='Activadas',historyChoice:true})){applyTheme();show('Preferencias guardadas.');}else show('No se pudo guardar.');});
        const privacy=s.nextElementSibling;privacy.querySelector('.section-description').textContent='No hay cuentas. Las preferencias, favoritos y objetivos son locales; el historial solo se guarda si lo activas.';
        privacy.querySelector('.muted-copy').textContent='Borra los datos locales si compartes este dispositivo. Los servicios API externos pueden aplicar sus propias políticas.';
        privacy.append(button('Borrar datos locales',()=>{if(confirm('¿Borrar historial, favoritos (temas y consultas), objetivos y preferencias de MedAI?')){try{for(const key of ['prefs','history','goals','favorites','queryFavorites'])localStorage.removeItem('medai:'+key);sessionStorage.removeItem('medai:draft');location.reload();}catch{show('No se pudieron borrar los datos.');}}}));
    }
    if(document.querySelector('h1')?.textContent==='Ayuda'){
        const items=document.querySelectorAll('.faq-list details p');
        if(items.length>=3){items[0].textContent='MedAI ofrece orientación educativa mediante reglas locales y agentes autorizados con documentación de salud. No diagnostica ni prescribe tratamientos.';items[1].textContent='No. MedAI no sustituye una valoración profesional. Busca atención médica ante una emergencia.';items[2].textContent='El historial está desactivado por defecto. Los objetivos y favoritos son locales; los proveedores externos reciben información únicamente al usar sus funciones. Puedes borrar los datos locales en Configuración.';}
    }
    if($('correo-soporte')){
        const form=$('correo-soporte').closest('form');form.querySelector('fieldset').disabled=false;
        $('correo-soporte').required=true;$('mensaje-soporte').required=true;
        $('estado-soporte').textContent='Si no existe una API de soporte, puedes descargar tu solicitud. No se enviará automáticamente.';
        const action=form.querySelector('.action-button');action.disabled=false;action.textContent='Enviar solicitud';
        const payload=()=>({email:v('correo-soporte'),reason:redactPersonalData(v('motivo-soporte')),message:redactPersonalData(v('mensaje-soporte'))});
        const valid=()=>form.reportValidity()&&!!v('mensaje-soporte')&&v('motivo-soporte')!=='Seleccionar motivo';
        form.addEventListener('submit',e=>e.preventDefault());
        action.addEventListener('click',async()=>{if(!valid())return show('Completa correo, motivo y descripción.');if(!confirm('¿Autorizar el envío del correo de contacto y descripción depurada al servicio de soporte (no al modelo de IA)? No incluyas datos de salud. No se autoriza entrenamiento ni evaluación.'))return;action.disabled=true;try{const r=await api('support',payload());if(r.accepted!==true)throw Error('El servicio no confirmó la recepción.');show('Solicitud recibida por soporte.');form.reset();}catch(e){show(e.message+' No se confirmó el envío. Puedes descargar la solicitud.');}finally{action.disabled=false;}});
        form.append(button('Descargar solicitud',()=>{if(!valid())return show('Completa los campos.');const p=payload();download('Correo: '+p.email+'\nMotivo: '+p.reason+'\n\n'+p.message,'medai-soporte.txt');show('Solicitud descargada; no se ha enviado.');}));
    }
}
reviseUI();
sections();
