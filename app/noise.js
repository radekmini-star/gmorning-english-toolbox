(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const panel = byId('noisePanel');
  if (!panel) return;
  const start = byId('noiseStart');
  const sound = byId('noiseSound');
  const demo = byId('noiseDemo');
  const expand = byId('noiseExpand');
  const slider = byId('noiseLimit');
  const notice = byId('noiseNotice');
  const chime = byId('noiseChime'), signal = byId('noiseSignal');
  const progress = byId('noiseProgress'), delay = byId('noiseDelay');
  let duration = Number(delay.value) || 2000;
  const presets = panel.querySelectorAll('[data-limit]');
  const ticks = [...byId('nmDial').children];
  const counter = panel.querySelector('.nm-count');
  const Audio = window.AudioContext || window.webkitAudioContext;
  let mode = 'idle', realCount = 0, demoCount = 0;
  let limit = Number(slider.value), audible = true;
  let stream, ctx, source, analyser, samples, volume, frame, request = 0;
  let previous = null, level = 0, demoStart, ringTimeout, resumeTimeout;
  // Only loud samples count. Brief gaps in speech pause the timer.
  function makeGate() {
    let ready = true, elapsed = 0, last = null, dip = null, quiet = null;
    function clearTime() { elapsed = 0; last = dip = quiet = null; }
    return {
      get ready() { return ready; },
      get elapsed() { return elapsed; },
      reset() { ready = true; clearTime(); },
      clearTime,
      sample(value, threshold, now, duration = 2000) {
        if (last !== null && (now - last > 500 || now < last)) clearTime();
        const step = last === null ? 0 : now - last;
        last = now;
        if (!ready) {
          if (value >= threshold) { quiet = null; elapsed = 0; return false; }
          if (quiet === null) quiet = now;
          elapsed = now - quiet;
          if (elapsed >= 2000) { ready = true; clearTime(); }
          return false;
        }
        if (value <= threshold) {
          if (dip === null) dip = now;
          if (now - dip > 350) elapsed = 0;
          return false;
        }
        if (dip !== null && now - dip > 350) elapsed = 0;
        else if (dip === null) elapsed += step;
        dip = null;
        if (elapsed < duration) return false;
        ready = false;
        clearTime();
        return true;
      }
    };
  }
  const gate = makeGate();

  function levelOf(buffer) {
    let sum = 0;
    for (const x of buffer) sum += x * x;
    const rms = Math.sqrt(sum / buffer.length);
    // Relative display scale. Neither the microphone gain nor the room is calibrated.
    return Math.max(0, Math.min(100, (20 * Math.log10(Math.max(rms, 1e-6)) + 70) / 0.6));
  }
  function showMessage(message = '') {
    notice.textContent = message;
    notice.hidden = !message;
    if (mode === 'idle') {
      start.querySelector('span').textContent = message ? 'Spróbuj ponownie' : 'Włącz mikrofon';
      if (message) {
        panel.dataset.tone = 'error';
      }
    }
  }
  function showCount() {
    byId('noiseCount').textContent = String(mode === 'demo' ? demoCount : realCount);
    byId('noiseLabel').textContent = mode === 'demo' ? 'Dzwoneczki · demo' : 'Dzwoneczki';
  }
  function controls() {
    const waiting = mode === 'waiting', listening = mode === 'mic';
    start.toggleAttribute('data-active', waiting || listening);
    start.querySelector('span').textContent = waiting ? 'Anuluj' : listening ? 'Wyłącz mikrofon' : 'Włącz mikrofon';
    demo.disabled = waiting || listening;
    demo.setAttribute('aria-pressed', String(mode === 'demo'));
    demo.querySelector('span').textContent = mode === 'demo' ? 'Zakończ demo' : 'Demo bez mikrofonu';
    panel.dataset.mode = mode;
    showCount();
    refreshBell();
  }
  // Keep the marker independent of the measurement used for bell timing.
  let position = 0, lastPaint = null;
  const marker = byId('nmNeedle');
  function paintMarker(now) {
    const dt = lastPaint === null ? 0 : Math.max(0, Math.min(60, now - lastPaint));
    lastPaint = now;
    const distance = level - position;
    if (Math.abs(distance) < .7) return;
    const maxMove = .078 * dt;
    const move = distance * (1 - Math.exp(-dt / 400));
    position += Math.max(-maxMove, Math.min(maxMove, move));
    marker.setAttribute('transform', 'rotate(' + (position * 1.8 - 90).toFixed(2) + ' 330 235)');
  }
  function display(value) {
    const rounded = Math.round(value);
    const tone = mode === 'waiting' || mode === 'idle' ? mode :
      rounded > limit ? 'loud' : rounded >= limit - 13 ? 'near' : 'ok';
    if (mode === 'idle' || mode === 'waiting') {
      lastPaint = null;
      position = 0;
      marker.setAttribute('transform', 'rotate(-90 330 235)');
    }
    byId('noiseMeter').setAttribute('aria-valuenow', String(rounded));
    if (panel.dataset.tone !== tone) panel.dataset.tone = tone;
  }
  function setLimit() {
    limit = Number(slider.value);
    slider.setAttribute('aria-valuetext',limit + ' na 100');
    presets.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.limit) === limit)));
    ticks.forEach((tick, i) => {
      const midpoint = 100 * (i + .5) / ticks.length;
      tick.setAttribute('stroke', midpoint < limit - 13 ? '#26a584' : midpoint <= limit ? '#ffb634' : '#f36a58');
    });
    gate.clearTime();
    refreshBell();
    if ((mode !== 'demo' || demoStart !== null) && panel.dataset.tone !== 'error') display(level);
  }
  function prepareAudio() {
    ctx = new Audio();
    volume = ctx.createGain();
    volume.gain.value = audible ? 1 : 0;
    volume.connect(ctx.destination);
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  function checkAudio(session) {
    if (session !== request || mode !== 'mic') return;
    if (ctx.state === 'running') {
      if (resumeTimeout != null) {
        clearTimeout(resumeTimeout);
        resumeTimeout = null;
        showMessage();
        previous = null;
        frame = requestAnimationFrame(tick);
      }
      return;
    }
    if (ctx.state === 'closed') {
      stop('Przeglądarka zakończyła pomiar. Włącz mikrofon ponownie.');
      return;
    }
    if (resumeTimeout != null) return;
    cancelAnimationFrame(frame);
    gate.clearTime();
    showMessage('Wznawiam pomiar…');
    resumeTimeout = setTimeout(() => {
      if (session !== request || mode !== 'mic') return;
      if (ctx.state === 'running') checkAudio(session);
      else stop('Przeglądarka wstrzymała dźwięk. Wróć do karty miernika i spróbuj ponownie.');
    }, 2200);
    ctx.resume().then(() => {
      if (session === request && ctx.state === 'running') checkAudio(session);
    }).catch(() => {});
  }
  // Keep the bell separate from the microphone graph. The local WAV
  // works offline. A synthesised chime is available if media playback fails.
  let playing = 0, ignoreUntil = 0, testing = false, testTimer, toneContext;
  function refreshBell() {
    const cooling = !gate.ready;
    progress.toggleAttribute('data-cooling', cooling);
    progress.value = Math.min(100, 100 * gate.elapsed / (cooling ? 2000 : duration));
    let label;
    if (testing) label = 'Próba dźwięku · bez punktu';
    else if (mode === 'idle') label = 'Czekam na włączenie miernika';
    else if (mode === 'waiting') label = 'Czekam na zgodę na mikrofon';
    else if (mode === 'demo' && demoStart === null) label = 'Koniec demo';
    else label = mode === 'demo' ? 'Tryb demonstracyjny' : 'Mikrofon włączony';
    if (!audible && !testing) label += ' · wyciszony';
    if (signal.textContent !== label) signal.textContent = label;
  }
  function stopBell() {
    playing++;
    clearTimeout(testTimer);
    testing = false;
    if (chime.pause) chime.pause();
    if (toneContext) {
      if (toneContext.state !== 'closed') toneContext.close().catch(() => {});
      toneContext = null;
    }
  }
  function fallbackBell(test) {
    const context = (ctx?.state === 'running' && !test) ? ctx : (toneContext = new Audio());
    if (context.state !== 'running') throw Error('audio suspended');
    const out = context === ctx ? volume : context.destination;
    const t = context.currentTime;
    for (const [hz, peak, decay] of [[523.25,.44,.305],[1046.5,.084,.208],[1569.75,.021,.11],[2129,.005,.064]]) {
      const note = context.createOscillator(), envelope = context.createGain();
      note.frequency.value = hz;
      envelope.gain.setValueAtTime(0,t);
      envelope.gain.linearRampToValueAtTime(peak,t+.034);
      envelope.gain.exponentialRampToValueAtTime(peak*Math.exp(-.82/decay),t+.854);
      envelope.gain.exponentialRampToValueAtTime(.00001,t+1.12);
      note.connect(envelope);
      envelope.connect(out);
      note.start(t);
      note.stop(t+1.14);
      note.onended = () => { note.disconnect(); envelope.disconnect(); };
    }
    if (toneContext === context) setTimeout(() => {
      if (toneContext === context) { toneContext = null; context.close().catch(() => {}); }
    },1600);
  }
  function playBell(test = false) {
    if (!audible && !test) return;
    stopBell();
    const id = playing;
    const fallback = () => {
      if (playing !== id) return;
      try { fallbackBell(test); }
      catch {
        const msg = 'Nie udało się odtworzyć dźwięku. Włącz dźwięk karty w przeglądarce i kliknij „Test dzwonka”.';
        notice.textContent = msg;
        notice.hidden = false;
        notice.toggleAttribute('data-sound-error',true);
      }
    };
    if (notice.hasAttribute('data-sound-error')) {
      notice.toggleAttribute('data-sound-error',false);
      showMessage();
    }
    try {
      chime.currentTime = 0;
      chime.volume = .82;
      const attempt = chime.play();
      if (attempt) attempt.catch(fallback);
    } catch { fallback(); }
    if (test) {
      testing = true;
      if (mode === 'mic') {
        ignoreUntil = performance.now() + 1700;
        gate.clearTime();
      }
      testTimer = setTimeout(() => { testing = false; refreshBell(); },1700);
    }
    refreshBell();
  }
  function swing() {
    counter.classList.add('nm-ringing');
    clearTimeout(ringTimeout);
    ringTimeout = setTimeout(() => counter.classList.remove('nm-ringing'), 1000);
  }
  function ring() {
    if (mode === 'demo') demoCount++; else realCount++;
    showCount();
    swing();
    playBell();
  }
  function demoSignal(ms) {
    // One example of each volume zone, then hold the result until the demo is closed.
    if (ms < 2000) return Math.max(0, limit - 25 + 4 * Math.sin(ms / 150));
    if (ms < 3600) return limit - 7 + 3 * Math.sin(ms / 120);
    if (ms < 6800) return Math.min(100, limit + 15 + 4 * Math.sin(ms / 135));
    return Math.max(0, limit - 22 + 3 * Math.sin(Math.min(ms, 9500) / 200));
  }
  function tick(now) {
    if (mode !== 'demo' && mode !== 'mic') return;
    paintMarker(now);
    if (previous !== null && now - previous < 32) {
      frame = requestAnimationFrame(tick);
      return;
    }
    if (mode === 'demo') {
      // The entire synthetic signal is known. Sample it in small steps even
      // when the browser skips frames. Never interpolate microphone data.
      const end = Math.min(now, demoStart + 9700);
      let cursor = previous ?? demoStart;
      while (cursor < end) {
        const step = Math.min(40, end - cursor);
        cursor += step;
        level += (demoSignal(cursor - demoStart) - level) * (1 - Math.exp(-step / 90));
        if (gate.sample(Math.round(level), limit, cursor, duration)) ring();
      }
    } else {
      const dt = previous === null ? 50 : now - previous;
      analyser.getFloatTimeDomainData(samples);
      level += (levelOf(samples) - level) * (1 - Math.exp(-dt / 90));
      if (now >= ignoreUntil && gate.sample(Math.round(level), limit, now, duration)) ring();
    }
    previous = now;
    display(level);
    refreshBell();
    if (mode === 'demo' && now - demoStart >= 9700) {
      demo.querySelector('span').textContent = 'Zamknij demo';
      demoStart = null;
      refreshBell();
      if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
      ctx = volume = null;
      return;
    }
    frame = requestAnimationFrame(tick);
  }
  function stop(message = '') {
    ++request;
    stopBell();
    ignoreUntil = 0;
    clearTimeout(resumeTimeout);
    resumeTimeout = null;
    cancelAnimationFrame(frame);
    clearTimeout(ringTimeout);
    counter.classList.remove('nm-ringing');
    if (stream) stream.getTracks().forEach(track => track.stop());
    if (source) source.disconnect();
    if (analyser) analyser.disconnect();
    if (ctx) ctx.onstatechange = null;
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    stream = ctx = source = analyser = samples = volume = null;
    previous = null;
    level = 0;
    mode = 'idle';
    gate.reset();
    controls();
    display(0);
    showMessage(message);
  }
  function micFailure(error) {
    if (['NotAllowedError','SecurityError'].includes(error.name)) {
      return 'Brak zgody na mikrofon. Przy pasku adresu otwórz ustawienia strony, zezwól na mikrofon i spróbuj ponownie. Sprawdź też uprawnienia mikrofonu w systemie.';
    }
    if (error.name === 'NotFoundError') return 'Nie wykryto mikrofonu. Podłącz go i spróbuj ponownie albo włącz demo.';
    return 'Mikrofon jest niedostępny. Sprawdź, czy inna aplikacja go nie używa, lub uruchom demo.';
  }
  async function listen() {
    if (mode === 'mic' || mode === 'waiting') { stop(); return; }
    stop();
    if (!Audio || !navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      showMessage('Tutaj mikrofon jest niedostępny. Otwórz Toolbox w osobnej karcie przeglądarki lub skorzystaj z demo.');
      return;
    }
    const pending = request;
    mode = 'waiting';
    controls();
    display(0);
    try {
      prepareAudio();
      let captured;
      try {
        captured = await navigator.mediaDevices.getUserMedia({
          audio: {autoGainControl:false, echoCancellation:false, noiseSuppression:false}, video:false
        });
      } catch (error) {
        if (pending !== request || !['OverconstrainedError','TypeError'].includes(error.name)) throw error;
        captured = await navigator.mediaDevices.getUserMedia({audio:true, video:false});
      }
      if (request !== pending) { captured.getTracks().forEach(track => track.stop()); return; }
      stream = captured;
      if (document.hidden || panel.hidden || tools?.hidden) {
        stop('Karta była w tle podczas udzielania zgody. Włącz mikrofon ponownie.');
        return;
      }
      const mic = stream.getAudioTracks()[0];
      if (!mic || mic.readyState !== 'live') throw new Error('No input');
      mic.addEventListener('ended', () => {
        if (pending === request) stop('Utracono połączenie z mikrofonem. Podłącz go i włącz pomiar ponownie.');
      }, {once:true});
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      samples = new Float32Array(analyser.fftSize);
      source = ctx.createMediaStreamSource(stream);
      source.connect(analyser); // Never send classroom sound to the speakers.
      mode = 'mic';
      ctx.onstatechange = () => checkAudio(pending);
      controls();
      if (ctx.state === 'running') frame = requestAnimationFrame(tick);
      else checkAudio(pending);
    } catch (error) {
      if (pending === request) stop(micFailure(error));
    }
  }
  function preview() {
    const running = mode === 'demo';
    stop();
    if (running) return;
    mode = 'demo';
    showMessage();
    demoCount = 0;
    if (Audio) { try { prepareAudio(); } catch { /* The WAV can play independently. */ } }
    demoStart = performance.now();
    controls();
    frame = requestAnimationFrame(tick);
  }
  function expanded(on) {
    panel.toggleAttribute('data-expanded', on);
    document.body.classList.toggle('nm-lock', on);
    expand.setAttribute('aria-pressed', String(on));
    expand.title = expand.querySelector('span').textContent = on ? 'Zwiń ekran' : 'Pełny ekran';
    expand.setAttribute('aria-label', expand.title);
  }
  async function changeScreen(on) {
    if (!on) {
      expanded(false);
      if (document.fullscreenElement === panel) await document.exitFullscreen().catch(() => {});
      return;
    }
    expanded(true);
    try {
      if (document.fullscreenEnabled && panel.requestFullscreen) await panel.requestFullscreen();
    } catch { /* The same panel can fill the window in an embedded preview. */ }
  }
  byId('noiseTest').addEventListener('click', () => { swing(); playBell(true); });
  delay.addEventListener('change', () => {
    duration = Number(delay.value);
    gate.clearTime();
    refreshBell();
  });
  slider.addEventListener('input', setLimit);
  presets.forEach(button => button.addEventListener('click', () => {
    slider.value = button.dataset.limit;
    setLimit();
  }));
  start.addEventListener('click', listen);
  demo.addEventListener('click', preview);
  byId('noiseReset').addEventListener('click', () => {
    if (mode === 'demo') demoCount = 0; else realCount = 0;
    counter.classList.remove('nm-ringing');
    gate.clearTime();
    showCount();
    refreshBell();
  });
  sound.addEventListener('click', () => {
    audible = !audible;
    sound.setAttribute('aria-pressed', String(audible));
    if (volume) volume.gain.value = audible ? 1 : 0;
    if (!audible) stopBell();
    refreshBell();
  });
  expand.addEventListener('click', () => changeScreen(!panel.hasAttribute('data-expanded')));
  document.addEventListener('fullscreenchange', () => expanded(document.fullscreenElement === panel));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.hasAttribute('data-expanded')) changeScreen(false);
  });
  function leave() {
    if (mode !== 'idle') stop();
    else { stopBell(); refreshBell(); }
    if (panel.hasAttribute('data-expanded')) changeScreen(false);
  }
  document.addEventListener('visibilitychange', () => {
    // A native permission dialog can momentarily hide the requesting tab.
    if (document.hidden && mode !== 'waiting') leave();
  });
  window.addEventListener('pagehide', leave);
  const tools = byId('toolsPage');
  if (tools) {
    const observer = new MutationObserver(() => { if (panel.hidden || tools.hidden) leave(); });
    [panel,tools].forEach(el => observer.observe(el,{attributes:true,attributeFilter:['hidden']}));
  }
  setLimit();
  controls();

})();
