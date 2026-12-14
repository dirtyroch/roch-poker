'use strict';
// Table chat: cleaned text with links, emails and phone numbers masked. No word filter. Rate limited.
const MAX_LEN = 140;
const HISTORY = 60;
const EMOTES = ['thumbs', 'laugh', 'cry', 'angry', 'shocked', 'fire', 'money', 'gg', 'cool', 'think', 'clap', 'pibble'];
const RATE = { windowMs: 8000, max: 5, gapMs: 600 };

function clean(text) {
  let s = String(text == null ? '' : text).normalize('NFKC');
  s = s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, MAX_LEN).join('');
}
function mask(text) {
  return clean(text)
    .replace(/(https?:\/\/|www\.)\S+/gi, '***')
    .replace(/\S+@\S+\.\S+/g, '***')
    .replace(/\b[a-z0-9-]+\.(com|net|org|io|gg|co|me|tv|app|xyz|ly)\b\S*/gi, '***')
    .replace(/(?:\+?\d[\d\s().-]{6,}\d)/g, '***');
}
function makeLimiter(rate = RATE) {
  const seen = new Map();
  return {
    allow(id, now = Date.now()) {
      const arr = (seen.get(id) || []).filter(t => now - t < rate.windowMs);
      if ((arr.length && now - arr[arr.length - 1] < rate.gapMs) || arr.length >= rate.max) { seen.set(id, arr); return false; }
      arr.push(now); seen.set(id, arr); return true;
    },
    forget(id) { seen.delete(id); },
  };
}
module.exports = { MAX_LEN, HISTORY, EMOTES, RATE, clean, mask, makeLimiter };
