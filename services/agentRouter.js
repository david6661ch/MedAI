// Proveedores explícitos: no GPT, GPT-OSS ni Claude; nada de credenciales en frontend.
const GROQ='https://api.groq.com/openai/v1/chat/completions';
const MISTRAL='https://api.mistral.ai/v1/chat/completions';
const OPENROUTER='https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_MODEL='google/gemma-4-26b-a4b-it:free';
const openRouterModels=new Set([
    OPENROUTER_MODEL,
    'z-ai/glm-5.3:free',
    'liquid/lfm-3-1.7b:free'
]);
const specs=[
    {provider:'Groq',model:'qwen/qwen3.8-27b',url:GROQ,key:'GROQ_API_KEY',approval:'MEDAI_GROQ_TEXT_APPROVED'},
    {provider:'Mistral',model:'mistral-small-2603',url:MISTRAL,key:'MISTRAL_API_KEY',approval:'MEDAI_MISTRAL_TEXT_APPROVED'},
    {provider:'Groq',model:'llama-3.3-70b-versatile',url:GROQ,key:'GROQ_API_KEY',approval:'MEDAI_GROQ_TEXT_APPROVED'},
    {provider:'Groq',model:'llama-3.1-8b-instant',url:GROQ,key:'GROQ_API_KEY',approval:'MEDAI_GROQ_TEXT_APPROVED'}
];
export function agentModels(env=process.env){
    if(env.MEDAI_PROVIDER_POLICY_REVIEWED!=='true'||env.MEDAI_AGENT_MODE_APPROVED!=='true')return [];
    const model=env.MEDAI_OPENROUTER_MODEL||OPENROUTER_MODEL;
    const configured=[...specs];
    if(openRouterModels.has(model))configured.push({
        provider:'OpenRouter',model,url:OPENROUTER,key:'OPENROUTER_API_KEY',
        approval:'MEDAI_OPENROUTER_TEXT_APPROVED'
    });
    return configured.filter(p=>env[p.approval]==='true'&&typeof env[p.key]==='string'&&env[p.key].trim());
}
export const agentProviders=(env=process.env)=>[...new Set(agentModels(env).map(p=>p.provider))];
export function consentedModels(consent,env=process.env){
    if(consent?.agents!==true||!Array.isArray(consent.agentProviders))return [];
    return agentModels(env).filter(p=>consent.agentProviders.includes(p.provider));
}
const cooldown=new Map();
export function retryDelay(header,now=Date.now()){
    if(header&&/^\d+$/.test(header.trim()))return Math.min(86400000,Math.max(1000,Number(header)*1000));
    const date=Date.parse(header||'');
    return Number.isFinite(date)?Math.min(86400000,Math.max(1000,date-now)):60000;
}
async function readSmall(response){
    let size=0;const chunks=[];
    for await(const chunk of response.body){size+=chunk.length;if(size>65536)throw Error('respuesta demasiado grande');chunks.push(Buffer.from(chunk));}
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
// Cada etapa tiene como máximo dos intentos, sin reintentar credenciales rechazadas
// ni proveedores en pausa. Las cuotas y facturación dependen de las cuentas reales.
export function createRouter(models,{fetcher=fetch,env=process.env,now=Date.now}={}){
    const blocked=new Set();
    const unavailable=new Set();
    let lastCode='PROVIDER_UNAVAILABLE';
    async function route(system,user,preferDifferent='',{maxTokens=512}={}){
        const previous=models.find(m=>m.model===preferDifferent);
        // Prefer independent approved providers; if unavailable, reuse the working model
        // for a separate verification call before trying unverified same-provider models.
        const priority=m=>!previous?0:m.provider!==previous.provider?0:m.model===previous.model?1:2;
        const ordered=[...models].sort((a,b)=>priority(a)-priority(b));
        lastCode='PROVIDER_UNAVAILABLE';
        let attempts=0;
        for(const spec of ordered){
            if(attempts>=2)break;
            if(blocked.has(spec.provider)||unavailable.has(spec.model))continue;
            if((cooldown.get(spec.provider)||0)>now()){lastCode='PROVIDER_QUOTA';continue;}
            attempts++;
            try{
                const response=await fetcher(spec.url,{
                    method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
                    headers:{Authorization:'Bearer '+env[spec.key],'Content-Type':'application/json',Accept:'application/json'},
                    body:JSON.stringify({model:spec.model,messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(user)}],temperature:0,response_format:{type:'json_object'},...(spec.provider==='OpenRouter'?{provider:{data_collection:'deny',zdr:true,require_parameters:true}}:{}),...(spec.provider==='Groq'?{max_completion_tokens:Math.min(900,Math.max(128,maxTokens)),...(spec.model.startsWith('qwen/')?{reasoning_effort:'none'}:{})}:{max_tokens:Math.min(900,Math.max(128,maxTokens))})})
                });
                if(!response.ok){
                    lastCode=({400:'PROVIDER_MODEL',401:'PROVIDER_KEY',402:'PROVIDER_QUOTA',403:'PROVIDER_FORBIDDEN',404:'PROVIDER_MODEL',429:'PROVIDER_QUOTA'})[response.status]||'PROVIDER_UNAVAILABLE';
                    if(response.status===429){cooldown.set(spec.provider,now()+retryDelay(response.headers.get('retry-after'),now()));blocked.add(spec.provider);}
                    if([401,402].includes(response.status))blocked.add(spec.provider);
                    if([400,403,404].includes(response.status))unavailable.add(spec.model);
                    await response.body?.cancel();continue;
                }
                const data=await readSmall(response);
                const content=data.choices?.[0]?.message?.content;
                if(typeof content!=='string'||content.length>4000){lastCode='PROVIDER_EMPTY';continue;}
                const value=JSON.parse(content);
                if(!value||typeof value!=='object'||Array.isArray(value)){lastCode='PROVIDER_FORMAT';continue;}
                return {value,model:spec.model,provider:spec.provider};
            }catch(error){lastCode=['TimeoutError','AbortError'].includes(error.name)?'PROVIDER_TIMEOUT':error instanceof SyntaxError?'PROVIDER_FORMAT':'PROVIDER_UNAVAILABLE';}
        }
        return null;
    }
    route.failureCode=()=>lastCode;
    return route;
}
