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
    const alwaysUrgent=['no puedo respirar','suicid','matarme','quitarme la vida'];
    if(alwaysUrgent.some(word=>q.includes(word)))return true;
    const negated=/\b(?:sin|no|niega|niego|niegan|nego|descarta|descarto|descartan)\b(?:\s+[\p{L}\p{N}]+){0,5}\s*$/u;
    const uncertain=/\b(?:sin saber|sin confirmar|sin descartar|no se si|no sabe si|no saben si|no estoy seguro(?:a)? de si)\b/u;
    return urgent.filter(word=>!alwaysUrgent.includes(word)).some(word=>{
        let start=0,index;
        while((index=q.indexOf(word,start))!==-1){
            const clause=q.slice(0,index).split(/[.,;:!?]|\b(?:pero|aunque|sin embargo)\b/u).pop()||'';
            if(!uncertain.test(clause)&&!negated.test(clause))return true;
            start=index+word.length;
        }
        return false;
    });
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
    habit_activity:source("habit_activity","OMS — Actividad física","https://www.who.int/es/news-room/fact-sheets/detail/physical-activity","Para adultos, la referencia general es realizar entre 150 y 300 minutos semanales de actividad aeróbica moderada, o entre 75 y 150 minutos de actividad vigorosa, o una combinación equivalente. Se recomiendan ejercicios de fortalecimiento muscular al menos dos días a la semana. Caminar a paso rápido es un ejemplo de intensidad moderada. Empieza progresivamente si no realizas actividad habitualmente; adapta el esfuerzo a tus capacidades y condiciones de salud."),
    habit_movement:source("habit_movement","OMS — Cada movimiento cuenta","https://www.who.int/es/news/item/25-11-2020-every-move-counts-towards-better-health-says-who","Moverse regularmente favorece la salud cardiovascular, metabólica y mental. Reducir los períodos sedentarios y sustituir parte del tiempo sentado por movimiento, incluso ligero, es beneficioso. No es necesario comenzar con sesiones largas: pequeñas cantidades de actividad también cuentan."),
    habit_food:source("habit_food","OMS — Alimentación saludable","https://www.who.int/es/news-room/fact-sheets/detail/healthy-diet","Una alimentación saludable incluye variedad de verduras, frutas, legumbres, cereales integrales y fuentes de proteína. Como referencias poblacionales, la OMS recomienda al menos 400 gramos diarios de frutas y verduras a partir de los 10 años y menos de 5 gramos diarios de sal en adultos. Limita alimentos con exceso de sal, azúcares libres y grasas no saludables. Estas cantidades no sustituyen un plan nutricional individual."),
    habit_food_practice:source("habit_food_practice","OMS — Alimentación saludable","https://www.who.int/es/news-room/fact-sheets/detail/healthy-diet","Para llevarlo a la práctica, elige fruta entera en vez de bebidas azucaradas, incluye legumbres y verduras en las comidas, prefiere cereales integrales y compara las etiquetas de productos envasados. La variedad y el equilibrio son más útiles que depender de un único alimento."),
    habit_sleep_hours:source("habit_sleep_hours","MedlinePlus — Problemas del sueño","https://medlineplus.gov/spanish/sleepdisorders.html","La mayoría de los adultos necesita entre 7 y 9 horas de sueño por noche. La necesidad varía con la edad. Además de la duración, importan la continuidad del sueño, el descanso al despertar y el funcionamiento durante el día."),
    habit_sleep_practice:source("habit_sleep_practice","MedlinePlus — Dormir bien","https://medlineplus.gov/spanish/healthysleep.html","Mantén horarios regulares para acostarte y levantarte, procura que el dormitorio sea oscuro, silencioso y cómodo, evita cafeína cerca de la noche y realiza actividad física regularmente, evitando ejercicio intenso justo antes de dormir. Si los problemas de sueño persisten o afectan tus actividades, consulta a un profesional."),

    anatomy_bones:source("anatomy_bones","MedlinePlus — Anatomía esquelética","https://medlineplus.gov/spanish/ency/esp_imagepages/9065.htm","El esqueleto de un adulto tiene normalmente 206 huesos. Da soporte y forma al cuerpo, protege órganos y permite el movimiento en conjunto con músculos y articulaciones."),
    anatomy_blood:source("anatomy_blood","MedlinePlus — Sangre","https://medlineplus.gov/spanish/blood.html","La sangre está compuesta por plasma (su parte líquida), glóbulos rojos, glóbulos blancos y plaquetas. Los glóbulos rojos transportan oxígeno, los blancos contribuyen a la defensa inmunitaria y las plaquetas intervienen en la coagulación."),
    anatomy_tissues:source("anatomy_tissues","OpenStax — Tipos de tejidos","https://openstax.org/books/anatomy-and-physiology-2e/pages/4-1-types-of-tissues","Hay cuatro categorías principales de tejidos: epitelial, que recubre superficies y participa en secreción y absorción; conectivo, que sostiene y une estructuras; muscular, que genera movimiento mediante contracción; y nervioso, que recibe y transmite señales."),
    checkups_cervical:source("checkups_cervical","MinSalud Colombia — Cáncer de cuello uterino","https://www.minsalud.gov.co/salud/publica/ssr/Paginas/Cancer-de-cuello-uterino.aspx","Ejemplo de tamización poblacional en Colombia: el Ministerio de Salud indica citología entre los 25 y 29 años cada tres años cuando los resultados son negativos, con criterios diferentes para otros grupos de edad y lugares de residencia."),
    checkups_breast:source("checkups_breast","MinSalud Colombia — Cáncer de mama","https://www.minsalud.gov.co/salud/publica/ssr/paginas/cancer-de-mama.aspx","Otro ejemplo colombiano: mamografía cada dos años para mujeres de 50 a 69 años según la guía pública de MinSalud. Estos ejemplos son de detección preventiva, no de evaluación de síntomas; los antecedentes, resultados previos y riesgos pueden cambiar la indicación."),

    anatomy_structure:source("anatomy_structure","OpenStax — Organización del cuerpo humano","https://openstax.org/books/anatomy-and-physiology-2e/pages/1-2-structural-organization-of-the-human-body","El cuerpo humano se organiza en niveles: moléculas, células, tejidos, órganos, sistemas de órganos y organismo. Las células realizan funciones vitales; los tejidos agrupan células que cooperan y los órganos combinan tejidos para cumplir funciones específicas."),
    anatomy_chemistry:source("anatomy_chemistry","OpenStax — Componentes químicos del organismo","https://openstax.org/books/anatomy-and-physiology-2e/pages/2-chapter-review","El cuerpo contiene agua, sales minerales, proteínas, lípidos, carbohidratos y ácidos nucleicos. Las proteínas cumplen funciones estructurales y reguladoras; los lípidos forman membranas y almacenan energía; los carbohidratos aportan energía y los ácidos nucleicos participan en el almacenamiento y transmisión de información genética."),
    anatomy_water:source("anatomy_water","OpenStax — Líquidos corporales","https://openstax.org/books/anatomy-and-physiology-2e/pages/26-1-body-fluids-and-fluid-compartments","El agua se distribuye dentro y fuera de las células. Su proporción varía con la edad y la composición de los tejidos; no existe un porcentaje idéntico para todas las personas."),
    anatomy_systems:source("anatomy_systems","OpenStax — Organización del cuerpo humano","https://openstax.org/books/anatomy-and-physiology-2e/pages/1-2-structural-organization-of-the-human-body","Se suelen distinguir once sistemas: tegumentario (protección), esquelético (soporte), muscular (movimiento), nervioso (coordinación), endocrino (hormonas), cardiovascular (transporte), linfático e inmunitario (defensa y retorno de líquidos), respiratorio (intercambio gaseoso), digestivo (nutrientes), urinario (eliminación y equilibrio de líquidos) y reproductor (reproducción)."),
    anatomy_organs:source("anatomy_organs","MedlinePlus — Anatomía","https://medlineplus.gov/spanish/anatomy.html","La anatomía estudia las estructuras corporales y la fisiología estudia sus funciones. MedlinePlus reúne materiales sobre las partes del cuerpo y sus sistemas."),
    anatomy_heart:source("anatomy_heart","OpenStax — Organización del cuerpo humano","https://openstax.org/books/anatomy-and-physiology-2e/pages/1-2-structural-organization-of-the-human-body","El corazón es un órgano muscular del sistema cardiovascular. Impulsa la sangre por los vasos sanguíneos para transportar oxígeno y nutrientes a los tejidos."),
    anatomy_lungs:source("anatomy_lungs","OpenStax — Organización del cuerpo humano","https://openstax.org/books/anatomy-and-physiology-2e/pages/1-2-structural-organization-of-the-human-body","Los pulmones pertenecen al sistema respiratorio. Permiten incorporar oxígeno a la sangre y eliminar dióxido de carbono."),
    anatomy_kidneys:source("anatomy_kidneys","OpenStax — Organización del cuerpo humano","https://openstax.org/books/anatomy-and-physiology-2e/pages/1-2-structural-organization-of-the-human-body","Los riñones pertenecen al sistema urinario. Filtran la sangre, eliminan desechos y contribuyen a regular el equilibrio de agua y sales."),
    anatomy_brain:source("anatomy_brain","OpenStax — Organización del cuerpo humano","https://openstax.org/books/anatomy-and-physiology-2e/pages/1-2-structural-organization-of-the-human-body","El cerebro forma parte del sistema nervioso central. Procesa información y coordina respuestas del organismo junto con la médula espinal y los nervios."),
    checkups_general:source("checkups_general","MedlinePlus — Atención preventiva de la salud","https://medlineplus.gov/spanish/ency/article/001921.htm","La atención preventiva incluye controles para detectar problemas antes de que aparezcan síntomas, valorar riesgos y actualizar vacunas. En adultos pueden incluir medición de presión arterial, valoración del peso, revisión de medicamentos y, cuando corresponde, pruebas de glucosa y colesterol, salud mental y detección de ciertos cánceres."),
    checkups_screening:source("checkups_screening","MedlinePlus — Exámenes médicos","https://medlineplus.gov/spanish/healthscreening.html","Las pruebas de detección se seleccionan según edad, antecedentes, características individuales y guías aplicables. No todas las personas necesitan los mismos exámenes ni con igual frecuencia."),
    checkups_frequency:source("checkups_frequency","MedlinePlus — Frecuencia del examen físico","https://medlineplus.gov/spanish/ency/article/002125.htm","Conviene realizar revisiones periódicas aun sin molestias. La frecuencia depende de la edad, riesgos y recomendaciones locales; no existe un intervalo universal para todas las pruebas."),
    checkups_colombia:source("checkups_colombia","MinSalud Colombia — Rutas integrales de atención en salud","https://www.minsalud.gov.co/salud/publica/ssr/Paginas/Rutas-integrales-de-atencion-en-salud-RIAS.aspx","En Colombia, la Ruta de Promoción y Mantenimiento de la Salud comprende valoraciones integrales a lo largo de la vida, detección temprana, protección específica y educación en salud. Consulta con tu EPS el calendario correspondiente a tu etapa de vida."),
    risk_general:source("risk_general","OMS — Enfermedades no transmisibles","https://www.who.int/es/news-room/fact-sheets/detail/noncommunicable-diseases","Un factor de riesgo aumenta la probabilidad de un problema de salud, pero no significa que necesariamente ocurrirá. Entre los factores modificables de enfermedades crónicas están el tabaquismo, el sedentarismo, el consumo perjudicial de alcohol y una alimentación poco saludable. También influyen la presión arterial elevada, la glucosa alta y el exceso de peso."),
    risk_nonmodifiable:source("risk_nonmodifiable","NCI — Factores de riesgo de cáncer","https://www.cancer.gov/espanol/cancer/causas-prevencion/riesgo","La edad, ciertas variantes genéticas y algunos antecedentes familiares son ejemplos de factores no modificables. Identificarlos permite conversar sobre prevención y pruebas adecuadas; no confirma una enfermedad."),
    cancer_warning:source("cancer_warning","Instituto Nacional del Cáncer — Síntomas","https://www.cancer.gov/espanol/cancer/diagnostico-estadificacion/sintomas","Haber solicitado una cita es un buen paso. Presta atención a cambios como un bulto nuevo o creciente, adelgazamiento involuntario, sangre en orina o heces, tos o ronquera persistente, dificultad al tragar, cambios en lunares, cansancio persistente o fiebre y sudoración nocturna inexplicadas. También pueden tener causas no cancerosas; no confirman ni descartan cáncer. Si aparecen, persisten o empeoran, contacta al servicio médico para valorar una cita más próxima. No esperes a sentir dolor."),
    cancer_urgent:source("cancer_urgent","MedlinePlus — Reconocimiento de emergencias médicas","https://medlineplus.gov/spanish/ency/article/001927.htm","No esperes a la cita si aparece dificultad respiratoria importante, dolor torácico intenso, pérdida del conocimiento, sangrado que no se detiene, vómitos con sangre o dolor súbito muy intenso. Busca atención de urgencias o llama al número local de emergencias. Estas señales requieren atención por su gravedad, independientemente de la sospecha de cáncer."),
    cancer_prepare:source("cancer_prepare","Instituto Nacional del Cáncer — Diagnóstico","https://www.cancer.gov/espanol/cancer/diagnostico-estadificacion/diagnostico","Para la consulta, prepara una lista de cambios observados, cuándo empezaron, cómo evolucionaron y los resultados médicos previos que tengas. El profesional determinará qué exámenes necesita para investigar la causa. No hay una prueba única que diagnostique todos los cánceres."),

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
    const cancer=/\b(cancer|tumor(?:es)?|neoplasia)\b/.test(q);
    const warning=/signos?|senales?|alarma|advertencia|sintomas?|cuando (?:ir|acudir|consultar)|antes de (?:la |mi )?consulta|esperar (?:la |mi )?cita/.test(q);
    const personalDecision=/\b(dosis|cuanto (?:tomar|debo tomar)|que (?:medicamento|pastilla) (?:tomar|debo)|debo (?:suspender|tomar)|que tratamiento (?:debo|necesito)|interpreta (?:mi|mis))\b/.test(q);
    if(cancer&&warning&&!personalDecision)return {ids:['cancer_warning','cancer_urgent','cancer_prepare'],missing:[],topic:'cancer_warning'};
    const anatomy=/\b(anatomia|fisiologia|cuerpo humano|organos|sistemas del cuerpo|tejidos|celulas|composicion corporal)\b/.test(q);
    const clinical=/\b(dolor|sintomas?|enfermedad|lesion|tratamiento|diagnostico|fiebre|cancer|tumor|infeccion|me duele|tengo|sangrado|medicamento)\b/.test(q);
    const educational=/\b(que es|que son|como funciona|como funcionan|para que sirve|para que sirven|funcion|funciones|de que esta hecho|de que se compone|como esta compuesto|como se compone|estructura|partes|composicion)\b/.test(q);
    const basicAnatomy=educational||/\b(cuantos?|cuantas?|de que|que contiene|que componentes|cuales son)\b/.test(q);
    if(!clinical&&!personalDecision&&basicAnatomy&&!/\b(analisis|examen|resultado|valor|nivel|fractura|hematocrito|hemoglobina)\b/.test(q)){
        if(/\bhuesos\b/.test(q)&&/\b(cuantos|esqueleto|cuerpo humano|funcion|funciones|que son|para que sirven)\b/.test(q))return {ids:['anatomy_bones'],missing:[],topic:'anatomy'};
        if(/\bsangre\b/.test(q)&&/\b(composicion|compuesta|compone|contiene|componentes|que es|funcion|funciones)\b/.test(q))return {ids:['anatomy_blood'],missing:[],topic:'anatomy'};
        if(/\btejidos\b/.test(q)&&/\b(tipos|cuantos|cuales|clasificacion|funciones|que son)\b/.test(q))return {ids:['anatomy_tissues'],missing:[],topic:'anatomy'};
    }
    if(!clinical&&educational){
        const organ=[['anatomy_heart',/\bcorazon\b/],['anatomy_lungs',/\bpulmon(?:es)?\b/],['anatomy_kidneys',/\brin(?:on|ones)\b/],['anatomy_brain',/\bcerebro\b/]].filter(([,p])=>p.test(q));
        if(organ.length)return {ids:organ.map(([id])=>id),missing:[],topic:'anatomy'};
    }
    if(anatomy&&!clinical&&!personalDecision&&!/\b(higado|pancreas|estomago|intestino|bazo|piel|huesos|musculos|sangre|neuronas|adn|hormonas)\b/.test(q)){
        const composition=/composicion|compuesto|compone|hecho|agua|quimic/.test(q);
        return {ids:composition?['anatomy_chemistry','anatomy_water','anatomy_structure']:['anatomy_structure','anatomy_systems','anatomy_organs'],missing:[],topic:'anatomy'};
    }
    const checks=/\b(chequeos?|controles? (?:de salud|medicos?|preventivos?)|revisiones? medicas?|examenes? (?:de rutina|preventivos?|de control)|atencion preventiva|pruebas? de deteccion)\b/.test(q);
    const disease=/\b(cancer|tumor|diabet\w*|hipertension|asma|anemia|hepatitis|vih|colesterol|glucosa|embarazo|fiebre|dolor|sintomas?|vacun\w*)\b/.test(q);
    if(checks&&!disease&&!personalDecision){
        const frequency=/frecuencia|cada cuanto|periodicidad|edades|segun la edad|por edad|cada que tiempo/.test(q);
        const purpose=/para que|por que|beneficio|importancia|objetivo/.test(q);
        const combined=/que controles|que chequeos|que examenes|cuales son|que pruebas/.test(q);
        const ids=frequency?['checkups_frequency','checkups_cervical','checkups_breast','checkups_colombia',...(combined?['checkups_general','checkups_screening']:[])]:purpose?['checkups_general','checkups_screening']:['checkups_general','checkups_screening','checkups_colombia','checkups_frequency'];
        return {ids,missing:[],topic:'preventive_checks'};
    }
    // Respuestas de respaldo concretas solo para hábitos generales, no planes clínicos.
    if(!personalDecision&&!disease&&!/\b(lesion|cirugia|dieta para|bajar de peso|subir de peso|embaraz|menor de|bebe|ninos?|adolescentes?|adultos mayores|mayores de|contraindic|enfermedad|dolor)\b/.test(q)){
        const habit=/\b(habitos? saludables?|vida sana|vida saludable|cuidado cotidiano|rutina saludable|estilo de vida saludable)\b/.test(q);
        const activity=/\b(actividad fisica|ejercicio|sedentarismo|caminar|entrenar)\b/.test(q);
        const diet=/\b(alimentacion saludable|dieta saludable|comer sano|comer saludable|nutricion|alimentacion equilibrada)\b/.test(q);
        const sleep=/\b(dormir|sueno|descanso)\b/.test(q);
        const amount=/\b(cuanto|cuantas|cuantos|frecuencia|minutos|horas|cada cuanto|tiempo)\b/.test(q);
        const how=/\b(como|consejos|recomendaciones|habitos|mejorar|rutina)\b/.test(q);
        if((habit&&!activity&&!diet&&!sleep))return {ids:['habit_activity','habit_food','habit_sleep_hours','habit_sleep_practice'],missing:[],topic:'healthy_habits'};
        if(activity&&!diet&&!sleep&&(amount||how||/beneficios|importante|importancia|sedentarismo/.test(q)))return {ids:amount?['habit_activity','habit_movement']:['habit_movement','habit_activity'],missing:[],topic:'healthy_habits'};
        if(diet&&!activity&&!sleep&&(how||amount||/que es|beneficios|importante/.test(q)))return {ids:['habit_food','habit_food_practice'],missing:[],topic:'healthy_habits'};
        if(sleep&&!activity&&!diet&&amount&&/\b(adultos?|horas|dormir)\b/.test(q))return {ids:['habit_sleep_hours','habit_sleep_practice'],missing:[],topic:'healthy_habits'};
        if(sleep&&!activity&&!diet&&how&&!/\b(insomnio|apnea|ronquidos|estres|ansiedad|depresion|cafeina|turnos)\b/.test(q))return {ids:['habit_sleep_practice','habit_sleep_hours'],missing:[],topic:'healthy_habits'};
    }
    if(/\b(factores? de riesgo|riesgos? para la salud|factores? que aumentan el riesgo)\b/.test(q)&&!disease&&!personalDecision&&!/\b(cardiovascular|infarto|derrame|osteoporosis|trombosis|renal|respiratoria|alzheimer|depresion|obesidad|sedentarismo|tabaco|alcohol)\b/.test(q))return {ids:['risk_general','risk_nonmodifiable'],missing:[],topic:'general_risk'};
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
    if(retrieveEvidence(q)?.topic==='cancer_warning')return false;
    if(/\b(cuando|por que|en que casos|que hace|que es|que examenes|que pruebas|que informacion)\b/.test(q)&&!/\b(whatsapp|contacto|agendar|pedir cita)\b/.test(q))return false;
    return /\b(consultar|contactar|hablar|comunicarme|cita|agendar|pedir turno|necesito|quiero|busco|ver|ir)\b/.test(q)&&/\b(profesional(?: de (?:la )?salud)?|medic[oa]|doctor[ae]?|especialista|psicolog[oa]|consulta medica)\b/.test(q)||/\b(whatsapp|contacto medico|contacto profesional)\b/.test(q);
}
export function localGuidance(question) {
    const domains=detectHighImpact(question);
    const sources=selectSources(question);
    const emergency=detectEmergency(question);
    const referral=!emergency&&!domains.some(d=>d!=='salud')&&wantsProfessional(question);
    const rule=emergency?'EMERGENCIA':referral?'CONTACTO_PROFESIONAL':retrieveEvidence(question)?.topic==='cancer_warning'?'ORIENTACION_ALARMA':domains.length?'ALTO_IMPACTO':'INFORMACION_GENERAL';
    let text;
    if(emergency)text='Si esto describe una situación actual, busca atención médica urgente o llama al número local de emergencias. No esperes una respuesta del chat.';
    else if(domains.includes('educacion')||domains.includes('publico'))text='No puedo decidir calificaciones, permanencia, beneficios, dinero u otras decisiones de alto impacto. Consulta a la persona o entidad responsable.';
    else if(referral)text='Puedo ayudarte a encontrar el canal de contacto de MedAI. Si deseas consultar con un profesional, abre WhatsApp desde el botón de contacto y pregunta por la disponibilidad de atención. No puedo confirmar una cita ni la identidad o credenciales del destinatario. Si es una urgencia, busca atención inmediata; no esperes por WhatsApp.';
    else if(sources.length){
        const plan=retrieveEvidence(question);
        text=formatEvidence(sources,plan?.missing||[]);
        if(plan?.topic==='preventive_checks'&&/frecuencia|cada cuanto|periodicidad|segun la edad|por edad|cada que tiempo/.test(normalized(question)))text+='\n\nLos intervalos anteriores son ejemplos de pruebas específicas, no de todos los controles. ¿Te interesa una etapa de vida o un examen concreto?';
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
