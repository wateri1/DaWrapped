(() => {
  const data = window.CADILLAC_DATA;
  if (!data) return;

  const gateEl = document.getElementById('entry-gate');
  const openBtn = document.getElementById('open-edition-btn');
  const audioBtn = document.getElementById('btn-audio');
  const audioLabel = document.getElementById('audio-label');
  const heroVideo = document.getElementById('hero-video');
  const saluteBtn = document.getElementById('btn-salute');

  // ===== Subtle Luxury Neoclassical Synth + Gold Sparkle Cascade =====
  let audioCtx = null;
  let musicPlaying = false;
  let padTimer = null;
  let stepIdx = 0;

  // Warm D-minor / Fmaj9 neoclassical ambient chord progression
  const CHORDS = [
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [116.54, 174.61, 220.0, 261.63], // Bbmaj9
    [174.61, 261.63, 329.63, 392.0], // Fmaj9
    [130.81, 196.0, 246.94, 293.66], // C6/9
  ];

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playWarmChord() {
    if (!audioCtx || !musicPlaying) return;
    const now = audioCtx.currentTime;
    const notes = CHORDS[stepIdx % CHORDS.length];

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    filter.connect(audioCtx.destination);

    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.0001, now + i * 0.06);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.032 : 0.015, now + 0.8 + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now + i * 0.06);
      osc.stop(now + 3.7);
    });

    stepIdx += 1;
  }

  function toggleMusic(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !musicPlaying;
    musicPlaying = next;
    audioBtn.classList.toggle('is-playing', musicPlaying);
    audioLabel.textContent = musicPlaying ? 'Звук вкл.' : 'Звук';
    if (musicPlaying) {
      ensureAudio();
      playWarmChord();
      clearInterval(padTimer);
      padTimer = setInterval(playWarmChord, 3400);
    } else {
      clearInterval(padTimer);
      padTimer = null;
    }
  }

  function playGoldChime() {
    if (!musicPlaying) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1318.5].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.035, now + idx * 0.08 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 1.25);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 1.3);
    });
  }

  // ===== Champagne Gold Ambient Dust + Celebration Spark Cascade =====
  const canvas = document.getElementById('gold-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  let W = 0;
  let H = 0;
  let sparks = [];

  function resizeCanvas() {
    if (!canvas) return;
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const dust = Array.from({ length: 34 }, () => ({
    x: Math.random() * (W || 400),
    y: Math.random() * (H || 800),
    r: 0.9 + Math.random() * 1.9,
    vy: -0.15 - Math.random() * 0.35,
    vx: (Math.random() - 0.5) * 0.2,
    a: 0.16 + Math.random() * 0.4,
    phase: Math.random() * Math.PI * 2,
  }));

  function fireGoldSalute() {
    const palette = ['#fff6db', '#f5dfb0', '#d4af64', '#ffd984', '#e8e8ec'];
    for (let i = 0; i < 110; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.35;
      const spd = 4.5 + Math.random() * 8.5;
      sparks.push({
        x: W * 0.5 + (Math.random() - 0.5) * Math.min(W * 0.4, 220),
        y: H * 0.72,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.5,
        g: 0.13 + Math.random() * 0.06,
        r: 1.5 + Math.random() * 2.8,
        color: palette[i % palette.length],
        life: 1,
      });
    }
    playGoldChime();
  }

  function renderCanvas(t) {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    const sec = t / 1000;

    for (const p of dust) {
      p.y += p.vy;
      p.x += p.vx + Math.sin(sec * 0.9 + p.phase) * 0.15;
      if (p.y < -10) {
        p.y = H + 10;
        p.x = Math.random() * W;
      }
      if (p.x < -10) p.x = W + 10;
      if (p.x > W + 10) p.x = -10;
      const flicker = 0.65 + Math.sin(sec * 2 + p.phase) * 0.35;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(232, 200, 128, ${p.a * flicker})`;
      ctx.fill();
    }

    if (sparks.length > 0) {
      sparks = sparks.filter((s) => s.life > 0.02 && s.y < H + 30);
      for (const s of sparks) {
        s.vy += s.g;
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.99;
        s.life -= 0.008;
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 8;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    requestAnimationFrame(renderCanvas);
  }
  requestAnimationFrame(renderCanvas);

  // ===== Opening Ritual =====
  openBtn.addEventListener('click', () => {
    gateEl.classList.add('is-opened');
    document.body.classList.remove('is-locked');
    toggleMusic(true);
    if (heroVideo) {
      heroVideo.play().catch(() => {});
    }
    animateCounters();
  });

  audioBtn.addEventListener('click', () => toggleMusic());

  // ===== Count-up Hero KPIs =====
  function animateCounters() {
    const nodes = document.querySelectorAll('[data-count-target]');
    nodes.forEach((el) => {
      const target = Number(el.dataset.countTarget || 0);
      const duration = 1450;
      const start = performance.now();
      function step(now) {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const cur = Math.round(target * eased);
        el.textContent = cur.toLocaleString('ru-RU');
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  // ===== Sales Vault Binding (ready for Sofa's final number) =====
  const salesNumEl = document.getElementById('sales-vault-num');
  const salesSubEl = document.getElementById('sales-vault-sub');
  if (data.salesCount !== null && data.salesCount !== undefined) {
    salesNumEl.textContent = `${data.salesCount}`;
    salesSubEl.textContent = data.salesLabel || 'выданных Cadillac при поддержке рекламы';
  } else {
    salesNumEl.textContent = '2026';
    salesSubEl.textContent = 'Дополним точным числом выданных авто от отдела продаж перед отправкой';
  }

  // Interactive metallic sheen on Black Card
  const blackCard = document.getElementById('black-card');
  if (blackCard) {
    blackCard.addEventListener('pointermove', (e) => {
      const rect = blackCard.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      blackCard.style.setProperty('--mx', `${x.toFixed(1)}%`);
      blackCard.style.setProperty('--my', `${y.toFixed(1)}%`);
    });
  }

  // ===== Real Meta Creatives Showcase =====
  const stageImg = document.getElementById('creative-stage-img');
  const stageTag = document.getElementById('creative-stat-tag');
  const stageTitle = document.getElementById('creative-stage-title');
  const stageDesc = document.getElementById('creative-stage-desc');
  const listEl = document.getElementById('creatives-list');

  function selectCreative(idx) {
    const item = data.creatives[idx];
    if (!item) return;
    stageImg.style.opacity = '0.25';
    setTimeout(() => {
      stageImg.src = item.img;
      stageImg.alt = item.title;
      stageTag.textContent = item.tag;
      stageTitle.textContent = item.title;
      stageDesc.textContent = item.desc;
      stageImg.style.opacity = '1';
    }, 120);

    listEl.querySelectorAll('.creative-item').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === idx);
    });
  }

  data.creatives.forEach((c, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'creative-item';
    btn.innerHTML = `
      <div>
        <div class="creative-item-name">${c.title}</div>
        <div class="creative-item-sub">${c.subtitle}</div>
      </div>
      <div class="creative-item-metric">${c.shortStat}</div>
    `;
    btn.addEventListener('click', () => selectCreative(idx));
    listEl.appendChild(btn);
  });
  selectCreative(0);

  // ===== 7-Month Interactive Chronograph =====
  const chronoBars = document.getElementById('chrono-bars');
  const chronoMonth = document.getElementById('chrono-detail-month');
  const chronoImp = document.getElementById('chrono-detail-imp');
  const chronoClicks = document.getElementById('chrono-detail-clicks');
  const chronoInq = document.getElementById('chrono-detail-inq');

  const maxConv = Math.max(...data.months.map((m) => m.inquiries));

  function selectMonth(idx) {
    const m = data.months[idx];
    if (!m) return;
    chronoMonth.textContent = m.fullName;
    chronoImp.textContent = m.impressions.toLocaleString('ru-RU');
    chronoClicks.textContent = m.clicks.toLocaleString('ru-RU');
    chronoInq.textContent = m.inquiries.toLocaleString('ru-RU');
    chronoBars.querySelectorAll('.chrono-col').forEach((col, i) => {
      col.classList.toggle('is-selected', i === idx);
    });
  }

  data.months.forEach((m, idx) => {
    const pct = Math.max(18, Math.round((m.inquiries / maxConv) * 100));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chrono-col${m.isPeak ? ' is-peak' : ''}`;
    btn.innerHTML = `
      <span class="chrono-val">${m.inquiries.toLocaleString('ru-RU')}</span>
      <span class="chrono-bar-track">
        <span class="chrono-bar-fill" style="height:${pct}%"></span>
      </span>
      <span class="chrono-lbl">${m.shortName}</span>
    `;
    btn.addEventListener('click', () => selectMonth(idx));
    chronoBars.appendChild(btn);
  });
  const peakIdx = Math.max(0, data.months.findIndex((m) => m.isPeak));
  selectMonth(peakIdx);

  // ===== Scroll Reveal =====
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.14 },
  );
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // ===== Finale Salute =====
  if (saluteBtn) {
    saluteBtn.addEventListener('click', fireGoldSalute);
  }
})();
