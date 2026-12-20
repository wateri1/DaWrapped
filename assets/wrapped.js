(() => {
  const cfg = window.WRAPPED_CONFIG;
  if (!cfg || !Array.isArray(cfg.slides) || cfg.slides.length === 0) return;

  const SLIDE_DURATION_MS = cfg.slideDurationMs || 7000;

  const stageEl = document.getElementById('story-stage');
  const slidesLayer = document.getElementById('slides-layer');
  const progressRow = document.getElementById('progress-row');
  const tapPrev = document.getElementById('tap-prev');
  const tapNext = document.getElementById('tap-next');
  const pauseBtn = document.getElementById('btn-pause');
  const soundBtn = document.getElementById('btn-sound');

  let currentIndex = 0;
  let isPaused = false;
  let musicPlaying = false;
  let userMuted = false;
  let elapsedMs = 0;
  let lastFrameTs = null;
  let holdTimer = null;
  let wasHold = false;
  let wasSwipe = false;
  let touchStartX = 0;
  let touchStartY = 0;

  // ===== Background Music (uses optional MP3 track or built-in cozy winter synth loop) =====
  let bgAudioEl = null;
  let audioCtx = null;
  let synthTimer = null;
  let synthStep = 0;
  let mp3Available = null;

  if (cfg.musicSrc) {
    bgAudioEl = new Audio(cfg.musicSrc);
    bgAudioEl.loop = true;
    bgAudioEl.volume = 0.35;
    bgAudioEl.preload = 'none';
    bgAudioEl.addEventListener('error', () => {
      mp3Available = false;
      if (musicPlaying && !isPaused && !synthTimer) {
        startSynth();
      }
    });
    bgAudioEl.addEventListener('canplay', () => {
      mp3Available = true;
    });
  }

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  // Warm cozy winter ambient chord loop (fallback if no custom MP3 is provided)
  const CHORDS = [
    [261.63, 329.63, 392.0, 493.88], // Cmaj7
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0],  // G6
  ];
  const BELLS = [523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 659.25, 783.99];

  function playSynthStep() {
    if (!audioCtx || !musicPlaying || isPaused) return;
    const now = audioCtx.currentTime;
    const chord = CHORDS[synthStep % CHORDS.length];

    // Warm low-pass pad chord
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.connect(audioCtx.destination);

    chord.forEach((freq) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.018, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + 2.4);
    });

    // Gentle festive bell notes on top
    const b1 = BELLS[(synthStep * 2) % BELLS.length];
    const b2 = BELLS[(synthStep * 2 + 1) % BELLS.length];
    [b1, b2].forEach((freq, idx) => {
      const t = now + idx * 1.1;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.024, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 1.05);
    });

    synthStep += 1;
  }

  function startSynth() {
    ensureAudioCtx();
    if (!audioCtx) return;
    if (synthTimer) clearInterval(synthTimer);
    playSynthStep();
    synthTimer = setInterval(playSynthStep, 2200);
  }

  function stopSynth() {
    if (synthTimer) {
      clearInterval(synthTimer);
      synthTimer = null;
    }
  }

  function startMusic() {
    musicPlaying = true;
    syncSoundIcon();
    ensureAudioCtx(); // Unlock synchronously during tap for iOS Safari
    if (bgAudioEl && mp3Available !== false) {
      bgAudioEl.play().catch(() => {
        mp3Available = false;
        if (musicPlaying && !isPaused) startSynth();
      });
    } else {
      startSynth();
    }
  }

  function stopMusic() {
    musicPlaying = false;
    syncSoundIcon();
    if (bgAudioEl) bgAudioEl.pause();
    stopSynth();
  }

  function unlockMusicOnFirstInteraction() {
    if (!musicPlaying && !userMuted) {
      startMusic();
    }
  }

  // ===== Build Slides & Progress Segments =====
  const slideNodes = [];
  const fillNodes = [];
  const segNodes = [];

  cfg.slides.forEach((s, idx) => {
    const seg = document.createElement('div');
    seg.className = 'progress-seg';
    const fill = document.createElement('div');
    fill.className = 'progress-fill';
    seg.appendChild(fill);
    seg.addEventListener('click', (e) => {
      e.stopPropagation();
      unlockMusicOnFirstInteraction();
      goToSlide(idx);
    });
    progressRow.appendChild(seg);
    segNodes.push(seg);
    fillNodes.push(fill);

    const slideEl = document.createElement('div');
    slideEl.className = 'slide';

    if (s.video) {
      const video = document.createElement('video');
      video.className = 'slide-media';
      video.src = s.video;
      if (s.poster) video.poster = s.poster;
      video.muted = true;
      video.autoplay = idx === 0;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.loop = true;
      video.preload = idx <= 1 ? 'auto' : 'metadata';
      video.addEventListener('error', () => {
        if (s.poster) {
          const img = document.createElement('img');
          img.className = 'slide-media';
          img.src = s.poster;
          img.alt = s.title || `Слайд ${idx + 1}`;
          slideEl.innerHTML = '';
          slideEl.appendChild(img);
        }
      });
      slideEl.appendChild(video);
    } else if (s.poster) {
      const img = document.createElement('img');
      img.className = 'slide-media';
      img.src = s.poster;
      img.alt = s.title || `Слайд ${idx + 1}`;
      slideEl.appendChild(img);
    }

    slidesLayer.appendChild(slideEl);
    slideNodes.push(slideEl);
  });

  function syncPauseIcon() {
    pauseBtn.innerHTML = isPaused
      ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>'
      : '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
  }

  function syncSoundIcon() {
    soundBtn.innerHTML = musicPlaying
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  }

  function setPaused(val) {
    isPaused = val;
    syncPauseIcon();
    const activeVideo = slideNodes[currentIndex]?.querySelector('video');
    if (activeVideo) {
      if (isPaused) activeVideo.pause();
      else activeVideo.play().catch(() => {});
    }
    if (musicPlaying) {
      if (isPaused) {
        if (bgAudioEl) bgAudioEl.pause();
        stopSynth();
      } else {
        if (bgAudioEl && mp3Available !== false) bgAudioEl.play().catch(() => {});
        else startSynth();
      }
    }
  }

  function goToSlide(index) {
    const prevVideo = slideNodes[currentIndex]?.querySelector('video');
    const clamped = Math.max(0, Math.min(cfg.slides.length - 1, index));

    if (prevVideo && clamped !== currentIndex) {
      prevVideo.pause();
    }

    currentIndex = clamped;
    elapsedMs = 0;
    lastFrameTs = null;

    slideNodes.forEach((node, i) => {
      node.classList.toggle('is-active', i === currentIndex);
    });

    segNodes.forEach((seg, i) => {
      seg.classList.toggle('is-done', i < currentIndex);
      if (i >= currentIndex) fillNodes[i].style.width = '0%';
    });

    const activeVideo = slideNodes[currentIndex]?.querySelector('video');
    if (activeVideo) {
      try { activeVideo.currentTime = 0; } catch {}
      if (!isPaused) {
        activeVideo.play().catch(() => {});
      }
    }

    const nextVideo = slideNodes[currentIndex + 1]?.querySelector('video');
    if (nextVideo && nextVideo.preload !== 'auto') {
      nextVideo.preload = 'auto';
    }
  }

  function nextSlide() {
    if (currentIndex < cfg.slides.length - 1) goToSlide(currentIndex + 1);
    else goToSlide(0);
  }

  function prevSlide() {
    if (currentIndex > 0) goToSlide(currentIndex - 1);
    else goToSlide(0);
  }

  function loop(ts) {
    if (!isPaused) {
      if (lastFrameTs === null) lastFrameTs = ts;
      const dt = Math.min(100, ts - lastFrameTs);
      lastFrameTs = ts;

      const dur = cfg.slides[currentIndex]?.durationMs || SLIDE_DURATION_MS;
      elapsedMs += dt;
      const pct = Math.min(100, (elapsedMs / dur) * 100);
      fillNodes[currentIndex].style.width = `${pct}%`;

      if (elapsedMs >= dur) {
        if (currentIndex < cfg.slides.length - 1) {
          goToSlide(currentIndex + 1);
        } else {
          // Stay cleanly on final card while video loops
          fillNodes[currentIndex].style.width = '100%';
        }
      }
    } else {
      lastFrameTs = null;
    }
    requestAnimationFrame(loop);
  }

  // ===== Controls =====
  pauseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setPaused(!isPaused);
  });

  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (musicPlaying) {
      userMuted = true;
      stopMusic();
    } else {
      userMuted = false;
      startMusic();
    }
  });

  // Press-and-hold pauses; quick tap left/right flips slides
  function onHoldStart() {
    wasHold = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      wasHold = true;
      setPaused(true);
    }, 220);
  }

  function onHoldEnd() {
    clearTimeout(holdTimer);
    if (wasHold) {
      setPaused(false);
    }
  }

  tapPrev.addEventListener('pointerdown', onHoldStart);
  tapNext.addEventListener('pointerdown', onHoldStart);
  window.addEventListener('pointerup', onHoldEnd);
  window.addEventListener('pointercancel', onHoldEnd);

  tapPrev.addEventListener('click', () => {
    if (wasHold || wasSwipe) { wasSwipe = false; return; }
    unlockMusicOnFirstInteraction();
    prevSlide();
  });

  tapNext.addEventListener('click', () => {
    if (wasHold || wasSwipe) { wasSwipe = false; return; }
    unlockMusicOnFirstInteraction();
    nextSlide();
  });

  // Swipe gestures on mobile
  stageEl.addEventListener('touchstart', (e) => {
    wasSwipe = false;
    touchStartX = e.changedTouches[0].clientX;
    touchStartY = e.changedTouches[0].clientY;
  }, { passive: true });

  stageEl.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      wasSwipe = true;
      clearTimeout(holdTimer);
      unlockMusicOnFirstInteraction();
      if (dx < 0) nextSlide();
      if (dx > 0) prevSlide();
    }
  }, { passive: true });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      unlockMusicOnFirstInteraction();
      nextSlide();
    } else if (e.key === 'ArrowLeft') {
      unlockMusicOnFirstInteraction();
      prevSlide();
    } else if (e.key === ' ') {
      e.preventDefault();
      setPaused(!isPaused);
    } else if (e.key.toLowerCase() === 'm') {
      soundBtn.click();
    }
  });

  // Pause audio/video when tab is hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !isPaused) {
      const activeVideo = slideNodes[currentIndex]?.querySelector('video');
      if (activeVideo) activeVideo.pause();
      if (bgAudioEl) bgAudioEl.pause();
      stopSynth();
    } else if (!document.hidden && !isPaused) {
      const activeVideo = slideNodes[currentIndex]?.querySelector('video');
      if (activeVideo) activeVideo.play().catch(() => {});
      if (musicPlaying) {
        if (bgAudioEl && mp3Available !== false) bgAudioEl.play().catch(() => {});
        else startSynth();
      }
    }
  });

  // Init immediately into Slide 1 fullscreen
  syncPauseIcon();
  syncSoundIcon();
  goToSlide(0);
  requestAnimationFrame(loop);
})();
