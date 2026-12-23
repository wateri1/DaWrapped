(() => {
  const data = window.CADILLAC_V2_DATA;
  if (!data) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ===== 1. Видео на обложке: пауза вне экрана и уважение reduced-motion ===== */
  const heroVideo = document.getElementById('hero-video');

  if (heroVideo) {
    if (prefersReducedMotion) {
      heroVideo.pause();
    } else {
      heroVideo.play().catch(() => {});
    }

    if ('IntersectionObserver' in window) {
      const videoObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) {
              heroVideo.pause();
            } else if (!prefersReducedMotion) {
              heroVideo.play().catch(() => {});
            }
          });
        },
        { threshold: 0.15 }
      );
      videoObserver.observe(heroVideo);
    }
  }

  /* ===== 2. Интерактивная хроника (5 глав 2026 года) ===== */
  const tabs = Array.from(document.querySelectorAll('.chapter-tab'));
  const titleEl = document.getElementById('chapter-title');
  const metricEl = document.getElementById('chapter-metric');
  const textEl = document.getElementById('chapter-text');
  const nextChapterBtn = document.getElementById('btn-next-chapter');

  let activeChapter = 1; // Стартуем с рекордного июля

  function renderChapter(index) {
    const item = data.chapters[index];
    if (!item) return;
    activeChapter = index;

    if (titleEl) titleEl.textContent = item.title;
    if (metricEl) metricEl.textContent = item.metric;
    if (textEl) textEl.textContent = item.text;

    tabs.forEach((tab, idx) => {
      const selected = idx === index;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', String(selected));
    });
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const idx = Number(tab.dataset.chapter);
      if (!Number.isNaN(idx)) renderChapter(idx);
    });
  });

  if (nextChapterBtn) {
    nextChapterBtn.addEventListener('click', () => {
      renderChapter((activeChapter + 1) % data.chapters.length);
    });
  }

  renderChapter(activeChapter);

  /* ===== 3. Переключатель Ч/Б и цвета в галерее + тап на мобильном ===== */
  const collageEl = document.getElementById('editorial-collage');
  const modeButtons = Array.from(document.querySelectorAll('.seg-option'));

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.colorMode;
      const isColorAll = mode === 'color';
      if (collageEl) collageEl.classList.toggle('is-color-all', isColorAll);

      modeButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });

  document.querySelectorAll('.collage-item').forEach((card) => {
    card.addEventListener('click', () => {
      card.classList.toggle('is-revealed');
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        card.classList.toggle('is-revealed');
      }
    });
  });

  document.querySelectorAll('.interactive-color').forEach((img) => {
    img.addEventListener('click', () => {
      img.classList.toggle('is-color');
    });
  });

  /* ===== 4. Слот под реальные продажи автомобилей от Софы ===== */
  const salesNumEl = document.getElementById('sales-num');
  const salesSubEl = document.getElementById('sales-sub');
  const salesDescEl = document.getElementById('sales-desc');

  if (typeof data.salesCount === 'number' && data.salesCount > 0) {
    if (salesNumEl) salesNumEl.textContent = String(data.salesCount);
    if (salesSubEl) salesSubEl.textContent = data.salesLabel || 'выданных автомобилей Cadillac';
    if (salesDescEl) {
      salesDescEl.textContent =
        'За семь месяцев 6 773 обращения из Meta, Google и TikTok превратились в живые визиты в шоурумы и новые ключи в руках владельцев Cadillac по всему Казахстану.';
    }
  }

  /* ===== 5. Тихий фоновый звук (включается только по клику пользователя) ===== */
  const audioBtn = document.getElementById('btn-audio');
  const audioLabel = document.getElementById('audio-label');
  let audioCtx = null;
  let audioTimer = null;
  let isPlaying = false;
  let chordStep = 0;

  const CHORDS = [
    [146.83, 220.0, 261.63, 329.63],
    [130.81, 196.0, 246.94, 293.66],
    [116.54, 174.61, 220.0, 261.63],
    [174.61, 220.0, 261.63, 329.63]
  ];

  function playSoftChord() {
    if (!audioCtx || !isPlaying) return;
    const now = audioCtx.currentTime;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(560, now);
    filter.connect(audioCtx.destination);

    CHORDS[chordStep % CHORDS.length].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      gain.gain.setValueAtTime(0.0001, now + i * 0.05);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.025 : 0.012, now + 0.9 + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now + i * 0.05);
      osc.stop(now + 3.9);
    });

    chordStep += 1;
  }

  if (audioBtn) {
    audioBtn.addEventListener('click', () => {
      isPlaying = !isPlaying;
      audioBtn.classList.toggle('is-playing', isPlaying);
      audioBtn.setAttribute('aria-pressed', String(isPlaying));
      if (audioLabel) audioLabel.textContent = isPlaying ? 'Звук вкл.' : 'Звук';

      if (isPlaying) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!audioCtx && Ctx) audioCtx = new Ctx();
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }
        playSoftChord();
        clearInterval(audioTimer);
        audioTimer = setInterval(playSoftChord, 3600);
      } else {
        clearInterval(audioTimer);
        audioTimer = null;
      }
    });
  }

  /* ===== 6. Копирование ссылки ===== */
  const copyBtn = document.getElementById('btn-copy-link');
  const toastEl = document.getElementById('copy-toast');
  let toastTimer = null;

  if (copyBtn && toastEl) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        toastEl.textContent = 'Ссылка скопирована.';
      } catch {
        toastEl.textContent = 'Скопируйте адрес из строки браузера.';
      }
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.textContent = '';
      }, 2800);
    });
  }
})();
