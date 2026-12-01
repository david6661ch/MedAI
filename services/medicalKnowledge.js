// Descarga de un corpus público fijo, nunca se envían preguntas a NLM.
// https://medlineplus.gov/xml.html y https://medlineplus.gov/xmldescription.html
const INDEX='https://medlineplus.gov/xml.html';
const MAX_BYTES=40*1024*1024, DAY=86400000;
const plain=s=>String(s??'').replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,m=>{
    const n=m.slice(1,-1);
    if(n[0]==='#'){const v=n[1]?.toLowerCase()==='x'?parseInt(n.slice(2),16):Number(n.slice(1));return Number.isInteger(v)&&v>=0&&v<=0x10ffff?String.fromCodePoint(v):'';}
    return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[n.toLowerCase()]||'';
}).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const stop=new Set('que cual cuales como cuando donde quien quienes por para porque del las los una uno unos unas con sin sobre entre este esta esto ese esa sus mis tus tiene tienen tengo tener hace hacer puede pueden puedo sirve sirven ayuda ayudan quiero saber informacion informame dime explica explicame enfermedad enfermedades salud medico medica sintomas sintoma tratamiento tratamientos causas causa prevenir prevencion consecuencias tipos diferencia es son se si me te le mi tu su de a y o en el la al un lo no mas muy'.split(' '));
const words=s=>[...new Set((norm(s).match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>=3&&!stop.has(w)).map(w=>w.replace(/(?:ciones)$/,'cion').replace(/(?:es|s)$/,'')))];
const attr=(s,n)=>plain(s.match(new RegExp('\\b'+n+'="([^"]*)"'))?.[1]||'');
const tag=(s,n)=>[...s.matchAll(new RegExp('<'+n+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+n+'>','g'))].map(m=>plain(m[1]));
export function parseHealthTopics(xml){
    const records=[];
    // No resolver entidades externas ni DTD, no renderizar HTML.
    for(const m of xml.matchAll(/<health-topic\s([^>]+)>([\s\S]*?)<\/health-topic>/g)){
        if(attr(m[1],'language').toLowerCase()!=='spanish')continue;
        const rawId=attr(m[1],'id'),title=attr(m[1],'title'),url=attr(m[1],'url');
        if(!/^\d+$/.test(rawId)||!title||!/^https:\/\/medlineplus\.gov\/spanish\/[a-z0-9_-]+\.html$/i.test(url))continue;
        const summary=plain(m[2].match(/<full-summary>([\s\S]*?)<\/full-summary>/)?.[1]||'');
        if(summary.length<60)continue;
        const synonyms=[...tag(m[2],'also-called'),...tag(m[2],'see-reference')].slice(0,20);
        records.push({id:'nlm_'+rawId,name:'MedlinePlus — '+title,url,title,synonyms,text:summary.slice(0,6000),terms:words([title,...synonyms].join(' '))});
    }
    return records;
}
export function rankHealthTopics(question,records,max=4){
    const qwords=words(question),q=' '+norm(question).replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
    if(!qwords.length)return [];
    const ranked=records.map(r=>{
        const exact=[r.title,...r.synonyms].some(s=>s.length>=4&&q.includes(' '+norm(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '));
        const hits=qwords.filter(w=>r.terms.includes(w)).length;
        return {r,score:(exact?12:0)+hits*4+hits/Math.max(r.terms.length,1),hits,exact};
    }).filter(x=>x.exact||x.hits>=1).sort((a,b)=>b.score-a.score);
    if(!ranked.length)return [];
    return ranked.filter(x=>x.score>=Math.max(4,ranked[0].score*.35)).slice(0,max).map(x=>x.r);
}
async function limitedText(url,fetcher,max,ms){
    const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(ms)});
    if(!response.ok)throw Error('NLM unavailable');
    let size=0;const chunks=[];
    for await(const chunk of response.body){size+=chunk.length;if(size>max)throw Error('NLM size limit');chunks.push(Buffer.from(chunk));}
    return Buffer.concat(chunks).toString('utf8');
}
let cache=null,pending=null,lastAttempt=0;
export async function getHealthTopics({fetcher=fetch,now=Date.now}={}){
    if(cache&&now()-cache.loadedAt<DAY)return cache.records;
    if(pending)return pending;
    if(lastAttempt&&now()-lastAttempt<300000)return cache?.records||[];
    lastAttempt=now();
    pending=(async()=>{
        try{
            const index=await limitedText(INDEX,fetcher,1024*1024,5000);
            const dates=[...index.matchAll(/\/xml\/mplus_topics_(\d{4}-\d{2}-\d{2})\.xml\b/g)].map(x=>x[1]).sort().reverse();
            if(!dates.length)throw Error('NLM feed missing');
            const xml=await limitedText('https://medlineplus.gov/xml/mplus_topics_'+dates[0]+'.xml',fetcher,MAX_BYTES,15000);
            const records=parseHealthTopics(xml);
            if(records.length<100)throw Error('NLM incomplete feed');
            cache={loadedAt:now(),records};
            return records;
        }catch{return cache?.records||[];}
        finally{pending=null;}
    })();
    return pending;
}
export async function retrieveMedicalKnowledge(question,options){return rankHealthTopics(question,await getHealthTopics(options));}
export function warmMedicalKnowledge(){void getHealthTopics();}
export function knowledgeStatus(){return {topics:cache?.records.length||0,loadedAt:cache?new Date(cache.loadedAt).toISOString():null,loading:!!pending};}
