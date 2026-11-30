// Görünüm tercihleri (cihaz başına saklanır)
const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 900;

export const prefs = {
  /** 'full' | 'lite' | 'off' */
  get fx() { return localStorage.getItem('vs_fx') || (mobile ? 'lite' : 'full'); },
  set fx(v) { localStorage.setItem('vs_fx', v); },
  get sound() { return (localStorage.getItem('vs_sound') ?? (mobile ? '0' : '1')) === '1'; },
  set sound(v) { localStorage.setItem('vs_sound', v ? '1' : '0'); },
  get intro() { return (localStorage.getItem('vs_intro') ?? '1') === '1'; },
  set intro(v) { localStorage.setItem('vs_intro', v ? '1' : '0'); },
  mobile,
};
