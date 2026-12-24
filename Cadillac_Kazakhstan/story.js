(() => {
  const data = window.CADILLAC_BOOK_DATA;
  if (!data) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Тихое видео шоурума в финале: пауза вне экрана и при reduced-motion */
  const wishesVideo = document.getElementById('wishes-video');
  if (wishesVideo) {
    if (prefersReducedMotion) {
      wishesVideo.pause();
    } else {
      wishesVideo.play().catch(() => {});
    }

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) {
              wishesVideo.pause();
            } else if (!prefersReducedMotion) {
              wishesVideo.play().catch(() => {});
            }
          });
        },
        { threshold: 0.15 }
      );
      obs.observe(wishesVideo);
    }
  }

  /* 2. Архитектурный график динамики 7 месяцев (один золотой столбик на пике июля) */
  const barsHost = document.getElementById('arch-bars');
  if (barsHost && Array.isArray(data.months) && data.months.length) {
    const maxVal = Math.max(...data.months.map((m) => m.value), 1);

    barsHost.innerHTML = data.months
      .map((m) => {
        const pct = Math.max(18, Math.round((m.value / maxVal) * 100));
        const formatted = m.value.toLocaleString('ru-RU');
        const shortLbl = m.short || m.label.slice(0, 3);
        return `
          <div class="arch-col${m.peak ? ' is-peak' : ''}">
            <span class="arch-val">${formatted}</span>
            <div class="arch-track">
              <div class="arch-fill" style="height: ${pct}%;"></div>
            </div>
            <span class="arch-month arch-month-full">${m.label}</span>
            <span class="arch-month arch-month-short" aria-hidden="true">${shortLbl}</span>
          </div>
        `;
      })
      .join('');
  }

  /* 2b. Подсветка активной главы в мобильной ленте при скролле */
  const ribbonLinks = Array.from(document.querySelectorAll('.mobile-ribbon a[data-section]'));
  if (ribbonLinks.length && 'IntersectionObserver' in window) {
    ribbonLinks[0].classList.add('is-active');
    const linkById = new Map(ribbonLinks.map((a) => [a.dataset.section, a]));
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        if (window.scrollY < 40) return;
        const visible = entries.find((entry) => entry.isIntersecting);
        if (!visible) return;
        const activeLink = linkById.get(visible.target.id);
        if (!activeLink) return;
        ribbonLinks.forEach((a) => a.classList.toggle('is-active', a === activeLink));
        activeLink.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: 0.01 }
    );

    ribbonLinks.forEach((a) => {
      const target = document.getElementById(a.dataset.section);
      if (target) sectionObserver.observe(target);
    });
  }

  /* 3. Просмотр исходного рекламного креатива по клику из каталога */
  const dialog = document.getElementById('creative-dialog');
  const dialogImg = document.getElementById('dialog-img');
  const dialogTitle = document.getElementById('dialog-title');
  const dialogCaption = document.getElementById('dialog-caption');
  const dialogClose = document.getElementById('dialog-close');

  document.querySelectorAll('.catalog-row').forEach((row) => {
    row.addEventListener('click', () => {
      if (!dialog || typeof dialog.showModal !== 'function') return;
      if (dialogImg) {
        dialogImg.src = row.dataset.img || '';
        dialogImg.alt = row.dataset.title || '';
      }
      if (dialogTitle) dialogTitle.textContent = row.dataset.title || '';
      if (dialogCaption) dialogCaption.textContent = row.dataset.caption || '';
      dialog.showModal();
    });
  });

  if (dialogClose && dialog) {
    dialogClose.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
  }

  /* 4. Слот под реальные продажи автомобилей от Софы */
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
