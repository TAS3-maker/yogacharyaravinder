(() => {
  const status = document.querySelector('[data-blog-cursor]');
  const grid = document.querySelector('.blist__grid');
  if (!status || !grid || !('IntersectionObserver' in window)) return;

  let cursor = status.dataset.blogCursor;
  let loading = false;
  const observer = new IntersectionObserver(async (entries) => {
    if (!entries.at(-1)?.isIntersecting || loading || !cursor) return;

    loading = true;
    status.textContent = 'Loading more articles…';
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('before', cursor);
      const response = await fetch(url);
      if (!response.ok) throw new Error('Could not load articles');
      const { html, nextCursor } = await response.json();
      grid.insertAdjacentHTML('beforeend', html);
      cursor = nextCursor;
      status.textContent = '';

      // Check the sentinel again after the appended cards move it down the page.
      observer.disconnect();
      if (cursor) observer.observe(status);
    } catch {
      status.textContent = 'More articles couldn’t load. Scroll back to retry.';
    } finally {
      loading = false;
    }
  }, { rootMargin: '0px 0px 400px' });

  observer.observe(status);
})();
