// Reglas compartidas entre el navegador y el servidor. Sin dependencias.
export const POLICY_VERSION = '2026-11-24-v1';
export const DISCLOSURE = 'Soy una IA, puedo cometer errores. No sustituyo el criterio de un profesional.';
export const NO_INFORMATION = 'No tengo esa información. No dispongo de fuentes suficientes para responder con seguridad.';
export function redactPersonalData(text) {
    return String(text ?? '')
        .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu, '[correo]')
        .replace(/(?<!\d)(?:\+?57[ .-]?)?3\d{2}[ .-]?\d{3}[ .-]?\d{4}(?!\d)/g, '[celular]')
        .replace(/\b\d{6,10}\b/g, '[documento]');
}
const normalized = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const impact = {
    salud: ['dolor','medicamento','sintoma','diagnost','tratamiento','dosis','enfermedad','fiebre','salud','vacuna','embarazo','ansiedad','depresion','suicid','sangrado','respirar','cirugia','alergia'],
    educacion: ['nota','calificacion','expuls','sacar','permanencia','evaluacion','beca','admis'],
    publico: ['decision publica','subsidio','votacion','beneficio publico','servicio publico','dinero','prestamo','credito','empleo','despido']
};
const urgent = ['no puedo respirar','dificultad para respirar','dolor de pecho','dolor en el pecho','perdida de conocimiento','inconsciente','sangrado abundante','hemorragia','sobredosis','convulsion','suicid','matarme','quitarme la vida'];
export function detectHighImpact(question) {
    const q=normalized(question);
    const domains=[];
    if(impact.salud.some(word=>q.includes(word)))domains.push('salud');
    // Evitar falsos positivos: "evaluación médica", "notar síntomas" y
    // "sacar una cita" no son decisiones educativas.
    if(/\b(mis notas|nota escolar|notas escolares|calificacion(?:es)?|expulsion escolar|expulsar (?:a |un |una )?(?:estudiante|alumno)|permanencia (?:escolar|academica)|evaluacion (?:escolar|academica)|beca(?:s)?|admision (?:universitaria|escolar))\b/.test(q))domains.push('educacion');
    if(/\b(decision publica|subsidio(?:s)?|votacion|beneficio publico|servicio publico|dinero|prestamo(?:s)?|credito(?:s)?|empleo|despido)\b/.test(q))domains.push('publico');
    return domains;
}
export function detectEmergency(question) {
    const q=normalized(question);
    return urgent.some(word=>q.includes(word));
}
const source = (id,name,url,text) => Object.freeze({id,name,url,text});
const baseCatalog = Object.freeze({
    emergency: source('emergency','MedlinePlus — Reconocimiento de emergencias médicas','https://medlineplus.gov/spanish/ency/article/001927.htm','Ante signos de emergencia, busca atención inmediata y llama al número local de emergencias.'),
    medicine: source('medicine','MedlinePlus — Seguridad con los medicamentos','https://medlineplus.gov/spanish/ency/patientinstructions/000766.htm','Es importante verificar el medicamento, la dosis prescrita y el horario con el profesional que lo indica o dispensa.'),
    prevention: source('prevention','MedlinePlus — Atención preventiva de la salud','https://medlineplus.gov/spanish/ency/article/001921.htm','La atención preventiva incluye promover estilos de vida saludables y revisiones para detectar problemas de salud.'),
    vaccines: source('vaccines','MedlinePlus — Vacunación','https://medlineplus.gov/spanish/vaccines.html','Las vacunas ayudan a proteger contra determinadas enfermedades; consulta el esquema que corresponda con un profesional.'),
    lifestyle: source('lifestyle','MedlinePlus — Vida saludable','https://medlineplus.gov/spanish/ency/article/002393.htm','Los hábitos de vida saludables, incluida la actividad física, pueden favorecer la salud y la calidad de vida.'),
    nutrition: source('nutrition','MedlinePlus — Nutrición','https://medlineplus.gov/spanish/nutrition.html','Una alimentación saludable puede contribuir a reducir riesgos de algunas enfermedades crónicas.'),
    hypertension: source('hypertension','MedlinePlus — Presión arterial alta','https://medlineplus.gov/spanish/highbloodpressure.html','La hipertensión arterial es una afección en la que la presión que ejerce la sangre contra las paredes de las arterias permanece demasiado elevada. El corazón y los vasos sanguíneos están sometidos a mayor esfuerzo.'),
    diabetes: source('diabetes','MedlinePlus — Diabetes','https://medlineplus.gov/spanish/diabetes.html','La diabetes implica una concentración excesiva de glucosa en la sangre. El organismo puede no producir insulina suficiente o no aprovecharla adecuadamente. El diagnóstico requiere valoración y pruebas clínicas.'),
    sleep: source('sleep','MedlinePlus — Dormir bien','https://medlineplus.gov/spanish/healthysleep.html','Dormir favorece la concentración, la memoria y el funcionamiento del organismo. Las necesidades de sueño varían con la edad y el estado de salud; también importa su calidad.'),
    anxiety: source('anxiety','MedlinePlus — Ansiedad','https://medlineplus.gov/spanish/anxiety.html','La ansiedad es una respuesta emocional que puede incluir miedo, inquietud y tensión. Puede ser normal ante situaciones estresantes; si es persistente, excesiva o interfiere con la vida cotidiana, puede corresponder a un trastorno que requiere evaluación.'),
    antibiotics: source('antibiotics','MedlinePlus — Antibióticos','https://medlineplus.gov/spanish/antibiotics.html','Los antibióticos son medicamentos utilizados contra ciertas infecciones bacterianas. No actúan contra los virus, como los que causan la gripe y el resfriado común.'),
    asthma: source('asthma','MedlinePlus — Asma','https://medlineplus.gov/spanish/asthma.html','El asma es una enfermedad crónica de las vías respiratorias. Estas pueden inflamarse y estrecharse, dificultando el paso del aire.'),
    anemia: source('anemia','MedlinePlus — Anemia','https://medlineplus.gov/spanish/anemia.html','La anemia ocurre cuando faltan glóbulos rojos sanos o hemoglobina suficiente para transportar oxígeno de forma adecuada a los tejidos.')
});

/* Fragmentos educativos, paráfrasis con procedencia explícita.
 * Consultados el 2026-12-01. Pendientes de revisión clínica profesional.
 * El contenido no sustituye una valoración individual. */
const factRows = [
    [
        "hypertension_symptoms",
        "hypertension",
        "symptoms",
        "Síntomas",
        "OMS — Hipertensión",
        "https://www.who.int/es/news-room/fact-sheets/detail/hypertension",
        "La hipertensión suele ser silenciosa: muchas personas no sienten ningún síntoma. La ausencia de molestias no descarta la enfermedad."
    ],
    [
        "hypertension_risk",
        "hypertension",
        "risk",
        "Factores de riesgo",
        "OMS — Hipertensión",
        "https://www.who.int/es/news-room/fact-sheets/detail/hypertension",
        "Los antecedentes familiares, la edad, el exceso de peso, el consumo elevado de sal y la inactividad física aumentan el riesgo. No todas las personas tienen una causa identificable."
    ],
    [
        "hypertension_complications",
        "hypertension",
        "complications",
        "Por qué es importante",
        "OMS — Hipertensión",
        "https://www.who.int/es/news-room/fact-sheets/detail/hypertension",
        "Sin control adecuado puede dañar el corazón, el cerebro y los riñones, elevando el riesgo de infarto, accidente cerebrovascular y enfermedad renal."
    ],
    [
        "hypertension_detection",
        "hypertension",
        "detection",
        "Cómo se detecta",
        "MedlinePlus — Medición de la presión arterial",
        "https://medlineplus.gov/spanish/pruebas-de-laboratorio/medicion-de-la-presion-arterial/",
        "Se detecta mediante mediciones de la presión arterial. El primer valor corresponde a la contracción del corazón y el segundo a su relajación. La evaluación profesional y las mediciones repetidas permiten establecer el diagnóstico."
    ],
    [
        "hypertension_prevention",
        "hypertension",
        "prevention",
        "Prevención y control",
        "OMS — Hipertensión",
        "https://www.who.int/es/news-room/fact-sheets/detail/hypertension",
        "Reducir el exceso de sal, mantener actividad física, evitar el tabaco y seguir una alimentación equilibrada contribuye a prevenir y controlar la hipertensión. Algunas personas requieren medicamentos prescritos por un profesional."
    ],
    [
        "diabetes_types",
        "diabetes",
        "types",
        "Tipos",
        "MedlinePlus — Diabetes",
        "https://medlineplus.gov/spanish/diabetes.html",
        "En el tipo 1, el organismo produce poca o ninguna insulina; en el tipo 2, no la utiliza adecuadamente o no produce suficiente. La diabetes gestacional aparece durante el embarazo."
    ],
    [
        "diabetes_symptoms",
        "diabetes",
        "symptoms",
        "Síntomas",
        "MedlinePlus — Diabetes",
        "https://medlineplus.gov/spanish/diabetes.html",
        "Puede producir sed intensa, micción frecuente, fatiga y visión borrosa. Algunas personas con diabetes tipo 2 no notan síntomas durante años."
    ],
    [
        "diabetes_detection",
        "diabetes",
        "detection",
        "Cómo se detecta",
        "MedlinePlus — Diabetes",
        "https://medlineplus.gov/spanish/diabetes.html",
        "La diabetes se identifica mediante pruebas de glucosa en sangre, entre ellas la hemoglobina A1c. Un profesional interpreta los resultados."
    ],
    [
        "diabetes_prevention",
        "diabetes",
        "prevention",
        "Prevención",
        "MedlinePlus — Diabetes",
        "https://medlineplus.gov/spanish/diabetes.html",
        "La actividad física, una alimentación saludable y un peso adecuado pueden reducir el riesgo de diabetes tipo 2. Esto no previene la diabetes tipo 1."
    ],
    [
        "anxiety_symptoms",
        "anxiety",
        "symptoms",
        "Síntomas",
        "MedlinePlus — Ansiedad",
        "https://medlineplus.gov/spanish/anxiety.html",
        "Los trastornos de ansiedad pueden causar preocupación difícil de controlar, tensión, palpitaciones, mareo y evitación de actividades. Estos síntomas también pueden tener otras causas."
    ],
    [
        "anxiety_risk",
        "anxiety",
        "risk",
        "Factores asociados",
        "MedlinePlus — Ansiedad",
        "https://medlineplus.gov/spanish/anxiety.html",
        "No existe una causa única conocida. Pueden intervenir la predisposición genética, el estrés, experiencias vitales y factores biológicos."
    ],
    [
        "anxiety_detection",
        "anxiety",
        "detection",
        "Evaluación",
        "MedlinePlus — Ansiedad",
        "https://medlineplus.gov/spanish/anxiety.html",
        "Un profesional evalúa los síntomas y antecedentes y puede descartar otras causas físicas antes de establecer un diagnóstico."
    ],
    [
        "sleep_risk",
        "sleep",
        "complications",
        "Efectos de dormir poco",
        "MedlinePlus — Dormir bien",
        "https://medlineplus.gov/spanish/healthysleep.html",
        "Dormir insuficientemente perjudica la atención, la memoria y el estado de ánimo. Si ocurre de forma mantenida, se asocia con mayor riesgo de enfermedades cardiovasculares y metabólicas."
    ],
    [
        "sleep_prevention",
        "sleep",
        "prevention",
        "Hábitos de sueño",
        "MedlinePlus — Dormir bien",
        "https://medlineplus.gov/spanish/healthysleep.html",
        "Mantener horarios regulares, reservar tiempo suficiente para dormir y evitar cafeína por la tarde o noche puede mejorar el descanso."
    ],
    [
        "antibiotics_mechanism",
        "antibiotics",
        "mechanism",
        "Por qué no funcionan contra virus",
        "MedlinePlus — Infecciones virales",
        "https://medlineplus.gov/spanish/viralinfections.html",
        "Los antibióticos afectan estructuras o procesos propios de las bacterias. Los virus se reproducen utilizando células del organismo y no tienen esas mismas dianas; por eso los antibióticos no curan las infecciones virales."
    ],
    [
        "antibiotics_risk",
        "antibiotics",
        "risk",
        "Uso responsable",
        "MedlinePlus — Resistencia a los antibióticos",
        "https://medlineplus.gov/spanish/ency/patientinstructions/000957.htm",
        "El uso innecesario de antibióticos favorece la selección de bacterias resistentes y puede producir efectos adversos. La decisión de utilizarlos corresponde a un profesional."
    ],
    [
        "asthma_symptoms",
        "asthma",
        "symptoms",
        "Síntomas",
        "MedlinePlus — Asma",
        "https://medlineplus.gov/spanish/asthma.html",
        "Puede provocar tos, silbidos al respirar, opresión torácica y falta de aire. Los síntomas pueden variar con el tiempo."
    ],
    [
        "asthma_detection",
        "asthma",
        "detection",
        "Cómo se evalúa",
        "MedlinePlus — Asma",
        "https://medlineplus.gov/spanish/asthma.html",
        "La evaluación incluye antecedentes, síntomas y, cuando corresponde, pruebas de función pulmonar para medir el flujo de aire."
    ],
    [
        "anemia_risk",
        "anemia",
        "risk",
        "Causas",
        "MedlinePlus — Anemia",
        "https://medlineplus.gov/spanish/anemia.html",
        "Puede deberse a pérdidas de sangre, producción insuficiente de glóbulos rojos o destrucción acelerada de estos. La falta de hierro es una posible causa, pero no la única."
    ],
    [
        "anemia_symptoms",
        "anemia",
        "symptoms",
        "Síntomas",
        "MedlinePlus — Anemia",
        "https://medlineplus.gov/spanish/anemia.html",
        "Puede ocasionar cansancio, debilidad, palidez y mareos. Los síntomas no permiten identificar por sí solos el tipo o la causa de anemia."
    ],
    [
        "anemia_detection",
        "anemia",
        "detection",
        "Cómo se detecta",
        "MedlinePlus — Análisis de hemoglobina",
        "https://medlineplus.gov/spanish/pruebas-de-laboratorio/analisis-de-hemoglobina/",
        "Los análisis de sangre permiten medir la hemoglobina; otras pruebas pueden ayudar al profesional a identificar la causa."
    ]
];
const facets = Object.fromEntries(factRows.map(([id,topic,facet,heading,name,url,text])=>[id,Object.freeze({id,topic,facet,heading,name,url,text,reviewedAt:'2026-12-01'})]));
const commonFacts=Object.freeze({
    vaccination_overview:source('vaccination_overview','MinSalud Colombia — Vacunación durante el curso de vida','https://vacunacion.minsalud.gov.co/curso-de-vida','El esquema de vacunación cambia según el país, la etapa de vida, los antecedentes y los factores de riesgo. Como ejemplo, el Programa Ampliado de Inmunizaciones (PAI) de Colombia contempla vacunas desde el nacimiento hasta la edad adulta.'),
    vaccination_childhood:source('vaccination_childhood','MinSalud Colombia — Esquema para menores de 6 años','https://vacunacion.minsalud.gov.co/EV/Paginas/ninos-y-ninas-menores-de-6-anos.aspx','Al nacer: el esquema colombiano incluye BCG, que protege frente a formas graves de tuberculosis, y hepatitis B. Durante los primeros años se incluyen, entre otras, vacunas contra poliomielitis, difteria, tétanos, tosferina, Haemophilus influenzae tipo b, rotavirus, neumococo, sarampión, rubéola, paperas, hepatitis A y varicela. Hay dosis y refuerzos en distintas edades; revisa el calendario oficial.'),
    vaccination_adolescence:source('vaccination_adolescence','MinSalud Colombia — Vacunación contra VPH','https://vacunacion.minsalud.gov.co/EV/Paginas/vacunacion-contra-vph.aspx','Durante la niñez y adolescencia: el programa colombiano incluye vacunación contra el virus del papiloma humano (VPH) entre los 9 y 17 años para niñas y niños. Las condiciones individuales pueden modificar el esquema.'),
    vaccination_adults:source('vaccination_adults','MinSalud Colombia — Vacunación durante el curso de vida','https://vacunacion.minsalud.gov.co/curso-de-vida','En la adultez se revisan los esquemas incompletos y las vacunas correspondientes a la edad y al riesgo. Por ejemplo, el PAI contempla vacunación contra influenza para personas mayores y otros grupos priorizados, así como indicaciones específicas para gestantes y viajeros. No todas las personas requieren las mismas vacunas o refuerzos.'),
    vaccination_records:source('vaccination_records','MinSalud Colombia — Registro de vacunación','https://vacunacion.minsalud.gov.co/Vacunas/Paginas/registro-de-la-vacunacion.aspx','Para identificar vacunas pendientes, el personal de vacunación debe revisar el carné y los registros disponibles. En Colombia puedes solicitar una copia en la institución que aplicó las vacunas y consultar el portal oficial Mi Vacuna. Si faltan registros, un profesional determina cómo completar el esquema según la edad y el riesgo.'),

    fever:source('fever','MedlinePlus — Fiebre','https://medlineplus.gov/spanish/fever.html','La fiebre es un aumento de la temperatura corporal y suele ser una respuesta a una infección. Es un signo, no una enfermedad por sí misma. Su manejo depende de la causa.'),
    fever_vaccines:source('fever_vaccines','MedlinePlus — Vacunación','https://medlineplus.gov/spanish/vaccines.html','No existe una vacuna para bajar la fiebre en general. Las vacunas previenen enfermedades específicas que pueden provocar fiebre; no son un tratamiento para una fiebre ya presente. Si te refieres a una enfermedad concreta, como la fiebre amarilla, es una consulta diferente.'),
    vaccine_reaction:source('vaccine_reaction','MedlinePlus — Seguridad de las vacunas','https://medlineplus.gov/spanish/vaccinesafety.html','Algunas vacunas pueden provocar una elevación leve y transitoria de la temperatura. Si hay síntomas preocupantes tras vacunarse, consulta a un profesional.'),
    fever_care:source('fever_care','MedlinePlus — Fiebre','https://medlineplus.gov/spanish/fever.html','La causa de la fiebre determina su manejo. Mantener una hidratación adecuada es importante; no se puede elegir un medicamento ni una dosis individual sin conocer el contexto clínico.'),
    fever_yellow:source('fever_yellow','MedlinePlus — Fiebre amarilla','https://medlineplus.gov/spanish/yellowfever.html','La fiebre amarilla es una infección viral transmitida por mosquitos. Existe vacunación preventiva contra esta enfermedad específica. La indicación depende del riesgo de exposición y de las condiciones individuales; consulta a un profesional o servicio de vacunación.')
});
export const catalog=Object.freeze({...baseCatalog,...facets,...commonFacts});
const topics = [
    ['hypertension',/hipertension|presion arterial alta|tension arterial alta|presion arterial|tension arterial/,['hypertension','hypertension_symptoms','hypertension_complications','hypertension_detection']],
    ['diabetes',/diabet|glucosa/,['diabetes','diabetes_types','diabetes_symptoms','diabetes_detection']],
    ['anxiety',/ansiedad|angustia/,['anxiety','anxiety_symptoms','anxiety_detection']],
    ['sleep',/dormir|sueno|insomnio/,['sleep','sleep_risk','sleep_prevention']],
    ['antibiotics',/antibiotic/,['antibiotics','antibiotics_mechanism','antibiotics_risk']],
    ['asthma',/\basma\b/,['asthma','asthma_symptoms','asthma_detection']],
    ['anemia',/\banemia\b|hemoglobina/,['anemia','anemia_risk','anemia_symptoms','anemia_detection']]
];
const intents = [
    ['definition',/\bque (es|son|significa)\b|definicion|en que consiste/],
    ['symptoms',/sintom|signos|manifestacion|como se manifiesta/],
    ['risk',/causas?|factores de riesgo|por que se produce|por que aparece/],
    ['complications',/complicacion|consecuencia|efectos de|por que es (importante|peligros)|riesgo de no/],
    ['detection',/diagnostic|detectar|se mide|medicion|como saber|pruebas|examen|cuando (consultar|deberia consultar)/],
    ['prevention',/prevenir|prevencion|evitar|controlar|habitos|dormir mejor/],
    ['types',/tipos|clasificacion/],
    ['mechanism',/virus|como funcion|por que no funcion/]
];
// Para temas reconocidos, exigir que se cubra la intención, en lugar de elegir
// un párrafo genérico solo por compartir el nombre de la enfermedad.
export function retrieveEvidence(question){
    const q=normalized(question).replace(/\bcalentura\b|\btemperatura alta\b/g,'fiebre').replace(/\bvacunita\b/g,'vacuna');
    // Preguntas sobre calendarios, antecedentes y vacunación por edades.
    // No asumir el país ni convertir información poblacional en una indicación personal.
    const schedule=/vacun|inmuniz|inmunis/.test(q)&&/esquema|calendario|carn[eé]|nacim|nacer|recien nacido|infancia|adolescen|adult|edad|refuerzo|pendiente|me falta|debo tener|deberia tener|debo poner|debo recibir|debo aplicar|me corresponde|me toca|me han puesto|me he puesto|tengo que tener|tengo que poner|hasta hoy|a lo largo|al dia|desde peque/.test(q);
    const vaccineIssue=/fiebre|reaccion|alergia|efecto secundario|contraindic|embaraz|inmunosupr|dosis|cuantas|intervalo|me puedo|puedo vacunar|me pueden|es seguro|contra el|contra la|contra los|contra las|para viajar|viaje|viajar|vph|papiloma|tetan|influenza|covid|sarampion|varicela|hepatitis|rabia|dengue|neumococo|rotavirus|polio|tosferina|bcg|meningococ|gripe/.test(q);
    if(schedule&&!vaccineIssue)return {ids:['vaccination_overview','vaccination_childhood','vaccination_adolescence','vaccination_adults','vaccination_records'],missing:[],topic:'vaccination_schedule'};
    if(/\bfiebre amarilla\b/.test(q))return {ids:['fever_yellow'],missing:[],topic:'fever_yellow'};
    if(/\bfiebre\b/.test(q)&&!/\b(tifoidea|dengue|malaria|paludismo|reumatica|hemorragica|escarlatina|mediterranea|por garrapatas)\b/.test(q)){
        if(/\b(dosis|cuantos? (mg|miligramos)|cuanto (tomar|debo tomar)|me (inyecto|tomo)|que (medicamento|pastilla) (tomar|debo)|debo (dejar|suspender|tomar))\b/.test(q))return {ids:[],missing:['valoración individual'],topic:'fever'};
        if(/vacun/.test(q)){
            const reaction=/despues de|tras |me vacun|causa.*fiebre|provoca.*fiebre|fiebre.*por.*vacun/.test(q);
            return {ids:reaction?['vaccine_reaction','fever_care']:['fever_vaccines','fever','vaccine_reaction'],missing:[],topic:'fever'};
        }
        return {ids:['fever','fever_care'],missing:[],topic:'fever'};
    }
    const matches=topics.filter(([,pattern])=>pattern.test(q));
    if(matches.length!==1)return null;
    const [topic,,defaults]=matches[0];
    const requested=intents.filter(([,pattern])=>pattern.test(q)).map(([intent])=>intent);
    const ids=[],missing=[];
    if(!requested.length||requested.includes('definition'))ids.push(...defaults);
    for(const intent of requested){
        if(intent==='definition')continue;
        const matched=Object.values(facets).filter(f=>f.topic===topic&&f.facet===intent).map(f=>f.id);
        if(!matched.length)missing.push(intent);else ids.push(...matched);
    }
    // No recomendar dosis, tratamientos ni interpretar mediciones personales.
    if(/\b(dosis|cuanto (tomar|debo tomar)|que (medicamento|pastilla) (tomar|debo)|debo (dejar|suspender|tomar)|tengo [0-9]+|mi (presion|glucosa) (es|esta|mide))\b/.test(q))return {ids:[],missing:['valoración individual'],topic};
    const unique=[...new Set(ids)].slice(0,6);
    return {ids:unique,missing,topic};
}
export function uniqueSources(items){
    const seen=new Set();
    return items.filter(s=>{if(seen.has(s.url))return false;seen.add(s.url);return true;}).map(({id,name,url})=>({id,name,url}));
}
export function formatEvidence(items,missing=[]){
    const refs=uniqueSources(items);
    const text=items.map((item,i)=>((item.heading&&i>0?item.heading+': ':'')+item.text+' ['+(refs.findIndex(ref=>ref.url===item.url)+1)+']')).join('\n\n');
    return text+(missing.length?'\n\nNo dispongo de evidencia suficiente para cubrir todos los aspectos solicitados.':'')+'\n\nInformación general; no constituye una valoración individual.';
}

export function selectSources(question) {
    const q=normalized(question), out=[];
    if(!detectEmergency(q)){const retrieved=retrieveEvidence(q);if(retrieved)return retrieved.ids.map(id=>catalog[id]);}
    if(detectEmergency(q))out.push(catalog.emergency);
    if(/medicament|farmac|dosis|pastill/.test(q))out.push(catalog.medicine);
    if(/prevencion|preventiv|control(?:es)? de salud|chequeo(?:s)?|revision medica|examen(?:es)? de rutina/.test(q))out.push(catalog.prevention);
    if(/vacun/.test(q))out.push(catalog.vaccines);
    if(/habitos|actividad fisica|ejercicio|vida saludable|bienestar|cuidado cotidiano|rutina saludable/.test(q))out.push(catalog.lifestyle);
    if(/nutricion|alimentacion|comer/.test(q))out.push(catalog.nutrition);
    if(/hipertension|presion arterial|tension arterial/.test(q))out.push(catalog.hypertension);
    if(/diabet|glucosa/.test(q))out.push(catalog.diabetes);
    if(/dormir|sueno|insomnio/.test(q))out.push(catalog.sleep);
    if(/ansiedad|angustia/.test(q))out.push(catalog.anxiety);
    return out;
}
export function sourceNotice(sources = []) {
    const names=sources.map(s=>typeof s==='string'?s:s.name);
    if(names.length===0)return 'Sin fuentes verificadas para esta consulta. No uses esta respuesta para tomar decisiones.';
    return 'Fuentes consultadas ('+names.length+'): '+names.join(', ')+'.';
}
// La aplicación es de salud: si no existe evidencia suficiente, no adivina.
// Las respuestas de esta fase se generan mediante reglas y extractos revisados,
// no por un modelo externo. Una lista de palabras no es un clasificador clínico.
// Contacto elegido por el administrador; no es un servicio de emergencias.
// No se adjuntan síntomas, identificadores ni historial al abrir WhatsApp.
export const CONTACT_URL='https://wa.me/573013264211';
export function wantsProfessional(question){
    const q=normalized(question);
    if(/\b(no (necesito|quiero|deseo)|sin (consultar|contactar))\b/.test(q))return false;
    if(/\b(cuando|por que|en que casos|que hace|que es|que examenes|que pruebas|que informacion)\b/.test(q)&&!/\b(whatsapp|contacto|agendar|pedir cita)\b/.test(q))return false;
    return /\b(consultar|contactar|hablar|comunicarme|cita|agendar|pedir turno|necesito|quiero|busco|ver|ir)\b/.test(q)&&/\b(profesional(?: de (?:la )?salud)?|medic[oa]|doctor[ae]?|especialista|psicolog[oa]|consulta medica)\b/.test(q)||/\b(whatsapp|contacto medico|contacto profesional)\b/.test(q);
}
export function localGuidance(question) {
    const domains=detectHighImpact(question);
    const sources=selectSources(question);
    const emergency=detectEmergency(question);
    const referral=!emergency&&!domains.some(d=>d!=='salud')&&wantsProfessional(question);
    const rule=emergency?'EMERGENCIA':referral?'CONTACTO_PROFESIONAL':domains.length?'ALTO_IMPACTO':'INFORMACION_GENERAL';
    let text;
    if(emergency)text='Si esto describe una situación actual, busca atención médica urgente o llama al número local de emergencias. No esperes una respuesta del chat.';
    else if(domains.includes('educacion')||domains.includes('publico'))text='No puedo decidir calificaciones, permanencia, beneficios, dinero u otras decisiones de alto impacto. Consulta a la persona o entidad responsable.';
    else if(referral)text='Puedo ayudarte a encontrar el canal de contacto de MedAI. Si deseas consultar con un profesional, abre WhatsApp desde el botón de contacto y pregunta por la disponibilidad de atención. No puedo confirmar una cita ni la identidad o credenciales del destinatario. Si es una urgencia, busca atención inmediata; no esperes por WhatsApp.';
    else if(sources.length){
        const plan=retrieveEvidence(question);
        text=formatEvidence(sources,plan?.missing||[]);
        if(plan?.topic==='vaccination_schedule')text+='\n\n¿En qué país quieres consultar el esquema y qué etapa de vida te interesa (infancia, adolescencia o adultez)? Para la demo usa un ejemplo ficticio. No necesito tu fecha de nacimiento, documento, historial médico ni una foto del carné. Esta guía es general; el calendario oficial y el personal de vacunación determinan las dosis correspondientes.';
    }
    else text=NO_INFORMATION+' Consulta a un profesional de salud si necesitas una valoración individual.';
    // No presentar fuentes no utilizadas en una decisión fuera del ámbito.
    const used=referral||(!emergency&&(domains.includes('educacion')||domains.includes('publico')))?[]:sources;
    const refs=uniqueSources(used);
    return {text,rule,domains,sources:refs,sourceNotice:sourceNotice(refs),disclosure:(referral?'Información de contacto configurada por MedAI, no una valoración médica. ':'Orientación automática mediante reglas revisadas. ')+DISCLOSURE,generatedBy:'rules',policyVersion:POLICY_VERSION};
}
export function validConsent(value, operation) {
    return !!value && value.version===POLICY_VERSION && value.operation===operation && value.accepted===true;
}
export function safeRevision(original, revised) {
    // Una comprobación conservadora de números/negaciones; no garantiza semántica.
    const tokens=s=>normalized(s).match(/\[correo\]|\[celular\]|\[documento\]|\d+(?:[.,]\d+)?|\b(?:no|sin|nunca|jamas|niega|ningun[oa]?)\b/g)||[];
    return JSON.stringify(tokens(original))===JSON.stringify(tokens(revised));
}
