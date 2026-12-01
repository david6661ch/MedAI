// Solo clasificación para seleccionar archivos locales, no validación clínica ni análisis de contenido.
const documents=['pdf','docx','xlsx','odt','rtf','txt','csv','jpg','jpeg','png','webp','heic','heif'];
const audios=['wav','mp3','m4a','mp4','mpeg','mpga','ogg','oga','opus','flac','webm','aac'];
const extension=file=>String(file?.name||'').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]||'';
export const DOCUMENT_ACCEPT=documents.map(ext=>'.'+ext).join(',');
export const ATTACHMENT_ACCEPT=DOCUMENT_ACCEPT+',audio/*,'+audios.map(ext=>'.'+ext).join(',');
export function attachmentKind(file){
    const ext=extension(file);
    if(documents.includes(ext))return 'document';
    if(audios.includes(ext)||(!ext&&String(file?.type||'').startsWith('audio/')))return 'audio';
    return 'unknown';
}
export function documentSelectionError(files){
    if(!files.length)return 'No se seleccionaron documentos.';
    if(files.length>5)return 'Selecciona hasta 5 documentos.';
    for(const file of files){
        if(attachmentKind(file)!=='document')return 'Formato de documento no admitido. Usa PDF, DOCX, XLSX, ODT, RTF, TXT, CSV o imágenes JPG, PNG, WEBP, HEIC/HEIF.';
        if(!Number.isFinite(file.size)||file.size<=0||file.size>10*1024*1024)return 'Cada documento debe tener contenido y pesar como máximo 10 MB.';
    }
    return '';
}
export function attachmentSelection(files){
    if(!files.length)return {kind:'empty'};
    const kinds=files.map(attachmentKind);
    if(kinds.every(k=>k==='document')){
        const error=documentSelectionError(files);
        return error?{kind:'invalid',error}:{kind:'documents'};
    }
    if(kinds.includes('unknown'))return {kind:'invalid',error:'Formato no admitido. Adjunta documentos PDF, Word (.docx), Excel (.xlsx), imágenes o un archivo de audio compatible.'};
    if(kinds.every(k=>k==='audio')&&files.length===1)return {kind:'audio'};
    return {kind:'invalid',error:'Selecciona documentos juntos o un único audio por separado.'};
}
// Solo reintentar un 401 explícito del servidor: ese rechazo ocurre antes de procesar la solicitud.
export async function withDemoAccess({remote,ask,request,clear}){
    if(!remote)return request('');
    for(let attempt=0;attempt<2;attempt++){
        const code=await ask(attempt===1);
        if(!code)throw Error('Envío cancelado.');
        const response=await request(code);
        if(response.status!==401)return response;
        clear();
        if(attempt===1)throw Error('Código de acceso incorrecto. Comprueba MEDAI_DEMO_ACCESS_CODE en Render y vuelve a enviar la consulta.');
    }
}
