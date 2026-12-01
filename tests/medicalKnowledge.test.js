import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHealthTopics,rankHealthTopics} from '../services/medicalKnowledge.js';
const xml='<health-topics><health-topic title="Migraña" url="https://medlineplus.gov/spanish/migraine.html" id="123" language="Spanish"><also-called>Jaqueca</also-called><full-summary><p>La migraña es un tipo de dolor de cabeza que puede causar náuseas y sensibilidad a la luz.</p></full-summary></health-topic><health-topic title="Asma" url="https://medlineplus.gov/spanish/asthma.html" id="124" language="Spanish"><full-summary>El asma es una enfermedad de las vías respiratorias que requiere una evaluación profesional.</full-summary></health-topic><health-topic title="Falso" url="https://evil.example/spanish/fake.html" id="125" language="Spanish"><full-summary>Texto falso que no debe incluirse en el catálogo por el dominio desconocido.</full-summary></health-topic></health-topics>';
test('Corpus NLM: admite español, sinónimos y solo URL oficial',()=>{const r=parseHealthTopics(xml);assert.equal(r.length,2);assert.equal(r[0].text.includes('<p>'),false);assert.deepEqual(r[0].synonyms,['Jaqueca']);assert.equal(rankHealthTopics('Que es la jaqueca?',r)[0].id,'nlm_123');assert.equal(rankHealthTopics('explicame una migraña',r)[0].id,'nlm_123');assert.deepEqual(rankHealthTopics('capital de Francia',r),[]);});

test('Consulta libre preventiva encuentra títulos por sinónimos y contenido relevante',()=>{
    const records=parseHealthTopics('<health-topics><health-topic title="Chequeos médicos" url="https://medlineplus.gov/spanish/healthcheckup.html" id="201" language="Spanish"><full-summary>Los exámenes de rutina y controles de salud ayudan a detectar problemas. La evaluación depende de la edad.</full-summary></health-topic><health-topic title="Vida saludable" url="https://medlineplus.gov/spanish/healthyliving.html" id="202" language="Spanish"><full-summary>La actividad física y una alimentación equilibrada son hábitos que contribuyen al bienestar.</full-summary></health-topic></health-topics>');
    assert.equal(rankHealthTopics('Qué revisiones médicas se recomiendan en general',records)[0].id,'nlm_201');
    assert.equal(rankHealthTopics('Cómo llevar una vida sana',records)[0].id,'nlm_202');
    assert.deepEqual(rankHealthTopics('capital de Francia',records),[]);
});
