// Proveedores explícitos: no GPT, GPT-OSS ni Claude; nada de credenciales en frontend.
const GROQ='https://api.groq.com/openai/v1/chat/completions';
const MISTRAL='https://api.mistral.ai/v1/chat/completions';
const specs=[
    {provider:'Groq',model:'qwen/qwen3.8-27b',url:GROQ,key:'GROQ_API_KEY',approval:'MEDAI_GROQ_TEXT_APPROVED'},
    {provider:'Mistral',model:'mistral-small-2603',url:MISTRAL,key:'MISTRAL_API_KEY',approval:'MEDAI_MISTRAL_TEXT_APPROVED'},
    {provider:'Groq',model:'llama-3.3-70b-versatile',url:GROQ,key:'GROQ_API_KEY',approval:'MEDAI_GROQ_TEXT_APPROVED'},
    {provider:'Groq',model:'llama-3.1-8b-instant',url:GROQ,key:'GROQ_API_KEY',approval:'MEDAI_GROQ_TEXT_APPROVED'}
];
export function agentModels(env=process.env){
    if(env.MEDAI_PROVIDER_POLICY_REVIEWED!=='true'||env.MEDAI_AGENT_MODE_APPROVED!=='true')return [];
    return specs.filter(p=>env[p.approval]==='true'&&typeof env[p.key]==='string'&&env[p.key].trim());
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
    return async function route(system,user,preferDifferent=''){
        const ordered=[...models].sort((a,b)=>Number(a.model===preferDifferent)-Number(b.model===preferDifferent));
        let attempts=0;
        for(const spec of ordered){
            if(attempts>=2)break;
            if(blocked.has(spec.provider)||(cooldown.get(spec.provider)||0)>now())continue;
            attempts++;
            try{
                const response=await fetcher(spec.url,{
                    method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
                    headers:{Authorization:'Bearer '+env[spec.key],'Content-Type':'application/json',Accept:'application/json'},
                    body:JSON.stringify({model:spec.model,messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(user)}],temperature:0,response_format:{type:'json_object'},...(spec.provider==='Groq'?{max_completion_tokens:512,...(spec.model.startsWith('qwen/')?{reasoning_effort:'none'}:{})}:{max_tokens:512})})
                });
                if(!response.ok){
                    if(response.status===429){cooldown.set(spec.provider,now()+retryDelay(response.headers.get('retry-after'),now()));blocked.add(spec.provider);}
                    if([401,402,403].includes(response.status))blocked.add(spec.provider);
                    await response.body?.cancel();continue;
                }
                const data=await readSmall(response);
                const content=data.choices?.[0]?.message?.content;
                if(typeof content!=='string'||content.length>4000)continue;
                const value=JSON.parse(content);
                if(!value||typeof value!=='object'||Array.isArray(value))continue;
                return {value,model:spec.model,provider:spec.provider};
            }catch{/* No registrar consultas, claves ni cuerpos de error. */}
        }
        return null;
    };
}
