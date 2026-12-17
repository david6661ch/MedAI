import { calcularCostosGrok } from './grok-token-calculator.js';

const form = document.querySelector('#grok-calculator-form');
const results = document.querySelector('#grok-results');
const error = document.querySelector('#grok-calculator-error');
const example = {
    model: 'grok-4.7',
    instrucciones: 'Eres un asistente educativo de bienestar. Responde en español claro y cita fuentes públicas.',
    historial: 'La persona busca recomendaciones generales para mejorar sus hábitos de sueño.',
    pregunta: '¿Qué hábitos sencillos ayudan a dormir mejor?',
    cachedTokens: 0,
    maxOutputTokens: 300,
    budget: 10,
    copPerUsd: 4_000,
    tokensPerSecond: 45,
    ttftSeconds: 0.5,
    topeConsultasPorUsuario: 100
};

if (form && results && error) {
    const formatUsd = value => new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 4,
        maximumFractionDigits: 8
    }).format(value);
    const formatCop = value => `COP ${new Intl.NumberFormat('es-CO', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(value)}`;
    const formatTokens = value => new Intl.NumberFormat('es-CO').format(value);

    function addMetric(label, value) {
        const card = document.createElement('article');
        card.className = 'calculator-metric';
        const title = document.createElement('span');
        title.textContent = label;
        const amount = document.createElement('strong');
        amount.textContent = value;
        card.append(title, amount);
        document.querySelector('#grok-metrics').append(card);
    }

    function appendRow(tableBody, values) {
        const row = document.createElement('tr');
        for (const value of values) {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.append(cell);
        }
        tableBody.append(row);
    }

    function clearResults() {
        for (const selector of [
            '#grok-metrics',
            '#grok-projections',
            '#grok-comparisons'
        ]) {
            document.querySelector(selector).replaceChildren();
        }
    }

    function renderReport(report, budget) {
        clearResults();
        addMetric('Entrada estimada', `${formatTokens(report.inputTokens)} tokens`);
        addMetric('Entrada en caché', `${formatTokens(report.cachedTokens)} tokens`);
        addMetric('Salida esperada', `${formatTokens(report.outputTokens)} tokens`);
        addMetric('Total en ventana', `${formatTokens(report.contextTokens)} tokens`);
        addMetric('Ventana de contexto usada', `${report.contextUsedPercent.toFixed(3)}%`);
        addMetric('Costo de una consulta', `${formatUsd(report.costUsd)} · ${formatCop(report.costCop)}`);

        const rateNote = document.querySelector('#grok-rate-note');
        rateNote.textContent = report.longContext
            ? 'Prompt de 200.000 tokens o más: se aplicó la tarifa de contexto largo a toda la solicitud.'
            : 'Prompt menor de 200.000 tokens: se aplicó la tarifa estándar.';
        document.querySelector('#grok-rate-details').textContent =
            `Tarifas aplicadas por 1 millón de tokens (USD): entrada ${report.rates.input}, ` +
            `caché ${report.rates.cached}, salida ${report.rates.output}.`;
        const budgetAlert = document.querySelector('#grok-budget-alert');
        const warnings = report.alerts.filter(item =>
            item.includes('límite mensual') || item.includes('tope de')
        );
        budgetAlert.hidden = warnings.length === 0;
        budgetAlert.textContent = warnings.length
            ? warnings.join(' ')
            : `Las proyecciones están dentro del presupuesto mensual de ${formatUsd(budget)} y del tope de consultas.`;
        budgetAlert.classList.toggle('calculator-alert-warning', warnings.length > 0);

        const projections = document.querySelector('#grok-projections');
        for (const projection of [{ queries: 1, costUsd: report.costUsd, costCop: report.costCop, overUserCap: false }, ...report.projections]) {
            const overBudget = projection.costUsd > budget;
            const overUserCap = projection.overUserCap ?? false;
            appendRow(projections, [
                formatTokens(projection.queries),
                formatUsd(projection.costUsd),
                formatCop(projection.costCop),
                [overBudget ? 'Supera presupuesto' : '', overUserCap ? 'Supera tope de usuario' : '']
                    .filter(Boolean)
                    .join(' · ') || 'Dentro de límites'
            ]);
        }

        const comparisons = document.querySelector('#grok-comparisons');
        for (const item of report.comparisons) {
            appendRow(comparisons, [
                item.scenario,
                formatTokens(item.inputTokens),
                formatTokens(item.cachedTokens),
                formatTokens(item.outputTokens),
                formatUsd(item.costUsd),
                formatUsd(item.savingsUsd)
            ]);
        }

        document.querySelector('#grok-latency-note').textContent =
            `Latencia aproximada: ${report.ttftSeconds.toFixed(1)} s de TTFT + ` +
            `${formatTokens(report.outputTokens)} tokens / ${report.tokensPerSecond} tokens por segundo ` +
            `= ${report.latencySeconds.toFixed(2)} s.`;

        if (report.actualCost) {
            addMetric('Cobro real xAI', formatUsd(report.actualCost.costUsd));
            addMetric('Diferencia vs. estimación', formatUsd(report.actualCost.differenceUsd));
        }
        results.hidden = false;
        error.hidden = true;
    }

    function calculate() {
        const data = new FormData(form);
        try {
            const budget = Number(data.get('budget'));
            const report = calcularCostosGrok({
                model: data.get('model'),
                instrucciones: data.get('instrucciones'),
                historial: data.get('historial'),
                pregunta: data.get('pregunta'),
                cachedTokens: Number(data.get('cachedTokens')),
                maxOutputTokens: Number(data.get('maxOutputTokens')),
                tokensPerSecond: example.tokensPerSecond,
                ttftSeconds: example.ttftSeconds,
                limiteGastoMensualUSD: budget,
                topeConsultasPorUsuario: Number(data.get('topeConsultasPorUsuario')),
                copPerUsd: Number(data.get('copPerUsd')),
                cost_in_usd_ticks: data.get('costInUsdTicks') === ''
                    ? undefined
                    : Number(data.get('costInUsdTicks'))
            });
            renderReport(report, budget);
        } catch (calculationError) {
            results.hidden = true;
            error.textContent = calculationError.message;
            error.hidden = false;
        }
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        calculate();
    });

    document.querySelector('#grok-load-example')?.addEventListener('click', () => {
        for (const [name, value] of Object.entries(example)) {
            const input = form.elements.namedItem(name);
            if (input) input.value = String(value);
        }
        calculate();
    });

    calculate();
}
