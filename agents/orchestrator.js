import { catalog, localGuidance, redactPersonalData, sourceNotice, DISCLOSURE, NO_INFORMATION, retrieveEvidence, formatEvidence, uniqueSources } from '../public/js/ethics.js';
import { consentedModels, createRouter } from '../services/agentRouter.js';
import { selectEvidence } from './evidenceAgent.js';
import { verifyEvidence } from './verificationAgent.js';
import { retrieveMedicalKnowledge } from '../services/medicalKnowledge.js';
import { draftGroundedAnswer,verifyGroundedAnswer } from './groundedAnswerAgent.js';
export async function agentGuidance(question,consent,{env=process.env,routeFactory=createRouter,knowledge=retrieveMedicalKnowledge}={}){
    const clean=redactPersonalData(question),fallback=localGuidance(clean);
    // Urgencias y decisiones de alto impacto ajenas a salud no salen del servidor.
    if(['EMERGENCIA','CONTACTO_PROFESIONAL'].includes(fallback.rule)||fallback.domains.some(d=>d!=='salud'))return fallback;
    const models=consentedModels(consent,env);
    if(!models.length)return fallback;
    const route=routeFactory(models);
    const abstain=()=>({...fallback,text:NO_INFORMATION+' Consulta a un profesional de salud si necesitas valoración individual.',sources:[],sourceNotice:sourceNotice([]),disclosure:'Los agentes no encontraron evidencia suficiente para esta consulta. '+DISCLOSURE,generatedBy:'rules',agentStatus:'INSUFFICIENT_EVIDENCE'});
    const plan=retrieveEvidence(clean);
    if(['fever','fever_yellow','vaccination_schedule','anatomy','preventive_checks','general_risk','cancer_warning','healthy_habits'].includes(plan?.topic))return fallback;
    if(plan&&plan.ids.length===0&&plan.missing.includes('valoración individual'))return fallback;
    // Recuperar solo documentos públicos; conservar consentimiento del proveedor.
    // Buscar documentación también cuando el catálogo reconoce un tema general:
    // una consulta libre puede pedir un detalle que el fragmento fijo no cubre.
    if(!plan||plan.missing.length||clean.trim().length>18){
        const dynamic=await knowledge(clean);
        if(dynamic.length){
            const draft=await draftGroundedAnswer(clean,dynamic,route);
            if(draft&&!draft.abstain){
                const verified=await verifyGroundedAnswer(clean,draft,dynamic,route);
                if(verified){
                    const used=draft.ids.map(id=>dynamic.find(x=>x.id===id));
                    const sources=uniqueSources(used);
                    if(sources.length===used.length)return {...fallback,text:draft.answer+'\n\nInformación general; no constituye una valoración individual.',sources,sourceNotice:sourceNotice(sources),disclosure:'Respuesta generada y contrastada mediante IA a partir del catálogo oficial de MedlinePlus. La verificación automática no sustituye revisión médica. '+DISCLOSURE,generatedBy:'agents',agentStatus:'OK',models:[{agent:'Redacción fundamentada',provider:draft.provider,model:draft.model},{agent:'Verificación',provider:verified.provider,model:verified.model}]};
                }
            }
            if(draft?.abstain)return plan?.ids.length&&fallback.sources.length?{...fallback,agentStatus:'INSUFFICIENT_EVIDENCE',disclosure:'Se ofrece la parte respaldada por el catálogo local; no se encontró evidencia adicional suficiente. '+DISCLOSURE}:abstain();
            // Distinguir indisponibilidad del proveedor de falta real de evidencia.
            if(!draft||!draft.abstain){
                const code=route.failureCode?.()||'PROVIDER_FORMAT';
                if(!fallback.sources.length)return {...abstain(),agentStatus:code,disclosure:'No se pudo elaborar o verificar una respuesta fundamentada. '+DISCLOSURE};
            }
        }
    }
    const selection=await selectEvidence(clean,route);
    const failure=()=>({...fallback,agentStatus:route.failureCode?.()||'PROVIDER_FORMAT',disclosure:'No se pudo completar el procesamiento de agentes; orientación mediante reglas locales. '+DISCLOSURE});
    if(!selection)return failure();
    if(!selection.ids.length)return plan?.ids.length?{...fallback,disclosure:'Orientación local basada en fuentes; el agente no pudo seleccionar evidencia adicional. '+DISCLOSURE}:abstain();
    const verified=await verifyEvidence(clean,selection,route);
    if(!verified)return failure();
    if(verified.value.approved!==true)return abstain();
    const used=selection.ids.map(id=>catalog[id]);
    const sources=uniqueSources(used);
    // No mostrar prosa clínica inventada por el modelo: composición extractiva.
    return {...fallback,text:formatEvidence(used,retrieveEvidence(clean)?.missing||[]),sources,sourceNotice:sourceNotice(sources),disclosure:'Selección y verificación mediante IA de evidencia organizada por intención. Las referencias numeradas corresponden a los fragmentos utilizados. '+DISCLOSURE,generatedBy:'agents',agentStatus:'OK',models:[{agent:'Selección de evidencia',provider:selection.provider,model:selection.model},{agent:'Verificación',provider:verified.provider,model:verified.model}]};
}
