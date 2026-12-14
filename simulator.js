function mountSimulator({ variables, indicators, rules }) {
  const selections = new Map();
  const grid = document.getElementById('decisionGrid');
  const metrics = document.getElementById('metricCards');
  const topbar = document.querySelector('.topbar');
  const rulePopover = document.getElementById('rulePopover');
  const rulePopoverBody = document.getElementById('rulePopoverBody');
  let ruleAnchor;
  const meterFills = new Map();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let chart;
  let meterObserver;
  let previousScoring;
  const formatScore = new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format;
  const formatScale = new Intl.NumberFormat('en', { maximumSignificantDigits: 6 }).format;

  let openPicker;

  for (const [id, variable] of variables) {
    const card = element('article', null, 'decision-card');
    const picker = element('details', null, 'decision-picker');
    const trigger = element('summary', null, 'decision-trigger');
    const first = variable.options[0];
    const badge = element('span', first.label, 'decision-badge');
    const icon = element('span', '⚙︎', 'decision-icon');
    icon.setAttribute('aria-hidden', 'true');
    trigger.setAttribute('aria-label', `${variable.name}: ${first.label}. Change option`);
    trigger.append(icon);
    selections.set(id, first.id);

    const group = element('div', null, 'option-group');
    for (const option of variable.options) {
      const button = element('button', option.label, 'option-btn');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(option.id === first.id));
      button.addEventListener('click', () => {
        picker.open = false;
        trigger.focus();
        if (selections.get(id) === option.id) return;

        selections.set(id, option.id);
        badge.textContent = option.label;
        trigger.setAttribute('aria-label', `${variable.name}: ${option.label}. Change option`);
        for (const choice of group.querySelectorAll('button')) {
          choice.setAttribute('aria-pressed', String(choice === button));
        }
        renderResults();
      });
      group.append(button);
    }

    picker.addEventListener('toggle', () => {
      if (picker.open) {
        if (openPicker && openPicker !== picker) openPicker.open = false;
        openPicker = picker;
      } else if (openPicker === picker) {
        openPicker = undefined;
      }
    });
    picker.append(trigger, group);
    const copy = element('div', null, 'decision-copy');
    const heading = element('div', null, 'decision-heading');
    heading.append(element('h3', variable.name), badge);
    copy.append(heading);
    if (variable.description) copy.append(element('p', variable.description, 'decision-description'));
    card.append(copy, picker);
    grid.append(card);
  }

  document.addEventListener('click', event => {
    if (openPicker && !openPicker.contains(event.target)) openPicker.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !openPicker?.open) return;
    openPicker.open = false;
    openPicker.querySelector('summary').focus();
  });

  function renderResults(animateMeters = false) {
    const previousWidths = new Map();
    if (!animateMeters && !reducedMotion.matches) {
      for (const [id, fill] of meterFills) {
        const trackWidth = fill.parentElement.getBoundingClientRect().width;
        if (trackWidth > 0) {
          previousWidths.set(id, (fill.getBoundingClientRect().width / trackWidth) * 100);
        }
      }
    }
    meterObserver?.disconnect();
    if (animateMeters && typeof IntersectionObserver === 'function' && !reducedMotion.matches) {
      meterObserver = new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.replace('meter-pending', 'meter-animating');
          observer.unobserve(entry.target);
        }
      }, { threshold: 0.25 });
    } else {
      meterObserver = undefined;
    }

    const scoring = scoreModel(indicators, rules, selections);
    const { results, activeRules, scale } = scoring;
    const scaled = scale < 1;
    const cards = [];
    for (const [id, indicator] of indicators) {
      const { baseline, total, deltas, score } = results.get(id);
      const card = element('div', null, 'metric-card');
      if (indicator.area) card.append(element('span', indicator.area, 'pill pill-other'));
      const top = element('div', null, 'metric-top');
      const scoreClass = score >= 65 ? 'score-high' : score >= 40 ? 'score-mid' : 'score-low';
      const scoreDisplay = element('span', null, 'metric-score-display');
      scoreDisplay.append(element('span', formatScore(score), `metric-score mono ${scoreClass}`));
      const previousScore = previousScoring?.results.get(id).score;
      if (previousScore !== undefined && !reducedMotion.matches) {
        const delta = Number((score - previousScore).toFixed(2));
        if (delta !== 0) {
          const direction = delta > 0 ? 'positive' : 'negative';
          const points = `${delta > 0 ? '+' : '−'}${formatScore(Math.abs(delta))}`;
          const change = element('span', points, `metric-score-change metric-score-change-${direction} mono`);
          change.setAttribute('aria-hidden', 'true');
          change.addEventListener('animationend', () => change.remove(), { once: true });
          scoreDisplay.append(change);
        }
      }
      top.append(element('strong', indicator.name), scoreDisplay);
      const meter = element('div', null, 'meter-track');
      const fill = element('div', null, 'meter-fill');
      meterFills.set(id, fill);
      fill.style.width = `${score}%`;
      fill.style.backgroundColor = score >= 65 ? 'var(--success)' : score >= 40 ? 'var(--accent)' : 'var(--danger)';
      if (meterObserver) {
        meter.classList.add('meter-pending');
        meterObserver.observe(meter);
      }
      meter.append(fill);
      card.append(top, meter, element('p', indicator.description, 'metric-desc'));
      const calculation = deltas.map(delta => ` ${delta < 0 ? '−' : '+'} ${formatScore(Math.abs(delta))}`).join('');
      const trace = element('details', null, 'score-trace');
      trace.append(element('summary', 'Score calculation'),
        element('p', `Baseline ${formatScore(baseline)}${calculation} = ${formatScore(total)}${scaled ? ' raw points' : ''}${deltas.length ? '' : ' (no matching rules or interactions)'}`));
      if (scaled) {
        trace.append(element('p', `Adjusted score: ${formatScore(baseline)} + (${formatScore(total)} − ${formatScore(baseline)}) × ${formatScale(scale)} = ${formatScore(score)}`));
      }
      card.append(trace);
      cards.push(card);
    }
    metrics.replaceChildren(...cards);
    for (const [id, start] of previousWidths) {
      const fill = meterFills.get(id);
      const { score } = results.get(id);
      if (Math.abs(start - score) < 0.05 || typeof fill.animate !== 'function') continue;
      fill.animate([{ width: `${start}%` }, { width: `${score}%` }],
        { duration: 450, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }
    renderComparison(scoring, previousScoring);
    previousScoring = scoring;
    renderActiveAdjustments('rule', activeRules.filter(rule => rule.kind === 'rules'),
      'No rules apply to the selected options.');
    renderActiveAdjustments('interaction', activeRules.filter(rule => rule.kind === 'interactions'),
      'No interactions apply to the selected options.');

    repositionOpenRulePopover();

    if (typeof Chart === 'undefined') {
      document.getElementById('chartBox').hidden = true;
      return;
    }

    const values = [...results.values()].map(result => result.score);
    if (chart) {
      chart.data.datasets[0].data = values;
      chart.update();
    } else {
      chart = new Chart(document.getElementById('radarChart'), {
        type: 'radar',
        data: {
          labels: [...indicators.values()].map(indicator => indicator.name),
          datasets: [{
            label: 'Policy Outcome Score (0–100)',
            data: values
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { r: { min: 0, max: 100 } },
          plugins: { legend: { display: false } }
        }
      });
      updateChartTheme();
      window.addEventListener('site-theme-change', updateChartTheme);
    }
  }

  function renderActiveAdjustments(group, adjustments, emptyMessage) {
    document.getElementById(`${group}Count`).textContent = adjustments.length;
    document.getElementById(`${group}List`).replaceChildren(...(adjustments.length
      ? adjustments.map(createAdjustmentCard)
      : [element('p', emptyMessage, 'rule-empty')]));
  }

  function createAdjustmentCard(rule) {
    const type = rule.kind === 'interactions' ? 'Interaction' : 'Rule';
    const card = element('article', null, 'rule-card');
    const header = element('div', null, 'rule-card-header');
    const title = element('div');
    title.append(element('p', describeRuleConditions(rule, variables, true), 'rule-option'),
      element('h3', indicators.get(rule.indicator).name));
    const sign = rule.delta > 0 ? '+' : rule.delta < 0 ? '−' : '';
    const adjustment = `${sign}${Math.abs(rule.delta)}`;
    const tone = rule.delta > 0 ? ' rule-delta-positive' : rule.delta < 0 ? ' rule-delta-negative' : '';
    header.append(title, element('span', adjustment, `rule-delta${tone}`));
    card.append(header);
    if (rule.reason) card.append(element('p', rule.reason, 'rule-reason'));

    const open = element('button', null, 'rule-card-trigger');
    open.type = 'button';
    open.setAttribute('aria-label', `Show ${type.toLowerCase()} details: ${describeRuleConditions(rule, variables, true)} → ${indicators.get(rule.indicator).name} (${adjustment})`);
    open.setAttribute('popovertarget', 'rulePopover');
    open.addEventListener('click', () => {
      ruleAnchor = open;
      document.getElementById('rulePopoverHeading').textContent = `${type} Details`;
      rulePopoverBody.replaceChildren(renderRuleDetails(rule, adjustment));
      positionRulePopover(open.getBoundingClientRect());
    });
    card.append(open);
    return card;
  }

  function positionRulePopover(anchor) {
    const gap = 10;
    const edge = 12;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const width = Math.min(560, viewportWidth - 2 * edge);
    const below = viewportHeight - anchor.bottom - gap - edge;
    const above = anchor.top - gap - edge;
    const openAbove = below < 280 && above > below;
    const left = Math.max(edge, Math.min(anchor.left, viewportWidth - width - edge));
    const arrowOffset = Math.max(20, Math.min(anchor.left + anchor.width / 2 - left, width - 20));
    rulePopover.dataset.placement = openAbove ? 'above' : 'below';
    rulePopover.style.setProperty('--rule-arrow-offset', `${arrowOffset}px`);
    rulePopover.style.inlineSize = `${width}px`;
    rulePopover.style.left = `${left}px`;
    rulePopover.style.maxBlockSize = `${Math.max(96, openAbove ? above : below)}px`;
    rulePopover.style.top = openAbove ? 'auto' : `${Math.max(edge, Math.min(anchor.bottom + gap, viewportHeight - edge - 96))}px`;
    rulePopover.style.bottom = openAbove ? `${Math.max(edge, Math.min(viewportHeight - anchor.top + gap, viewportHeight - edge - 96))}px` : 'auto';
  }

  function repositionOpenRulePopover() {
    if (!rulePopover.matches(':popover-open')) return;

    const anchor = ruleAnchor?.isConnected ? ruleAnchor.getBoundingClientRect() : null;
    const { clientHeight, clientWidth } = document.documentElement;
    const visibleTop = Math.max(0, topbar?.getBoundingClientRect().bottom ?? 0);
    if (!anchor || anchor.bottom <= visibleTop || anchor.top >= clientHeight ||
        anchor.right <= 0 || anchor.left >= clientWidth) {
      rulePopover.hidePopover();
      return;
    }
    positionRulePopover(anchor);
  }

  window.addEventListener('resize', repositionOpenRulePopover);
  window.addEventListener('scroll', repositionOpenRulePopover, { passive: true });

  function renderRuleDetails(rule, adjustment) {
    const detail = element('dl', null, 'rule-details');
    const conditions = rule.conditions.map(({ variable, option }) => {
      const decision = variables.get(variable);
      return [decision.name, decision.options.find(choice => choice.id === option).label];
    });

    function add(label, value, linkify = false) {
      const term = element('dt', label);
      const definition = element('dd');
      if (linkify) {
        appendRuleEvidence(definition, String(value || 'Not provided.'));
      } else {
        definition.textContent = Array.isArray(value) ? value.join(', ') : value || 'Not provided.';
      }
      detail.append(term, definition);
    }

    for (const [variable, option] of conditions) {
      add('Decision Variable', variable);
      add('Option', option);
    }
    add('Indicator', indicators.get(rule.indicator).name);
    add('Score adjustment', adjustment);
    add('Because / reasoning', rule.reason);
    add('Evidence / source', rule.evidence, true);
    add('Assumptions', rule.assumptions);
    add('Limitations', rule.limitations);
    if (rule.weightJustification) add('Weight justification', rule.weightJustification);
    if (rule.courseConcepts) add('Course concepts', rule.courseConcepts);
    return detail;
  }

  function renderComparison({ results, scale }, previous) {
    const comparison = document.getElementById('scoreComparison');
    const higher = element('ul');
    const lower = element('ul');
    for (const [id, { baseline, score }] of results) {
      const before = previous?.results.get(id).score ?? baseline;
      if (formatScore(score) === formatScore(before)) continue;
      const delta = score - before;
      const list = delta > 0 ? higher : lower;
      list.append(element('li', `${indicators.get(id).name}: ${formatScore(before)} → ${formatScore(score)} (${delta > 0 ? '+' : ''}${formatScore(delta)})`));
    }

    const context = previous ? 'Compared with your previous policy choices.' : 'Compared with the indicator baselines.';
    const scalingNote = scale < 1 || previous?.scale < 1
      ? ' Changes can include the effect of rescaling all indicators together.'
      : '';
    const note = element('p', context + scalingNote, 'tradeoff-context');
    if (!higher.children.length && !lower.children.length) {
      comparison.replaceChildren(note, element('p', 'No indicator scores changed.'));
      return;
    }

    const grid = element('div', null, 'tradeoff-grid');
    for (const [title, list] of [['Higher scores', higher], ['Lower scores', lower]]) {
      const group = element('section', null, 'tradeoff-group');
      group.append(element('h3', title), list.children.length ? list : element('p', 'None'));
      grid.append(group);
    }
    comparison.replaceChildren(note, grid,
      element('p', 'See Active Rules and Active Interactions below for the rationale behind the current scores.', 'tradeoff-context'));
  }

  function updateChartTheme() {
    const styles = getComputedStyle(document.documentElement);
    const color = property => styles.getPropertyValue(property).trim();
    const dataset = chart.data.datasets[0];
    dataset.backgroundColor = color('--chart-fill');
    dataset.borderColor = color('--primary');
    dataset.pointBackgroundColor = color('--accent');
    Object.assign(chart.options.scales.r, {
      grid: { color: color('--border') },
      angleLines: { color: color('--border') },
      pointLabels: { color: color('--text') },
      ticks: { color: color('--muted'), backdropColor: color('--surface') }
    });
    chart.update('none');
  }

  document.getElementById('simulatorModel').hidden = false;
  renderResults(true);
}

function appendRuleEvidence(container, evidence) {
  const urls = /\[([^\]\n]+)\]\((https?:\/\/[^\s<>()[\]]+)\)|(https?:\/\/[^\s<>()[\]]+)/gi;
  let end = 0;
  for (const match of evidence.matchAll(urls)) {
    container.append(evidence.slice(end, match.index));
    const [, label, markdownUrl, plainUrl] = match;
    const url = markdownUrl ?? plainUrl.replace(/[.,;!?]+$/, '');
    const link = element('a', label ?? url);
    link.href = url;
    container.append(link);
    if (plainUrl) container.append(plainUrl.slice(url.length));
    end = match.index + match[0].length;
  }
  container.append(evidence.slice(end));

  if (!end && /sourcebook on the foundations of social protection delivery systems/i.test(evidence)) {
    const source = element('a', 'World Bank Sourcebook');
    source.href = 'https://www.worldbank.org/en/topic/socialprotectionandjobs/publication/sourcebook-on-the-foundations-of-social-protection-delivery-systems';
    container.append('\n', source);
  }
}

async function initializeSimulator() {
  const status = document.getElementById('modelStatus');
  try {
    mountSimulator(await loadModel());
    status.hidden = true;
  } catch (error) {
    status.textContent = 'Simulator data could not be loaded. Check your connection and reload this page.';
    console.warn(error.message);
  }
}

initializeSimulator();
