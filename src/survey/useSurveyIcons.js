import { useEffect } from 'react';

/* The Commission seal as the tab and home-screen icon, only while on /survey.
   index.html carries the main site's icons; these swap in and back out. */
const ICONS = {
  icon: '/survey/favicon.svg',
  'alternate icon': '/survey/favicon-32.png',
  'apple-touch-icon': '/survey/apple-touch-icon.png',
  'mask-icon': '/survey/favicon.svg',
};

export function useSurveyIcons() {
  useEffect(() => {
    const restore = [];
    Object.entries(ICONS).forEach(([rel, href]) => {
      const el = document.querySelector(`link[rel="${rel}"]`);
      if (el) {
        restore.push([el, el.getAttribute('href'), el.getAttribute('color')]);
        el.setAttribute('href', href);
        if (rel === 'mask-icon') el.setAttribute('color', '#0b2341');
      }
    });
    const added = [];
    const add = (attrs) => {
      const el = document.createElement('link');
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      document.head.appendChild(el);
      added.push(el);
    };
    add({ rel: 'icon', type: 'image/png', sizes: '32x32', href: '/survey/favicon-32.png' });
    add({ rel: 'icon', type: 'image/png', sizes: '16x16', href: '/survey/favicon-16.png' });
    add({ rel: 'manifest', href: '/survey/site.webmanifest' });
    return () => {
      added.forEach((el) => el.remove());
      restore.forEach(([el, href, color]) => {
        el.setAttribute('href', href);
        if (color !== null) el.setAttribute('color', color);
      });
    };
  }, []);
}
