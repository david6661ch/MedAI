import {test} from 'node:test';
import assert from 'node:assert/strict';
import {historyPreferences,setHistoryPreference,readHistory,recordHistory} from '../public/js/historyStore.js';
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}
const entry={id:'1',question:'Pregunta ficticia a@b.co',answer:'Respuesta',date:'2026-12-01',sources:[]};
test('Sin autorización no se guarda; con autorización persiste y se puede leer desde otra vista',()=>{const s=storage();assert.equal(historyPreferences(s).history,false);assert.equal(recordHistory(s,entry),'disabled');assert.deepEqual(readHistory(s),[]);assert.ok(setHistoryPreference(s,true));assert.equal(recordHistory(s,entry),'saved');assert.equal(readHistory(s)[0].question,'Pregunta ficticia [correo]');assert.equal(readHistory(s)[0].answer,'Respuesta');assert.equal(historyPreferences(s).historyChoice,true);});
test('Desactivar conserva lo ya guardado y no añade nuevas consultas ni modifica favoritos',()=>{const s=storage();s.setItem('medai:favorites','[{"title":"Vacunas"}]');setHistoryPreference(s,true);recordHistory(s,entry);setHistoryPreference(s,false);assert.equal(recordHistory(s,{...entry,id:'2'}),'disabled');assert.equal(readHistory(s).length,1);assert.equal(s.getItem('medai:favorites'),'[{"title":"Vacunas"}]');assert.equal(historyPreferences(s).historyChoice,true);});
test('Evita duplicados y respeta el límite local',()=>{const s=storage();setHistoryPreference(s,true);for(let i=0;i<105;i++)recordHistory(s,{...entry,id:String(i)});recordHistory(s,{...entry,id:'104',answer:'Actualizada'});assert.equal(readHistory(s).length,100);assert.equal(readHistory(s)[0].answer,'Actualizada');});

import {readQueryFavorites,saveQueryFavorite,removeQueryFavorite} from '../public/js/historyStore.js';
test('Favoritos de consultas independientes de categorías e historial, sin duplicados',()=>{
    const s=storage();s.setItem('medai:favorites','[{"title":"Vacunas"}]');
    assert.equal(saveQueryFavorite(s,{...entry,disclosure:'Información general'}),'saved');assert.equal(saveQueryFavorite(s,{...entry,id:'2'}),'exists');
    assert.equal(readQueryFavorites(s)[0].question,'Pregunta ficticia [correo]');assert.equal(readHistory(s).length,0);
    assert.ok(removeQueryFavorite(s,'1'));assert.equal(readQueryFavorites(s).length,0);assert.equal(s.getItem('medai:favorites'),'[{"title":"Vacunas"}]');
});
