import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agentModels,consentedModels,retryDelay,createRouter,OPENROUTER_MODEL} from '../services/agentRouter.js';
import {agentGuidance} from '../agents/orchestrator.js';
const env={MEDAI_PROVIDER_POLICY_REVIEWED:'true',MEDAI_AGENT_MODE_APPROVED:'true',MEDAI_GROQ_TEXT_APPROVED:'true',GROQ_API_KEY:'fake'};
const consent={agents:true,agentProviders:['Groq']};
test('Agentes requieren aprobación y excluyen GPT y Claude',()=>{
    assert.equal(agentModels({...env,MEDAI_AGENT_MODE_APPROVED:'false'}).length,0);
    assert.ok(agentModels(env).every(x=>!/gpt|claude/i.test(x.model)));
    assert.equal(consentedModels({agents:true,agentProviders:['Mistral']},env).length,0);
});
test('OpenRouter requiere clave, aprobación y modelo permitido',()=>{
    const openrouter={...env,OPENROUTER_API_KEY:'fake',MEDAI_OPENROUTER_TEXT_APPROVED:'true'};
    assert.equal(agentModels(openrouter).find(x=>x.provider==='OpenRouter')?.model,OPENROUTER_MODEL);
    assert.equal(agentModels({...openrouter,MEDAI_OPENROUTER_TEXT_APPROVED:'false'}).some(x=>x.provider==='OpenRouter'),false);
    assert.equal(agentModels({...openrouter,OPENROUTER_API_KEY:''}).some(x=>x.provider==='OpenRouter'),false);
    assert.equal(agentModels({...openrouter,MEDAI_OPENROUTER_MODEL:'unknown/model'}).some(x=>x.provider==='OpenRouter'),false);
    assert.equal(consentedModels({agents:true,agentProviders:['OpenRouter']},openrouter).some(x=>x.provider==='OpenRouter'),true);
});
test('OpenRouter solo recibe JSON y exige endpoints sin recolección ni retención',async()=>{
    const openrouter={...env,OPENROUTER_API_KEY:'fake',MEDAI_OPENROUTER_TEXT_APPROVED:'true'};
    const model=agentModels(openrouter).find(x=>x.provider==='OpenRouter');
    let request;
    const route=createRouter([model],{env:openrouter,fetcher:async(url,options)=>{
        request={url,options};
        return new Response(JSON.stringify({choices:[{message:{content:'{"approved":true}'}}]}));
    }});
    assert.deepEqual((await route('system',{question:'ficticia'})).value,{approved:true});
    assert.equal(request.url,'https://openrouter.ai/api/v1/chat/completions');
    const body=JSON.parse(request.options.body);
    assert.equal(body.model,OPENROUTER_MODEL);
    assert.deepEqual(body.provider,{data_collection:'deny',zdr:true,require_parameters:true});
});
test('Dos agentes seleccionan y verifican fuentes de catálogo',async()=>{
    let calls=0;
    const routeFactory=()=>async(system,user,prefer)=>{calls++;return calls===1?{value:{ids:['sleep']},model:'qwen',provider:'Groq'}:{value:{approved:true},model:'llama',provider:'Groq'};};
    const r=await agentGuidance('¿Por qué descansar por la noche?',consent,{env,knowledge:async()=>[],routeFactory});
    assert.equal(calls,2);assert.equal(r.generatedBy,'agents');assert.equal(r.sources[0].id,'sleep');assert.equal(r.models.length,2);assert.match(r.text,/Dormir favorece/);
});
test('Sin consentimiento o urgencia no hay llamadas',async()=>{
    const routeFactory=()=>{throw Error('no debe llamar');};
    assert.equal((await agentGuidance('No puedo respirar',consent,{env,knowledge:async()=>[],routeFactory})).rule,'EMERGENCIA');
    assert.equal((await agentGuidance('Vacunas',{}, {env,knowledge:async()=>[],routeFactory})).generatedBy,'rules');
});
test('Referencias inventadas o rechazo del verificador no se presentan',async()=>{
    const invalid=()=>async()=>({value:{ids:['inventado']},model:'qwen'});
    assert.equal((await agentGuidance('Tema desconocido',consent,{env,knowledge:async()=>[],routeFactory:invalid})).sources.length,0);
    let n=0;const reject=()=>async()=>++n===1?{value:{ids:['sleep']},model:'qwen'}:{value:{approved:false}};
    assert.match((await agentGuidance('Dormir',consent,{env,knowledge:async()=>[],routeFactory:reject})).text,/No tengo esa información/);
});
test('Router usa otro proveedor aprobado ante cuota, sin reutilizar el bloqueado',async()=>{
    const both={...env,MEDAI_MISTRAL_TEXT_APPROVED:'true',MISTRAL_API_KEY:'fake'};
    const models=agentModels(both);let calls=[];
    const fetcher=async(url,options)=>{calls.push(url);return url.includes('groq')?new Response('',{status:429,headers:{'retry-after':'30'}}):new Response(JSON.stringify({choices:[{message:{content:'{"approved":true}'}}]}));};
    const route=createRouter(models,{fetcher,env:both,now:()=>1000});
    const r=await route('verificar',{question:'ficticia'});
    assert.equal(r.provider,'Mistral');assert.equal(calls.length,2);assert.equal(retryDelay('30'),30000);
});

test('Verificación reutiliza modelo operativo si no hay otro proveedor aprobado',async()=>{
    const models=agentModels(env),calls=[];
    const fetcher=async(url,options)=>{const body=JSON.parse(options.body);calls.push(body.model);return new Response(JSON.stringify({choices:[{message:{content:calls.length===1?'{"ids":["sleep"]}':'{"approved":true}'}}]}));};
    const result=await agentGuidance('¿Por qué dormir bien?',consent,{env,knowledge:async()=>[],routeFactory:m=>createRouter(m,{env,fetcher,now:()=>1000000})});
    assert.equal(result.generatedBy,'agents');assert.equal(result.agentStatus,'OK');assert.equal(calls.length,2);assert.equal(calls[0],calls[1]);
});
test('Fallo técnico de verificador no se confunde con evidencia insuficiente',async()=>{
    let calls=0;
    const route=async()=>++calls===1?{value:{ids:['sleep']},model:'qwen',provider:'Groq'}:null;
    route.failureCode=()=> 'PROVIDER_QUOTA';
    const result=await agentGuidance('Dormir',consent,{env,knowledge:async()=>[],routeFactory:()=>route});
    assert.equal(result.generatedBy,'rules');assert.equal(result.agentStatus,'PROVIDER_QUOTA');
});
test('Rechazo de acceso a un modelo permite probar otro autorizado',async()=>{
    const models=agentModels(env);let calls=0;
    const fetcher=async()=>++calls===1?new Response('',{status:403}):new Response(JSON.stringify({choices:[{message:{content:'{"ids":["sleep"]}'}}]}));
    const result=await createRouter(models,{env,fetcher,now:()=>1000000})('selección',{question:'ficticia'});
    assert.ok(result);assert.equal(calls,2);
});

test('Los agentes no pueden sustituir la definición de hipertensión por un fragmento de síntomas',async()=>{
    let calls=0;
    const routeFactory=()=>async(system,user)=>{calls++;if(calls===1){assert.ok(user.evidence.every(x=>x.id.startsWith('hypertension')));return {value:{ids:['hypertension_symptoms']},model:'qwen',provider:'Groq'};}assert.ok(user.selected.some(x=>x.id==='hypertension'));return {value:{approved:true},model:'qwen',provider:'Groq'};};
    const r=await agentGuidance('¿Qué es la hipertensión?',consent,{env,knowledge:async()=>[],routeFactory});
    assert.equal(r.generatedBy,'agents');assert.match(r.text,/^La hipertensión arterial es una afección/);assert.match(r.text,/infarto/);assert.match(r.text,/\[1\]/);
});

test('Contacto profesional no se envía a un proveedor',async()=>{const r=await agentGuidance('Necesito consultar con un profesional',consent,{env,knowledge:async()=>[],routeFactory:()=>{throw Error('no debe enviar');}});assert.equal(r.rule,'CONTACTO_PROFESIONAL');assert.equal(r.generatedBy,'rules');});

test('Recuperación dinámica permite responder temas ausentes del catálogo',async()=>{
    const records=[{id:'nlm_1',name:'MedlinePlus — Migraña',url:'https://medlineplus.gov/spanish/migraine.html',text:'La migraña es un tipo de dolor de cabeza que puede acompañarse de náuseas y sensibilidad a la luz.'}];
    let n=0;
    const routeFactory=()=>async()=>++n===1?{value:{answer:'La migraña es un tipo de dolor de cabeza que puede causar náuseas y sensibilidad a la luz [1].',ids:['nlm_1']},model:'qwen',provider:'Groq'}:{value:{approved:true},model:'qwen',provider:'Groq'};
    const r=await agentGuidance('Explicame que es la migraña',consent,{env,knowledge:async()=>records,routeFactory});
    assert.equal(r.generatedBy,'agents');assert.match(r.text,/migraña/);assert.equal(r.sources[0].id,'nlm_1');
});
test('Respuesta dinámica con fuente inventada no se presenta',async()=>{
    const records=[{id:'nlm_1',name:'MedlinePlus — Migraña',url:'https://medlineplus.gov/spanish/migraine.html',text:'Información general de migraña.'}];
    const routeFactory=()=>async()=>({value:{answer:'Afirmación inventada [1]',ids:['inventada']},model:'qwen',provider:'Groq'});
    const r=await agentGuidance('migraña',consent,{env,knowledge:async()=>records,routeFactory});
    assert.match(r.text,/No tengo esa información/);assert.equal(r.sources.length,0);
});
test('No se consulta la red para fiebre y vacunas reconocidas',async()=>{
    const r=await agentGuidance('Que vacuna sirve para la fiebre?',consent,{env,knowledge:()=>{throw Error('no debe descargar');},routeFactory:()=>()=>{throw Error('no debe llamar');}});
    assert.match(r.text,/No existe una vacuna para bajar la fiebre/);assert.ok(r.sources.length>=2);
});

test('Esquema general no se rechaza por pronombres personales ni consume solicitudes externas',async()=>{
    const r=await agentGuidance('Qué vacunas debo tener desde mi nacimiento hasta hoy?',consent,{env,knowledge:()=>{throw Error('no debe descargar');},routeFactory:()=>()=>{throw Error('no debe llamar');}});
    assert.match(r.text,/vacunación cambia según el país/);assert.match(r.text,/carne|carné/);assert.ok(r.sources.length>=3);
});
test('Se permite una respuesta educativa parcial respaldada sin recomendar decisiones individuales',async()=>{
    const records=[{id:'nlm_1',name:'MedlinePlus — Migraña',url:'https://medlineplus.gov/spanish/migraine.html',text:'La migraña es un tipo de dolor de cabeza.'}];
    let n=0;
    const routeFactory=()=>async(system,user)=>{n++;if(n===1){assert.match(system,/parte educativa/);return {value:{answer:'La migraña es un tipo de dolor de cabeza [1]. No puedo determinar si es tu caso. ¿Buscas una explicación general?',ids:['nlm_1']},provider:'Groq',model:'qwen'};}assert.match(system,/pregunta aclaratoria/);return {value:{approved:true},provider:'Groq',model:'qwen'};};
    const r=await agentGuidance('Como saber si tengo migraña',consent,{env,knowledge:async()=>records,routeFactory});
    assert.equal(r.generatedBy,'agents');assert.match(r.text,/No puedo determinar si es tu caso/);
});

test('Consulta libre de prevención busca evidencia dinámica aunque haya un fragmento general',async()=>{
    const records=[{id:'nlm_201',name:'MedlinePlus — Chequeos médicos',url:'https://medlineplus.gov/spanish/healthcheckup.html',text:'Los chequeos pueden incluir pruebas de detección según la edad y los factores de riesgo.'}];let calls=0;
    const r=await agentGuidance('Qué chequeos de salud se suelen realizar para detectar diabetes',consent,{env,knowledge:async()=>records,routeFactory:()=>async()=>++calls===1?{value:{answer:'Los chequeos pueden incluir pruebas de detección adaptadas a la edad y los factores de riesgo [1].',ids:['nlm_201']},model:'qwen',provider:'Groq'}:{value:{approved:true},model:'qwen',provider:'Groq'}});
    assert.equal(r.generatedBy,'agents');assert.equal(r.sources[0].id,'nlm_201');assert.equal(calls,2);
});

test('Anatomía, chequeos generales y alarmas conservan fuentes específicas sin modelo',async()=>{
    for(const q of ['Tengo sospechas de cáncer, ya pedí una cita, qué signos de alarma debo tener en cuenta antes de la consulta?', 'De qué está compuesto el cuerpo humano?', 'Qué controles médicos preventivos se recomiendan en adultos?','Cuáles son los factores de riesgo para la salud?']){
        const r=await agentGuidance(q,consent,{env,knowledge:()=>{throw Error('no debe recuperar fuentes ajenas');},routeFactory:()=>()=>{throw Error('no debe llamar');}});
        assert.ok(r.sources.length>=2);assert.doesNotMatch(r.text,/No tengo esa información/);
    }
});
