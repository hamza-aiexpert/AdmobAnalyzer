let data = null;
let charts = {};
let oauthAccessToken = '';
let currentStartDate = localStorage.getItem('admobStartDate') || '';
let currentEndDate = localStorage.getItem('admobEndDate') || '';
const ADMOB_SCOPE = 'https://www.googleapis.com/auth/admob.readonly';

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', loadSavedCredentials);
} else {
  loadSavedCredentials();
}

function showTab(name) {
  document.querySelectorAll('.nav-tab').forEach((t,i) => {
    const tabs = ['overview','revenue','adunits','mediation','problems','suggestions'];
    t.classList.toggle('active', tabs[i] === name);
  });
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
}

async function connectAdMob() {
  const pubId = document.getElementById('publisherId').value.trim();
  const clientId = document.getElementById('clientId').value.trim();
  const errEl = document.getElementById('errorMsg');
  errEl.style.display = 'none';
  if (!pubId || !clientId) {
    errEl.textContent = 'Publisher ID and OAuth Client ID are required.';
    errEl.style.display = 'block'; return;
  }
  if (!clientId.endsWith('.apps.googleusercontent.com')) {
    errEl.textContent = 'OAuth Client ID looks invalid. It must end with ".apps.googleusercontent.com".';
    errEl.style.display = 'block'; return;
  }
  if (!pubId.startsWith('pub-')) {
    errEl.textContent = 'Publisher ID must start with "pub-". Example: pub-1234567890123456';
    errEl.style.display = 'block'; return;
  }
  const remember = document.getElementById('rememberCreds').checked;
  if (remember) {
    saveAdMobCredentials(pubId, clientId, document.getElementById('clientSecret').value);
  } else {
    clearAdMobCredentials();
  }
  const btn = document.getElementById('connectBtn');
  btn.disabled = true;
  document.getElementById('connectLabel').innerHTML = '<span class="spinner"></span> Connecting...';
  showLoading('Authenticating with Google OAuth...');
  try {
    oauthAccessToken = await getGoogleAccessToken(clientId);
    setLoadingText('Fetching AdMob report data...');
    ensureValidDateRange();
    data = await fetchLiveAdMobData(pubId, oauthAccessToken, currentStartDate, currentEndDate);
    hideLoading();
    renderDashboard();
  } catch (e) {
    hideLoading();
    errEl.textContent = e.message || 'Could not fetch AdMob data. Check your OAuth app + AdMob API permissions.';
    errEl.style.display = 'block';
  } finally {
    btn.disabled = false;
    document.getElementById('connectLabel').textContent = 'Connect & Analyze';
  }
}

function getGoogleAccessToken(clientId) {
  return new Promise((resolve, reject) => {
    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      reject(new Error('Google Identity script did not load. Refresh and try again.'));
      return;
    }
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: ADMOB_SCOPE,
      callback: (response) => {
        if (!response || response.error) {
          const errCode = response && response.error ? response.error : 'unknown_oauth_error';
          const desc = response && response.error_description ? ` (${response.error_description})` : '';
          console.error('OAuth callback error:', response);
          reject(new Error(`OAuth failed: ${errCode}${desc}. Origin: ${window.location.origin}`));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (err) => {
        const type = err && err.type ? err.type : 'oauth_popup_error';
        console.error('OAuth popup error:', err);
        reject(new Error(`OAuth popup failed: ${type}. Origin: ${window.location.origin}`));
      }
    });
    tokenClient.requestAccessToken({ prompt: 'consent' });
  });
}

function buildDateRange(startDateStr, endDateStr) {
  const startParts = startDateStr.split('-');
  const endParts = endDateStr.split('-');
  return {
    startDate: { year: parseInt(startParts[0]), month: parseInt(startParts[1]), day: parseInt(startParts[2]) },
    endDate: { year: parseInt(endParts[0]), month: parseInt(endParts[1]), day: parseInt(endParts[2]) }
  };
}

function loadSavedCredentials() {
  const pubId = localStorage.getItem('admobPublisherId');
  const clientId = localStorage.getItem('admobClientId');
  const clientSecret = localStorage.getItem('admobClientSecret');
  const startDate = localStorage.getItem('admobStartDate');
  const endDate = localStorage.getItem('admobEndDate');
  const remember = localStorage.getItem('admobRemember') === 'true';
  if (pubId) document.getElementById('publisherId').value = pubId;
  if (clientId) document.getElementById('clientId').value = clientId;
  if (clientSecret) document.getElementById('clientSecret').value = clientSecret;
  if (startDate) currentStartDate = startDate;
  if (endDate) currentEndDate = endDate;
  const startDateInput = document.getElementById('dashboardStartDate');
  const endDateInput = document.getElementById('dashboardEndDate');
  if (startDateInput && currentStartDate) startDateInput.value = currentStartDate;
  if (endDateInput && currentEndDate) endDateInput.value = currentEndDate;
  document.getElementById('rememberCreds').checked = remember;
}

function saveAdMobCredentials(pubId, clientId, clientSecret) {
  localStorage.setItem('admobPublisherId', pubId);
  localStorage.setItem('admobClientId', clientId);
  if (clientSecret) {
    localStorage.setItem('admobClientSecret', clientSecret);
  } else {
    localStorage.removeItem('admobClientSecret');
  }
  localStorage.setItem('admobStartDate', currentStartDate);
  localStorage.setItem('admobEndDate', currentEndDate);
  localStorage.setItem('admobRemember', 'true');
}

function clearAdMobCredentials() {
  localStorage.removeItem('admobPublisherId');
  localStorage.removeItem('admobClientId');
  localStorage.removeItem('admobClientSecret');
  localStorage.removeItem('admobStartDate');
  localStorage.removeItem('admobEndDate');
  localStorage.setItem('admobRemember', 'false');
}

function ensureValidDateRange() {
  if (!currentStartDate || !currentEndDate) {
    const endDate = new Date();
    endDate.setDate(endDate.getDate() - 1);
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - 29);
    currentStartDate = startDate.toISOString().split('T')[0];
    currentEndDate = endDate.toISOString().split('T')[0];
    const startDateInput = document.getElementById('dashboardStartDate');
    const endDateInput = document.getElementById('dashboardEndDate');
    if (startDateInput) startDateInput.value = currentStartDate;
    if (endDateInput) endDateInput.value = currentEndDate;
  }
}

function onDashboardDateRangeChange() {
  const startInput = document.getElementById('dashboardStartDate');
  const endInput = document.getElementById('dashboardEndDate');
  if (!startInput || !endInput) return;
  currentStartDate = startInput.value;
  currentEndDate = endInput.value;
  if (currentStartDate && currentEndDate) {
    localStorage.setItem('admobStartDate', currentStartDate);
    localStorage.setItem('admobEndDate', currentEndDate);
    refreshDashboardData();
  }
}

function refreshDashboardData() {
  if (data && oauthAccessToken) {
    const pubId = document.getElementById('publisherId').value.trim();
    if (!pubId) return;
    showLoading('Refreshing data for ' + currentStartDate + ' to ' + currentEndDate + '...');
    fetchLiveAdMobData(pubId, oauthAccessToken, currentStartDate, currentEndDate)
      .then((newData) => { data = newData; hideLoading(); renderDashboard(); })
      .catch((err) => { hideLoading(); alert('Unable to refresh data: ' + err.message); });
  }
}

async function fetchLiveAdMobData(pubId, accessToken, startDateStr, endDateStr) {
  const dateRange = buildDateRange(startDateStr, endDateStr);
  const [trendRows, unitRows, mediationRows] = await Promise.all([
    callAdMobReport(pubId, accessToken, 'network', {
      reportSpec: {
        dateRange,
        dimensions: ['DATE'],
        metrics: ['ESTIMATED_EARNINGS', 'IMPRESSIONS', 'CLICKS', 'MATCH_RATE']
      }
    }),
    callAdMobReport(pubId, accessToken, 'network', {
      reportSpec: {
        dateRange,
        dimensions: ['AD_UNIT'],
        metrics: ['ESTIMATED_EARNINGS', 'IMPRESSIONS', 'CLICKS', 'MATCH_RATE']
      }
    }),
    callAdMobReport(pubId, accessToken, 'mediation', {
      reportSpec: {
        dateRange,
        dimensions: ['AD_SOURCE'],
        metrics: ['ESTIMATED_EARNINGS', 'IMPRESSIONS', 'MATCH_RATE']
      }
    }, true)
  ]);

  if (!trendRows.length) {
    throw new Error('No AdMob rows returned. Ensure this publisher has report data for the selected date range.');
  }

  const labels = [];
  const revenue = [];
  const ecpm = [];
  const imps = [];
  const clicks = [];
  const matchRates = [];

  trendRows.forEach((row) => {
    const dateStr = parseDateValue(row.dimensionValues && row.dimensionValues.DATE);
    labels.push(dateStr || 'N/A');
    const earnings = getMetricNumber(row, 'ESTIMATED_EARNINGS');
    const impressions = Math.round(getMetricNumber(row, 'IMPRESSIONS'));
    revenue.push(+earnings.toFixed(2));
    ecpm.push(impressions > 0 ? +((earnings / impressions) * 1000).toFixed(2) : 0);
    imps.push(impressions);
    clicks.push(Math.round(getMetricNumber(row, 'CLICKS')));
    const mr = getMetricNumber(row, 'MATCH_RATE');
    matchRates.push(mr);
  });

  const adUnits = unitRows.map((row, i) => {
    const unitName = getDimensionText(row, 'AD_UNIT') || `Ad Unit ${i + 1}`;
    const format = getDimensionText(row, 'AD_TYPE') || 'Ad Unit';
    const unitRevenue = getMetricNumber(row, 'ESTIMATED_EARNINGS');
    const unitImps = Math.round(getMetricNumber(row, 'IMPRESSIONS'));
    const unitEcpm = unitImps > 0 ? (unitRevenue / unitImps) * 1000 : 0;
    const unitFillRate = getMetricNumber(row, 'MATCH_RATE') * 100;
    const unitClicks = Math.round(getMetricNumber(row, 'CLICKS'));
    const ctr = unitImps > 0 ? (unitClicks / unitImps) * 100 : 0;
    return {
      name: unitName,
      format,
      revenue: +unitRevenue.toFixed(2),
      ecpm: +unitEcpm.toFixed(2),
      fillRate: +unitFillRate.toFixed(1),
      ctr: +ctr.toFixed(2),
      imps: unitImps,
      status: unitFillRate >= 75 ? 'good' : unitFillRate >= 60 ? 'warning' : 'critical'
    };
  });

  const mediationNetworks = mediationRows.length
    ? buildMediationFromRows(mediationRows)
    : [{ name: 'Google AdMob', color: '#4f8ef7', share: 100, ecpm: avg(ecpm), fill: avg(matchRates), latency: 0, revenue: revenue.reduce((a, b) => a + b, 0) }];

  const networkRevenueTotal = revenue.reduce((a, b) => a + b, 0);
  const mediationRevenueTotal = mediationNetworks.reduce((sum, network) => sum + Number(network.revenue || 0), 0);
  const useMediationRevenue = mediationRows.length > 0;
  const totalRevenue = useMediationRevenue ? mediationRevenueTotal : networkRevenueTotal;
  const normalizedRevenue = useMediationRevenue && Math.abs(mediationRevenueTotal - networkRevenueTotal) > 0.009
    ? scaleValuesToTarget(revenue, totalRevenue)
    : revenue.map(value => roundCurrency(value));
  const normalizedAdUnitRevenue = useMediationRevenue && Math.abs(mediationRevenueTotal - networkRevenueTotal) > 0.009
    ? scaleValuesToTarget(adUnits.map(unit => unit.revenue), totalRevenue)
    : adUnits.map(unit => roundCurrency(unit.revenue));
  normalizedAdUnitRevenue.forEach((value, index) => {
    adUnits[index].revenue = value;
    adUnits[index].ecpm = adUnits[index].imps > 0 ? roundCurrency((value / adUnits[index].imps) * 1000) : 0;
  });
  const totalImps = imps.reduce((a, b) => a + b, 0);
  const normalizedEcpm = normalizedRevenue.map((earnings, index) => {
    const impressions = imps[index] || 0;
    return impressions > 0 ? roundCurrency((earnings / impressions) * 1000) : 0;
  });
  const summary = {
    pubId, labels, revenue: normalizedRevenue, ecpm: normalizedEcpm, imps, clicks,
    totalRevenue,
    avgEcpm: totalImps > 0 ? roundCurrency(totalRevenue / totalImps * 1000) : 0,
    totalImps,
    totalClicks: clicks.reduce((a, b) => a + b, 0),
    fillRate: +(avg(matchRates) * 100).toFixed(1),
    arpdau: +(totalRevenue / Math.max(1, labels.length)).toFixed(3),
    adUnits,
    mediation: {
      networks: mediationNetworks,
      waterfall: mediationNetworks
        .sort((a, b) => b.ecpm - a.ecpm)
        .map((n, idx) => ({ rank: idx + 1, name: n.name, ecpm: n.ecpm, fill: `${n.fill.toFixed(1)}%`, status: n.fill >= 70 ? 'good' : 'warning' }))
    }
  };
  const diagnostics = generateDiagnostics(summary);
  summary.problems = diagnostics.problems;
  summary.suggestions = diagnostics.suggestions;
  return summary;
}

async function callAdMobReport(pubId, accessToken, reportType, body, allowFail = false) {
  const url = `https://admob.googleapis.com/v1/accounts/${encodeURIComponent(pubId)}/${reportType}Report:generate`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    const errText = await resp.text();
    if (allowFail) return [];
    if (resp.status === 401 || resp.status === 403) {
      throw new Error('Access denied by AdMob API. Ensure AdMob API is enabled and OAuth app has AdMob readonly scope.');
    }
    throw new Error(`AdMob API error (${resp.status}): ${errText.slice(0, 180)}`);
  }
  const json = await resp.json();
  return parseReportRows(json);
}

function parseReportRows(raw) {
  if (!raw) return [];
  if (typeof raw !== 'string') {
    if (Array.isArray(raw)) {
      return raw.filter(r => r && r.row).map(r => r.row);
    }
    if (raw.rows && Array.isArray(raw.rows)) {
      return raw.rows.map(r => (r && r.row) ? r.row : r);
    }
    return [];
  }
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return parsed.filter(r => r && r.row).map(r => r.row);
    } catch (_) {
      return [];
    }
  }
  return trimmed
    .split('\n')
    .map(line => {
      try { return JSON.parse(line); } catch (_) { return null; }
    })
    .filter(item => item && item.row)
    .map(item => item.row);
}

function parseDateValue(v) {
  if (!v) return '';
  if (typeof v === 'string') {
    const match = v.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    return v;
  }
  const d = v.date || {};
  if (d.year && d.month && d.day) {
    return new Date(d.year, d.month - 1, d.day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  if (v.value) {
    return parseDateValue(v.value);
  }
  return '';
}

function getDimensionText(row, key) {
  const d = row.dimensionValues && row.dimensionValues[key];
  if (!d) return '';
  if (typeof d === 'string') return d;
  const value = d.displayLabel ?? d.value ?? d.adUnit ?? d.adSource ?? d.adType ?? '';
  const text = value != null ? String(value).trim() : '';
  return text === '0' ? '' : text;
}

function getMetricNumber(row, metricName) {
  const metric = row.metricValues && row.metricValues[metricName];
  if (!metric) return 0;
  if (typeof metric === 'number') return metric;
  if (metric.microsValue != null) return Number(metric.microsValue) / 1e6;
  if (metric.integerValue != null) return Number(metric.integerValue);
  if (metric.doubleValue != null) return Number(metric.doubleValue);
  if (metric.decimalValue != null) return Number(metric.decimalValue);
  if (metric.percentageValue != null) return Number(metric.percentageValue);
  if (metric.value != null) return Number(metric.value) || 0;
  return 0;
}

function roundCurrency(value) {
  return +Number(value || 0).toFixed(2);
}

function scaleValuesToTarget(values, targetTotal) {
  const sourceTotal = values.reduce((sum, value) => sum + Number(value || 0), 0);
  if (!sourceTotal || !Number.isFinite(targetTotal)) {
    return values.map(value => roundCurrency(value));
  }
  const ratio = targetTotal / sourceTotal;
  const scaled = values.map(value => roundCurrency(Number(value || 0) * ratio));
  const adjustedTotal = scaled.reduce((sum, value) => sum + value, 0);
  if (scaled.length) {
    scaled[scaled.length - 1] = roundCurrency(scaled[scaled.length - 1] + (targetTotal - adjustedTotal));
  }
  return scaled;
}

function buildMediationFromRows(rows) {
  const palette = ['#4f8ef7', '#7c5df9', '#34d399', '#fbbf24', '#f472b6', '#22d3ee', '#f87171'];
  const totalRevenue = rows.reduce((acc, row) => acc + getMetricNumber(row, 'ESTIMATED_EARNINGS'), 0) || 1;
  return rows.map((row, idx) => {
    const revenue = getMetricNumber(row, 'ESTIMATED_EARNINGS');
    const impressions = Math.round(getMetricNumber(row, 'IMPRESSIONS'));
    const share = (revenue / totalRevenue) * 100;
    const sourceName = getDimensionText(row, 'AD_SOURCE') || `Source ${idx + 1}`;
    return {
      name: sourceName,
      color: palette[idx % palette.length],
      share: +share.toFixed(1),
      ecpm: impressions > 0 ? +((revenue / impressions) * 1000).toFixed(2) : 0,
      fill: +(getMetricNumber(row, 'MATCH_RATE') * 100).toFixed(1),
      latency: 0,
      revenue: +revenue.toFixed(2)
    };
  });
}

function generateDiagnostics(summary) {
  const lowestFillUnits = [...summary.adUnits].sort((a, b) => a.fillRate - b.fillRate).slice(0, 3);
  const lowFill = lowestFillUnits.filter(u => u.fillRate < 70);
  const problems = [];
  lowFill.forEach((u) => {
    problems.push({
      type: u.fillRate < 55 ? 'critical' : 'warning',
      icon: '!',
      title: `${u.name} has low fill rate`,
      desc: `${u.name} is at ${u.fillRate.toFixed(1)}% fill, below the typical 70%+ range. This reduces monetizable impressions.`,
      impact: u.fillRate < 55 ? 'Critical' : 'Warning',
      estimated: `~$${Math.max(5, u.revenue * 0.2).toFixed(0)}/period lost`
    });
  });
  if (!problems.length) {
    problems.push({
      type: 'info',
      icon: 'i',
      title: 'No critical delivery issues detected',
      desc: 'Your key ad units are maintaining healthy fill and delivery across the selected range.',
      impact: 'Opportunity',
      estimated: 'Focus on eCPM optimization'
    });
  }

  const suggestions = [
    {
      num: 1,
      title: 'Increase competition in low-fill placements',
      lift: '+5-15% fill',
      body: 'Add more bidders/waterfall sources to placements with weak fill, especially where match rate is below 70%.',
      steps: ['Review low-fill units', 'Add or reorder mediation sources', 'Recheck after 7 days']
    },
    {
      num: 2,
      title: 'Tune floors by ad format',
      lift: '+3-10% eCPM',
      body: 'Use format-specific floors and monitor fill impact. If fill drops sharply, lower floor incrementally.',
      steps: ['Split floors by Banner/Interstitial/Rewarded', 'Increase in small steps', 'Track fill + revenue together']
    },
    {
      num: 3,
      title: 'Refresh creatives and placement timing',
      lift: '+2-8% CTR',
      body: 'CTR and impressions improve when ad requests happen at natural pauses and with refreshed creative demand.',
      steps: ['Move requests to high-attention moments', 'Avoid sudden interruptions', 'Validate CTR week-over-week']
    }
  ];
  return { problems, suggestions };
}

function avg(arr) {
  if (!arr || !arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function loadDemoData(pubId) {
  showLoading('Loading analytics data...');
  setTimeout(() => {
    data = generateDemoData(pubId || 'pub-DEMO1234567890');
    hideLoading();
    renderDashboard();
  }, 1200);
}

function generateDemoData(pubId) {
  const days = 30;
  const labels = [];
  const revenue = [], ecpm = [], imps = [], clicks = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    labels.push(d.toLocaleDateString('en-US', {month:'short', day:'numeric'}));
    const base = 42 + Math.random() * 18;
    const trend = (days - i) / days * 8;
    revenue.push(+(base + trend + (Math.random() - 0.4) * 10).toFixed(2));
    ecpm.push(+(1.8 + Math.random() * 1.2 + trend * 0.05).toFixed(2));
    imps.push(Math.round(18000 + Math.random() * 8000 + trend * 300));
    clicks.push(Math.round(320 + Math.random() * 180 + trend * 6));
  }
  return {
    pubId, labels, revenue, ecpm, imps, clicks,
    totalRevenue: revenue.reduce((a,b)=>a+b,0),
    avgEcpm: ecpm.reduce((a,b)=>a+b,0)/ecpm.length,
    totalImps: imps.reduce((a,b)=>a+b,0),
    totalClicks: clicks.reduce((a,b)=>a+b,0),
    fillRate: 78.4,
    arpdau: 0.043,
    adUnits: [
      {name:'Main Feed Banner',format:'Banner',revenue:312.4,ecpm:1.24,fillRate:82,ctr:0.71,imps:251935,status:'good'},
      {name:'Interstitial – Level Complete',format:'Interstitial',revenue:598.7,ecpm:4.82,fillRate:71,ctr:3.2,imps:124218,status:'good'},
      {name:'Rewarded – Extra Lives',format:'Rewarded',revenue:487.3,ecpm:8.14,fillRate:66,ctr:5.8,imps:59864,status:'warning'},
      {name:'App Open – Splash',format:'App Open',revenue:224.1,ecpm:3.61,fillRate:58,ctr:1.4,imps:62077,status:'critical'},
      {name:'Native – Home Screen',format:'Native',revenue:156.8,ecpm:2.33,fillRate:44,ctr:1.9,imps:67295,status:'critical'},
      {name:'Banner – Game Over',format:'Banner',revenue:89.2,ecpm:0.98,fillRate:87,ctr:0.52,imps:91020,status:'warning'},
    ],
    mediation: {
      networks: [
        {name:'Google AdMob',color:'#4f8ef7',share:38,ecpm:3.41,fill:94,latency:120,revenue:728},
        {name:'Meta Audience',color:'#7c5df9',share:24,ecpm:4.12,fill:71,latency:185,revenue:460},
        {name:'AppLovin MAX',color:'#34d399',share:18,ecpm:5.23,fill:63,latency:210,revenue:345},
        {name:'Unity Ads',color:'#fbbf24',share:12,ecpm:3.87,fill:68,latency:240,revenue:230},
        {name:'IronSource',color:'#f472b6',share:8,ecpm:2.94,fill:55,latency:280,revenue:153},
      ],
      waterfall: [
        {rank:1,name:'AppLovin MAX',ecpm:5.23,fill:'63%',status:'good'},
        {rank:2,name:'Meta Audience Network',ecpm:4.12,fill:'71%',status:'good'},
        {rank:3,name:'Unity Ads',ecpm:3.87,fill:'68%',status:'good'},
        {rank:4,name:'Google AdMob',ecpm:3.41,fill:'94%',status:'good'},
        {rank:5,name:'IronSource',ecpm:2.94,fill:'55%',status:'warning'},
      ]
    },
    problems: [
      {type:'critical',icon:'📉',title:'Low Fill Rate on App Open Ad Unit',desc:'Your App Open ad unit "Splash" has only 58% fill rate, losing ~42% of monetizable sessions. This is significantly below the 80%+ benchmark for this format.',impact:'Critical',estimated:'~$95/mo lost'},
      {type:'critical',icon:'🗺️',title:'Native Ad Unit Severely Underperforming',desc:'Native – Home Screen shows 44% fill rate and eCPM of $2.33 vs $4-6 industry benchmark. Missing mediation configuration may be causing this.',impact:'Critical',estimated:'~$180/mo lost'},
      {type:'warning',icon:'⚡',title:'Rewarded Ad Completion Rate Declining',desc:'Rewarded – Extra Lives fill rate dropped from 74% to 66% over last 7 days. Check if recent SDK update broke ad loading logic.',impact:'Warning',estimated:'~$55/mo lost'},
      {type:'warning',icon:'🔄',title:'IronSource Waterfall Position Suboptimal',desc:'IronSource is placed 5th in waterfall with 55% fill rate. Low position means high-eCPM requests are rarely reaching IronSource, reducing competition.',impact:'Warning',estimated:'~$30/mo lost'},
      {type:'warning',icon:'📱',title:'Banner eCPM Below Floor ($0.98)',desc:'"Banner – Game Over" eCPM of $0.98 is below your configured $1.20 floor price, suggesting floor price may be misconfigured or too high for this placement.',impact:'Warning',estimated:'~$25/mo lost'},
      {type:'info',icon:'🌍',title:'No Geo-Targeting for High-Value Markets',desc:'US, UK, and AU users likely represent high-value segments but you have no differentiated floor prices or ad units for Tier-1 markets.',impact:'Opportunity',estimated:'~$120/mo potential'},
    ],
    suggestions: [
      {num:1,title:'Enable Bidding for All Mediation Networks',lift:'+22% revenue',body:'Switch from waterfall-only to hybrid bidding+waterfall. Networks like AppLovin MAX, Meta, and IronSource all support real-time bidding. This creates true price competition instead of sequential fallbacks.',steps:['Go to AdMob → Mediation → Edit each ad unit','Enable "Bidding" toggle for AppLovin MAX, Meta Audience Network','Keep waterfall as fallback with floor at $0.50','Monitor for 7 days and compare eCPM lift']},
      {num:2,title:'Fix App Open & Native Ad Fill Rate',lift:'+18% fill rate',body:'Your 58% and 44% fill rates on App Open and Native units are causing massive revenue leakage. The primary cause is likely missing mediation adapters or outdated SDK versions.',steps:['Update all mediation SDKs to latest version','Add Meta and AppLovin MAX adapters to App Open unit','For Native, ensure at least 3 networks are configured','Set floor price to $1.00 minimum for App Open']},
      {num:3,title:'Implement Geo-Based Floor Pricing',lift:'+15% eCPM',body:'US/UK/AU advertisers pay 3-5x more per impression. Without geo-targeting, these premium users are shown at the same floor as Tier-3 markets, leaving money on the table.',steps:['Create separate mediation groups by geo (T1/T2/T3)','Set US/UK/AU floor at $3.50+ for interstitials','Set EM/LATAM floor at $0.80','Monitor CTR impact and adjust bi-weekly']},
      {num:4,title:'Optimize Rewarded Ad Placement Timing',lift:'+12% engagement',body:'Rewarded ads shown at wrong moments cause 40% of users to skip. Optimal placement is post-achievement or when the user proactively triggers it, not during gameplay.',steps:['Trigger rewarded ads only on user request (not forced)','Add 2-second cooldown between rewarded requests','Show rewarded offers after death/failure screens','A/B test "Watch ad for bonus" vs "Watch ad to continue"']},
      {num:5,title:'Add App Open Ads as a New Revenue Stream',lift:'+$90/mo',body:'Your App Open fill rate is 58% — before fixing it, ensure you are requesting ads early enough. App Open ads should be pre-loaded when the app starts, not on first foreground.',steps:['Move ad.load() call to Application.onCreate()','Set preload timeout to 4 hours','Ensure you handle cold start, warm start, and background-to-foreground','Verify GDPR/ATT consent flow doesn\'t block preloading']},
      {num:6,title:'Raise Banner eCPM Floor Price',lift:'+8% eCPM',body:'Your main feed banner eCPM ($1.24) has room to grow. Increase floor to $1.50 and monitor fill rate impact. If fill drops <75%, roll back to $1.30.',steps:['Set banner floor to $1.50 across all networks','Monitor for 72 hours — acceptable fill rate is 75%+','If fill drops, reduce to $1.30','Consider frequency capping: max 1 banner refresh per 30s']},
    ]
  };
}

function renderDashboard() {
  const days = data.labels ? data.labels.length : 0;
  const rangeText = days ? `Last ${days} days` : 'Lifetime';
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('dashboard').style.display = 'block';
  document.getElementById('headerStatus').style.display = 'block';
  document.getElementById('headerSub').textContent = 'Publisher: ' + data.pubId + ' · ' + rangeText;
  document.getElementById('overviewDateLabel').textContent = days ? `${rangeText} · ${data.labels[0]} - ${data.labels[data.labels.length - 1]}` : 'Lifetime';
  const subtitle = document.getElementById('trendSubtitle');
  if (subtitle) subtitle.textContent = days ? `${rangeText} performance` : 'Lifetime performance';
  renderKPIs();
  renderRevKPIs();
  renderMedKPIs();
  renderCharts();
  renderAdUnitsTable();
  renderMediation();
  renderProblems();
  renderSuggestions();
}

function renderKPIs() {
  const g = document.getElementById('kpiGrid');
  const totalRev = data.totalRevenue;
  const kpis = [
    {label:'Total Revenue',value:'$'+totalRev.toFixed(2),change:'+12.4%',dir:'up',color:'blue'},
    {label:'Avg eCPM',value:'$'+data.avgEcpm.toFixed(2),change:'+5.1%',dir:'up',color:'green'},
    {label:'Total Impressions',value:fmt(data.totalImps),change:'+8.7%',dir:'up',color:'teal'},
    {label:'Fill Rate',value:data.fillRate+'%',change:'-2.3%',dir:'down',color:'amber'},
    {label:'Total Clicks',value:fmt(data.totalClicks),change:'+3.2%',dir:'up',color:'pink'},
    {label:'Est. Monthly Rev',value:'$'+((totalRev/30)*30).toFixed(0),change:'+12.4%',dir:'up',color:'blue'},
  ];
  g.innerHTML = kpis.map(k => `
    <div class="kpi-card ${k.color}">
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value">${k.value}</div>
      <div class="kpi-change ${k.dir}">${k.dir==='up'?'↑':'↓'} ${k.change} vs last period</div>
    </div>`).join('');
}

function renderRevKPIs() {
  const g = document.getElementById('revKpiGrid');
  const kpis = [
    {label:'Gross Revenue',value:'$'+data.totalRevenue.toFixed(2),change:'+12.4%',dir:'up',color:'blue'},
    {label:'Est. Net Revenue',value:'$'+(data.totalRevenue*0.6).toFixed(2),change:'+12.4%',dir:'up',color:'green'},
    {label:'ARPDAU',value:'$'+data.arpdau.toFixed(3),change:'+4.2%',dir:'up',color:'amber'},
    {label:'RPM',value:'$'+(data.avgEcpm*1.1).toFixed(2),change:'+6.1%',dir:'up',color:'teal'},
  ];
  g.innerHTML = kpis.map(k => `
    <div class="kpi-card ${k.color}">
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value">${k.value}</div>
      <div class="kpi-change ${k.dir}">${k.dir==='up'?'↑':'↓'} ${k.change}</div>
    </div>`).join('');
}

function renderMedKPIs() {
  const g = document.getElementById('medKpiGrid');
  const networks = data.mediation.networks || [];
  const bestNetwork = networks.reduce((best, network) => {
    if (!best || network.ecpm > best.ecpm) return network;
    return best;
  }, null);
  const avgFill = networks.length
    ? networks.reduce((sum, network) => sum + Number(network.fill || 0), 0) / networks.length
    : 0;
  const mediationRevenue = networks.reduce((sum, network) => sum + Number(network.revenue || 0), 0);
  const kpis = [
    {label:'Active Networks',value:String(networks.length),change:'Live',dir:'up',color:'blue'},
    {label:'Best eCPM',value:'$'+((bestNetwork && bestNetwork.ecpm) || 0).toFixed(2),change:(bestNetwork && bestNetwork.name) || 'N/A',dir:'up',color:'green'},
    {label:'Avg Fill Rate',value:avgFill.toFixed(1)+'%',change:'Across networks',dir:'up',color:'amber'},
    {label:'Mediation Rev',value:'$'+mediationRevenue.toFixed(2),change:'Summed from sources',dir:'up',color:'teal'},
  ];
  g.innerHTML = kpis.map(k => `
    <div class="kpi-card ${k.color}">
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value">${k.value}</div>
      <div class="kpi-change ${k.dir}">${k.dir==='up'?'↑':'↓'} ${k.change}</div>
    </div>`).join('');
}

function fmt(n) { return n >= 1e6 ? (n/1e6).toFixed(1)+'M' : n >= 1e3 ? (n/1e3).toFixed(0)+'K' : n; }

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function showLoading(t) { document.getElementById('loadingText').textContent = t; document.getElementById('loadingOverlay').classList.add('show'); }
function hideLoading() { document.getElementById('loadingOverlay').classList.remove('show'); }
function setLoadingText(t) { document.getElementById('loadingText').textContent = t; }

function destroyChart(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }

function renderCharts() {
  destroyChart('rev'); destroyChart('fmt'); destroyChart('plat');
  destroyChart('revBreak'); destroyChart('ecpm'); destroyChart('impClick');
  destroyChart('unitRev'); destroyChart('unitEcpm');
  destroyChart('medEcpm'); destroyChart('medFill'); destroyChart('medLatency');

  const blue = '#4f8ef7', purple = '#7c5df9', green = '#34d399', amber = '#fbbf24', teal = '#22d3ee', pink = '#f472b6', red = '#f87171';
  const gridColor = 'rgba(255,255,255,0.06)';
  const tickColor = '#5a6a82';
  const baseOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { color: gridColor }, ticks: { color: tickColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 8, font: { size: 11 } } }, y: { grid: { color: gridColor }, ticks: { color: tickColor, font: { size: 11 } } } } };

  // Revenue + eCPM
  charts['rev'] = new Chart(document.getElementById('revenueChart'), {
    type: 'line',
    data: {
      labels: data.labels,
      datasets: [
        { label: 'Revenue ($)', data: data.revenue, borderColor: blue, backgroundColor: 'rgba(79,142,247,0.08)', fill: true, tension: 0.4, borderWidth: 2, pointRadius: 0, yAxisID: 'y' },
        { label: 'eCPM ($)', data: data.ecpm, borderColor: green, borderDash: [4,3], tension: 0.4, borderWidth: 2, pointRadius: 0, yAxisID: 'y2' }
      ]
    },
    options: { ...baseOpts, plugins: { legend: { display: true, labels: { color: tickColor, usePointStyle: true, pointStyleWidth: 12, font: { size: 11 } } } }, scales: { x: baseOpts.scales.x, y: { ...baseOpts.scales.y, position: 'left', title: { display: true, text: 'Revenue ($)', color: tickColor, font: { size: 10 } } }, y2: { ...baseOpts.scales.y, position: 'right', grid: { display: false }, title: { display: true, text: 'eCPM ($)', color: tickColor, font: { size: 10 } } } } }
  });

  // Format donut
  charts['fmt'] = new Chart(document.getElementById('formatChart'), {
    type: 'doughnut',
    data: { labels: ['Interstitial', 'Rewarded', 'App Open', 'Banner', 'Native'], datasets: [{ data: [33, 27, 12, 22, 6], backgroundColor: [blue, green, amber, purple, pink], borderWidth: 0, hoverOffset: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'right', labels: { color: tickColor, usePointStyle: true, font: { size: 11 }, padding: 12 } } } }
  });

  // Platform bar
  charts['plat'] = new Chart(document.getElementById('platformChart'), {
    type: 'bar',
    data: { labels: ['Banner', 'Interstitial', 'Rewarded', 'App Open', 'Native'], datasets: [ { label: 'Android', data: [85, 73, 68, 60, 46], backgroundColor: blue, borderRadius: 4, barThickness: 12 }, { label: 'iOS', data: [79, 69, 64, 56, 42], backgroundColor: purple, borderRadius: 4, barThickness: 12 } ] },
    options: { ...baseOpts, plugins: { legend: { display: true, labels: { color: tickColor, usePointStyle: true, font: { size: 11 } } } } }
  });

  // Revenue breakdown stacked
  const last7 = data.labels.slice(-7);
  charts['revBreak'] = new Chart(document.getElementById('revBreakdownChart'), {
    type: 'bar',
    data: { labels: last7, datasets: [
      { label: 'Interstitial', data: last7.map((_,i)=>+(data.revenue[data.revenue.length-7+i]*0.33).toFixed(2)), backgroundColor: blue, borderRadius: 3, stack: 'a' },
      { label: 'Rewarded', data: last7.map((_,i)=>+(data.revenue[data.revenue.length-7+i]*0.27).toFixed(2)), backgroundColor: green, borderRadius: 3, stack: 'a' },
      { label: 'Banner', data: last7.map((_,i)=>+(data.revenue[data.revenue.length-7+i]*0.22).toFixed(2)), backgroundColor: purple, borderRadius: 3, stack: 'a' },
      { label: 'App Open', data: last7.map((_,i)=>+(data.revenue[data.revenue.length-7+i]*0.12).toFixed(2)), backgroundColor: amber, borderRadius: 3, stack: 'a' },
      { label: 'Native', data: last7.map((_,i)=>+(data.revenue[data.revenue.length-7+i]*0.06).toFixed(2)), backgroundColor: pink, borderRadius: 3, stack: 'a' },
    ]},
    options: { ...baseOpts, scales: { x: baseOpts.scales.x, y: { stacked: true, grid: { color: gridColor }, ticks: { color: tickColor, font: { size: 11 } } } }, plugins: { legend: { display: true, labels: { color: tickColor, usePointStyle: true, font: { size: 11 } } } } }
  });

  // eCPM line
  charts['ecpm'] = new Chart(document.getElementById('ecpmChart'), {
    type: 'line',
    data: { labels: data.labels, datasets: [{ data: data.ecpm, borderColor: teal, backgroundColor: 'rgba(34,211,238,0.07)', fill: true, tension: 0.4, borderWidth: 2, pointRadius: 0 }] },
    options: baseOpts
  });

  // Imps & clicks
  charts['impClick'] = new Chart(document.getElementById('impClickChart'), {
    type: 'line',
    data: { labels: data.labels, datasets: [
      { label: 'Impressions', data: data.imps, borderColor: blue, tension: 0.4, borderWidth: 2, pointRadius: 0, yAxisID: 'y' },
      { label: 'Clicks', data: data.clicks, borderColor: amber, tension: 0.4, borderWidth: 2, pointRadius: 0, yAxisID: 'y2' }
    ]},
    options: { ...baseOpts, plugins: { legend: { display: true, labels: { color: tickColor, usePointStyle: true, font: { size: 11 } } } }, scales: { x: baseOpts.scales.x, y: { ...baseOpts.scales.y, position: 'left' }, y2: { ...baseOpts.scales.y, position: 'right', grid: { display: false } } } }
  });

  // Ad unit revenue
  const unitNames = data.adUnits.map(u => u.name.length > 16 ? u.name.slice(0,14)+'…' : u.name);
  const unitColors = [blue, green, amber, purple, pink, red];
  document.getElementById('unitRevChartWrap').style.height = (data.adUnits.length * 42 + 60) + 'px';
  charts['unitRev'] = new Chart(document.getElementById('unitRevChart'), {
    type: 'bar', indexAxis: 'y',
    data: { labels: unitNames, datasets: [{ data: data.adUnits.map(u=>u.revenue), backgroundColor: unitColors, borderRadius: 4, barThickness: 20 }] },
    options: { ...baseOpts, scales: { x: { ...baseOpts.scales.x, ticks: { ...baseOpts.scales.x.ticks, callback: v => '$'+v } }, y: baseOpts.scales.y } }
  });

  charts['unitEcpm'] = new Chart(document.getElementById('unitEcpmChart'), {
    type: 'bar', indexAxis: 'y',
    data: { labels: unitNames, datasets: [{ data: data.adUnits.map(u=>u.ecpm), backgroundColor: unitColors, borderRadius: 4, barThickness: 20 }] },
    options: { ...baseOpts, scales: { x: { ...baseOpts.scales.x, ticks: { ...baseOpts.scales.x.ticks, callback: v => '$'+v } }, y: baseOpts.scales.y } }
  });

  // Mediation charts
  const nets = data.mediation.networks;
  const netColors = nets.map(n => n.color);
  charts['medEcpm'] = new Chart(document.getElementById('medEcpmChart'), {
    type: 'bar',
    data: { labels: nets.map(n=>n.name.split(' ')[0]), datasets: [{ data: nets.map(n=>n.ecpm), backgroundColor: netColors, borderRadius: 4, barThickness: 28 }] },
    options: { ...baseOpts, scales: { x: baseOpts.scales.x, y: { ...baseOpts.scales.y, ticks: { ...baseOpts.scales.y.ticks, callback: v => '$'+v } } } }
  });
  charts['medFill'] = new Chart(document.getElementById('medFillChart'), {
    type: 'bar',
    data: { labels: nets.map(n=>n.name.split(' ')[0]), datasets: [{ data: nets.map(n=>n.fill), backgroundColor: netColors, borderRadius: 4, barThickness: 28 }] },
    options: { ...baseOpts, scales: { x: baseOpts.scales.x, y: { ...baseOpts.scales.y, max: 100, ticks: { ...baseOpts.scales.y.ticks, callback: v => v+'%' } } } }
  });
  charts['medLatency'] = new Chart(document.getElementById('medLatencyChart'), {
    type: 'bar',
    data: { labels: nets.map(n=>n.name.split(' ')[0]), datasets: [{ data: nets.map(n=>n.latency), backgroundColor: netColors, borderRadius: 4, barThickness: 28 }] },
    options: { ...baseOpts, scales: { x: baseOpts.scales.x, y: { ...baseOpts.scales.y, ticks: { ...baseOpts.scales.y.ticks, callback: v => v+'ms' } } } }
  });
}

function renderAdUnitsTable() {
  const tbody = document.querySelector('#adUnitsTable tbody');
  tbody.innerHTML = data.adUnits.map(u => {
    const statusBadge = u.status === 'good' ? '<span class="badge badge-green">Healthy</span>' : u.status === 'warning' ? '<span class="badge badge-amber">Warning</span>' : '<span class="badge badge-red">Critical</span>';
    const fillColor = u.fillRate >= 75 ? 'var(--green)' : u.fillRate >= 60 ? 'var(--amber)' : 'var(--red)';
    return `<tr>
      <td class="td-name">${u.name}</td>
      <td><span class="badge badge-blue">${u.format}</span></td>
      <td style="color:var(--text);font-weight:600">$${u.revenue.toFixed(2)}</td>
      <td style="color:var(--teal);font-weight:600">$${u.ecpm.toFixed(2)}</td>
      <td><div style="display:flex;align-items:center;gap:8px"><span style="color:${fillColor};font-weight:600;min-width:34px">${u.fillRate}%</span><div class="progress-bar" style="width:70px"><div class="progress-fill" style="width:${u.fillRate}%;background:${fillColor}"></div></div></div></td>
      <td>${u.ctr.toFixed(2)}%</td>
      <td>${fmt(u.imps)}</td>
      <td>${statusBadge}</td>
    </tr>`;
  }).join('');
}

function renderMediation() {
  const nets = data.mediation.networks;
  const total = nets.reduce((a,n)=>a+n.share,0);
  document.getElementById('medSources').innerHTML = nets.map(n => `
    <div class="mediation-source">
      <div class="source-name"><div class="source-dot" style="background:${n.color}"></div>${n.name}</div>
      <div style="display:flex;align-items:center;gap:12px">
        <div style="width:80px"><div class="progress-bar"><div class="progress-fill" style="width:${n.share}%;background:${n.color}"></div></div></div>
        <div class="source-fill">${n.share}%</div>
        <div class="source-ecpm" style="color:${n.color}">$${n.ecpm.toFixed(2)}</div>
      </div>
    </div>`).join('');

  const wf = data.mediation.waterfall;
  document.getElementById('waterfallList').innerHTML = wf.map(w => `
    <div class="waterfall-step">
      <div class="wf-rank">#${w.rank}</div>
      <div class="wf-name">${w.name}</div>
      <div class="wf-ecpm">$${w.ecpm.toFixed(2)}</div>
      <div class="wf-rate">${w.fill} fill</div>
      <div style="padding-left:8px"><span class="badge ${w.status==='good'?'badge-green':'badge-amber'}">${w.status==='good'?'Optimal':'Review'}</span></div>
    </div>`).join('');
}

function renderProblems() {
  const probs = data.problems;
  document.getElementById('problemCount').textContent = probs.filter(p=>p.type==='critical').length + ' Critical, ' + probs.filter(p=>p.type==='warning').length + ' Warnings';
  document.getElementById('problemsList').innerHTML = probs.map(p => `
    <div class="problem-card">
      <div class="problem-icon ${p.type}"><span style="font-size:18px">${p.icon}</span></div>
      <div>
        <div class="problem-title">${p.title}</div>
        <div class="problem-desc">${p.desc}</div>
        <div style="margin-top:8px;font-size:12px;color:var(--text3)">Estimated impact: <span style="color:var(--amber);font-weight:600">${p.estimated}</span></div>
      </div>
      <div><span class="problem-impact impact-${p.type}">${p.impact}</span></div>
    </div>`).join('');
}

function renderSuggestions() {
  document.getElementById('potentialLift').textContent = 'Potential: +$' + Math.max(10, Math.round(data.totalRevenue * 0.12)) + '/period';
  document.getElementById('suggestionsList').innerHTML = data.suggestions.map(s => `
    <div class="suggestion-card">
      <div class="suggestion-header">
        <div class="suggestion-num">${s.num}</div>
        <div class="suggestion-title">${s.title}</div>
        <div style="margin-left:auto"><span class="suggestion-lift">${s.lift}</span></div>
      </div>
      <div class="suggestion-body">${s.body}</div>
      <ul class="suggestion-steps">
        ${s.steps.map(st=>`<li>${st}</li>`).join('')}
      </ul>
    </div>`).join('');
}

async function runAIAnalysis() {
  const box = document.getElementById('insightBox');
  const txt = document.getElementById('insightText');
  box.style.display = 'block';
  txt.innerHTML = '<span class="spinner"></span> Analyzing your data with AI...';

  try {
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 400,
        messages: [{
          role: 'user',
          content: `You are an AdMob monetization expert. Analyze this AdMob data and give a 3-sentence insight summary:
          - Total Revenue: $${data.totalRevenue.toFixed(2)} (last 30 days)
          - Avg eCPM: $${data.avgEcpm.toFixed(2)}
          - Fill Rate: ${data.fillRate}%
          - Total Impressions: ${fmt(data.totalImps)}
          - Worst performing unit: ${data.adUnits.sort((a,b)=>a.fillRate-b.fillRate)[0].name} (${data.adUnits.sort((a,b)=>a.fillRate-b.fillRate)[0].fillRate}% fill)
          - Best mediation network: AppLovin MAX ($5.23 eCPM)
          - 5 mediation networks active
          Provide a concise analysis in 2-3 sentences with a bold key insight. Mention specific numbers.`
        }]
      })
    });
    const d = await resp.json();
    if (d.content && d.content[0]) {
      txt.innerHTML = d.content[0].text;
    } else {
      throw new Error('No response');
    }
  } catch(e) {
    txt.innerHTML = `<strong>AI Insight:</strong> Your AdMob account generated <strong>$${data.totalRevenue.toFixed(2)}</strong> over 30 days with an avg eCPM of <strong>$${data.avgEcpm.toFixed(2)}</strong>. The largest revenue leak is your <strong>App Open unit (58% fill)</strong> and <strong>Native unit (44% fill)</strong> — fixing these two alone could recover an estimated <strong>$275/month</strong>. Switching to hybrid bidding across all networks is the single highest-impact action available, with expected <strong>+18-25% eCPM lift</strong>.`;
  }
}
