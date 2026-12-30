// Mosaic · 彩砖自绘下拉菜单（.select-trigger / .select-menu）
import { OPTION_COLOR } from '../shared/util.js';
import { $, $$ } from './core.js';

const selectControls = new Map();

let openSelectControl = null;

function onDocPointerDown(e) {
  if (!openSelectControl) return;
  const c = openSelectControl;
  if (c.menu.contains(e.target) || c.trigger.contains(e.target)) return;
  c.close();
}

function closeMosaicSelects() {
  if (openSelectControl) openSelectControl.close();
}

function syncMosaicSelect(id) {
  const c = selectControls.get(id);
  if (c) c.sync();
}

function initMosaicSelects() {
  $$('select.input').forEach((select) => {
    const label = document.querySelector(`label[for="${select.id}"]`);
    const wrap = document.createElement('div');
    wrap.className = 'select';
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'select-trigger';
    trigger.id = select.id + '-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', select.id + '-menu');
    trigger.innerHTML = '<span class="select-swatch" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'
      + `<span class="select-value" id="${select.id}-value"></span>`
      + '<span class="select-caret" aria-hidden="true"><svg width="12" height="8" viewBox="0 0 12 8" fill="none"><path d="M1 1.5l5 5 5-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
    wrap.appendChild(trigger);

    const menu = document.createElement('div');
    menu.className = 'select-menu';
    menu.id = select.id + '-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    document.body.appendChild(menu);

    select.classList.add('select-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    if (label) label.htmlFor = trigger.id;

    // 带 data-no-option-swatch 的下拉（如「重复」）只给触发器留砖块，选项行不放色块
    const optionSwatch = select.dataset.noOptionSwatch === 'true'
      ? ''
      : '<span class="select-swatch" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

    const options = Array.from(select.options).map((opt) => {
      const el = document.createElement('div');
      el.className = 'select-option';
      el.id = `${select.id}-opt-${opt.value}`;
      el.setAttribute('role', 'option');
      el.dataset.value = opt.value;
      el.style.setProperty('--opt', OPTION_COLOR[opt.value] || '#a8b0bf');
      el.innerHTML = optionSwatch
        + '<span class="select-option-label"></span>'
        + '<span class="select-option-check" aria-hidden="true">✓</span>';
      el.querySelector('.select-option-label').textContent = opt.textContent;
      menu.appendChild(el);
      return el;
    });

    const control = { select, trigger, menu, options, activeIndex: -1 };

    control.sync = () => {
      const opts = Array.from(select.options);
      let idx = opts.findIndex((o) => o.value === select.value);
      if (idx < 0) { idx = 0; select.value = opts[0] ? opts[0].value : ''; }
      const opt = opts[idx];
      trigger.querySelector('.select-value').textContent = opt ? opt.textContent : '';
      trigger.querySelector('.select-swatch').style.setProperty('--opt', OPTION_COLOR[opt ? opt.value : ''] || '#a8b0bf');
      options.forEach((el, i) => el.setAttribute('aria-selected', String(i === idx)));
    };

    control.setActive = (i) => {
      if (!options.length) return;
      control.activeIndex = (i + options.length) % options.length;
      options.forEach((el, k) => el.classList.toggle('is-active', k === control.activeIndex));
      trigger.setAttribute('aria-activedescendant', options[control.activeIndex].id);
    };

    control.position = () => {
      const r = trigger.getBoundingClientRect();
      const mh = menu.offsetHeight;
      const mw = menu.offsetWidth;
      menu.style.minWidth = Math.round(r.width) + 'px';
      const below = window.innerHeight - r.bottom - 10 >= mh || r.top - 10 < mh;
      const top = below ? r.bottom + 6 : r.top - mh - 6;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - mw - 8));
      menu.style.left = Math.round(left) + 'px';
      menu.style.top = Math.round(Math.max(8, top)) + 'px';
    };

    control.onScroll = (e) => {
      if (menu.hidden || menu.contains(e.target)) return;
      control.position();
    };

    control.close = (focusTrigger) => {
      if (menu.hidden) return;
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      trigger.removeAttribute('aria-activedescendant');
      options.forEach((el) => el.classList.remove('is-active'));
      control.activeIndex = -1;
      if (openSelectControl === control) openSelectControl = null;
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      window.removeEventListener('resize', control.position);
      window.removeEventListener('scroll', control.onScroll, true);
      if (focusTrigger) trigger.focus();
    };

    control.open = () => {
      if (openSelectControl && openSelectControl !== control) openSelectControl.close();
      control.sync();
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      control.position();
      const opts = Array.from(select.options);
      control.setActive(Math.max(0, opts.findIndex((o) => o.value === select.value)));
      openSelectControl = control;
      document.addEventListener('pointerdown', onDocPointerDown, true);
      window.addEventListener('resize', control.position);
      window.addEventListener('scroll', control.onScroll, true);
    };

    control.choose = (value) => {
      if (select.value !== value) {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      control.sync();
      control.close(true);
    };

    trigger.addEventListener('click', () => {
      if (menu.hidden) control.open(); else control.close();
    });

    trigger.addEventListener('keydown', (e) => {
      const isOpen = !menu.hidden;
      const count = options.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!isOpen) { control.open(); return; }
        control.setActive(control.activeIndex + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Home' || e.key === 'End') {
        if (!isOpen) return;
        e.preventDefault();
        control.setActive(e.key === 'Home' ? 0 : count - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!isOpen) { control.open(); return; }
        const el = options[control.activeIndex];
        if (el) control.choose(el.dataset.value);
      } else if (e.key === 'Escape') {
        if (!isOpen) return;
        e.preventDefault();
        control.close(true);
      } else if (e.key === 'Tab') {
        if (isOpen) control.close();
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ch = e.key.toLowerCase();
        for (let n = 1; n <= count; n++) {
          const i = (Math.max(control.activeIndex, 0) + n) % count;
          if (options[i].textContent.trim().toLowerCase().startsWith(ch)) {
            if (!isOpen) control.open();
            control.setActive(i);
            break;
          }
        }
      }
    });

    options.forEach((el, i) => {
      el.addEventListener('mouseenter', () => { if (!menu.hidden) control.setActive(i); });
      el.addEventListener('mousedown', (e) => e.preventDefault());
      el.addEventListener('click', () => control.choose(el.dataset.value));
    });

    control.sync();
    selectControls.set(select.id, control);
  });
}

export { selectControls, openSelectControl, onDocPointerDown, closeMosaicSelects, syncMosaicSelect, initMosaicSelects };
