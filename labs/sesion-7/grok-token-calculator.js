import { pathToFileURL } from 'node:url';
import {
    calcularCostosGrok,
    imprimirReporteGrok
} from '../../public/js/grok-token-calculator.js';

export {
    MODELOS_GROK,
    estimarTokensGrok,
    calcularCostosGrok,
    imprimirReporteGrok
} from '../../public/js/grok-token-calculator.js';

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
