// Preset local: no secrets, no implicit approval, no network requests.
export function getProviders(operation, env = process.env) {
    if (env.MEDAI_PROVIDER_POLICY_REVIEWED !== 'true') return [];
    let custom;
    try {
        custom = JSON.parse(env.MEDAI_PROVIDER_CONFIG || '{}');
        if (!custom || typeof custom !== 'object' || Array.isArray(custom)) return [];
    } catch { return []; }

    // Explicit configurations take precedence, including an empty operation list.
    let candidates = custom[operation];
    if (!Object.hasOwn(custom, operation) && operation === 'transcribe' &&
        env.MEDAI_GROQ_AUDIO_APPROVED === 'true') {
        candidates = [{
            kind: 'openai',
            url: 'https://api.groq.com/openai/v1/audio/transcriptions',
            tokenEnv: 'GROQ_API_KEY',
            model: 'whisper-large-v3',
            noTraining: true,
            rawAudioApproved: true
        }];
    }
    if(!Object.hasOwn(custom,operation)&&operation==='revise'&&env.MEDAI_GROQ_TEXT_APPROVED==='true'){
        candidates=[{kind:'openai',url:'https://api.groq.com/openai/v1/chat/completions',tokenEnv:'GROQ_API_KEY',model:'qwen/qwen3.8-27b',noTraining:true}];
    }
    // Para modelos de texto remotos, permitir solo familias alternativas explícitas.
    if(operation==='revise'&&Array.isArray(candidates))candidates=candidates.filter(p=>{
        try{const u=new URL(p.url);if(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))return true;
            return p.kind==='openai'&&((u.href==='https://api.groq.com/openai/v1/chat/completions'&&env.MEDAI_GROQ_TEXT_APPROVED==='true'&&['qwen/qwen3.8-27b','llama-3.3-70b-versatile','llama-3.1-8b-instant'].includes(p.model))||(u.href==='https://api.mistral.ai/v1/chat/completions'&&env.MEDAI_MISTRAL_TEXT_APPROVED==='true'&&p.model==='mistral-small-2603'));
        }catch{return false;}
    });
    return Array.isArray(candidates) ? candidates.filter(p =>
        p && typeof p.url === 'string' && p.noTraining === true &&
        (!p.tokenEnv || !!env[p.tokenEnv]?.trim()) &&
        (operation !== 'transcribe' || p.rawAudioApproved === true)
    ) : [];
}
