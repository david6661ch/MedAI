import { pathToFileURL } from 'node:url';

const UMBRAL_CONTEXTO_LARGO = 200_000;
const TICKS_POR_USD = 10_000_000_000;
const MILLON_TOKENS = 1_000_000;

export const MODELOS_GROK = Object.freeze({
    'grok-4.7': {
        maxContextTokens: 500_000,
        standard: { input: 2, cached: 0.5, output: 6 },
        long: { input: 4, cached: 1, output: 12 }
    },
    'grok-4.6': {
        maxContextTokens: 500_000,
        standard: { input: 2, cached: 0.5, output: 6 },
        long: { input: 4, cached: 1, output: 12 }
    },
    'grok-4.5': {
        maxContextTokens: 500_000,
        standard: { input: 2, cached: 0.3, output: 6 },
        long: { input: 4, cached: 0.6, output: 12 }
    },
    'grok-4.3': {
        maxContextTokens: 1_000_000,
        standard: { input: 1.25, cached: 0.2, output: 2.5 },
        long: { input: 2.5, cached: 0.4, output: 5 }
    }
});

/**
 * Presupuesto aproximado: ~4 caracteres por token.
 * El tokenizador real de xAI divide el texto de otra manera y la API puede
 * agregar tokens de sistema predefinidos; para uso real, prefiere usage de la API.
 */
export function estimarTokensGrok(texto) {
    if (typeof texto !== 'string') {
        throw new TypeError('El texto para estimar tokens debe ser una cadena.');
    }
    return Math.ceil(texto.length / 4);
}

function validarTokens(nombre, valor) {
    if (!Number.isSafeInteger(valor) || valor < 0) {
        throw new RangeError(`${nombre} debe ser un entero seguro mayor o igual a cero.`);
    }
}

function calcularCosto({ inputTokens, cachedTokens, outputTokens, rates }) {
    return (
        inputTokens * rates.input +
        cachedTokens * rates.cached +
        outputTokens * rates.output
    ) / MILLON_TOKENS;
}

function obtenerCostoReal(costInUsdTicks, respuestaXai) {
    const ticks = costInUsdTicks ??
        respuestaXai?.cost_in_usd_ticks ??
        respuestaXai?.usage?.cost_in_usd_ticks;
    if (ticks === undefined || ticks === null) return null;
    if (!Number.isFinite(ticks) || ticks < 0) {
        throw new RangeError('cost_in_usd_ticks debe ser un número finito no negativo.');
    }
    return ticks / TICKS_POR_USD;
}

function calcularEscenario({ inputTokens, cachedTokens, outputTokens, model, copPerUsd }) {
    const promptTokens = inputTokens + cachedTokens;
    validarTokens('promptTokens', promptTokens);
    validarTokens('contextTokens', promptTokens + outputTokens);
    const longContext = promptTokens >= UMBRAL_CONTEXTO_LARGO;
    const rates = model[longContext ? 'long' : 'standard'];
    const costUsd = calcularCosto({ inputTokens, cachedTokens, outputTokens, rates });
    return {
        promptTokens,
        inputTokens,
        cachedTokens,
        outputTokens,
        contextTokens: promptTokens + outputTokens,
        contextUsedPercent: ((promptTokens + outputTokens) / model.maxContextTokens) * 100,
        longContext,
        rates,
        costUsd,
        costCop: copPerUsd === null ? null : costUsd * copPerUsd
    };
}

/**
 * Calcula una consulta tipo, sus proyecciones y escenarios de reducción.
 * cachedTokens son tokens cacheados adicionales a los textos no cacheados.
 */
export function calcularCostosGrok({
    model: modelName,
    instrucciones = '',
    historial = '',
    pregunta = '',
    cachedTokens = 0,
    maxOutputTokens = 512,
    tokensPerSecond = 40,
    ttftSeconds = 0.5,
    limiteGastoMensualUSD = null,
    topeConsultasPorUsuario = null,
    copPerUsd = null,
    cost_in_usd_ticks,
    respuestaXai
} = {}) {
    const model = MODELOS_GROK[modelName];
    if (!model) {
        throw new RangeError(`Modelo Grok no soportado: ${modelName ?? '(sin seleccionar)'}.`);
    }

    for (const [name, value] of Object.entries({
        cachedTokens,
        maxOutputTokens
    })) {
        validarTokens(name, value);
    }
    if (!Number.isFinite(tokensPerSecond) || tokensPerSecond <= 0) {
        throw new RangeError('tokensPerSecond debe ser un número positivo.');
    }
    if (!Number.isFinite(ttftSeconds) || ttftSeconds < 0) {
        throw new RangeError('ttftSeconds debe ser un número no negativo.');
    }
    if (copPerUsd !== null && (!Number.isFinite(copPerUsd) || copPerUsd <= 0)) {
        throw new RangeError('copPerUsd debe ser un número positivo o null.');
    }
    if (limiteGastoMensualUSD !== null &&
        (!Number.isFinite(limiteGastoMensualUSD) || limiteGastoMensualUSD < 0)) {
        throw new RangeError('limiteGastoMensualUSD debe ser no negativo o null.');
    }
    if (topeConsultasPorUsuario !== null) {
        validarTokens('topeConsultasPorUsuario', topeConsultasPorUsuario);
    }

    const textInputTokens =
        estimarTokensGrok(instrucciones) +
        estimarTokensGrok(historial) +
        estimarTokensGrok(pregunta);
    const baseline = calcularEscenario({
        inputTokens: textInputTokens,
        cachedTokens,
        outputTokens: maxOutputTokens,
        model,
        copPerUsd
    });

    if (baseline.contextTokens > model.maxContextTokens) {
        throw new RangeError(
            `La entrada más la salida (${baseline.contextTokens.toLocaleString('es-CO')} tokens) ` +
            `supera la ventana de ${modelName} (${model.maxContextTokens.toLocaleString('es-CO')}).`
        );
    }

    const actualCostUsd = obtenerCostoReal(cost_in_usd_ticks, respuestaXai);
    const projections = [100, 1_000, 10_000].map(queries => {
        const costUsd = baseline.costUsd * queries;
        const overBudget = limiteGastoMensualUSD !== null &&
            costUsd > limiteGastoMensualUSD;
        const overUserCap = topeConsultasPorUsuario !== null &&
            queries > topeConsultasPorUsuario;
        return {
            queries,
            costUsd,
            costCop: copPerUsd === null ? null : costUsd * copPerUsd,
            overBudget,
            overUserCap
        };
    });

    const halfInput = calcularEscenario({
        inputTokens: Math.floor(textInputTokens / 2),
        cachedTokens: Math.floor(cachedTokens / 2),
        outputTokens: maxOutputTokens,
        model,
        copPerUsd
    });
    const halfOutput = calcularEscenario({
        inputTokens: textInputTokens,
        cachedTokens,
        outputTokens: Math.floor(maxOutputTokens / 2),
        model,
        copPerUsd
    });

    return {
        model: modelName,
        maxContextTokens: model.maxContextTokens,
        inputTextTokens: textInputTokens,
        ...baseline,
        latencySeconds: ttftSeconds + maxOutputTokens / tokensPerSecond,
        ttftSeconds,
        tokensPerSecond,
        projections,
        comparisons: [
            {
                scenario: 'Entrada/contexto a la mitad',
                ...halfInput,
                savingsUsd: baseline.costUsd - halfInput.costUsd
            },
            {
                scenario: 'Salida máxima a la mitad',
                ...halfOutput,
                savingsUsd: baseline.costUsd - halfOutput.costUsd
            }
        ],
        actualCost: actualCostUsd === null ? null : {
            costUsd: actualCostUsd,
            estimatedCostUsd: baseline.costUsd,
            differenceUsd: actualCostUsd - baseline.costUsd,
            differencePercent: baseline.costUsd === 0
                ? null
                : ((actualCostUsd - baseline.costUsd) / baseline.costUsd) * 100
        },
        alerts: projections.flatMap(projection => {
            const alerts = [];
            if (projection.overBudget) {
                alerts.push(
                    `La proyección de ${projection.queries.toLocaleString('es-CO')} consultas ` +
                    `supera el límite mensual de USD ${limiteGastoMensualUSD.toFixed(2)}.`
                );
            }
            if (projection.overUserCap) {
                alerts.push(
                    `La proyección de ${projection.queries.toLocaleString('es-CO')} consultas ` +
                    `supera el tope de ${topeConsultasPorUsuario.toLocaleString('es-CO')} ` +
                    'consultas por usuario.'
                );
            }
            return alerts;
        })
    };
}

export function imprimirReporteGrok(report) {
    console.log(`Calculadora de costos xAI Grok · ${report.model}`);
    console.log('Fuente de precios: https://docs.x.ai/developers/pricing (consulta: 2026-12-17).');
    console.table([{
        'Entrada sin caché': report.inputTokens,
        'Entrada en caché': report.cachedTokens,
        'Salida esperada': report.outputTokens,
        'Total ventana': report.contextTokens,
        'Ventana máxima': report.maxContextTokens,
        '% ventana usada': `${report.contextUsedPercent.toFixed(3)}%`,
        'Tarifa contexto largo': report.longContext ? 'Sí' : 'No',
        'Costo por consulta (USD)': report.costUsd.toFixed(8),
        ...(report.costCop === null ? {} : { 'Costo por consulta (COP)': report.costCop.toFixed(2) }),
        'Latencia estimada (s)': report.latencySeconds.toFixed(2)
    }]);
    console.table(report.projections.map(item => ({
        Consultas: item.queries,
        'Costo (USD)': item.costUsd.toFixed(4),
        ...(item.costCop === null ? {} : { 'Costo (COP)': item.costCop.toFixed(2) }),
        'Supera presupuesto': item.overBudget ? 'Sí' : 'No',
        'Supera tope usuario': item.overUserCap ? 'Sí' : 'No'
    })));
    console.table(report.comparisons.map(item => ({
        Escenario: item.scenario,
        'Entrada sin caché': item.inputTokens,
        'Entrada en caché': item.cachedTokens,
        Salida: item.outputTokens,
        'Costo (USD)': item.costUsd.toFixed(8),
        'Ahorro (USD)': item.savingsUsd.toFixed(8)
    })));
    if (report.actualCost) {
        console.table([{
            'Estimación (USD)': report.actualCost.estimatedCostUsd.toFixed(8),
            'Cobro xAI (USD)': report.actualCost.costUsd.toFixed(8),
            'Diferencia (USD)': report.actualCost.differenceUsd.toFixed(8),
            'Diferencia (%)': report.actualCost.differencePercent === null
                ? 'N/A'
                : `${report.actualCost.differencePercent.toFixed(2)}%`
        }]);
    }
    if (report.alerts.length) {
        for (const alert of report.alerts) console.warn(`ALERTA: ${alert}`);
    } else {
        console.log('Sin alertas de presupuesto ni de tope de consultas configurado.');
    }
    console.log(
        'Latencia: TTFT + salida/tokens por segundo. El streaming muestra tokens progresivamente ' +
        'desde el TTFT, pero no reduce por sí mismo el tiempo total de generación.'
    );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const report = calcularCostosGrok({
        model: 'grok-4.7',
        instrucciones: 'Eres un asistente educativo de bienestar. Responde en español claro y cita fuentes públicas.',
        historial: 'La persona busca recomendaciones generales para mejorar sus hábitos de sueño.',
        pregunta: '¿Qué hábitos sencillos ayudan a dormir mejor?',
        cachedTokens: 0,
        maxOutputTokens: 300,
        tokensPerSecond: 45,
        limiteGastoMensualUSD: 10,
        topeConsultasPorUsuario: 100,
        copPerUsd: 4_000
    });
    imprimirReporteGrok(report);
}
