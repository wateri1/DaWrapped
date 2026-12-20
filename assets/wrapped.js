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
    ensureAudioCtx();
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

  // ===== 60fps Crisp HD Motion Engine (Zero Text Distortion!) =====
  const motionControllers = new Map();

  function drawVectorSnowflake(ctx, x, y, radius, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, radius * 0.13);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radius);
      // Tiny crystal branches
      const b1 = -radius * 0.56;
      const bl = radius * 0.28;
      ctx.moveTo(0, b1);
      ctx.lineTo(-bl, b1 - bl * 0.72);
      ctx.moveTo(0, b1);
      ctx.lineTo(bl, b1 - bl * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFourPointStar(ctx, x, y, r, rot, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    const inner = r * 0.24;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : inner;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function attachCover26Motion(slideEl, imgEl) {
    const W = 756;
    const H = 1344;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvas.className = 'slide-canvas';
    slideEl.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    // Safe animation zone (spiral area ONLY — never overlaps top header or bottom text!)
    const ZONE_TOP = 152;
    const ZONE_BOTTOM = 1076;

    let ready = false;
    let hasMasks = false;
    let fgCanvas = null;      // Red "26" + Santa hat + DA black circle (occludes back snow!)
    let redMaskCanvas = null; // Red "26" + red hat only (for specular glossy sheen!)
    let goldCanvas = null;    // Existing golden stars glow layer
    let sheenCanvas = null;
    let sheenCtx = null;

    // Back-layer snowflakes (glide BEHIND red "26" for true 2.5D parallax depth!)
    const backFlakes = Array.from({ length: 28 }, (_, i) => ({
      x: (i / 28) * W + (Math.random() - 0.5) * 40,
      y: ZONE_TOP + Math.random() * (ZONE_BOTTOM - ZONE_TOP),
      r: i % 3 === 0 ? 11 + Math.random() * 9 : 2.8 + Math.random() * 3.8,
      isCrystal: i % 3 === 0,
      vy: 28 + Math.random() * 34,
      vx: (Math.random() - 0.5) * 14,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.55,
      alpha: 0.42 + Math.random() * 0.42,
    }));

    // Front-layer subtle drifting sparkles & tiny snowflakes around margins
    const frontFlakes = Array.from({ length: 12 }, (_, i) => ({
      x: i % 2 === 0 ? 18 + Math.random() * 170 : W - 188 + Math.random() * 170,
      y: ZONE_TOP + Math.random() * (ZONE_BOTTOM - ZONE_TOP),
      r: i % 3 === 0 ? 13 + Math.random() * 7 : 3 + Math.random() * 3,
      isCrystal: i % 3 === 0,
      vy: 42 + Math.random() * 30,
      vx: (Math.random() - 0.5) * 12,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.7,
      alpha: 0.5 + Math.random() * 0.35,
    }));

    // Twinkling golden & white 4-point sparkles in outer spiral margins
    const twinkles = [
      { x: 64, y: 248, r: 15, color: '#ffd54f', speed: 2.1, phase: 0.0 },
      { x: 695, y: 235, r: 16, color: '#ffffff', speed: 1.8, phase: 1.2 },
      { x: 688, y: 398, r: 18, color: '#ffd54f', speed: 2.3, phase: 2.4 },
      { x: 58, y: 585, r: 17, color: '#ffffff', speed: 1.9, phase: 0.7 },
      { x: 118, y: 662, r: 13, color: '#ffd54f', speed: 2.5, phase: 1.8 },
      { x: 702, y: 558, r: 15, color: '#ffd54f', speed: 2.0, phase: 3.1 },
      { x: 698, y: 842, r: 14, color: '#ffffff', speed: 2.2, phase: 0.9 },
      { x: 74, y: 985, r: 16, color: '#ffffff', speed: 1.7, phase: 2.0 },
      { x: 604, y: 1005, r: 17, color: '#ffd54f', speed: 2.4, phase: 2.8 },
      { x: 378, y: 220, r: 13, color: '#ffffff', speed: 1.9, phase: 1.5 },
    ];

    function buildColorMasks() {
      try {
        const tmp = document.createElement('canvas');
        tmp.width = W;
        tmp.height = H;
        const tctx = tmp.getContext('2d', { willReadFrequently: true });
        tctx.drawImage(imgEl, 0, 0, W, H);
        const src = tctx.getImageData(0, 0, W, H);
        const d = src.data;

        fgCanvas = document.createElement('canvas');
        fgCanvas.width = W;
        fgCanvas.height = H;
        const fgCtx = fgCanvas.getContext('2d');
        const fgImg = fgCtx.createImageData(W, H);

        redMaskCanvas = document.createElement('canvas');
        redMaskCanvas.width = W;
        redMaskCanvas.height = H;
        const rmCtx = redMaskCanvas.getContext('2d');
        const rmImg = rmCtx.createImageData(W, H);

        goldCanvas = document.createElement('canvas');
        goldCanvas.width = W;
        goldCanvas.height = H;
        const gCtx = goldCanvas.getContext('2d');
        const gImg = gCtx.createImageData(W, H);

        // Bounding region of the black DA circle inside "6" (protects logo from back snow)
        const daCx = W * 0.685;
        const daCy = H * 0.562;
        const daR2 = (W * 0.145) * (W * 0.145);

        for (let y = 0; y < H; y++) {
          const inHeroY = y >= 170 && y <= 1020;
          const inZoneY = y >= ZONE_TOP && y <= ZONE_BOTTOM;
          for (let x = 0; x < W; x++) {
            const idx = (y * W + x) * 4;
            const r = d[idx];
            const g = d[idx + 1];
            const b = d[idx + 2];

            // 1. Vivid red "26" and Santa hat
            const isRed = inHeroY && r > 125 && (r - g) > 50 && (r - b) > 50;
            // 2. Inside the DA agency circle inside "6"
            const dx = x - daCx;
            const dy = y - daCy;
            const inDaCircle = (dx * dx + dy * dy) <= daR2;

            if (isRed || inDaCircle) {
              fgImg.data[idx] = r;
              fgImg.data[idx + 1] = g;
              fgImg.data[idx + 2] = b;
              fgImg.data[idx + 3] = 255;
            }
            if (isRed) {
              rmImg.data[idx] = 255;
              rmImg.data[idx + 1] = 255;
              rmImg.data[idx + 2] = 255;
              rmImg.data[idx + 3] = 255;
            }

            // 3. Golden stars in spiral area
            if (inZoneY && r > 175 && g > 130 && b < 115 && (r - b) > 85) {
              gImg.data[idx] = 255;
              gImg.data[idx + 1] = 225;
              gImg.data[idx + 2] = 110;
              gImg.data[idx + 3] = 255;
            }
          }
        }

        fgCtx.putImageData(fgImg, 0, 0);
        rmCtx.putImageData(rmImg, 0, 0);
        gCtx.putImageData(gImg, 0, 0);

        sheenCanvas = document.createElement('canvas');
        sheenCanvas.width = W;
        sheenCanvas.height = H;
        sheenCtx = sheenCanvas.getContext('2d');

        hasMasks = true;
      } catch {
        // Fallback smoothly on file:// without CORS pixel access
        hasMasks = false;
      }
      ready = true;
    }

    if (imgEl.complete && imgEl.naturalWidth > 0) {
      buildColorMasks();
    } else {
      imgEl.addEventListener('load', buildColorMasks, { once: true });
    }

    let animTime = 0;

    function zoneAlpha(y) {
      if (y < ZONE_TOP || y > ZONE_BOTTOM) return 0;
      const topFade = Math.min(1, (y - ZONE_TOP) / 72);
      const botFade = Math.min(1, (ZONE_BOTTOM - y) / 72);
      return topFade * botFade;
    }

    function updateAndDraw(dtSec) {
      if (!ready) return;
      animTime += dtSec;

      ctx.clearRect(0, 0, W, H);

      // Gentle entrance zoom settling + subtle calm breathing (0.7% max — ultra-clean, zero jitter)
      const introEase = Math.max(0, 1 - animTime / 0.85);
      const scale = 1 + introEase * introEase * 0.032 + (Math.sin(animTime * 0.85) * 0.5 + 0.5) * 0.01;

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(scale, scale);
      ctx.translate(-W / 2, -H / 2);

      // 1. Crisp original HD card
      ctx.drawImage(imgEl, 0, 0, W, H);

      // 2. Soft pulsing red-warm halo behind center "26"
      const haloAlpha = 0.07 + Math.sin(animTime * 1.4) * 0.035;
      const halo = ctx.createRadialGradient(W * 0.5, H * 0.48, 30, W * 0.5, H * 0.48, 340);
      halo.addColorStop(0, `rgba(255, 45, 75, ${haloAlpha})`);
      halo.addColorStop(1, 'rgba(255, 45, 75, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, ZONE_TOP, W, ZONE_BOTTOM - ZONE_TOP);

      // 3. Back snowflakes (strictly clipped inside spiral zone, gliding BEHIND red "26")
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, ZONE_TOP, W, ZONE_BOTTOM - ZONE_TOP);
      ctx.clip();

      for (const f of backFlakes) {
        f.y += f.vy * dtSec;
        f.x += (f.vx + Math.sin(animTime * 1.3 + f.phase) * 16) * dtSec;
        f.rot += f.vrot * dtSec;
        if (f.y > ZONE_BOTTOM + 24) {
          f.y = ZONE_TOP - 18;
          f.x = Math.random() * W;
        }
        if (f.x < -20) f.x = W + 20;
        if (f.x > W + 20) f.x = -20;

        const a = f.alpha * zoneAlpha(f.y);
        if (a <= 0.01) continue;
        if (f.isCrystal) {
          drawVectorSnowflake(ctx, f.x, f.y, f.r, f.rot, a);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
          ctx.fill();
        }
      }
      ctx.restore();

      // 4. Foreground red "26" + Santa hat + DA circle (occludes back snow!)
      if (hasMasks && fgCanvas) {
        ctx.drawImage(fgCanvas, 0, 0);
      }

      // 5. Diagonal glossy specular sheen sweeping strictly across the red "26" & hat every 3.4s
      const sheenCycle = (animTime % 3.4) / 3.4;
      if (sheenCycle < 0.45) {
        const p = sheenCycle / 0.45;
        const easeP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const sweepX = -320 + easeP * (W + 640);

        if (hasMasks && sheenCtx && redMaskCanvas) {
          sheenCtx.clearRect(0, 0, W, H);
          sheenCtx.save();
          sheenCtx.globalCompositeOperation = 'source-over';
          const grad = sheenCtx.createLinearGradient(sweepX - 130, 180, sweepX + 130, 960);
          grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          grad.addColorStop(0.42, 'rgba(255, 240, 220, 0.08)');
          grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.36)');
          grad.addColorStop(0.58, 'rgba(255, 240, 220, 0.08)');
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          sheenCtx.fillStyle = grad;
          sheenCtx.fillRect(0, 160, W, 860);
          sheenCtx.globalCompositeOperation = 'destination-in';
          sheenCtx.drawImage(redMaskCanvas, 0, 0);
          sheenCtx.restore();

          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.drawImage(sheenCanvas, 0, 0);
          ctx.restore();
        } else {
          // Gentle center sheen fallback for file://
          ctx.save();
          ctx.beginPath();
          ctx.rect(70, 220, W - 140, 740);
          ctx.clip();
          ctx.globalCompositeOperation = 'screen';
          const grad = ctx.createLinearGradient(sweepX - 110, 200, sweepX + 110, 960);
          grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(70, 220, W - 140, 740);
          ctx.restore();
        }
      }

      // 6. Soft golden shimmer on existing painted golden stars
      if (hasMasks && goldCanvas) {
        const gPulse = 0.25 + (Math.sin(animTime * 2.6) * 0.5 + 0.5) * 0.5;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = gPulse;
        ctx.filter = 'blur(5px)';
        ctx.drawImage(goldCanvas, 0, 0);
        ctx.filter = 'none';
        ctx.restore();
      }

      // 7. Front subtle flakes along margins + twinkling 4-point golden/white stars
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, ZONE_TOP, W, ZONE_BOTTOM - ZONE_TOP);
      ctx.clip();

      for (const f of frontFlakes) {
        f.y += f.vy * dtSec;
        f.x += (f.vx + Math.cos(animTime * 1.1 + f.phase) * 14) * dtSec;
        f.rot += f.vrot * dtSec;
        if (f.y > ZONE_BOTTOM + 24) {
          f.y = ZONE_TOP - 18;
          f.x = Math.random() < 0.5 ? 18 + Math.random() * 170 : W - 188 + Math.random() * 170;
        }
        const a = f.alpha * zoneAlpha(f.y);
        if (a <= 0.01) continue;
        if (f.isCrystal) {
          drawVectorSnowflake(ctx, f.x, f.y, f.r, f.rot, a);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
          ctx.fill();
        }
      }

      for (const s of twinkles) {
        const wave = Math.sin(animTime * s.speed + s.phase) * 0.5 + 0.5;
        const pulse = Math.pow(wave, 2.2);
        if (pulse < 0.06) continue;
        const r = s.r * (0.45 + pulse * 0.72);
        const rot = Math.sin(animTime * 0.8 + s.phase) * 0.22;
        ctx.save();
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 14 * pulse;
        drawFourPointStar(ctx, s.x, s.y, r, rot, s.color, 0.9 * pulse);
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
    }

    return {
      reset() {
        animTime = 0;
      },
      tick(dtSec) {
        updateAndDraw(dtSec);
      },
    };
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
          if (s.anim === 'cover26') {
            const ctrl = attachCover26Motion(slideEl, img);
            motionControllers.set(idx, ctrl);
          }
        }
      });
      slideEl.appendChild(video);
    } else if (s.poster) {
      const img = document.createElement('img');
      img.className = 'slide-media';
      img.src = s.poster;
      img.alt = s.title || `Слайд ${idx + 1}`;
      slideEl.appendChild(img);

      if (s.anim === 'cover26') {
        const ctrl = attachCover26Motion(slideEl, img);
        motionControllers.set(idx, ctrl);
      }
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

    const motion = motionControllers.get(currentIndex);
    if (motion) motion.reset();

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

      const motion = motionControllers.get(currentIndex);
      if (motion) motion.tick(dt / 1000);

      const dur = cfg.slides[currentIndex]?.durationMs || SLIDE_DURATION_MS;
      elapsedMs += dt;
      const pct = Math.min(100, (elapsedMs / dur) * 100);
      fillNodes[currentIndex].style.width = `${pct}%`;

      if (elapsedMs >= dur) {
        if (currentIndex < cfg.slides.length - 1) {
          goToSlide(currentIndex + 1);
        } else {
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
