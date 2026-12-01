import { catalog, localGuidance, redactPersonalData, sourceNotice, DISCLOSURE, NO_INFORMATION, retrieveEvidence, formatEvidence, uniqueSources } from '../public/js/ethics.js';
import { consentedModels, createRouter } from '../services/agentRouter.js';
import { selectEvidence } from './evidenceAgent.js';
import { verifyEvidence } from './verificationAgent.js';
export async function agentGuidance(question,consent,{env=process.env,routeFactory=createRouter}={}){
    const clean=redactPersonalData(question),fallback=localGuidance(clean);
    // Urgencias y decisiones de alto impacto ajenas a salud no salen del servidor.
    if(['EMERGENCIA','CONTACTO_PROFESIONAL'].includes(fallback.rule)||fallback.domains.some(d=>d!=='salud'))return fallback;
    const models=consentedModels(consent,env);
    if(!models.length)return fallback;
    const route=routeFactory(models);
    const abstain=()=>({...fallback,text:NO_INFORMATION+' Consulta a un profesional de salud si necesitas valoración individual.',sources:[],sourceNotice:sourceNotice([]),disclosure:'Los agentes no encontraron evidencia suficiente para esta consulta. '+DISCLOSURE,generatedBy:'rules',agentStatus:'INSUFFICIENT_EVIDENCE'});
    const selection=await selectEvidence(clean,route);
    const failure=()=>({...fallback,agentStatus:route.failureCode?.()||'PROVIDER_FORMAT',disclosure:'No se pudo completar el procesamiento de agentes; orientación mediante reglas locales. '+DISCLOSURE});
    if(!selection)return failure();
    if(!selection.ids.length)return abstain();
    const verified=await verifyEvidence(clean,selection,route);
    if(!verified)return failure();
    if(verified.value.approved!==true)return abstain();
    const used=selection.ids.map(id=>catalog[id]);
    const sources=uniqueSources(used);
    // No mostrar prosa clínica inventada por el modelo: composición extractiva.
    return {...fallback,text:formatEvidence(used,retrieveEvidence(clean)?.missing||[]),sources,sourceNotice:sourceNotice(sources),disclosure:'Selección y verificación mediante IA de evidencia organizada por intención. Las referencias numeradas corresponden a los fragmentos utilizados. '+DISCLOSURE,generatedBy:'agents',agentStatus:'OK',models:[{agent:'Selección de evidencia',provider:selection.provider,model:selection.model},{agent:'Verificación',provider:verified.provider,model:verified.model}]};
}
