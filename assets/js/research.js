/* Research items: each summary row opens and closes its details. Several can be open at once.
   A link such as #research-vgmkg opens that item. The details stay in index.html, so they
   are readable without JavaScript and by search engines. */
(function () {
  'use strict';

  function setOpen(paper, open) {
    paper.classList.toggle('is-open', open);
    paper.querySelector('.paper-toggle').setAttribute('aria-expanded', String(open));
  }

  document.querySelectorAll('.paper').forEach(function (paper) {
    paper.querySelector('.paper-toggle').addEventListener('click', function () {
      setOpen(paper, !paper.classList.contains('is-open'));
    });
  });

  function openFromHash() {
    var target = document.getElementById(location.hash.slice(1));
    if (target && target.classList.contains('paper')) setOpen(target, true);
  }
  window.addEventListener('hashchange', openFromHash);
  openFromHash();
})();
