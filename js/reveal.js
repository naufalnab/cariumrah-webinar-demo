/* Cari Umrah x Umrah Provider — CU-MK-004 V002
   Progressive-enhancement IntersectionObserver reveal */

export function initReveal() {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const targets = Array.from(document.querySelectorAll('[data-reveal]'));

  if (prefersReduced || !('IntersectionObserver' in window) || targets.length === 0) {
    return;
  }

  document.documentElement.classList.add('js-reveal');

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        obs.unobserve(entry.target);
      });
    },
    {
      threshold: 0.12,
      rootMargin: '0px 0px -36px 0px'
    }
  );

  targets.forEach((el, idx) => {
    const delay = el.dataset.revealDelay ?? String((idx % 4) * 70);
    el.style.setProperty('--reveal-delay', `${delay}ms`);
    observer.observe(el);
  });
}
