import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachmentKind,attachmentSelection,documentSelectionError,ATTACHMENT_ACCEPT,withDemoAccess} from '../public/js/attachments.js';
const file=(name,type='',size=1024)=>({name,type,size});
test('PDF, Word, Excel, imágenes y TXT se preparan como documentos, no audio',()=>{
    const files=[file('examen.PDF','application/pdf'),file('historia.docx'),file('resultados.xlsx'),file('foto.heic'),file('nota.txt','text/plain')];
    assert.equal(attachmentSelection(files).kind,'documents');
    for(const f of files)assert.equal(attachmentKind(f),'document');
    assert.match(ATTACHMENT_ACCEPT,/\.pdf/);assert.match(ATTACHMENT_ACCEPT,/\.docx/);assert.match(ATTACHMENT_ACCEPT,/audio\/\*/);
    assert.equal(attachmentSelection([file('voz.wav','audio/wav')]).kind,'audio');
});
test('No enviar archivos mezclados, ejecutables, vacíos ni mayores al límite',()=>{
    assert.equal(attachmentSelection([file('test.pdf'),file('voz.mp3')]).kind,'invalid');
    assert.equal(attachmentSelection([file('examen.pdf.exe','application/pdf')]).kind,'invalid');
    assert.ok(documentSelectionError([file('examen.pdf','',0)]));
    assert.ok(documentSelectionError([file('examen.pdf','',10*1024*1024+1)]));
    assert.ok(documentSelectionError(Array.from({length:6},()=>file('test.pdf'))));
    assert.equal(attachmentSelection([]).kind,'empty');
});
test('401 abre una nueva solicitud de código, sin persistirlo ni repetir errores de proveedor',async()=>{
    const asks=[],codes=[];let cleared=0;
    const r=await withDemoAccess({remote:true,ask:async retry=>{asks.push(retry);return retry?'correcto':'incorrecto';},clear:()=>cleared++,request:async code=>{codes.push(code);return {status:code==='correcto'?200:401};}});
    assert.equal(r.status,200);assert.deepEqual(asks,[false,true]);assert.deepEqual(codes,['incorrecto','correcto']);assert.equal(cleared,1);
    let calls=0;const failure=await withDemoAccess({remote:true,ask:async()=> 'codigo',clear:()=>{},request:async()=>{calls++;return {status:502};}});
    assert.equal(failure.status,502);assert.equal(calls,1);
});
test('Código rechazado dos veces o cancelación no genera ciclos de reintentos',async()=>{
    let calls=0;await assert.rejects(withDemoAccess({remote:true,ask:async()=> 'codigo',clear:()=>{},request:async()=>{calls++;return {status:401};}}),/Código de acceso incorrecto/);assert.equal(calls,2);
    await assert.rejects(withDemoAccess({remote:true,ask:async()=>'',clear:()=>{},request:async()=>{throw Error('No se debe enviar');}}),/cancelado/);
});
