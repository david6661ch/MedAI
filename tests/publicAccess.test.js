import {test} from 'node:test';
import assert from 'node:assert/strict';
import {server} from '../server.js';
import {POLICY_VERSION} from '../public/js/ethics.js';
import {validAccess,reserveDemoRequest,publicMode,listenHost} from '../services/publicAccess.js';
test('Demo protege API y conserva consentimiento',async()=>{
    const code='a'.repeat(40);
    assert.equal(validAccess(undefined,{MEDAI_PUBLIC_BACKEND:'true'}),false);
    assert.equal(validAccess('Bearer '+code,{MEDAI_PUBLIC_BACKEND:'true',MEDAI_DEMO_ACCESS_CODE:code}),true);
    const previous={...process.env};
    Object.assign(process.env,{MEDAI_PUBLIC_BACKEND:'true',MEDAI_DEMO_ACCESS_CODE:code,MEDAI_ALLOWED_ORIGINS:'https://david6661ch.github.io'});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const base='http://127.0.0.1:'+server.address().port;
    const post=(authorization,consent=true)=>fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://david6661ch.github.io',...(authorization?{Authorization:authorization}:{}),...(consent?{'X-MedAI-Consent':JSON.stringify({version:POLICY_VERSION,operation:'chat',accepted:true})}:{})},body:JSON.stringify({message:'Prueba'})});
    try{
        assert.equal((await (await fetch(base+'/api/status')).json()).accessRequired,true);
        assert.equal((await post()).status,401);
        assert.equal((await post('Bearer wrong')).status,401);
        assert.equal((await post('Bearer '+code,false)).status,403);
        assert.equal((await post('Bearer '+code)).status,200);
        const preflight=await fetch(base+'/api/transcribe',{method:'OPTIONS',headers:{Origin:'https://david6661ch.github.io','Access-Control-Request-Headers':'authorization,content-type,x-medai-consent'}});
        assert.equal(preflight.status,204);assert.match(preflight.headers.get('access-control-allow-headers'),/Authorization/);
        assert.equal((await fetch(base+'/api/status',{headers:{Origin:'https://otro.example'}})).status,403);
    }finally{for(const k of ['MEDAI_PUBLIC_BACKEND','MEDAI_DEMO_ACCESS_CODE','MEDAI_ALLOWED_ORIGINS']){if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}await new Promise(r=>server.close(r));}
});
test('Límite de concurrencia y presupuesto diario de demo',()=>{
    const date=new Date('2099-01-01T00:00:00Z');const a=reserveDemoRequest(date),b=reserveDemoRequest(date);
    assert.ok(a&&b);assert.equal(reserveDemoRequest(date),null);a();b();
    for(let i=0;i<58;i++){const release=reserveDemoRequest(date);assert.ok(release);release();}
    assert.equal(reserveDemoRequest(date),null);
    const next=reserveDemoRequest(new Date('2099-01-02T00:00:00Z'));assert.ok(next);next();
});

test('Render activa protección y escucha pública incluso sin variable manual',()=>{
    assert.equal(publicMode({RENDER:'true'}),true);
    assert.equal(publicMode({RENDER:'true',MEDAI_PUBLIC_BACKEND:'false'}),true);
    assert.equal(listenHost({RENDER:'true'}),'0.0.0.0');
    assert.equal(listenHost({}),'127.0.0.1');
    assert.equal(validAccess(undefined,{RENDER:'true'}),false);
});
test('Render sin código: health check operativo, POST y proveedores bloqueados',async()=>{
    const keys=['RENDER','MEDAI_PUBLIC_BACKEND','MEDAI_DEMO_ACCESS_CODE'];
    const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
    process.env.RENDER='true';delete process.env.MEDAI_PUBLIC_BACKEND;delete process.env.MEDAI_DEMO_ACCESS_CODE;
    await new Promise(r=>server.listen(0,listenHost(),r));
    const base='http://127.0.0.1:'+server.address().port;
    try{
        assert.equal(server.address().address,'0.0.0.0');
        const status=await fetch(base+'/api/status');
        assert.equal(status.status,200);
        const info=await status.json();
        assert.equal(info.accessRequired,true);assert.equal(info.accessConfigured,false);
        assert.equal(info.transcribe,false);assert.equal(info.chatMode,'rules');
        const post=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"message":"Prueba"}'});
        assert.equal(post.status,503);
    }finally{for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}await new Promise(r=>server.close(r));}
});

test('Render admite Pages y su propio origen HTTPS sin permitir otros sitios',async()=>{
    const keys=['RENDER','RENDER_EXTERNAL_URL','MEDAI_ALLOWED_ORIGINS'];
    const previous=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
    process.env.RENDER='true';process.env.RENDER_EXTERNAL_URL='https://medai-gn2v.onrender.com';delete process.env.MEDAI_ALLOWED_ORIGINS;
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const base='http://127.0.0.1:'+server.address().port;
    try{
        for(const origin of ['https://david6661ch.github.io','https://medai-gn2v.onrender.com']){
            const response=await fetch(base+'/api/status',{headers:{Origin:origin}});
            assert.equal(response.status,200);assert.equal(response.headers.get('access-control-allow-origin'),origin);
        }
        assert.equal((await fetch(base+'/api/status',{headers:{Origin:'https://otro.example'}})).status,403);
    }finally{for(const k of keys){if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}await new Promise(r=>server.close(r));}
});
