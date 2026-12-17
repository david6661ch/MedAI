import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    calcularCostosGrok,
    estimarTokensGrok
} from '../labs/sesion-7/grok-token-calculator.js';

test('estimarTokensGrok aplica ceil de caracteres entre cuatro', () => {
    assert.equal(estimarTokensGrok(''), 0);
    assert.equal(estimarTokensGrok('abcd'), 1);
    assert.equal(estimarTokensGrok('abcde'), 2);
    assert.throws(() => estimarTokensGrok(123), TypeError);
});

test('calcula estimado, conversión, proyecciones y comparaciones', () => {
    const report = calcularCostosGrok({
        model: 'grok-4.7',
        instrucciones: 'abcd',
        historial: 'efgh',
        pregunta: 'ijkl',
        cachedTokens: 2,
        maxOutputTokens: 100,
        copPerUsd: 4_000,
        limiteGastoMensualUSD: 0.8,
        topeConsultasPorUsuario: 500
    });
    assert.equal(report.inputTokens, 3);
    assert.equal(report.contextTokens, 105);
    assert.equal(report.costUsd, (3 * 2 + 2 * 0.5 + 100 * 6) / 1_000_000);
    assert.equal(report.costCop, report.costUsd * 4_000);
    assert.equal(report.projections.length, 3);
    assert.equal(report.projections[1].overBudget, false);
    assert.equal(report.projections[2].overBudget, true);
    assert.equal(report.projections[2].overUserCap, true);
    assert.equal(report.comparisons.length, 2);
    assert.equal(report.latencySeconds, 0.5 + 100 / 40);
});

test('el prompt de 200k activa las tarifas largas en todos los tipos de token', () => {
    const report = calcularCostosGrok({
        model: 'grok-4.5',
        cachedTokens: 200_000,
        maxOutputTokens: 10
    });
    assert.equal(report.longContext, true);
    assert.equal(report.costUsd, (200_000 * 0.6 + 10 * 12) / 1_000_000);
});

test('acepta ticks reales directos o desde respuesta xAI', () => {
    const direct = calcularCostosGrok({
        model: 'grok-4.3',
        cost_in_usd_ticks: 12_500_000_000
    });
    const response = calcularCostosGrok({
        model: 'grok-4.3',
        respuestaXai: { usage: { cost_in_usd_ticks: 2_500_000_000 } }
    });
    assert.equal(direct.actualCost.costUsd, 1.25);
    assert.equal(response.actualCost.costUsd, 0.25);
});

test('usa el conteo del tokenizador cuando se proporciona explícitamente', () => {
    const report = calcularCostosGrok({
        model: 'grok-4.7',
        instrucciones: 'Texto que no debe intervenir en el conteo manual.',
        inputTokens: 800,
        maxOutputTokens: 300
    });
    assert.equal(report.inputTokens, 800);
    assert.equal(report.contextTokens, 1_100);
});

test('rechaza modelos inválidos y solicitudes que exceden la ventana de contexto', () => {
    assert.throws(() => calcularCostosGrok({ model: 'grok-4.2' }), /no soportado/);
    assert.throws(() => calcularCostosGrok({
        model: 'grok-4.7',
        cachedTokens: 500_000,
        maxOutputTokens: 1
    }), /supera la ventana/);
});
