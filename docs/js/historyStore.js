import {redactPersonalData} from './ethics.js';
export const HISTORY_LIMIT=100;
export function historyPreferences(storage){
    try{
        const p=JSON.parse(storage.getItem('medai:prefs')||'{}')||{};
        return {theme:'Oscuro',...p,history:p.history===true,historyChoice:p.historyChoice===true||p.history===true};
    }catch{return {theme:'Oscuro',history:false,historyChoice:false};}
}
export function setHistoryPreference(storage,enabled){
    try{
        storage.setItem('medai:prefs',JSON.stringify({...historyPreferences(storage),history:enabled===true,historyChoice:true}));
        return true;
    }catch{return false;}
}
export function readHistory(storage){
    try{const data=JSON.parse(storage.getItem('medai:history')||'[]');return Array.isArray(data)?data.filter(x=>x&&typeof x.question==='string'&&typeof x.answer==='string'):[];}catch{return [];}
}
export function recordHistory(storage,item){
    if(!historyPreferences(storage).history)return 'disabled';
    try{
        const entry={id:item.id,question:redactPersonalData(item.question),answer:redactPersonalData(item.answer),date:item.date,rule:item.rule,disclosure:item.disclosure,generatedBy:item.generatedBy,
            sources:Array.isArray(item.sources)?item.sources.filter(s=>s&&typeof s.name==='string'&&typeof s.url==='string'&&/^https:\/\//i.test(s.url)).map(({id,name,url})=>({id,name,url})):[]};
        storage.setItem('medai:history',JSON.stringify([entry,...readHistory(storage).filter(x=>x.id!==entry.id)].slice(0,HISTORY_LIMIT)));
        return 'saved';
    }catch{return 'error';}
}

export function readQueryFavorites(storage){
    try{const v=JSON.parse(storage.getItem('medai:queryFavorites')||'[]');return Array.isArray(v)?v.filter(x=>x&&typeof x.question==='string'&&typeof x.answer==='string'):[];}catch{return [];}
}
export function saveQueryFavorite(storage,item){
    try{
        const question=redactPersonalData(item.question).trim(),answer=redactPersonalData(item.answer).trim();
        if(!question||!answer)return 'error';
        const entries=readQueryFavorites(storage);
        if(entries.some(x=>x.question===question&&x.answer===answer))return 'exists';
        const entry={id:item.id,question,answer,date:item.date,disclosure:redactPersonalData(item.disclosure),sources:Array.isArray(item.sources)?item.sources.filter(s=>s&&typeof s.name==='string'&&typeof s.url==='string'&&/^https:\/\//i.test(s.url)).map(({id,name,url})=>({id,name,url})):[]};
        storage.setItem('medai:queryFavorites',JSON.stringify([entry,...entries].slice(0,100)));return 'saved';
    }catch{return 'error';}
}
export function removeQueryFavorite(storage,id){
    try{storage.setItem('medai:queryFavorites',JSON.stringify(readQueryFavorites(storage).filter(x=>x.id!==id)));return true;}catch{return false;}
}
