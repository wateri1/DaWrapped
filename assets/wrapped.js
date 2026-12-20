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

  // ===== Background Music (optional MP3 or built-in cozy winter synth loop) =====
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
      if (musicPlaying && !isPaused && !synthTimer) startSynth();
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
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 392.0],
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

  // ===== 60fps Crisp HD Motion Engine (All 5 Cards, 0% Text Distortion) =====
  const W = 756;
  const H = 1344;
  const motionControllers = new Map();

  function onImageReady(imgEl, cb) {
    if (imgEl.complete && imgEl.naturalWidth > 0) cb();
    else imgEl.addEventListener('load', cb, { once: true });
  }

  function createSlideCanvas(slideEl) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvas.className = 'slide-canvas';
    slideEl.appendChild(canvas);
    return { canvas, ctx: canvas.getContext('2d') };
  }

  function drawVectorSnowflake(ctx, x, y, radius, rot, alpha, color = '#ffffff') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.2, radius * 0.13);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radius);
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

  function renderTwinkles(ctx, twinkles, animTime) {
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
  }

  function introZoomScale(animTime, breathAmp = 0.009) {
    const introEase = Math.max(0, 1 - animTime / 0.85);
    return 1 + introEase * introEase * 0.03 + (Math.sin(animTime * 0.85) * 0.5 + 0.5) * breathAmp;
  }

  // ----- CARD 1: "26" Spiral Cover (2.5D snow behind "26" + red gloss sheen + stars) -----
  function attachCover26Motion(slideEl, imgEl) {
    const { ctx } = createSlideCanvas(slideEl);
    const ZONE_TOP = 152;
    const ZONE_BOTTOM = 1076;

    let ready = false;
    let hasMasks = false;
    let fgCanvas = null;
    let redMaskCanvas = null;
    let goldCanvas = null;
    let sheenCanvas = null;
    let sheenCtx = null;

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

    onImageReady(imgEl, () => {
      try {
        const tmp = document.createElement('canvas');
        tmp.width = W;
        tmp.height = H;
        const tctx = tmp.getContext('2d', { willReadFrequently: true });
        tctx.drawImage(imgEl, 0, 0, W, H);
        const d = tctx.getImageData(0, 0, W, H).data;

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

            const isRed = inHeroY && r > 125 && (r - g) > 50 && (r - b) > 50;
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
        hasMasks = false;
      }
      ready = true;
    });

    let animTime = 0;

    function zoneAlpha(y) {
      if (y < ZONE_TOP || y > ZONE_BOTTOM) return 0;
      return Math.min(1, (y - ZONE_TOP) / 72) * Math.min(1, (ZONE_BOTTOM - y) / 72);
    }

    function drawFlakeList(list, dtSec, marginOnly) {
      for (const f of list) {
        f.y += f.vy * dtSec;
        f.x += (f.vx + Math.sin(animTime * 1.2 + f.phase) * 15) * dtSec;
        f.rot += f.vrot * dtSec;
        if (f.y > ZONE_BOTTOM + 24) {
          f.y = ZONE_TOP - 18;
          f.x = marginOnly
            ? (Math.random() < 0.5 ? 18 + Math.random() * 170 : W - 188 + Math.random() * 170)
            : Math.random() * W;
        }
        if (f.x < -20) f.x = W + 20;
        if (f.x > W + 20) f.x = -20;

        const a = f.alpha * zoneAlpha(f.y);
        if (a <= 0.01) continue;
        if (f.isCrystal) drawVectorSnowflake(ctx, f.x, f.y, f.r, f.rot, a);
        else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
          ctx.fill();
        }
      }
    }

    return {
      reset() { animTime = 0; },
      tick(dtSec) {
        if (!ready) return;
        animTime += dtSec;
        ctx.clearRect(0, 0, W, H);

        const scale = introZoomScale(animTime, 0.01);
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(scale, scale);
        ctx.translate(-W / 2, -H / 2);

        ctx.drawImage(imgEl, 0, 0, W, H);

        const haloAlpha = 0.07 + Math.sin(animTime * 1.4) * 0.035;
        const halo = ctx.createRadialGradient(W * 0.5, H * 0.48, 30, W * 0.5, H * 0.48, 340);
        halo.addColorStop(0, `rgba(255, 45, 75, ${haloAlpha})`);
        halo.addColorStop(1, 'rgba(255, 45, 75, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, ZONE_TOP, W, ZONE_BOTTOM - ZONE_TOP);

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, ZONE_TOP, W, ZONE_BOTTOM - ZONE_TOP);
        ctx.clip();
        drawFlakeList(backFlakes, dtSec, false);
        ctx.restore();

        if (hasMasks && fgCanvas) ctx.drawImage(fgCanvas, 0, 0);

        const sheenCycle = (animTime % 3.4) / 3.4;
        if (sheenCycle < 0.45) {
          const p = sheenCycle / 0.45;
          const easeP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          const sweepX = -320 + easeP * (W + 640);

          if (hasMasks && sheenCtx && redMaskCanvas) {
            sheenCtx.clearRect(0, 0, W, H);
            sheenCtx.save();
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
          }
        }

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

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, ZONE_TOP, W, ZONE_BOTTOM - ZONE_TOP);
        ctx.clip();
        drawFlakeList(frontFlakes, dtSec, true);
        renderTwinkles(ctx, twinkles, animTime);
        ctx.restore();

        ctx.restore();
      },
    };
  }

  // ----- CARD 2: Campaigns (Starburst neon energy wave BEHIND crisp black text + margin stars) -----
  function attachCampaignsMotion(slideEl, imgEl) {
    const { ctx } = createSlideCanvas(slideEl);
    let ready = false;
    let hasMask = false;
    let textFgCanvas = null;

    const twinkles = [
      { x: 676, y: 204, r: 19, color: '#ffe57f', speed: 2.0, phase: 0.2 },
      { x: 224, y: 294, r: 16, color: '#ffffff', speed: 2.4, phase: 1.0 },
      { x: 102, y: 392, r: 15, color: '#fff3c4', speed: 1.8, phase: 2.1 },
      { x: 682, y: 500, r: 17, color: '#ffffff', speed: 2.3, phase: 0.8 },
      { x: 564, y: 356, r: 15, color: '#80ffea', speed: 2.1, phase: 1.7 },
      { x: 76, y: 888, r: 16, color: '#ffe57f', speed: 1.9, phase: 2.6 },
      { x: 642, y: 1126, r: 14, color: '#ffffff', speed: 2.2, phase: 1.4 },
      { x: 96, y: 1168, r: 15, color: '#fff3c4', speed: 2.0, phase: 0.4 },
    ];

    // Gentle snow & confetti sparkles on outer coral margins only (never crosses center text!)
    const marginFlakes = Array.from({ length: 16 }, (_, i) => ({
      x: i % 2 === 0 ? 16 + Math.random() * 88 : W - 104 + Math.random() * 88,
      y: 160 + Math.random() * 980,
      r: i % 2 === 0 ? 9 + Math.random() * 6 : 3 + Math.random() * 2.5,
      isCrystal: i % 2 === 0,
      vy: 26 + Math.random() * 26,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.65,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.35,
    }));

    onImageReady(imgEl, () => {
      try {
        const tmp = document.createElement('canvas');
        tmp.width = W;
        tmp.height = H;
        const tctx = tmp.getContext('2d', { willReadFrequently: true });
        tctx.drawImage(imgEl, 0, 0, W, H);
        const d = tctx.getImageData(0, 0, W, H).data;

        textFgCanvas = document.createElement('canvas');
        textFgCanvas.width = W;
        textFgCanvas.height = H;
        const fctx = textFgCanvas.getContext('2d');
        const fimg = fctx.createImageData(W, H);

        // Lock crisp dark numbers, subhead, pill box & bottom DA pill on top
        for (let y = 135; y < 1295; y++) {
          for (let x = 55; x < W - 55; x++) {
            const idx = (y * W + x) * 4;
            const r = d[idx];
            const g = d[idx + 1];
            const b = d[idx + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const inHeroText = y >= 330 && y <= 840 && lum < 75;
            const inTextPill = y >= 875 && y <= 1110 && x >= 68 && x <= W - 68;
            const inDaPill = y >= 1170 && y <= 1295 && x >= 240 && x <= 516;
            if (inHeroText || inTextPill || inDaPill) {
              fimg.data[idx] = r;
              fimg.data[idx + 1] = g;
              fimg.data[idx + 2] = b;
              fimg.data[idx + 3] = 255;
            }
          }
        }
        fctx.putImageData(fimg, 0, 0);
        hasMask = true;
      } catch {
        hasMask = false;
      }
      ready = true;
    });

    let animTime = 0;

    return {
      reset() { animTime = 0; },
      tick(dtSec) {
        if (!ready) return;
        animTime += dtSec;
        ctx.clearRect(0, 0, W, H);

        const scale = introZoomScale(animTime, 0.009);
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(scale, scale);
        ctx.translate(-W / 2, -H / 2);

        ctx.drawImage(imgEl, 0, 0, W, H);

        // 1. Pulsing neon green/violet starburst glow behind the numbers
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const burstPulse = 0.2 + (Math.sin(animTime * 2.1) * 0.5 + 0.5) * 0.22;
        const burstR = 250 + Math.sin(animTime * 1.7) * 38;
        const g1 = ctx.createRadialGradient(W * 0.44, H * 0.41, 18, W * 0.44, H * 0.41, burstR);
        g1.addColorStop(0, `rgba(110, 255, 160, ${burstPulse})`);
        g1.addColorStop(0.5, `rgba(170, 90, 255, ${burstPulse * 0.72})`);
        g1.addColorStop(1, 'rgba(170, 90, 255, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 210, W, 640);

        // 2. Iridescent aurora wave shimmering on the right-hand gradient panel
        const rightY = H * 0.47 + Math.sin(animTime * 1.35) * 75;
        const g2 = ctx.createRadialGradient(W * 0.82, rightY, 12, W * 0.82, rightY, 220);
        g2.addColorStop(0, 'rgba(90, 240, 255, 0.26)');
        g2.addColorStop(0.6, 'rgba(120, 255, 190, 0.12)');
        g2.addColorStop(1, 'rgba(90, 240, 255, 0)');
        ctx.beginPath();
        ctx.rect(W * 0.58, 255, W * 0.42, 620);
        ctx.clip();
        ctx.fillStyle = g2;
        ctx.fillRect(W * 0.58, 255, W * 0.42, 620);
        ctx.restore();

        // 3. Re-stamp ultra-sharp dark numbers & pill boxes on top of glow
        if (hasMask && textFgCanvas) {
          ctx.drawImage(textFgCanvas, 0, 0);
        }

        // 4. Outer margin snowflakes + twinkling stars
        for (const f of marginFlakes) {
          f.y += f.vy * dtSec;
          f.rot += f.vrot * dtSec;
          if (f.y > 1160) f.y = 160;
          const fade = Math.min(1, (f.y - 160) / 80) * Math.min(1, (1160 - f.y) / 80);
          const a = f.alpha * fade;
          if (f.isCrystal) drawVectorSnowflake(ctx, f.x, f.y, f.r, f.rot, a);
          else {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
            ctx.fill();
          }
        }
        renderTwinkles(ctx, twinkles, animTime);

        ctx.restore();
      },
    };
  }

  // ----- CARD 3: Channels & Creatives (Orbiting neon square comet + liquid ribbon glow + dark edge stars) -----
  function attachChannelsMotion(slideEl, imgEl) {
    const { ctx } = createSlideCanvas(slideEl);
    let ready = false;
    let hasMask = false;
    let centerTextCanvas = null;

    // Exact square frame bounds across all 9 clients (~105..651 x 298..856)
    const SQ_X = 104;
    const SQ_Y = 298;
    const SQ_W = 548;
    const SQ_H = 558;
    const PERIM = (SQ_W + SQ_H) * 2;

    const twinkles = [
      { x: 222, y: 196, r: 14, color: '#ffe57f', speed: 2.1, phase: 0.4 },
      { x: 64, y: 318, r: 17, color: '#ffffff', speed: 1.9, phase: 1.5 },
      { x: 66, y: 540, r: 14, color: '#7dd3fc', speed: 2.3, phase: 0.9 },
      { x: 702, y: 468, r: 15, color: '#ffe57f', speed: 2.0, phase: 2.2 },
      { x: 696, y: 742, r: 16, color: '#ffffff', speed: 1.8, phase: 1.1 },
      { x: 74, y: 816, r: 18, color: '#ffffff', speed: 2.2, phase: 2.7 },
      { x: 562, y: 866, r: 17, color: '#ffe57f', speed: 2.4, phase: 0.3 },
      { x: 182, y: 902, r: 14, color: '#ffe57f', speed: 1.7, phase: 1.9 },
    ];

    onImageReady(imgEl, () => {
      try {
        const tmp = document.createElement('canvas');
        tmp.width = W;
        tmp.height = H;
        const tctx = tmp.getContext('2d', { willReadFrequently: true });
        tctx.drawImage(imgEl, 0, 0, W, H);
        const d = tctx.getImageData(0, 0, W, H).data;

        centerTextCanvas = document.createElement('canvas');
        centerTextCanvas.width = W;
        centerTextCanvas.height = H;
        const cctx = centerTextCanvas.getContext('2d');
        const cimg = cctx.createImageData(W, H);

        // Lock crisp white "META • GOOGLE • TIKTOK" band in the square center
        for (let y = 515; y <= 635; y++) {
          for (let x = 135; x <= W - 135; x++) {
            const idx = (y * W + x) * 4;
            const r = d[idx];
            const g = d[idx + 1];
            const b = d[idx + 2];
            if (r > 175 && g > 175 && b > 175) {
              cimg.data[idx] = r;
              cimg.data[idx + 1] = g;
              cimg.data[idx + 2] = b;
              cimg.data[idx + 3] = 255;
            }
          }
        }
        cctx.putImageData(cimg, 0, 0);
        hasMask = true;
      } catch {
        hasMask = false;
      }
      ready = true;
    });

    function pointOnSquare(dist) {
      const d = ((dist % PERIM) + PERIM) % PERIM;
      if (d < SQ_W) return { x: SQ_X + d, y: SQ_Y };
      if (d < SQ_W + SQ_H) return { x: SQ_X + SQ_W, y: SQ_Y + (d - SQ_W) };
      if (d < SQ_W * 2 + SQ_H) return { x: SQ_X + SQ_W - (d - SQ_W - SQ_H), y: SQ_Y + SQ_H };
      return { x: SQ_X, y: SQ_Y + SQ_H - (d - SQ_W * 2 - SQ_H) };
    }

    let animTime = 0;

    return {
      reset() { animTime = 0; },
      tick(dtSec) {
        if (!ready) return;
        animTime += dtSec;
        ctx.clearRect(0, 0, W, H);

        const scale = introZoomScale(animTime, 0.008);
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(scale, scale);
        ctx.translate(-W / 2, -H / 2);

        ctx.drawImage(imgEl, 0, 0, W, H);

        // 1. Liquid neon aurora shimmer STRICTLY inside the square ribbons (above & below text)
        ctx.save();
        ctx.beginPath();
        ctx.rect(SQ_X + 6, SQ_Y + 6, SQ_W - 12, SQ_H - 12);
        ctx.clip();
        ctx.globalCompositeOperation = 'screen';

        const wave1X = W * 0.5 + Math.sin(animTime * 1.1) * 155;
        const gTop = ctx.createRadialGradient(wave1X, SQ_Y + 125, 10, wave1X, SQ_Y + 125, 210);
        gTop.addColorStop(0, 'rgba(56, 239, 255, 0.24)');
        gTop.addColorStop(0.55, 'rgba(168, 85, 247, 0.14)');
        gTop.addColorStop(1, 'rgba(56, 239, 255, 0)');
        ctx.fillStyle = gTop;
        ctx.fillRect(SQ_X, SQ_Y, SQ_W, SQ_H);

        const wave2X = W * 0.5 - Math.sin(animTime * 0.95) * 155;
        const gBot = ctx.createRadialGradient(wave2X, SQ_Y + SQ_H - 125, 10, wave2X, SQ_Y + SQ_H - 125, 210);
        gBot.addColorStop(0, 'rgba(244, 63, 180, 0.24)');
        gBot.addColorStop(0.55, 'rgba(34, 211, 238, 0.14)');
        gBot.addColorStop(1, 'rgba(244, 63, 180, 0)');
        ctx.fillStyle = gBot;
        ctx.fillRect(SQ_X, SQ_Y, SQ_W, SQ_H);

        // Soft pulsing top ribbon glow behind the square
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, 300);
        ctx.clip();
        ctx.globalCompositeOperation = 'screen';
        const topShift = W * 0.55 + Math.cos(animTime * 0.9) * 140;
        const gRib = ctx.createRadialGradient(topShift, 130, 15, topShift, 130, 230);
        gRib.addColorStop(0, 'rgba(45, 255, 210, 0.18)');
        gRib.addColorStop(1, 'rgba(45, 255, 210, 0)');
        ctx.fillStyle = gRib;
        ctx.fillRect(0, 0, W, 300);
        ctx.restore();

        // Keep center platform letters crisp on top
        if (hasMask && centerTextCanvas) {
          ctx.drawImage(centerTextCanvas, 0, 0);
        }

        // 2. Twin neon comet glints orbiting smoothly along the square border
        const basePos = (animTime / 5.5) * PERIM;
        [
          { offset: 0, color: '110, 247, 255' },
          { offset: PERIM * 0.5, color: '244, 114, 255' },
        ].forEach(({ offset, color }) => {
          for (let t = 0; t < 16; t++) {
            const p = pointOnSquare(basePos + offset - t * 14);
            const fade = 1 - t / 16;
            const rad = 18 * fade + 4;
            const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
            glow.addColorStop(0, `rgba(255, 255, 255, ${0.42 * fade * fade})`);
            glow.addColorStop(0.45, `rgba(${color}, ${0.28 * fade * fade})`);
            glow.addColorStop(1, `rgba(${color}, 0)`);
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        });

        // 3. Twinkling golden & white stars in the dark upper/side sky (bottom text 100% untouched!)
        renderTwinkles(ctx, twinkles, animTime);

        ctx.restore();
      },
    };
  }

  // ----- CARD 4: Peak Month Dial (Rotating radar sweep along tick ring + breathing aura + corner stars) -----
  function attachPeakDialMotion(slideEl, imgEl) {
    const { ctx } = createSlideCanvas(slideEl);
    let ready = false;
    let hasMask = false;
    let centerSquareCanvas = null;

    const CX = W * 0.5;
    const CY = H * 0.466; // Matches center of radial tick dial across templates

    const twinkles = [
      { x: 266, y: 262, r: 14, color: '#ffffff', speed: 2.0, phase: 0.2 },
      { x: 142, y: 318, r: 16, color: '#ffe57f', speed: 2.3, phase: 1.4 },
      { x: 608, y: 298, r: 15, color: '#ffe57f', speed: 1.9, phase: 0.8 },
      { x: 618, y: 406, r: 14, color: '#ffffff', speed: 2.2, phase: 2.5 },
      { x: 688, y: 718, r: 16, color: '#ffe57f', speed: 2.1, phase: 1.1 },
      { x: 60, y: 868, r: 15, color: '#ffffff', speed: 1.8, phase: 2.0 },
      { x: 266, y: 882, r: 16, color: '#ffe57f', speed: 2.4, phase: 0.5 },
      { x: 598, y: 926, r: 15, color: '#ffffff', speed: 2.0, phase: 2.9 },
    ];

    onImageReady(imgEl, () => {
      try {
        const tmp = document.createElement('canvas');
        tmp.width = W;
        tmp.height = H;
        const tctx = tmp.getContext('2d', { willReadFrequently: true });
        tctx.drawImage(imgEl, 0, 0, W, H);
        const d = tctx.getImageData(0, 0, W, H).data;

        centerSquareCanvas = document.createElement('canvas');
        centerSquareCanvas.width = W;
        centerSquareCanvas.height = H;
        const sctx = centerSquareCanvas.getContext('2d');
        const simg = sctx.createImageData(W, H);

        // Lock crisp dark center rounded box (month + leads count) on top of ring sweep
        for (let y = Math.round(CY - 135); y <= Math.round(CY + 135); y++) {
          for (let x = Math.round(CX - 135); x <= Math.round(CX + 135); x++) {
            const idx = (y * W + x) * 4;
            const r = d[idx];
            const g = d[idx + 1];
            const b = d[idx + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            // Inside central box: keep dark square & white text completely crisp
            if (Math.abs(x - CX) < 118 && Math.abs(y - CY) < 118 && (lum < 75 || (lum > 185 && Math.abs(x - CX) < 98 && Math.abs(y - CY) < 88))) {
              simg.data[idx] = r;
              simg.data[idx + 1] = g;
              simg.data[idx + 2] = b;
              simg.data[idx + 3] = 255;
            }
          }
        }
        sctx.putImageData(simg, 0, 0);
        hasMask = true;
      } catch {
        hasMask = false;
      }
      ready = true;
    });

    let animTime = 0;

    return {
      reset() { animTime = 0; },
      tick(dtSec) {
        if (!ready) return;
        animTime += dtSec;
        ctx.clearRect(0, 0, W, H);

        const scale = introZoomScale(animTime, 0.009);
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(scale, scale);
        ctx.translate(-W / 2, -H / 2);

        ctx.drawImage(imgEl, 0, 0, W, H);

        // 1. Soft breathing outer wavy aura around the dial
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const auraAlpha = 0.11 + (Math.sin(animTime * 1.8) * 0.5 + 0.5) * 0.13;
        const auraR = 265 + Math.sin(animTime * 1.4) * 32;
        const gAura = ctx.createRadialGradient(CX, CY, 170, CX, CY, auraR + 75);
        gAura.addColorStop(0, 'rgba(255, 220, 120, 0)');
        gAura.addColorStop(0.55, `rgba(255, 195, 90, ${auraAlpha})`);
        gAura.addColorStop(1, 'rgba(255, 120, 80, 0)');
        ctx.fillStyle = gAura;
        ctx.beginPath();
        ctx.arc(CX, CY, auraR + 80, 0, Math.PI * 2);
        ctx.fill();

        // 2. Smooth 360-degree radar sweep + orbiting highlight dots right along the dial ticks!
        const angle = animTime * 1.05 - Math.PI / 2;
        for (let step = 0; step < 26; step++) {
          const a = angle - step * 0.065;
          const fade = Math.pow(1 - step / 26, 1.5);
          const x1 = CX + Math.cos(a) * 140;
          const y1 = CY + Math.sin(a) * 140;
          const x2 = CX + Math.cos(a) * 238;
          const y2 = CY + Math.sin(a) * 238;

          ctx.strokeStyle = `rgba(255, 245, 200, ${0.22 * fade})`;
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }

        // Bright orbiting light bead on dial perimeter
        const beadX = CX + Math.cos(angle) * 204;
        const beadY = CY + Math.sin(angle) * 204;
        const beadGlow = ctx.createRadialGradient(beadX, beadY, 0, beadX, beadY, 44);
        beadGlow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
        beadGlow.addColorStop(0.4, 'rgba(255, 230, 130, 0.25)');
        beadGlow.addColorStop(1, 'rgba(255, 230, 130, 0)');
        ctx.fillStyle = beadGlow;
        ctx.beginPath();
        ctx.arc(beadX, beadY, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Keep center square razor-sharp
        if (hasMask && centerSquareCanvas) {
          ctx.drawImage(centerSquareCanvas, 0, 0);
        }

        // 3. Corner stars & sparkles (away from top/bottom text!)
        renderTwinkles(ctx, twinkles, animTime);

        ctx.restore();
      },
    };
  }

  // ----- CARD 5: Finale 2027 (Radiant prism aura on upper geometric star + outer border stars; bottom text 100% locked) -----
  function attachFinaleMotion(slideEl, imgEl) {
    const { ctx } = createSlideCanvas(slideEl);
    let ready = false;

    const CX = W * 0.5;
    const CY = 488; // Upper inner card emblem center across all 9 clients

    const twinkles = [
      { x: 112, y: 120, r: 15, color: '#ffffff', speed: 2.0, phase: 0.3 },
      { x: 642, y: 108, r: 16, color: '#ffe57f', speed: 2.2, phase: 1.5 },
      { x: 46, y: 398, r: 15, color: '#ffffff', speed: 1.9, phase: 0.9 },
      { x: 706, y: 458, r: 16, color: '#ffe57f', speed: 2.3, phase: 2.1 },
      { x: 52, y: 816, r: 16, color: '#ffe57f', speed: 1.8, phase: 1.2 },
      { x: 704, y: 942, r: 15, color: '#ffffff', speed: 2.1, phase: 2.7 },
      { x: 196, y: 1172, r: 15, color: '#ffffff', speed: 2.4, phase: 0.6 },
      { x: 676, y: 1142, r: 17, color: '#ffe57f', speed: 1.9, phase: 1.8 },
    ];

    // Gentle snow glints ONLY along outer margins (x < 82 or x > W-82) so inner postcard & lower footer stay untouched
    const sideFlakes = Array.from({ length: 14 }, (_, i) => ({
      x: i % 2 === 0 ? 14 + Math.random() * 64 : W - 78 + Math.random() * 64,
      y: 140 + Math.random() * 1000,
      r: i % 2 === 0 ? 9 + Math.random() * 6 : 2.6 + Math.random() * 2.4,
      isCrystal: i % 2 === 0,
      vy: 24 + Math.random() * 24,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.6,
      alpha: 0.42 + Math.random() * 0.35,
    }));

    onImageReady(imgEl, () => { ready = true; });

    let animTime = 0;

    return {
      reset() { animTime = 0; },
      tick(dtSec) {
        if (!ready) return;
        animTime += dtSec;
        ctx.clearRect(0, 0, W, H);

        const scale = introZoomScale(animTime, 0.007);
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(scale, scale);
        ctx.translate(-W / 2, -H / 2);

        ctx.drawImage(imgEl, 0, 0, W, H);

        // 1. Expanding prism rings & soft golden shimmer STRICTLY inside upper emblem area (y: 245..725)
        ctx.save();
        ctx.beginPath();
        ctx.rect(115, 245, W - 230, 480);
        ctx.clip();
        ctx.globalCompositeOperation = 'screen';

        const coreAlpha = 0.14 + (Math.sin(animTime * 2.2) * 0.5 + 0.5) * 0.16;
        const gCore = ctx.createRadialGradient(CX, CY, 8, CX, CY, 195);
        gCore.addColorStop(0, `rgba(255, 250, 210, ${coreAlpha * 1.3})`);
        gCore.addColorStop(0.45, `rgba(255, 210, 90, ${coreAlpha})`);
        gCore.addColorStop(1, 'rgba(255, 210, 90, 0)');
        ctx.fillStyle = gCore;
        ctx.fillRect(115, 245, W - 230, 480);

        // Two slowly expanding concentric aura rings from center of star
        for (let i = 0; i < 2; i++) {
          const p = ((animTime * 0.34) + i * 0.5) % 1;
          const r = 35 + p * 175;
          const a = Math.sin(p * Math.PI) * 0.24;
          ctx.strokeStyle = `rgba(255, 245, 190, ${a})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(CX, CY, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Rotating soft rays behind center star
        ctx.translate(CX, CY);
        ctx.rotate(animTime * 0.22);
        for (let k = 0; k < 6; k++) {
          ctx.rotate(Math.PI / 3);
          const rayGrad = ctx.createLinearGradient(0, 0, 0, -210);
          rayGrad.addColorStop(0, 'rgba(255, 255, 220, 0.12)');
          rayGrad.addColorStop(1, 'rgba(255, 255, 220, 0)');
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(-18, 0);
          ctx.lineTo(18, 0);
          ctx.lineTo(42, -210);
          ctx.lineTo(-42, -210);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // 2. Outer margin snowflakes + twinkling golden stars (all lower card text & DA logo 100% untouched!)
        for (const f of sideFlakes) {
          f.y += f.vy * dtSec;
          f.rot += f.vrot * dtSec;
          if (f.y > 1140) f.y = 140;
          const fade = Math.min(1, (f.y - 140) / 80) * Math.min(1, (1140 - f.y) / 80);
          const a = f.alpha * fade;
          if (f.isCrystal) drawVectorSnowflake(ctx, f.x, f.y, f.r, f.rot, a);
          else {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
            ctx.fill();
          }
        }
        renderTwinkles(ctx, twinkles, animTime);

        ctx.restore();
      },
    };
  }

  function attachMotionByType(type, slideEl, imgEl) {
    if (type === 'cover26') return attachCover26Motion(slideEl, imgEl);
    if (type === 'campaigns') return attachCampaignsMotion(slideEl, imgEl);
    if (type === 'channels') return attachChannelsMotion(slideEl, imgEl);
    if (type === 'peak') return attachPeakDialMotion(slideEl, imgEl);
    if (type === 'finale') return attachFinaleMotion(slideEl, imgEl);
    return null;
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

    // Always mount instant crisp poster + 60fps Canvas fallback when `anim` is configured
    let imgEl = null;
    if (s.poster && (s.anim || !s.video)) {
      imgEl = document.createElement('img');
      imgEl.className = 'slide-media';
      imgEl.src = s.poster;
      imgEl.alt = s.title || `Слайд ${idx + 1}`;
      slideEl.appendChild(imgEl);
      if (s.anim) {
        const ctrl = attachMotionByType(s.anim, slideEl, imgEl);
        if (ctrl) motionControllers.set(idx, ctrl);
      }
    }

    if (s.video) {
      const video = document.createElement('video');
      video.className = 'slide-media';
      video.src = s.video;
      if (s.poster && !imgEl) video.poster = s.poster;
      video.muted = true;
      video.autoplay = idx === 0;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.loop = true;
      video.preload = idx <= 1 ? 'auto' : 'metadata';

      if (imgEl) {
        // Keep video hidden until it actually loads; zero blink when video is absent!
        video.style.position = 'absolute';
        video.style.inset = '0';
        video.style.opacity = '0';
        video.style.transition = 'opacity 0.25s ease';
        video.addEventListener('canplay', () => {
          video.style.opacity = '1';
          motionControllers.delete(idx);
          const c = slideEl.querySelector('canvas');
          if (c) c.remove();
          if (idx === currentIndex && !isPaused) {
            video.play().catch(() => {});
          }
        }, { once: true });
        video.addEventListener('error', () => {
          video.remove();
        }, { once: true });
      } else {
        video.addEventListener('error', () => {
          if (s.poster) {
            const fallbackImg = document.createElement('img');
            fallbackImg.className = 'slide-media';
            fallbackImg.src = s.poster;
            fallbackImg.alt = s.title || `Слайд ${idx + 1}`;
            slideEl.innerHTML = '';
            slideEl.appendChild(fallbackImg);
          }
        }, { once: true });
      }

      slideEl.appendChild(video);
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

  syncPauseIcon();
  syncSoundIcon();
  goToSlide(0);
  requestAnimationFrame(loop);
})();
