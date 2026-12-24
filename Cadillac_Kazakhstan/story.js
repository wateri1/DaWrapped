(() => {
  const data = window.CADILLAC_STORY_DATA;
  if (!data) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Видео на обложке: тихая пауза вне экрана и уважение reduced-motion (без музыки) */
  const heroVideo = document.getElementById('hero-video');
  if (heroVideo) {
    if (prefersReducedMotion) {
      heroVideo.pause();
    } else {
      heroVideo.play().catch(() => {});
    }

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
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
      obs.observe(heroVideo);
    }
  }

  /* 2. Помесячный цветной график пульса обращений (июнь – декабрь) */
  const barsHost = document.getElementById('pulse-bars');
  if (barsHost && Array.isArray(data.months) && data.months.length) {
    const maxVal = Math.max(...data.months.map((m) => m.value), 1);

    barsHost.innerHTML = data.months
      .map((m) => {
        const pct = Math.max(18, Math.round((m.value / maxVal) * 100));
        const formatted = m.value.toLocaleString('ru-RU');
        return `
          <div class="pulse-col">
            <span class="pulse-val">${formatted}</span>
            <div class="pulse-track">
              <div class="pulse-fill" style="height: ${pct}%; background-color: ${m.color};"></div>
            </div>
            <span class="pulse-month">${m.label}</span>
            <span class="pulse-note">${m.note}</span>
          </div>
        `;
      })
      .join('');
  }

  /* 3. Слот под реальные продажи автомобилей от Софы */
  const salesNumEl = document.getElementById('sales-num');
  const salesSubEl = document.getElementById('sales-sub');
  const salesDescEl = document.getElementById('sales-desc');

  if (typeof data.salesCount === 'number' && data.salesCount > 0) {
    if (salesNumEl) salesNumEl.textContent = data.salesCount.toLocaleString('ru-RU');
    if (salesSubEl) salesSubEl.textContent = data.salesLabel || 'выданных автомобилей Cadillac';
    if (salesDescEl) {
      salesDescEl.textContent =
        'За семь месяцев 6 773 обращения из Meta, Google и TikTok превратились в живые визиты в шоурумы и новые ключи в руках владельцев Cadillac по всему Казахстану.';
    }
  }
})();
