const dataCache = {};
const MIN_YEAR = 2000;
const MAX_YEAR = new Date().getFullYear();
let currentSelectedYear = MAX_YEAR;

document.addEventListener('DOMContentLoaded', () => {
  const savedUsername = localStorage.getItem('githubStatsUsername');
  if (savedUsername) {
    document.getElementById('username').value = savedUsername;
  }

  updateYearUI();

  // Arrow button click handlers
  document.getElementById('prevYear').addEventListener('click', () => {
    if (currentSelectedYear > MIN_YEAR) {
      currentSelectedYear--;
      updateYearUI();
      fetchData();
    }
  });

  document.getElementById('nextYear').addEventListener('click', () => {
    if (currentSelectedYear < MAX_YEAR) {
      currentSelectedYear++;
      updateYearUI();
      fetchData();
    }
  });

  document.getElementById('fetchBtn').addEventListener('click', fetchData);

  // Keyboard navigation
  document.addEventListener('keydown', (e) => {
    // Ignore arrow keys while the user is typing in the input
    if (document.activeElement.tagName === 'INPUT') return;

    if (e.key === 'ArrowLeft') {
      if (currentSelectedYear > MIN_YEAR) {
        currentSelectedYear--;
        updateYearUI();
        fetchData();
      }
    } else if (e.key === 'ArrowRight') {
      if (currentSelectedYear < MAX_YEAR) {
        currentSelectedYear++;
        updateYearUI();
        fetchData();
      }
    }
  });

  fetchData();
});

function updateYearUI() {
  document.getElementById('yearDisplay').textContent = currentSelectedYear;
  document.getElementById('prevYear').disabled = currentSelectedYear <= MIN_YEAR;
  document.getElementById('nextYear').disabled = currentSelectedYear >= MAX_YEAR;
}

function getLocalizedWeekdayNames() {
  const formatter = new Intl.DateTimeFormat(navigator.language, { weekday: 'long' });
  // 2023-01-01 (UTC) is a Sunday, so offset i lines up with getDay() (0 = Sunday ... 6 = Saturday)
  return Array.from({ length: 7 }, (_, i) => {
    const name = formatter.format(new Date(Date.UTC(2023, 0, 1 + i)));
    return name.charAt(0).toUpperCase() + name.slice(1);
  });
}

function getLocalTodayString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function setStatus(message, color) {
  const statusEl = document.getElementById('statusMessage');
  statusEl.textContent = message;
  statusEl.style.color = color || '#8b949e';
  statusEl.style.display = message ? 'block' : 'none';
}

function getActivityHighlights(days) {
  let maxContributions = 0;
  let longestStreak = 0;
  let currentStreak = 0;
  let previousDate = null;

  const sortedDays = [...days].sort((a, b) => a.date.localeCompare(b.date));
  sortedDays.forEach(day => {
    maxContributions = Math.max(maxContributions, day.contributionCount);
    const date = Date.parse(`${day.date}T00:00:00Z`);
    if (day.contributionCount > 0) {
      currentStreak = previousDate !== null && date - previousDate === 86400000
        ? currentStreak + 1 : 1;
      longestStreak = Math.max(longestStreak, currentStreak);
    } else {
      currentStreak = 0;
    }
    previousDate = date;
  });

  return { maxContributions, longestStreak };
}

function buildContributionCalendar(days, year, today = getLocalTodayString()) {
  const dayMs = 86400000;
  const firstDay = Date.UTC(year, 0, 1);
  const nextYear = Date.UTC(year + 1, 0, 1);
  // Columns are weeks starting on Monday. Use UTC to avoid DST shifts.
  const offset = (new Date(firstDay).getUTCDay() + 6) % 7;
  const weekCount = Math.ceil(((nextYear - firstDay) / dayMs + offset) / 7);
  const values = Array.from({ length: 7 }, () => Array(weekCount).fill(null));
  const labels = Array.from({ length: 7 }, () => Array(weekCount).fill(''));
  const dateKeys = Array.from({ length: 7 }, () => Array(weekCount).fill(''));
  const countsByDate = new Map(days.map(day => [day.date, day.contributionCount]));
  const dateFormatter = new Intl.DateTimeFormat(navigator.language, {
    dateStyle: 'full', timeZone: 'UTC',
  });
  let maxCount = 0;

  for (let timestamp = firstDay, index = offset; timestamp < nextYear; timestamp += dayMs, index++) {
    const date = new Date(timestamp);
    const dateKey = date.toISOString().slice(0, 10);
    if (dateKey > today) continue;
    const row = index % 7;
    const column = Math.floor(index / 7);
    const count = countsByDate.get(dateKey) ?? 0;
    values[row][column] = count;
    labels[row][column] = dateFormatter.format(date);
    dateKeys[row][column] = dateKey;
    maxCount = Math.max(maxCount, count);
  }

  const monthFormatter = new Intl.DateTimeFormat(navigator.language, {
    month: 'short', timeZone: 'UTC',
  });
  const monthTicks = Array.from({ length: 12 }, (_, month) =>
    Math.floor(((Date.UTC(year, month, 1) - firstDay) / dayMs + offset) / 7)
  );
  const monthLabels = Array.from({ length: 12 }, (_, month) =>
    monthFormatter.format(new Date(Date.UTC(year, month, 1)))
  );
  const weekdayFormatter = new Intl.DateTimeFormat(navigator.language, {
    weekday: 'short', timeZone: 'UTC',
  });
  const weekdayLabels = Array.from({ length: 7 }, (_, day) =>
    weekdayFormatter.format(new Date(Date.UTC(2024, 0, 1 + day)))
  );

  return { values, labels, dateKeys, weekCount, monthTicks, monthLabels, weekdayLabels, maxCount };
}

function colorCalendarByRepository(calendar, repos, countsByDate, repoColors) {
  const leaders = new Map();
  countsByDate.forEach((counts, repoIndex) => {
    Object.entries(counts).forEach(([date, commits]) => {
      // Ties keep the repository appearing first in the shared top-repo order.
      if (commits > (leaders.get(date)?.commits ?? 0)) {
        leaders.set(date, { repoIndex, commits });
      }
    });
  });

  const palette = ['#21262d'];
  const colorIndices = new Map([[palette[0], 0]]);
  const text = calendar.labels.map(row => [...row]);
  const values = calendar.values.map((row, rowIndex) => row.map((count, column) => {
    if (count === null) return null;
    text[rowIndex][column] += `<br>${count} contributions`;
    if (count === 0) return 0;

    const leader = leaders.get(calendar.dateKeys[rowIndex][column]);
    const color = leader ? repoColors[leader.repoIndex % repoColors.length] : '#6e7681';
    text[rowIndex][column] += leader
      ? `<br>${repos[leader.repoIndex].repository.name}: ${leader.commits} commits`
      : '<br>Other contributions';
    const strength = 0.35 + 0.65 * count / (calendar.maxCount || 1);
    const background = [33, 38, 45];
    const channels = color.slice(1).match(/../g).map(channel => parseInt(channel, 16));
    const shade = '#' + channels.map((channel, index) =>
      Math.round(background[index] + (channel - background[index]) * strength).toString(16).padStart(2, '0')
    ).join('');
    if (!colorIndices.has(shade)) {
      colorIndices.set(shade, palette.length);
      palette.push(shade);
    }
    return colorIndices.get(shade);
  }));

  // Each integer indexes an exact RGB shade; real contribution counts stay in the tooltip.
  const colorscale = palette.length === 1 ? [[0, palette[0]], [1, palette[0]]]
    : palette.map((color, index) => [index / (palette.length - 1), color]);
  return { values, text, colorscale, maxColor: Math.max(palette.length - 1, 1) };
}

async function fetchData() {
  const username = document.getElementById('username').value.trim();
  if (!username) return;

  localStorage.setItem('githubStatsUsername', username);

  const from = `${currentSelectedYear}-01-01T00:00:00Z`;
  const to = `${currentSelectedYear}-12-31T23:59:59Z`;
  const cacheKey = `${username}-${currentSelectedYear}`;

  if (dataCache[cacheKey]) {
    setStatus('');
    processAndRenderData(dataCache[cacheKey]);
    return;
  }

  setStatus('Loading...');

  try {
    const res = await fetch(`/api/stats?username=${username}&from=${from}&to=${to}`);
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'API Error');

    dataCache[cacheKey] = data;
    setStatus('');
    processAndRenderData(data);
  } catch (err) {
    setStatus(`Error: ${err.message}`, '#f85149');
  }
}

function processAndRenderData(data) {
  const calendar = data.contributionCalendar;
  let allDays = [];

  calendar.weeks.forEach(week => {
    week.contributionDays.forEach(day => {
      allDays.push(day);
    });
  });

  const todayStr = getLocalTodayString();
  const pastAndCurrentDays = allDays.filter(day =>
    day.date.startsWith(`${currentSelectedYear}-`) && day.date <= todayStr
  );

  // --- Core metrics ---
  const totalDays = pastAndCurrentDays.length;
  const daysWithCommits = pastAndCurrentDays.filter(d => d.contributionCount > 0).length;
  const daysWithoutCommits = totalDays - daysWithCommits;
  const avg = totalDays > 0 ? (calendar.totalContributions / totalDays).toFixed(2) : 0;
  const ratio = totalDays === 0 ? 0 : Math.round((daysWithCommits / totalDays) * 100);
  const { maxContributions, longestStreak } = getActivityHighlights(pastAndCurrentDays);

  document.getElementById('totalCommits').textContent = calendar.totalContributions;
  document.getElementById('avgCommits').textContent = avg;
  document.getElementById('daysRatio').textContent = `${ratio}%`;
  document.getElementById('daysRatioText').textContent = `${daysWithCommits} active days / ${daysWithoutCommits} inactive days`;
  document.getElementById('reposCount').textContent = data.totalRepositoriesWithContributedCommits ?? '—';
  document.getElementById('maxContributions').textContent = maxContributions;
  document.getElementById('longestStreak').textContent = longestStreak;

  // --- Top repositories ---
  const reposList = document.getElementById('topRepos');
  reposList.innerHTML = '';
  if (data.commitContributionsByRepository.length === 0) {
    reposList.innerHTML = '<li class="repo-empty">No data for this year</li>';
  } else {
    data.commitContributionsByRepository.forEach(repoData => {
      const li = document.createElement('li');
      li.className = 'repo-item';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'repo-name';
      nameSpan.textContent = repoData.repository.name;
      nameSpan.title = repoData.repository.name;

      const badgeSpan = document.createElement('span');
      badgeSpan.className = 'repo-badge';
      badgeSpan.textContent = repoData.contributions.totalCount;

      li.appendChild(nameSpan);
      li.appendChild(badgeSpan);
      reposList.appendChild(li);
    });
  }

  // --- Charts ---
  const monthStats = {};
  allDays.forEach(day => {
    const month = day.date.substring(0, 7);
    monthStats[month] = (monthStats[month] || 0) + day.contributionCount;
  });

  const barData = [{
    x: Object.keys(monthStats),
    y: Object.values(monthStats),
    type: 'bar',
    marker: { color: '#2ea043' }
  }];

  const daysOfWeek = getLocalizedWeekdayNames();
  const weekOrder = [1, 2, 3, 4, 5, 6, 0];

  const boxData = weekOrder.map(dayIndex => {
    const countsForThisDay = pastAndCurrentDays
      .filter(d => new Date(d.date).getDay() === dayIndex && d.contributionCount > 0)
      .map(d => d.contributionCount);

    return {
      y: countsForThisDay,
      type: 'box',
      name: daysOfWeek[dayIndex],
      marker: { color: '#58a6ff' },
      boxpoints: 'outliers'
    };
  });

  const dates = allDays.map(d => d.date);
  const totalByDate = {};
  allDays.forEach(d => { totalByDate[d.date] = d.contributionCount; });

  const topRepoColors = ['#2ea043', '#58a6ff', '#d29922', '#db6d28', '#a371f7', '#f778ba', '#39c5cf'];
  const topRepos = data.commitContributionsByRepository;

  const topRepoCountsByDate = topRepos.map(repoData => {
    const countsByDate = {};
    repoData.contributions.nodes.forEach(node => {
      const date = node.occurredAt.substring(0, 10);
      countsByDate[date] = (countsByDate[date] || 0) + node.commitCount;
    });
    return countsByDate;
  });

  const dailyData = topRepos.map((repoData, i) => ({
    x: dates,
    y: dates.map(date => topRepoCountsByDate[i][date] || 0),
    type: 'bar',
    name: repoData.repository.name,
    marker: { color: topRepoColors[i % topRepoColors.length] }
  }));

  const otherByDate = dates.map(date => {
    const topSum = topRepoCountsByDate.reduce((sum, countsByDate) => sum + (countsByDate[date] || 0), 0);
    return Math.max((totalByDate[date] || 0) - topSum, 0);
  });

  dailyData.push({
    x: dates,
    y: otherByDate,
    type: 'bar',
    name: 'Other',
    marker: { color: '#6e7681' }
  });

  const pieData = [{
    values: [daysWithCommits, daysWithoutCommits],
    labels: ['With commits', 'Without commits'],
    type: 'pie',
    marker: { colors: ['#2ea043', '#21262d'] },
    textinfo: 'percent',
    hoverinfo: 'label+value',
    hole: 0.4
  }];

  // Factory — each chart gets its own axis/font/margin objects,
  // otherwise Plotly mutates shared references (e.g. resolves xaxis.type
  // to 'date' for timelineChart) and that leaks into the other charts.
  function getBaseLayout() {
    return {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      font: { color: '#c9d1d9' },
      margin: { t: 40, b: 40, l: 40, r: 20 },
      xaxis: { gridcolor: '#30363d', linecolor: '#30363d' },
      yaxis: { gridcolor: '#30363d', linecolor: '#30363d' }
    };
  }

  const pieLayout = {
    ...getBaseLayout(),
    title: 'Percentage of active days',
    margin: { t: 40, b: 20, l: 20, r: 20 },
    showlegend: true,
    legend: { orientation: 'h', y: -0.1 }
  };

  const timelineLayout = {
    ...getBaseLayout(),
    title: `Commits by day (${currentSelectedYear})`,
    barmode: 'stack',
    bargap: 0.15,
    showlegend: true,
    legend: { orientation: 'h', y: -0.2 }
  };

  const boxLayout = {
    ...getBaseLayout(),
    title: 'Distribution by weekday (active days only)',
    showlegend: false
  };
  boxLayout.xaxis = { ...boxLayout.xaxis, type: 'category' };

  Plotly.newPlot('timelineChart', dailyData, timelineLayout, {responsive: true});
  Plotly.newPlot('barChart', barData, { ...getBaseLayout(), title: `Activity by month (${currentSelectedYear})` }, {responsive: true});
  Plotly.newPlot('boxPlot', boxData, boxLayout, {responsive: true});
  Plotly.newPlot('pieChart', pieData, pieLayout, {responsive: true});

  const heatmap = buildContributionCalendar(allDays, currentSelectedYear);
  const coloredCalendar = colorCalendarByRepository(heatmap, topRepos, topRepoCountsByDate, topRepoColors);
  const calendarLegend = document.getElementById('calendarLegend');
  calendarLegend.replaceChildren();
  const legendItems = topRepos.map((repo, index) => ({
    name: repo.repository.name, color: topRepoColors[index % topRepoColors.length],
  }));
  legendItems.push({ name: 'Other contributions', color: '#6e7681' }, { name: 'No contributions', color: '#21262d' });
  legendItems.forEach(({ name, color }) => {
    const item = document.createElement('span');
    item.className = 'calendar-legend-item';
    const key = document.createElement('span');
    key.className = 'calendar-key';
    key.style.background = color;
    key.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = name;
    item.appendChild(key);
    item.appendChild(label);
    calendarLegend.appendChild(item);
  });
  Plotly.newPlot('calendarChart', [{
    type: 'heatmap',
    x: Array.from({ length: heatmap.weekCount }, (_, week) => week),
    y: [0, 1, 2, 3, 4, 5, 6],
    z: coloredCalendar.values,
    text: coloredCalendar.text,
    zmin: 0,
    zmax: coloredCalendar.maxColor,
    colorscale: coloredCalendar.colorscale,
    zsmooth: false,
    xgap: 3,
    ygap: 3,
    showscale: false,
    hoverongaps: false,
    hovertemplate: '%{text}<extra></extra>',
  }], {
    ...getBaseLayout(),
    title: `Contribution calendar (${currentSelectedYear})`,
    margin: { t: 64, b: 8, l: 48, r: 12 },
    xaxis: {
      side: 'top',
      tickmode: 'array', tickvals: heatmap.monthTicks, ticktext: heatmap.monthLabels,
      range: [-0.5, heatmap.weekCount - 0.5],
      showgrid: false, zeroline: false, fixedrange: true,
    },
    yaxis: {
      tickmode: 'array', tickvals: [0, 2, 4],
      ticktext: [heatmap.weekdayLabels[0], heatmap.weekdayLabels[2], heatmap.weekdayLabels[4]],
      range: [6.5, -0.5],
      showgrid: false, zeroline: false, fixedrange: true,
    },
  }, { responsive: true, displayModeBar: false });
}
