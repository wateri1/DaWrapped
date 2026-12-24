(() => {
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

  /* 2. Подсветка активной главы в мобильной ленте при скролле */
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
})();
