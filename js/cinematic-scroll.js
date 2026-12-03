/* Cari Umrah x Umrah Provider — CU-MK-004 V002
   Framework-free scroll-driven cinematic video & narrative chapter engine */

export function initCinematicScroll() {
  const section = document.querySelector('.cinematic-scroll');
  const sticky = document.querySelector('.cinematic-sticky');
  const video = document.getElementById('cinematic-video');
  const progressBar = document.getElementById('cinematic-progress-bar');
  const scrollCue = document.getElementById('scroll-cue');
  const chapters = Array.from(document.querySelectorAll('.chapter'));

  if (!section || !sticky || chapters.length === 0) return;

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isReducedMotion = reducedMotionQuery.matches;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  let sectionStart = 0;
  let scrollDistance = 1;
  let targetProgress = 0;
  let visualProgress = 0;
  let activeChapterIdx = 0;
  let isInView = true;
  let rafId = null;

  // Video state
  let metadataLoaded = false;
  let playableDuration = 0;
  let pendingSeekTime = null;
  let videoFailed = false;
  const SEEK_THRESHOLD = 1 / 48; // ~half frame at 24fps

  function updateGeometry() {
    const rect = section.getBoundingClientRect();
    sectionStart = rect.top + window.scrollY;
    scrollDistance = Math.max(1, section.offsetHeight - sticky.offsetHeight);
  }

  function getChapterIndex(progress) {
    if (progress < 0.22) return 0;
    if (progress < 0.47) return 1;
    if (progress < 0.72) return 2;
    return 3;
  }

  function applyChapter(idx) {
    if (idx === activeChapterIdx) return;
    activeChapterIdx = idx;
    chapters.forEach((el, i) => {
      const active = i === idx;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
  }

  function requestSeek(time) {
    if (!video || videoFailed || !metadataLoaded || playableDuration <= 0 || isReducedMotion) {
      return;
    }
    const clamped = clamp(time, 0, Math.max(0, playableDuration - 0.02));
    if (video.seeking) {
      pendingSeekTime = clamped;
      return;
    }
    if (Math.abs(clamped - video.currentTime) <= SEEK_THRESHOLD) {
      return;
    }
    pendingSeekTime = null;
    try {
      video.currentTime = clamped;
    } catch (_) {
      // Ignore transient seek errors before full buffer readiness
    }
  }

  function updateUI(progress) {
    if (progressBar) {
      progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }
    if (scrollCue) {
      scrollCue.classList.toggle('is-hidden', progress > 0.03);
    }
    applyChapter(getChapterIndex(progress));
  }

  function tick() {
    rafId = null;
    const diff = targetProgress - visualProgress;
    if (Math.abs(diff) < 0.0004) {
      visualProgress = targetProgress;
    } else {
      visualProgress = lerp(visualProgress, targetProgress, 0.16);
    }

    updateUI(visualProgress);

    if (metadataLoaded && playableDuration > 0 && isInView && !isReducedMotion) {
      requestSeek(visualProgress * playableDuration);
    }

    if (Math.abs(targetProgress - visualProgress) >= 0.0004 && isInView && !isReducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function scheduleTick() {
    if (rafId !== null || isReducedMotion) return;
    rafId = window.requestAnimationFrame(tick);
  }

  function onScroll() {
    if (isReducedMotion) return;
    targetProgress = clamp((window.scrollY - sectionStart) / scrollDistance, 0, 1);
    scheduleTick();
  }

  function loadResponsiveVideo() {
    if (!video || isReducedMotion) return;
    const isMobileViewport = window.matchMedia('(max-width: 768px)').matches;
    const saveData = Boolean(navigator.connection && navigator.connection.saveData);
    const chosenSrc =
      isMobileViewport || saveData
        ? video.dataset.srcMobile
        : video.dataset.srcDesktop;

    if (!chosenSrc || video.getAttribute('src') === chosenSrc) return;

    video.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        playableDuration = video.duration;
        metadataLoaded = true;
        try {
          video.pause();
        } catch (_) {}
        onScroll();
        requestSeek(targetProgress * playableDuration);
      }
    });

    const markReady = () => {
      if (!videoFailed) {
        video.classList.add('is-ready');
      }
    };

    video.addEventListener('loadeddata', markReady, { once: true });
    video.addEventListener('canplay', markReady, { once: true });

    video.addEventListener('seeked', () => {
      if (pendingSeekTime !== null && !video.seeking) {
        const next = pendingSeekTime;
        pendingSeekTime = null;
        if (Math.abs(next - video.currentTime) > SEEK_THRESHOLD) {
          requestSeek(next);
        }
      }
    });

    video.addEventListener('error', () => {
      videoFailed = true;
      video.classList.remove('is-ready');
    });

    video.src = chosenSrc;
    video.load();
  }

  // Suspend work outside hero viewport
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          isInView = entry.isIntersecting;
          if (isInView && !isReducedMotion) {
            onScroll();
          }
        });
      },
      { rootMargin: '120px 0px' }
    );
    observer.observe(section);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener(
    'resize',
    () => {
      updateGeometry();
      onScroll();
    },
    { passive: true }
  );

  reducedMotionQuery.addEventListener('change', (e) => {
    isReducedMotion = e.matches;
    if (isReducedMotion) {
      applyChapter(0);
      if (progressBar) progressBar.style.transform = 'scaleX(0)';
    } else {
      updateGeometry();
      loadResponsiveVideo();
      onScroll();
    }
  });

  // Initial setup
  updateGeometry();
  if (!isReducedMotion) {
    loadResponsiveVideo();
    targetProgress = clamp((window.scrollY - sectionStart) / scrollDistance, 0, 1);
    visualProgress = targetProgress;
    updateUI(visualProgress);
  } else {
    applyChapter(0);
  }

  // Read-only diagnostic hook for automated QA
  window.__CU_CINEMATIC__ = {
    getState: () => ({
      progress: Number(visualProgress.toFixed(4)),
      targetProgress: Number(targetProgress.toFixed(4)),
      activeChapter: activeChapterIdx,
      currentTime: video ? Number(video.currentTime.toFixed(3)) : 0,
      duration: Number(playableDuration.toFixed(3)),
      ready: Boolean(video && video.classList.contains('is-ready')),
      failed: videoFailed,
      reducedMotion: isReducedMotion,
      src: video ? video.getAttribute('src') : null
    })
  };
}
