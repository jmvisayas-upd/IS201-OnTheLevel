// AyudaSim PH - Deterministic Rule & Interaction Engine

const INDICATORS = [
  {
    id: 'inclusion',
    name: 'GIDA & Vulnerable Inclusion',
    pillar: 'Equity & Social Justice',
    pillClass: 'pill-equity',
    desc: 'Reach among remote, unbanked, Indigenous, and newly poor households.'
  },
  {
    id: 'speed',
    name: 'Crisis Speed & Responsiveness',
    pillar: 'Equity & Social Justice',
    pillClass: 'pill-equity',
    desc: 'Turnaround time for indigent families hit by typhoons or medical crises.'
  },
  {
    id: 'integrity',
    name: 'Anti-Patronage & Audit Integrity',
    pillar: 'Tech Governance',
    pillClass: 'pill-gov',
    desc: 'Resistance to duplicate claims, ghost beneficiaries, and political palakasan.'
  },
  {
    id: 'privacy',
    name: 'Citizen Data Privacy & Autonomy',
    pillar: 'Privacy & Digital Rights',
    pillClass: 'pill-other',
    desc: 'RA 10173 data minimization and protection against surveillance creep.'
  },
  {
    id: 'sustainability',
    name: 'Fiscal & Program Sustainability',
    pillar: 'Computing & Sustainability',
    pillClass: 'pill-sust',
    desc: 'Q1–Q4 budget durability, low payout overhead, and household graduation.'
  },
  {
    id: 'workload',
    name: 'Social Worker Capacity',
    pillar: 'Labor & Operations',
    pillClass: 'pill-other',
    desc: 'Manageability of field validation and appeal queues for DSWD staff.'
  }
];

const DECISIONS = [
  {
    id: 'targeting',
    title: '1. Beneficiary Targeting Method',
    options: [
      {
        value: 'static',
        label: 'Static Listahanan / CBMS Registry',
        hint: 'Batch poverty scoring; low admin load, misses sudden shocks.',
        effects: { inclusion: -10, speed: -15, integrity: 10, workload: 10 }
      },
      {
        value: 'lgu',
        label: 'LGU / Barangay Walk-In Endorsement',
        hint: 'Fast local intake (AICS-style), high political patronage risk.',
        effects: { inclusion: 10, speed: 10, integrity: -15, sustainability: -5 }
      },
      {
        value: 'hybrid',
        label: 'Hybrid Registry + Social Worker Triage',
        hint: 'Combines CBMS data with verified case worker intake.',
        effects: { inclusion: 15, speed: 10, integrity: 10, workload: -5 }
      }
    ]
  },
  {
    id: 'verification',
    title: '2. Identity & Eligibility Verification',
    options: [
      {
        value: 'philsys_strict',
        label: 'Strict PhilSys Biometric ID Only',
        hint: 'Eliminates duplicates, excludes undocumented/GIDA poor.',
        effects: { inclusion: -15, speed: -10, integrity: 15, privacy: -5 }
      },
      {
        value: 'tiered',
        label: 'Tiered ID (PhilSys or Barangay Alt ID)',
        hint: 'Accepts alternative local proofs with audit logging.',
        effects: { inclusion: 10, speed: 5, integrity: 5 }
      },
      {
        value: 'presumptive',
        label: 'Post-Disaster Presumptive Release',
        hint: 'Immediate emergency payout with post-audit checks.',
        effects: { inclusion: 15, speed: 20, integrity: -15, sustainability: -10 }
      }
    ]
  },
  {
    id: 'channel',
    title: '3. Disbursement Channel Mix',
    options: [
      {
        value: 'digital_only',
        label: '100% Digital E-Wallet / Bank Account',
        hint: 'Fast and low-leakage, penalizes unbanked/offline areas.',
        effects: { inclusion: -15, speed: 15, integrity: 15, sustainability: 15, workload: 10 }
      },
      {
        value: 'hybrid_gida',
        label: 'Digital Accounts + GIDA Off-Site Cash',
        hint: 'E-wallets in connected towns; physical payouts in GIDA.',
        effects: { inclusion: 15, speed: 5, integrity: 10, sustainability: 5, workload: -5 }
      },
      {
        value: 'manual_cash',
        label: 'Manual Cash via LGU Officials',
        hint: 'High physical reach, costly logistics, high leakage risk.',
        effects: { inclusion: 5, speed: -10, integrity: -15, sustainability: -15, workload: -10 }
      }
    ]
  },
  {
    id: 'data_scope',
    title: '4. Data Collection & Sharing (RA 10173)',
    options: [
      {
        value: 'minimal',
        label: 'Minimized Core Eligibility Data',
        hint: 'Collects only strictly necessary household fields.',
        effects: { privacy: 20, sustainability: 5 }
      },
      {
        value: 'cross_agency',
        label: 'Full Cross-Agency Surveillance',
        hint: 'Links PSA, BIR, telco, and LGU registries continuously.',
        effects: { privacy: -20, integrity: 10, sustainability: -10, workload: -5 }
      }
    ]
  },
  {
    id: 'grievance',
    title: '5. Grievance & Algorithmic Appeal Rule',
    options: [
      {
        value: 'automated',
        label: 'Automated Rejection (No Appeal Desk)',
        hint: 'Zero review overhead, locks out wrongly flagged families.',
        effects: { inclusion: -10, integrity: -10, workload: 15 }
      },
      {
        value: 'omnichannel',
        label: 'Omnichannel Grievance & Social Worker Desk',
        hint: 'SMS + barangay desk resolves exclusions within 14 days.',
        effects: { inclusion: 15, integrity: 15, workload: -10 }
      }
    ]
  },
  {
    id: 'budget',
    title: '6. Budget & Disaster Shock Reserve Split',
    options: [
      {
        value: 'cct_heavy',
        label: 'Fixed 4Ps Long-Term Grants Only',
        hint: 'Protects multi-year grants, leaves little typhoon liquidity.',
        effects: { speed: -15, sustainability: 15 }
      },
      {
        value: 'shock_buffer',
        label: 'Balanced 4Ps + QRF Shock Buffer',
        hint: 'Reserves emergency liquidity for sudden disasters/crises.',
        effects: { speed: 15, sustainability: 5 }
      }
    ]
  }
];

const INTERACTIONS = [
  {
    id: 'int1',
    title: 'Interaction 1: Digital Exclusion Compounding',
    condition: (s) => s.channel === 'digital_only' && s.verification === 'philsys_strict',
    effects: { inclusion: -15 },
    explanation: 'Requiring both a 100% digital e-wallet and a strict PhilSys biometric ID triggers an extra −15 penalty to GIDA Inclusion because remote and Indigenous households disproportionately lack both mobile connectivity and physical PhilSys cards (DICT & DSWD, 2025).'
  },
  {
    id: 'int2',
    title: 'Interaction 2: Surveillance Without Due Process',
    condition: (s) => s.data_scope === 'cross_agency' && s.grievance === 'automated',
    effects: { integrity: -15, privacy: -10 },
    explanation: 'Combining full cross-agency surveillance with automated rejections penalizes Audit Integrity (−15) and Privacy (−10) because citizens cannot inspect or contest false-positive exclusions (RA 10173; Eubanks, 2018).'
  },
  {
    id: 'int3',
    title: 'Interaction 3: Patronage & Cash Leakage Amplification',
    condition: (s) => s.targeting === 'lgu' && s.channel === 'manual_cash',
    effects: { integrity: -20, sustainability: -10 },
    explanation: 'Pairing LGU walk-in endorsement with manual cash distribution by local officials triggers −20 Anti-Patronage Integrity and −10 Fiscal Sustainability due to heightened palakasan favoritism and cash handling leakage.'
  },
  {
    id: 'int4',
    title: 'Interaction 4: Shock-Responsive Safety Net Synergy',
    condition: (s) => s.targeting === 'hybrid' && s.budget === 'shock_buffer',
    effects: { speed: 15 },
    explanation: 'Combining Hybrid Social Worker Triage with a Balanced QRF Shock Buffer adds +15 Crisis Speed because pre-positioned disaster funds reach newly affected families immediately without waiting for multi-year registry updates (World Bank, 2025).'
  },
  {
    id: 'int5',
    title: 'Interaction 5: Outdated Registry Appeal Overload',
    condition: (s) => s.grievance === 'omnichannel' && s.targeting === 'static',
    effects: { workload: -15 },
    explanation: 'Running an open Omnichannel Grievance Desk on top of a rigid Static Listahanan Registry strains Social Worker Capacity (−15) as field staff are flooded with appeals from newly impoverished households left off the old list.'
  }
];

const PRESETS = {
  balanced: {
    targeting: 'hybrid',
    verification: 'tiered',
    channel: 'hybrid_gida',
    data_scope: 'minimal',
    grievance: 'omnichannel',
    budget: 'shock_buffer'
  },
  digital_first: {
    targeting: 'static',
    verification: 'philsys_strict',
    channel: 'digital_only',
    data_scope: 'cross_agency',
    grievance: 'automated',
    budget: 'cct_heavy'
  },
  lgu_manual: {
    targeting: 'lgu',
    verification: 'tiered',
    channel: 'manual_cash',
    data_scope: 'minimal',
    grievance: 'omnichannel',
    budget: 'shock_buffer'
  },
  rigid_static: {
    targeting: 'static',
    verification: 'philsys_strict',
    channel: 'hybrid_gida',
    data_scope: 'minimal',
    grievance: 'automated',
    budget: 'cct_heavy'
  }
};

let state = { ...PRESETS.balanced };
let radarChart = null;

function clamp(val) {
  return Math.max(0, Math.min(100, val));
}

function computeModel() {
  const scores = {
    inclusion: 50,
    speed: 50,
    integrity: 50,
    privacy: 50,
    sustainability: 50,
    workload: 50
  };

  DECISIONS.forEach((dec) => {
    const selectedOpt = dec.options.find((o) => o.value === state[dec.id]);
    if (selectedOpt) {
      Object.entries(selectedOpt.effects).forEach(([k, delta]) => {
        scores[k] += delta;
      });
    }
  });

  const activeInteractions = INTERACTIONS.filter((inter) => inter.condition(state));
  activeInteractions.forEach((inter) => {
    Object.entries(inter.effects).forEach(([k, delta]) => {
      scores[k] += delta;
    });
  });

  Object.keys(scores).forEach((k) => {
    scores[k] = clamp(scores[k]);
  });

  return { scores, activeInteractions };
}

function renderDecisions() {
  const grid = document.getElementById('decisionGrid');
  grid.innerHTML = DECISIONS.map((dec) => {
    const optsHtml = dec.options.map((opt) => {
      const isSelected = state[dec.id] === opt.value;
      return `
        <button type="button"
                class="option-btn ${isSelected ? 'selected' : ''}"
                aria-pressed="${isSelected}"
                onclick="selectOption('${dec.id}', '${opt.value}')">
          <strong>${opt.label}</strong>
          <span>${opt.hint}</span>
        </button>
      `;
    }).join('');
    return `
      <article class="decision-card">
        <h3>${dec.title}</h3>
        <div class="option-group">${optsHtml}</div>
      </article>
    `;
  }).join('');
}

function renderMetrics(scores) {
  const container = document.getElementById('metricCards');
  container.innerHTML = INDICATORS.map((ind) => {
    const val = scores[ind.id];
    const scoreClass = val >= 65 ? 'score-high' : val >= 40 ? 'score-mid' : 'score-low';
    const barColor = val >= 65 ? '#15803D' : val >= 40 ? '#D97706' : '#B91C1C';
    return `
      <div class="metric-card">
        <span class="pill ${ind.pillClass}">${ind.pillar}</span>
        <div class="metric-top">
          <strong style="font-size: 0.9rem;">${ind.name}</strong>
          <span class="metric-score mono ${scoreClass}">${val}</span>
        </div>
        <div class="meter-track">
          <div class="meter-fill" style="width: ${val}%; background: ${barColor};"></div>
        </div>
        <p class="metric-desc">${ind.desc}</p>
      </div>
    `;
  }).join('');
}

function renderChart(scores) {
  const ctx = document.getElementById('radarChart');
  const dataValues = INDICATORS.map((i) => scores[i.id]);
  const labels = [
    'GIDA Inclusion',
    'Crisis Speed',
    'Audit Integrity',
    'Data Privacy',
    'Sustainability',
    'Worker Capacity'
  ];

  if (radarChart) {
    radarChart.data.datasets[0].data = dataValues;
    radarChart.update();
    return;
  }

  radarChart = new Chart(ctx, {
    type: 'radar',
    data: {
      labels,
      datasets: [
        {
          label: 'Policy Outcome Score (0–100)',
          data: dataValues,
          backgroundColor: 'rgba(19, 78, 74, 0.18)',
          borderColor: '#134E4A',
          borderWidth: 2.5,
          pointBackgroundColor: '#D97706',
          pointBorderColor: '#fff',
          pointRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 100,
          ticks: { stepSize: 20, backdropColor: 'transparent', font: { size: 11 } },
          pointLabels: { font: { size: 12, weight: '700' }, color: '#1E293B' }
        }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

function renderBriefing(scores, activeInteractions) {
  // 1. Who Gains, Who Loses
  const bullets = [];
  if (scores.inclusion >= 65) {
    bullets.push('<strong>GIDA &amp; Unbanked Households Gain:</strong> Tiered ID verification and off-site payout options prevent remote and Indigenous families from being excluded.');
  } else {
    bullets.push('<strong>GIDA &amp; Undocumented Households Lose:</strong> Strict ID or digital-only rules lock out remote, unbanked, and newly impoverished families.');
  }

  if (scores.integrity >= 65) {
    bullets.push('<strong>Taxpayers &amp; Oversight Agencies (COA) Gain:</strong> Standardized rules and auditable channels reduce duplicate claims and political palakasan.');
  } else {
    bullets.push('<strong>Public Trust &amp; Oversight Lose:</strong> Discretionary local endorsements or un-audited manual payouts increase vulnerability to patronage and leakage.');
  }

  if (scores.privacy >= 65) {
    bullets.push('<strong>Citizen Digital Rights Protected:</strong> RA 10173 data minimization limits exposure of sensitive household records.');
  } else {
    bullets.push('<strong>Beneficiary Privacy Compromised:</strong> Broad cross-agency surveillance expands profiling risks without proportional safeguards.');
  }

  if (scores.workload >= 50) {
    bullets.push('<strong>DSWD Social Workers Maintain Manageable Caseloads:</strong> Streamlined intake or digital workflows keep field validation sustainable.');
  } else {
    bullets.push('<strong>DSWD Field Staff Face Burnout Strain:</strong> Heavy manual validation and appeal queues overload Municipal Links.');
  }

  document.getElementById('stakeholderList').innerHTML = bullets.map((b) => `<li>${b}</li>`).join('');

  // 2. Active Interactions
  document.getElementById('interactionCount').textContent = activeInteractions.length;
  const intContainer = document.getElementById('interactionList');
  if (activeInteractions.length === 0) {
    intContainer.innerHTML = '<p style="color: #CBD5E1; font-size: 0.92rem;">No compounding cross-variable interactions are currently triggered. Try combining <em>100% Digital E-Wallet</em> with <em>Strict PhilSys Only</em>, or <em>LGU Walk-In Endorsement</em> with <em>Manual Cash</em> to see non-linear interaction effects.</p>';
  } else {
    intContainer.innerHTML = activeInteractions.map((inter) => `
      <div class="interaction-badge">
        <h4>${inter.title}</h4>
        <p>${inter.explanation}</p>
      </div>
    `).join('');
  }

  // 3. Core Ethical Trade-Off
  const ranked = [...INDICATORS].sort((a, b) => scores[b.id] - scores[a.id]);
  const highest = ranked[0];
  const lowest = ranked[ranked.length - 1];
  document.getElementById('tradeoffSummary').innerHTML = `
    Your current policy configuration achieves its highest performance in <strong>${highest.name} (${scores[highest.id]}/100)</strong>,
    while placing the greatest ethical strain on <strong>${lowest.name} (${scores[lowest.id]}/100)</strong>.
    In Philippine social protection delivery, maximizing speed or automated efficiency almost always shifts burdens onto either marginalized GIDA households (through digital/ID exclusion) or DSWD field social workers (through manual validation and appeal caseloads). Raising <strong>${lowest.name}</strong> requires relaxing one of the levers currently boosting <strong>${highest.name}</strong>.
  `;
}

function updateAll() {
  const { scores, activeInteractions } = computeModel();
  renderDecisions();
  renderMetrics(scores);
  renderChart(scores);
  renderBriefing(scores, activeInteractions);
}

window.selectOption = function (decisionId, value) {
  state[decisionId] = value;
  updateAll();
};

window.applyPreset = function (presetKey) {
  state = { ...PRESETS[presetKey] };
  updateAll();
};

// Tab switching
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

// Initialize on load
updateAll();
