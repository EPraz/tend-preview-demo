const video = document.querySelector('#walkthrough');
const chapters = [...document.querySelectorAll('[data-start]')];
const error = document.querySelector('#video-error');

for (const chapter of chapters) {
  chapter.addEventListener('click', async () => {
    video.currentTime = Number(chapter.dataset.start);
    try {
      await video.play();
    } catch {
      // Native playback controls remain available if playback is interrupted.
    }
  });
}

video.addEventListener('timeupdate', () => {
  const active = chapters.findLast(chapter => video.currentTime >= Number(chapter.dataset.start));
  for (const chapter of chapters) {
    if (chapter === active) chapter.setAttribute('aria-current', 'true');
    else chapter.removeAttribute('aria-current');
  }
});

video.addEventListener('error', () => { error.hidden = false; });
video.querySelector('source').addEventListener('error', () => { error.hidden = false; });
video.addEventListener('loadeddata', () => { error.hidden = true; });
