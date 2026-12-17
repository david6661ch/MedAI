import { calcularCostosGrok } from './grok-token-calculator.js';

const form = document.querySelector('#grok-calculator-form');
const results = document.querySelector('#grok-results');
const error = document.querySelector('#grok-calculator-error');
const manualFields = document.querySelector('#grok-manual-counts');
const textFields = document.querySelector('#grok-text-counts');
const example = {
    model: 'grok-4.7',
    inputMode: 'manual',
    inputTokens: 800,
    maxOutputTokens: 300,
    cachedTokens: 0,
    activeUsers: 100,
    dailyCallsPerUser: 5,
    budget: 25,
    topeConsultasPorUsuario: 100,
    copPerUsd: 4_000,
    instrucciones: 'Eres un asistente educativo de bienestar. Responde en español claro y cita fuentes públicas.',
    historial: 'La persona busca recomendaciones generales para mejorar sus hábitos de sueño.',
    pregunta: '¿Qué hábitos sencillos ayudan a dormir mejor?'
};

if (form && results && error && manualFields && textFields) {
    const formatUsd = value => new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: value < 0.01 ? 4 : 2,
        maximumFractionDigits: 8
    }).format(value);
    const formatCop = value => `COP ${new Intl.NumberFormat('es-CO', {
        maximumFractionDigits: 2
    }).format(value)}`;
    const formatTokens = value => new Intl.NumberFormat('es-CO').format(value);

    function appendRow(tableBody, values, statusClass = '') {
        const row = document.createElement('tr');
        values.forEach((value, index) => {
            const cell = document.createElement('td');
            if (index === values.length - 1 && statusClass) {
                const badge = document.createElement('span');
                badge.className = `calculator-status ${statusClass}`;
                badge.textContent = value;
                cell.append(badge);
            } else {
                cell.textContent = value;
            }
            row.append(cell);
        });
        tableBody.append(row);
    }

    function setInputMode(mode) {
        const useText = mode === 'text';
        manualFields.hidden = useText;
        textFields.hidden = !useText;
        for (const field of manualFields.querySelectorAll('input')) field.disabled = useText;
        for (const field of textFields.querySelectorAll('textarea')) field.disabled = !useText;
    }

    function renderReport(report, values) {
        const inputCostUsd = (
            report.inputTokens * report.rates.input +
            report.cachedTokens * report.rates.cached
        ) / 1_000_000;
        const outputCostUsd = report.outputTokens * report.rates.output / 1_000_000;
        const totalCost = inputCostUsd + outputCostUsd;
        const dailyCalls = values.activeUsers * values.dailyCallsPerUser;
        const dailyCostUsd = dailyCalls * report.costUsd;
        const monthlyCostUsd = dailyCostUsd * 30;

        document.querySelector('#grok-call-cost').textContent = formatUsd(report.costUsd);
        document.querySelector('#grok-call-cost-cop').textContent = formatCop(report.costCop);
        document.querySelector('#grok-input-cost-label').textContent =
            `Entrada USD ${formatUsd(inputCostUsd)}`;
        document.querySelector('#grok-output-cost-label').textContent =
            `Salida USD ${formatUsd(outputCostUsd)}`;
        const inputShare = totalCost === 0 ? 50 : inputCostUsd / totalCost * 100;
        document.querySelector('#grok-input-cost-bar').style.width = `${inputShare}%`;
        document.querySelector('#grok-output-cost-bar').style.width = `${100 - inputShare}%`;
        document.querySelector('#grok-formula').textContent =
            `(${formatTokens(report.inputTokens)} × ${report.rates.input} + ` +
            `${formatTokens(report.cachedTokens)} × ${report.rates.cached} + ` +
            `${formatTokens(report.outputTokens)} × ${report.rates.output}) ÷ 1.000.000`;
        document.querySelector('#grok-context').textContent =
            `${formatTokens(report.contextTokens)} / ${formatTokens(report.maxContextTokens)} tokens · ` +
            `${report.contextUsedPercent.toFixed(3)}% de la ventana · ` +
            `${report.longContext ? 'tarifa larga aplicada a toda la solicitud' : 'tarifa estándar'}`;
        document.querySelector('#grok-budget-display').textContent = formatUsd(values.budget);

        const budgetAlert = document.querySelector('#grok-budget-alert');
        const overBudget = monthlyCostUsd > values.budget;
        const overUserLimit = values.dailyCallsPerUser > values.topeConsultasPorUsuario;
        const warnings = [];
        if (overBudget) {
            warnings.push(
                `La proyección diaria equivale a ${formatUsd(monthlyCostUsd)} al mes, ` +
                `por encima del presupuesto de ${formatUsd(values.budget)}.`
            );
        }
        if (overUserLimit) {
            warnings.push(
                `Las ${values.dailyCallsPerUser} consultas diarias por usuario superan el tope de ` +
                `${values.topeConsultasPorUsuario}.`
            );
        }
        budgetAlert.hidden = warnings.length === 0;
        budgetAlert.textContent = warnings.join(' ');

        document.querySelector('#grok-daily-summary').textContent =
            `${formatTokens(values.activeUsers)} usuarios × ${values.dailyCallsPerUser} consultas = ` +
            `${formatTokens(dailyCalls)} llamadas al día · ${formatUsd(monthlyCostUsd)} al mes`;
        const dailyMetrics = document.querySelector('#grok-daily-metrics');
        dailyMetrics.replaceChildren();
        const dailyValues = [
            ['Tokens de entrada', formatTokens(dailyCalls * report.promptTokens)],
            ['Tokens de salida', formatTokens(dailyCalls * report.outputTokens)],
            ['Costo al día', `${formatUsd(dailyCostUsd)} · ${formatCop(dailyCostUsd * values.copPerUsd)}`]
        ];
        for (const [label, value] of dailyValues) {
            const metric = document.createElement('div');
            metric.className = 'calculator-daily-metric';
            const name = document.createElement('span');
            name.textContent = label;
            const amount = document.createElement('strong');
            amount.textContent = value;
            metric.append(name, amount);
            dailyMetrics.append(metric);
        }

        const projections = document.querySelector('#grok-projections');
        projections.replaceChildren();
        for (const projection of report.projections) {
            const exceeded = projection.costUsd > values.budget;
            appendRow(projections, [
                formatTokens(projection.queries),
                formatUsd(projection.costUsd),
                exceeded ? 'Supera el tope' : 'Dentro del tope'
            ], exceeded ? 'calculator-status-over' : 'calculator-status-ok');
        }

        const comparisons = document.querySelector('#grok-comparisons');
        comparisons.replaceChildren();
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

        const latencyNote = document.querySelector('#grok-latency-note');
        latencyNote.textContent =
            `Latencia aproximada: TTFT ${report.ttftSeconds.toFixed(1)} s + ` +
            `${formatTokens(report.outputTokens)} tokens / ${report.tokensPerSecond} tokens/s ` +
            `= ${report.latencySeconds.toFixed(2)} s.`;
        if (report.actualCost) {
            latencyNote.textContent +=
                ` Cobro real xAI: ${formatUsd(report.actualCost.costUsd)}; diferencia: ${formatUsd(report.actualCost.differenceUsd)}.`;
        }
        error.hidden = true;
    }

    function calculate() {
        const data = new FormData(form);
        try {
            const values = {
                budget: Number(data.get('budget')),
                copPerUsd: Number(data.get('copPerUsd')),
                activeUsers: Number(data.get('activeUsers')),
                dailyCallsPerUser: Number(data.get('dailyCallsPerUser')),
                topeConsultasPorUsuario: Number(data.get('topeConsultasPorUsuario'))
            };
            const inputMode = data.get('inputMode');
            const report = calcularCostosGrok({
                model: data.get('model'),
                inputTokens: inputMode === 'manual' ? Number(data.get('inputTokens')) : null,
                instrucciones: data.get('instrucciones') ?? '',
                historial: data.get('historial') ?? '',
                pregunta: data.get('pregunta') ?? '',
                cachedTokens: Number(data.get('cachedTokens')),
                maxOutputTokens: Number(data.get('maxOutputTokens')),
                tokensPerSecond: 45,
                ttftSeconds: 0.5,
                limiteGastoMensualUSD: values.budget,
                topeConsultasPorUsuario: Number(data.get('topeConsultasPorUsuario')),
                copPerUsd: values.copPerUsd,
                cost_in_usd_ticks: data.get('costInUsdTicks') === ''
                    ? undefined
                    : Number(data.get('costInUsdTicks'))
            });
            renderReport(report, values);
            results.hidden = false;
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
    form.addEventListener('input', calculate);
    form.addEventListener('change', event => {
        if (event.target.name === 'inputMode') setInputMode(event.target.value);
        calculate();
    });

    document.querySelector('#grok-load-example')?.addEventListener('click', () => {
        for (const [name, value] of Object.entries(example)) {
            const control = form.elements.namedItem(name);
            if (control instanceof RadioNodeList) {
                for (const option of control) option.checked = option.value === String(value);
            } else if (control) {
                control.value = String(value);
            }
        }
        setInputMode('manual');
        calculate();
    });

    setInputMode('manual');
    calculate();
}
