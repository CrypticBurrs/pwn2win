(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const lore = get('lore');
  const origin = get('origin');
  const night = get('night-shift');
  const archive = get('slides');
  const screen = archive.querySelector('.screen');
  const controls = archive.querySelector('.slide-controls');
  const pages = [...screen.querySelectorAll('[data-page]')];
  const photo = origin.querySelector('.hardware').cloneNode();
  const title = get('slides-title');
  const deckTitle = title.textContent;
  let current = 0;

  photo.className = 'full-photo';
  screen.append(photo);
  night.hidden = true;
  lore.querySelectorAll('.actions').forEach(row => { row.hidden = false; });

  function changeChapter(inGame) {
    origin.hidden = inGame;
    night.hidden = !inGame;
    get('chapter-no').textContent = inGame ? '02' : '01';
    get(inGame ? 'night-title' : 'origin-title').focus({preventScroll:true});
    get('lore-title').scrollIntoView({block:'start', behavior:'instant'});
  }

  get('start-story').addEventListener('click', () => changeChapter(true));
  get('back-story').addEventListener('click', () => changeChapter(false));

  function select(index) {
    current = (index + pages.length) % pages.length;
    const page = pages[current];
    if (!page.hasAttribute('src')) page.src = page.dataset.src;
    pages.forEach(el => { el.hidden = el !== page; });
    get('slide-num').textContent = 'SecKC 2014 // Slide ' + page.dataset.page.padStart(2,'0');
    get('slide-caption').textContent = page.dataset.label;
  }

  for (const opener of lore.querySelectorAll('[data-slide]')) {
    opener.addEventListener('click', () => {
      const index = pages.findIndex(el => el.dataset.page === opener.dataset.slide);
      const showPhoto = index < 0;
      controls.hidden = showPhoto;
      screen.classList.toggle('photo-only', showPhoto);
      photo.hidden = !showPhoto;
      title.textContent = showPhoto ? 'The original PwnGlove' : deckTitle;
      if (showPhoto) pages.forEach(el => { el.hidden = true; });
      else select(index);
      document.body.classList.add('open');
      archive.showModal();
    });
  }
  controls.querySelectorAll('.step').forEach((step, n) => {
    step.addEventListener('click', () => select(current + (n ? 1 : -1)));
  });
  archive.addEventListener('keydown', e => {
    if (controls.hidden || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    select(current + (e.key === 'ArrowRight' ? 1 : -1));
  });
  let x, y;
  screen.addEventListener('touchstart', e => {
    x = e.touches[0].clientX;
    y = e.touches[0].clientY;
  }, {passive:true});
  screen.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - x;
    const dy = e.changedTouches[0].clientY - y;
    if (!controls.hidden && Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.7)) select(current + (dx < 0 ? 1 : -1));
  }, {passive:true});
})();
