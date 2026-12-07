(() => {
  const close = () => {
    const menu = document.querySelector('.hdr__menu[open]');
    if (menu) menu.open = false;
  };
  document.addEventListener('click', (event) => {
    if (event.target.closest('.hdr__menu a[href]')) close();
  });
  window.addEventListener('hashchange', close);
  window.addEventListener('pageshow', close);
})();
