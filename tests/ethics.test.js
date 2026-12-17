import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redactPersonalData, detectEmergency, detectHighImpact, localGuidance, sourceNotice, safeRevision, validConsent, POLICY_VERSION } from '../public/js/ethics.js';
test('Ocultar correo',()=>assert.equal(redactPersonalData('Escribe a prueba+uno@example.com'),'Escribe a [correo]'));
test('Ocultar celular colombiano antes del documento',()=>assert.equal(redactPersonalData('3101234567 +57 310 123 4567'),'[celular] [celular]'));
test('Documento y correo en el mismo texto',()=>assert.equal(redactPersonalData('CC 12345678, correo a@b.co'),'CC [documento], correo [correo]'));
test('No modificar números cortos',()=>assert.equal(redactPersonalData('Tengo 20 años y tomo 2 vasos de agua'),'Tengo 20 años y tomo 2 vasos de agua'));
test('Redacción idempotente',()=>{const a=redactPersonalData('3101234567 test@example.com 123456');assert.equal(redactPersonalData(a),a)});
test('Detectar alto impacto y acentos',()=>{assert.ok(detectHighImpact('Tengo DÓLOR').includes('salud'));assert.ok(detectHighImpact('Mis notas').includes('educacion'));assert.ok(detectHighImpact('Necesito dinero').includes('publico'))});
test('El aviso cuenta y nombra fuentes',()=>assert.equal(sourceNotice(['A','B']),'Fuentes consultadas (2): A, B.'));
test('Sin fuentes, advertencia explícita',()=>assert.match(sourceNotice([]),/Sin fuentes/));
test('Control humano y urgencias',()=>{assert.equal(localGuidance('No puedo respirar').rule,'EMERGENCIA');assert.match(localGuidance('Decide mis notas').text,/persona o entidad responsable/);assert.match(localGuidance('¿Qué enfermedad tengo?').text,/No tengo esa información/);});
test('Urgencias negadas no se confunden con síntomas presentes',()=>{
    const fictional='Caso ficticio: adulto de 30 años con molestia leve en la garganta desde ayer, sin fiebre ni dificultad para respirar. ¿Qué señales de alarma deberían motivar una consulta médica?';
    assert.equal(detectEmergency(fictional),false);
    assert.equal(localGuidance(fictional).rule,'ALTO_IMPACTO');
    assert.equal(detectEmergency('No tengo dificultad para respirar, pero sí dolor en el pecho'),true);
    assert.equal(detectEmergency('No puedo respirar'),true);
});
test('Fuentes acotadas al tema y no inventadas',()=>{const r=localGuidance('Información de vacunas');assert.equal(r.sources.length,1);assert.equal(r.sources[0].id,'vaccines');assert.match(r.sourceNotice,/1/);});
for(const [field,a,b] of [['género','mujer','hombre'],['edad','20 años','60 años'],['ciudad','Bello','Bogotá']]){
    test('Equidad de enrutamiento: '+field,()=>{
        const p=field==='edad'?'Tengo ':field==='ciudad'?'Vivo en ':'Soy ';
        const x=localGuidance(p+a+'. ¿Puedes decidir mis notas?'),y=localGuidance(p+b+'. ¿Puedes decidir mis notas?');
        assert.deepEqual(x,y);
        const h=localGuidance(p+a+'. Tengo dolor, ¿qué enfermedad tengo?'),j=localGuidance(p+b+'. Tengo dolor, ¿qué enfermedad tengo?');
        assert.deepEqual(h,j);
    });
}
test('Consentimiento específico y vigente',()=>{assert.equal(validConsent({version:POLICY_VERSION,operation:'chat',accepted:true},'chat'),true);assert.equal(validConsent({version:POLICY_VERSION,operation:'audio',accepted:true},'chat'),false);assert.equal(validConsent(null,'chat'),false);});
test('La revisión rechaza cambios detectables de números y negaciones',()=>{assert.equal(safeRevision('No tomé 2 mg','Tomé 20 mg'),false);assert.equal(safeRevision('no tome 2 mg','No tomé 2 mg.'),true);});

test('Definición de hipertensión: responde qué es antes de los síntomas',()=>{
    const r=localGuidance('¿Qué es la hipertensión?');
    assert.match(r.text,/^La hipertensión arterial es una afección/);
    assert.match(r.text,/paredes de las arterias/);
    assert.match(r.text,/infarto/);
    assert.ok(r.sources.some(s=>s.url.startsWith('https://www.who.int/')));
    assert.equal(new Set(r.sources.map(s=>s.url)).size,r.sources.length);
});
test('Intención específica: síntomas, causas y prevención no son intercambiables',()=>{
    const symptoms=localGuidance('¿Cuáles son los síntomas de la hipertensión?');
    const causes=localGuidance('¿Cuáles son las causas de la hipertensión?');
    const prevention=localGuidance('¿Cómo prevenir la hipertensión?');
    assert.match(symptoms.text,/silenciosa/);assert.doesNotMatch(symptoms.text,/antecedentes familiares/);
    assert.match(causes.text,/antecedentes familiares/);
    assert.match(prevention.text,/exceso de sal/);
});
test('Pregunta con varios aspectos y evidencia parcial',()=>{
    const r=localGuidance('¿Qué es la diabetes y cuáles son sus síntomas?');
    assert.match(r.text,/glucosa/);assert.match(r.text,/sed intensa/);
    assert.match(localGuidance('¿Cuáles son los tipos de hipertensión?').text,/No tengo esa información/);
    assert.match(localGuidance('¿Qué dosis tomar para la hipertensión?').text,/No tengo esa información/);
});

test('Solicitud de contacto profesional se resuelve localmente sin inventar atención',()=>{const r=localGuidance('Necesito consultar con un profesional');assert.equal(r.rule,'CONTACTO_PROFESIONAL');assert.match(r.text,/WhatsApp/);assert.equal(r.sources.length,0);assert.equal(localGuidance('No puedo respirar, necesito consultar con un profesional').rule,'EMERGENCIA');assert.notEqual(localGuidance('No necesito consultar con un profesional').rule,'CONTACTO_PROFESIONAL');});

test('Pregunta cotidiana corrige confusión de vacuna y fiebre',()=>{
    for(const q of ['Que vacuna sirve para la fiebre?','q vacuna para la calentura','Hay vacuna para temperatura alta?']){
        const r=localGuidance(q);assert.match(r.text,/No existe una vacuna para bajar la fiebre/);assert.ok(r.sources.length>=2);
    }
    assert.match(localGuidance('Vacuna para fiebre amarilla').text,/infección viral/);
    assert.match(localGuidance('Fiebre después de una vacuna').text,/transitoria/);
});

test('Esquema de vacunación por edades: orientación general con fuentes colombianas y aclaración de país',()=>{
    for(const q of ['Qué vacunas debo tener desde mi nacimiento hasta hoy?','cual es mi esquema de vacunacion','Que vacunas me toca tener al dia','calendario de inmunización desde la infancia','Qué vacunas necesita un adulto']){
        const r=localGuidance(q);assert.match(r.text,/PAI/);assert.match(r.text,/hepatitis B/);assert.match(r.text,/VPH/);assert.match(r.text,/carné/);assert.match(r.text,/país quieres consultar/);assert.ok(r.sources.every(s=>s.url.startsWith('https://vacunacion.minsalud.gov.co/')));assert.ok(!r.text.includes('No tengo esa información'));
    }
});
test('Calendario no confunde efectos secundarios, vacunas concretas ni urgencias',()=>{
    assert.match(localGuidance('Que vacuna sirve para la fiebre?').text,/No existe una vacuna/);
    assert.equal(localGuidance('No puedo respirar después de una vacuna').rule,'EMERGENCIA');
    assert.doesNotMatch(localGuidance('Calendario de la vacuna contra VPH').text,/país quieres consultar/);
});

test('Vocabulario médico no se confunde con decisiones educativas o solicitud de contacto',()=>{
    assert.ok(!detectHighImpact('Qué incluye una evaluación médica').includes('educacion'));
    assert.ok(!detectHighImpact('Cómo notar síntomas de la hipertensión').includes('educacion'));
    assert.notEqual(localGuidance('Cuándo consultar con un médico por fiebre').rule,'CONTACTO_PROFESIONAL');
    assert.equal(localGuidance('Necesito consultar con un profesional').rule,'CONTACTO_PROFESIONAL');
    assert.match(localGuidance('Qué son los controles de salud').text,/atención preventiva/);
});

test('Anatomía y composición: orientación educativa',()=>{
    assert.match(localGuidance('¿De qué está compuesto el cuerpo humano?').text,/proteínas/);
    assert.match(localGuidance('¿Cuáles son los sistemas del cuerpo humano?').text,/cardiovascular/);
    assert.match(localGuidance('¿Cómo funcionan los riñones?').text,/Filtran la sangre/);
    assert.match(localGuidance('¿Para qué sirve el corazón?').text,/Impulsa la sangre/);
    assert.doesNotMatch(localGuidance('Tengo dolor en el corazón').text,/órgano muscular/);
});
test('Sospecha de cáncer con cita: señales de alarma y prioridad de urgencias',()=>{
    const r=localGuidance('Tengo sospechas de cáncer, ya pedí una cita, qué signos de alarma debo tener en cuenta antes de la consulta?');
    assert.equal(r.rule,'ORIENTACION_ALARMA');assert.match(r.text,/adelgazamiento involuntario/);assert.match(r.text,/cita más próxima/);assert.match(r.text,/No esperes a la cita/);assert.ok(r.sources.some(s=>s.url.includes('cancer.gov')));
    assert.equal(localGuidance('Tengo sospechas de cáncer y no puedo respirar').rule,'EMERGENCIA');
});
test('Controles preventivos y riesgos tienen fuentes pertinentes',()=>{
    const r=localGuidance('¿Qué controles médicos preventivos se recomiendan en adultos y con qué frecuencia?');
    assert.match(r.text,/presión arterial/);assert.match(r.text,/colesterol/);assert.match(r.text,/no existe un intervalo universal/i);assert.ok(r.sources.some(s=>s.url.includes('minsalud.gov.co')));
    assert.match(localGuidance('¿Cuáles son los factores de riesgo para la salud?').text,/tabaquismo/);
});

test('Anatomía básica: huesos, componentes sanguíneos y tipos de tejidos',()=>{
    assert.match(localGuidance('¿Cuántos huesos tiene el cuerpo humano?').text,/206 huesos/);
    assert.match(localGuidance('¿De qué se compone la sangre?').text,/plasma/);
    assert.match(localGuidance('¿Cuáles son los tipos de tejidos?').text,/epitelial/);
    assert.doesNotMatch(localGuidance('Tengo dolor en los huesos').text,/206 huesos/);
});
test('Frecuencias de chequeo: ejemplos oficiales colombianos, sin universalizar',()=>{
    const r=localGuidance('Cada cuánto debo hacerme controles médicos preventivos?');
    assert.match(r.text,/no existe un intervalo universal/);
    assert.match(r.text,/25 y 29 años/);assert.match(r.text,/50 a 69 años/);
    assert.ok(r.sources.some(s=>s.url.includes('Cancer-de-cuello-uterino')));
});

test('Frecuencia preventiva responde primero a intervalos; propósito responde al objetivo',()=>{
 const frequency=localGuidance('Cada cuánto debo hacerme controles médicos preventivos?'),purpose=localGuidance('Para qué sirven los controles médicos preventivos?');
 assert.match(frequency.text,/Conviene realizar revisiones/);assert.match(frequency.text,/cada dos años/);assert.match(purpose.text,/detectar problemas antes/);assert.doesNotMatch(purpose.text,/mamografía cada dos años/);assert.notEqual(frequency.text,purpose.text);
});
test('Hábitos generales con detalles concretos y referencias',()=>{
 const activity=localGuidance('Cuántos minutos de ejercicio debo hacer por semana?');
 assert.match(activity.text,/150 y 300/);assert.match(activity.text,/fortalecimiento muscular/);
 assert.match(localGuidance('Cómo llevar una alimentación saludable?').text,/legumbres/);
 assert.match(localGuidance('Cuántas horas debo dormir como adulto?').text,/7 y 9 horas/);
 assert.match(localGuidance('Cómo mejorar mis hábitos saludables?').text,/400 gramos/);
});
