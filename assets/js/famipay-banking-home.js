// Content stays visible without JavaScript. Animate each section only once in view.
(() => {
 if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
 const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => { if(entry.isIntersecting) { entry.target.classList.add('bank-revealed'); observer.unobserve(entry.target); } });
 }, {threshold: .12});
 document.querySelectorAll('[data-bank-reveal]').forEach(element => observer.observe(element));
})();
