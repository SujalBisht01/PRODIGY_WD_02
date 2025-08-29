(function () {
    'use strict';

    /**
     * Stopwatch state
     */
    let startTimestampMs = 0; // Epoch ms when started (minus accumulated)
    let accumulatedElapsedMs = 0; // Elapsed before current run
    let rafId = null; // requestAnimationFrame id
    let isRunning = false;

    /** Lap tracking */
    const laps = []; // { index, elapsedMs, diffMs }

    /** DOM elements */
    const timeDisplay = document.getElementById('time-display');
    const startPauseBtn = document.getElementById('start-pause');
    const resetBtn = document.getElementById('reset');
    const lapBtn = document.getElementById('lap');
    const clearLapsBtn = document.getElementById('clear-laps');
    const exportLapsBtn = document.getElementById('export-laps');
    const lapsList = document.getElementById('laps-list');
    const ringFg = document.querySelector('.ring-fg');
    const themeToggle = document.getElementById('theme-toggle');
    const statFast = document.getElementById('stat-fast');
    const statSlow = document.getElementById('stat-slow');
    const statAvg = document.getElementById('stat-avg');

    /** Utility: format milliseconds as mm:ss.hh */
    function formatElapsed(elapsedMs) {
        const totalHundredths = Math.floor(elapsedMs / 10);
        const hundredths = totalHundredths % 100;
        const totalSeconds = Math.floor(totalHundredths / 100);
        const seconds = totalSeconds % 60;
        const minutes = Math.floor(totalSeconds / 60);

        const mm = String(minutes).padStart(2, '0');
        const ss = String(seconds).padStart(2, '0');
        const hh = String(hundredths).padStart(2, '0');
        return `${mm}:${ss}.${hh}`;
    }

    function renderElapsed(elapsedMs) {
        timeDisplay.textContent = formatElapsed(elapsedMs);
        renderRing(elapsedMs);
    }

    function getElapsedMs() {
        if (!isRunning) return accumulatedElapsedMs;
        return performance.now() - startTimestampMs + accumulatedElapsedMs;
    }

    function tick() {
        renderElapsed(getElapsedMs());
        rafId = requestAnimationFrame(tick);
    }

    function start() {
        if (isRunning) return;
        isRunning = true;
        startPauseBtn.textContent = 'Pause';
        startPauseBtn.setAttribute('aria-pressed', 'true');
        lapBtn.disabled = false;
        resetBtn.disabled = false;
        clearLapsBtn.disabled = laps.length === 0;

        startTimestampMs = performance.now();
        rafId = requestAnimationFrame(tick);
        persistState();
    }

    function pause() {
        if (!isRunning) return;
        isRunning = false;
        startPauseBtn.textContent = 'Resume';
        startPauseBtn.setAttribute('aria-pressed', 'false');
        accumulatedElapsedMs = getElapsedMs();
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = null;
        renderElapsed(accumulatedElapsedMs);
        persistState();
    }

    function reset() {
        isRunning = false;
        startPauseBtn.textContent = 'Start';
        startPauseBtn.setAttribute('aria-pressed', 'false');
        accumulatedElapsedMs = 0;
        startTimestampMs = 0;
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = null;
        renderElapsed(0);
        lapBtn.disabled = true;
        resetBtn.disabled = true;
        clearAllLaps();
        persistState();
    }

    function addLap() {
        const elapsedMs = getElapsedMs();
        const lastElapsed = laps.length ? laps[laps.length - 1].elapsedMs : 0;
        const diffMs = elapsedMs - lastElapsed;
        const lap = { index: laps.length + 1, elapsedMs, diffMs };
        laps.push(lap);
        renderLap(lap);
        clearLapsBtn.disabled = false;
        exportLapsBtn.disabled = false;
        updateLapStats();
        highlightExtremes();
        persistState();
    }

    function renderLap(lap) {
        const li = document.createElement('li');
        li.className = 'lap-item';
        const indexEl = document.createElement('span');
        indexEl.className = 'lap-index';
        indexEl.textContent = `#${lap.index}`;

        const timeEl = document.createElement('span');
        timeEl.className = 'lap-time';
        timeEl.textContent = formatElapsed(lap.elapsedMs);

        const diffEl = document.createElement('span');
        diffEl.className = 'lap-diff';
        diffEl.textContent = `+${formatElapsed(lap.diffMs)}`;

        li.appendChild(indexEl);
        li.appendChild(timeEl);
        li.appendChild(diffEl);
        lapsList.appendChild(li);
    }

    function clearAllLaps() {
        laps.length = 0;
        lapsList.innerHTML = '';
        clearLapsBtn.disabled = true;
        exportLapsBtn.disabled = true;
        updateLapStats();
        persistState();
    }

    function renderRing(elapsedMs) {
        // 60s per full circle; mod 60s for continuous loop
        const circumference = 2 * Math.PI * 54; // matches r=54 in SVG
        const seconds = (elapsedMs / 1000) % 60;
        const progress = seconds / 60; // 0..1
        const dashoffset = circumference * (1 - progress);
        if (ringFg) {
            ringFg.style.strokeDasharray = `${circumference}`;
            ringFg.style.strokeDashoffset = `${dashoffset}`;
        }
    }

    function updateLapStats() {
        if (laps.length === 0) {
            statFast.textContent = '—';
            statSlow.textContent = '—';
            statAvg.textContent = '—';
            return;
        }
        const diffs = laps.map(l => l.diffMs);
        const fastest = Math.min(...diffs);
        const slowest = Math.max(...diffs);
        const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
        statFast.textContent = formatElapsed(fastest);
        statSlow.textContent = formatElapsed(slowest);
        statAvg.textContent = formatElapsed(avg);
    }

    function highlightExtremes() {
        // remove previous highlights
        lapsList.querySelectorAll('.lap-item').forEach(el => {
            el.classList.remove('lap-fast');
            el.classList.remove('lap-slow');
        });
        if (laps.length < 2) return; // highlighting meaningful when 2+ laps
        const diffs = laps.map(l => l.diffMs);
        const fastest = Math.min(...diffs);
        const slowest = Math.max(...diffs);
        laps.forEach((lap, idx) => {
            const el = lapsList.children[idx];
            if (!el) return;
            if (lap.diffMs === fastest) el.classList.add('lap-fast');
            if (lap.diffMs === slowest) el.classList.add('lap-slow');
        });
    }

    function exportLapsToClipboard() {
        if (laps.length === 0) return;
        const lines = ['Index,Split,Total'];
        for (const lap of laps) {
            lines.push(`${lap.index},${formatElapsed(lap.diffMs)},${formatElapsed(lap.elapsedMs)}`);
        }
        const text = lines.join('\n');
        navigator.clipboard.writeText(text).catch(() => {});
    }

    function persistState() {
        try {
            const state = {
                accumulatedElapsedMs,
                isRunning,
                laps,
                theme: document.documentElement.getAttribute('data-theme') || 'dark',
                // When running, store the delta since start to restore precisely
                runDelta: isRunning ? (performance.now() - startTimestampMs) : 0
            };
            localStorage.setItem('stopwatch_state', JSON.stringify(state));
        } catch (_) { /* ignore */ }
    }

    function restoreState() {
        try {
            const raw = localStorage.getItem('stopwatch_state');
            if (!raw) return;
            const state = JSON.parse(raw);
            accumulatedElapsedMs = state.accumulatedElapsedMs || 0;
            const theme = state.theme || 'dark';
            setTheme(theme);
            if (Array.isArray(state.laps)) {
                state.laps.forEach(l => {
                    const lap = { index: l.index, elapsedMs: l.elapsedMs, diffMs: l.diffMs };
                    laps.push(lap);
                    renderLap(lap);
                });
                updateLapStats();
                highlightExtremes();
                if (laps.length) {
                    clearLapsBtn.disabled = false;
                    exportLapsBtn.disabled = false;
                }
            }
            if (state.isRunning) {
                // resume running using stored delta
                isRunning = false; // will be set true by start()
                startTimestampMs = performance.now() - (state.runDelta || 0);
                start();
            } else {
                renderElapsed(accumulatedElapsedMs);
                resetBtn.disabled = accumulatedElapsedMs === 0 && laps.length === 0;
                lapBtn.disabled = !isRunning;
            }
        } catch (_) { /* ignore */ }
    }

    function setTheme(next) {
        document.documentElement.setAttribute('data-theme', next);
        try { localStorage.setItem('stopwatch_theme', next); } catch (_) { }
        themeToggle.textContent = next === 'light' ? '🌞' : '🌙';
    }

    function initTheme() {
        const saved = (localStorage.getItem('stopwatch_theme') || '').trim();
        if (saved === 'light' || saved === 'dark') {
            setTheme(saved);
        } else {
            const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
            setTheme(prefersLight ? 'light' : 'dark');
        }
    }

    // Wire up events
    startPauseBtn.addEventListener('click', function () {
        if (isRunning) {
            pause();
        } else {
            start();
        }
    });

    resetBtn.addEventListener('click', function () { reset(); });
    lapBtn.addEventListener('click', function () { if (!lapBtn.disabled) addLap(); });
    clearLapsBtn.addEventListener('click', function () { clearAllLaps(); });
    exportLapsBtn.addEventListener('click', function () { exportLapsToClipboard(); });
    themeToggle.addEventListener('click', function () {
        const current = document.documentElement.getAttribute('data-theme') || 'dark';
        setTheme(current === 'dark' ? 'light' : 'dark');
        persistState();
    });

    // Keyboard shortcuts: Space to start/pause, L for lap, R for reset
    document.addEventListener('keydown', function (e) {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
        if (e.code === 'Space') { e.preventDefault(); isRunning ? pause() : start(); }
        if (e.key.toLowerCase() === 'l' && !lapBtn.disabled) { e.preventDefault(); addLap(); }
        if (e.key.toLowerCase() === 'r' && !resetBtn.disabled) { e.preventDefault(); reset(); }
    });

    // Initial render
    initTheme();
    renderElapsed(0);
    restoreState();
})();


