/* Cari Umrah x Umrah Provider — CU-MK-004 V002
   Application entry point: header scroll state, mobile navigation, and modules */

import { initCinematicScroll } from './cinematic-scroll.js';
import { initReveal } from './reveal.js';
import { initRegistrationDemo } from './registration-demo.js';

import { initRegistration } from './registration.js';

function initNavigation() {
  const header = document.getElementById('site-header');
  const toggle = document.getElementById('nav-toggle');
  const menu = document.getElementById('mobile-menu');
  const closeBtn = document.getElementById('mobile-menu-close');

  const updateHeader = () => {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 40);
  };

  window.addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();

  if (!toggle || !menu || !closeBtn) return;

  const openMenu = () => {
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    closeBtn.focus();
  };

  const closeMenu = (restoreFocus = false) => {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) toggle.focus();
  };

  toggle.addEventListener('click', openMenu);
  closeBtn.addEventListener('click', () => closeMenu(true));

  menu.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => closeMenu(false));
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      closeMenu(true);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initCinematicScroll();
  initReveal();
  initRegistrationDemo();
  void initRegistration();
});
