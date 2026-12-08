/* The player name a visitor files under, kept on this device only. */
const KEY = 'survey.agent';
export const AGENT_RE = /^[A-Za-z0-9_]{3,16}$/;

export function loadAgent() {
  try {
    return window.localStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
}

export function saveAgent(name) {
  try {
    if (name) window.localStorage.setItem(KEY, name);
  } catch {
    /* private mode: fine, it just is not remembered */
  }
}
