(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const gallery = $('#gallery');
  const meter = $('.meter span');
  const status = $('#gallery-status');
  const [prev, next] = document.querySelectorAll('.shifts .step');
  const tabs = [...document.querySelectorAll('[data-group]')];
  const dialog = $('#character');
  const stage = $('#character canvas');
  const bubble = $('#character .bubble');
  const moves = $('#character .moves');
  const [hax, enemies, bosses] = window.HAKCD_ROSTER;
  const featured = [hax[6], bosses[3], enemies[1], bosses[4], bosses[1], enemies[4], hax[2], bosses[0]];
  const groups = { featured, 0: hax, 1: enemies, 2: bosses };
  const tones = ['#ff368b', '#42e7ff', '#ff953a', '#c25bff', '#46f6ba', '#ff556a', '#f5cb4a', '#7994ff'];
  const still = () => document.documentElement.classList.contains('still');
  const sheets = new Map();
  const decoded = new WeakSet();
  let cards = [];
  let selected = 0;
  let actor = null;
  let timer;
  let onScreen = true;
  let groupName = '';

  function sprite(canvas, data, index) {
    const pose = data.poses[index];
    if (!sheets.has(pose.src)) {
      const sheet = new Image();
      sheet.addEventListener('load', async () => {
        if (sheet.decode) await sheet.decode().catch(() => {});
        decoded.add(sheet);
        animate();
      }, { once: true });
      sheet.src = pose.src;
      sheets.set(pose.src, sheet);
    }
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const frame = still() && index ? Math.floor(pose.frames.length / 2) : 0;
    return { ctx, pose, data, frame, painted: -1, due: 0, sheet: sheets.get(pose.src) };
  }

  function draw(item, now) {
    const { ctx, pose, data, sheet } = item;
    if (!decoded.has(sheet) || !sheet.naturalWidth) return Infinity;
    if (!item.due || still()) {
      item.due = now + pose.ms[item.frame];
    } else if (now >= item.due) {
      item.frame = (item.frame + 1) % pose.frames.length;
      item.due = now + pose.ms[item.frame];
      if (!item.frame && ['HIT', 'TELL', 'TAUNT'].includes(pose.label)) item.due += 420;
    }
    if (item.painted !== item.frame) {
      const [x, y, dx, dy] = pose.frames[item.frame];
      const [bx, by, bw, bh] = pose.box;
      const [cw, ch] = data.cell;
      const { width, height } = ctx.canvas;
      const big = ctx.canvas === stage;
      const fit = big ? (pose.bubble ? 0.67 : 0.86) : 0.91;
      const scale = Math.min(width * (big ? 0.73 : 0.91) / bw, height * fit / bh);
      const left = Math.round(width / 2 - (bx + bw / 2 - dx) * scale);
      const floor = big ? height * 0.93 : (height + bh * scale) / 2;
      const top = Math.round(floor - (by + bh - dy) * scale);
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(sheet, x, y, cw, ch, left, top, Math.round(cw * scale), Math.round(ch * scale));
      item.painted = item.frame;
    }
    return item.due;
  }

  function animate() {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = performance.now();
    let due = Infinity;
    if (dialog.open && actor) {
      due = draw(actor, now);
    } else if (!document.body.classList.contains('open')) {
      for (const card of cards) {
        if (card.painted === -1 || (card.visible && onScreen)) due = Math.min(due, draw(card, now));
      }
    }
    if (!still() && Number.isFinite(due)) timer = setTimeout(animate, Math.max(8, Math.ceil(due - now)));
  }

  function update() {
    const full = gallery.scrollWidth;
    const width = gallery.clientWidth;
    if (!width || !cards.length) return;
    const left = Math.max(0, Math.min(full - width, gallery.scrollLeft));
    prev.disabled = left <= 1;
    next.disabled = full - left - width <= 1;
    meter.style.width = (100 * width / full) + '%';
    meter.style.transform = 'translateX(' + (100 * left / width) + '%)';
    const box = gallery.getBoundingClientRect();
    const visible = [];
    cards.forEach((card, index) => {
      const r = card.button.getBoundingClientRect();
      card.visible = r.right > box.left + 1 && r.left < box.right - 1;
      if (card.visible) visible.push(index + 1);
    });
    const message = groupName + ', showing ' + visible[0] + ' to ' + visible[visible.length - 1] + ' of ' + cards.length;
    if (visible.length && status.textContent !== message) status.textContent = message;
    animate();
  }

  function shift(dir) {
    const step = cards[1].button.offsetLeft - cards[0].button.offsetLeft;
    const page = Math.max(1, Math.round(gallery.clientWidth / step));
    gallery.scrollBy({ left: dir * page * step, behavior: still() ? 'auto' : 'smooth' });
  }

  function setPose(index) {
    const data = cards[selected].data;
    const clip = data.poses[index];
    bubble.hidden = !clip.bubble;
    bubble.textContent = clip.bubble || '';
    for (const [i, button] of [...moves.children].entries()) {
      button.textContent = data.poses[i].label;
      button.setAttribute('aria-pressed', String(i === index));
    }
    actor = sprite(stage, data, index);
    animate();
  }

  function inspect(index) {
    selected = (index + cards.length) % cards.length;
    const { data, button } = cards[selected];
    dialog.style.setProperty('--tone', button.style.getPropertyValue('--tone'));
    $('#actor-name').textContent = data.title;
    $('#role').textContent = data.id.startsWith('hax-') ? 'HAX / ' + data.role : data.role;
    $('#bio-text').textContent = data.note;
    if (!dialog.open) {
      document.body.classList.add('open');
      dialog.showModal();
    }
    dialog.scrollTop = 0;
    setPose(0);
  }

  function makeCard(data, index) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fighter';
    button.style.setProperty('--tone', tones[index % tones.length]);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'character');
    const portrait = document.createElement('span');
    portrait.className = 'portrait';
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 320;
    canvas.setAttribute('aria-hidden', 'true');
    portrait.append(canvas);
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = data.id.startsWith('hax-') ? 'HAX / ' + data.role : data.role;
    const name = document.createElement('strong');
    name.textContent = data.title;
    button.append(portrait, tag, name);
    button.addEventListener('click', () => inspect(index));
    return { button, ...sprite(canvas, data, 0) };
  }

  function group(tab) {
    groupName = tab.textContent;
    tabs.forEach(btn => btn.setAttribute('aria-pressed', String(btn === tab)));
    cards = groups[tab.dataset.group].map(makeCard);
    gallery.replaceChildren(...cards.map(card => card.button));
    gallery.scrollLeft = 0;
    update();
  }

  for (let i = 0; i < 3; i++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => setPose(i));
    moves.append(button);
  }
  dialog.querySelectorAll('.step').forEach((btn, i) => btn.addEventListener('click', () => inspect(selected + (i ? 1 : -1))));
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      inspect(selected + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  dialog.addEventListener('close', () => { actor = null; });
  gallery.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const index = cards.findIndex(card => card.button === event.target);
      const target = cards[index + (event.key === 'ArrowRight' ? 1 : -1)];
      if (target) {
        event.preventDefault();
        target.button.focus();
      }
    }
  });
  tabs.forEach(btn => btn.addEventListener('click', () => group(btn)));
  prev.addEventListener('click', () => shift(-1));
  next.addEventListener('click', () => shift(1));
  gallery.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  if (window.ResizeObserver) new ResizeObserver(update).observe(gallery);
  document.addEventListener('visibilitychange', animate);
  document.addEventListener('motionchange', animate);
  new MutationObserver(animate).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    animate();
  }).observe(gallery);
  group(tabs[0]);
})();
