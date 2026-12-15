(function () {
  'use strict';
  const COOKIE = 'famipay_cookie_consent';
  const MAX_AGE = 60 * 60 * 24 * 180;
  const readCookie = () => document.cookie.split('; ').find(v => v.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  const writeCookie = value => {
    document.cookie = COOKIE + '=' + encodeURIComponent(JSON.stringify(value)) +
      '; Max-Age=' + MAX_AGE + '; Path=/; SameSite=Lax; Secure';
  };
  const saved = () => {
    try { return JSON.parse(decodeURIComponent(readCookie() || 'null')); }
    catch (_) { return null; }
  };
  const french = () => (document.documentElement.lang || '').toLowerCase().startsWith('fr');
  const copy = () => french() ? {
    message: 'Nous utilisons des cookies pour personnaliser le contenu et les publicités, proposer des fonctionnalités relatives aux réseaux sociaux et analyser notre trafic. Nous partageons également des informations sur votre utilisation de notre site avec nos partenaires de réseaux sociaux, de publicité et d’analyse. Consultez notre',
    policy: 'Politique de confidentialité',
    settings: 'Paramètres des cookies', accept: 'Tout accepter', reject: 'Tout refuser',
    title: 'Paramètres des cookies', essential: 'Cookies essentiels (toujours actifs)',
    analytics: 'Cookies analytiques', marketing: 'Cookies publicitaires',
    save: 'Enregistrer mes choix', close: 'Fermer'
  } : {
    message: 'We use cookies to personalise content and ads, to provide social media features and to analyse our traffic. We also share information about your use of our site with our social media, advertising and analytics partners. Check our',
    policy: 'Privacy Policy', settings: 'Cookie Settings', accept: 'Accept All', reject: 'Reject All',
    title: 'Cookie Settings', essential: 'Essential cookies (always active)',
    analytics: 'Analytics cookies', marketing: 'Advertising cookies',
    save: 'Save my choices', close: 'Close'
  };
  function init() {
    if (!document.body.classList.contains('public-site-page') || saved()) return;
    const t = copy();
    const banner = document.createElement('section');
    banner.className = 'famipay-cookie-banner';
    banner.setAttribute('aria-label', t.settings);
    banner.innerHTML = `
      <p>${t.message} <a href="privacy.html">${t.policy}</a>.</p>
      <div class="famipay-cookie-actions">
        <button type="button" class="famipay-cookie-secondary" data-cookie-settings>${t.settings}</button>
        <button type="button" class="famipay-cookie-primary" data-cookie-accept>${t.accept}</button>
        <button type="button" class="famipay-cookie-secondary" data-cookie-reject>${t.reject}</button>
      </div>
      <div class="famipay-cookie-preferences" hidden>
        <h2>${t.title}</h2>
        <label><input type="checkbox" checked disabled> ${t.essential}</label>
        <label><input type="checkbox" data-cookie-analytics> ${t.analytics}</label>
        <label><input type="checkbox" data-cookie-marketing> ${t.marketing}</label>
        <div class="famipay-cookie-actions">
          <button type="button" class="famipay-cookie-primary" data-cookie-save>${t.save}</button>
          <button type="button" class="famipay-cookie-secondary" data-cookie-close>${t.close}</button>
        </div>
      </div>`;
    document.body.appendChild(banner);
    const finish = consent => { writeCookie({ ...consent, savedAt: new Date().toISOString(), version: 1 }); banner.remove(); };
    banner.querySelector('[data-cookie-accept]').addEventListener('click', () => finish({ essential: true, analytics: true, marketing: true }));
    banner.querySelector('[data-cookie-reject]').addEventListener('click', () => finish({ essential: true, analytics: false, marketing: false }));
    const panel = banner.querySelector('.famipay-cookie-preferences');
    banner.querySelector('[data-cookie-settings]').addEventListener('click', () => { panel.hidden = false; });
    banner.querySelector('[data-cookie-close]').addEventListener('click', () => { panel.hidden = true; });
    banner.querySelector('[data-cookie-save]').addEventListener('click', () => finish({
      essential: true,
      analytics: banner.querySelector('[data-cookie-analytics]').checked,
      marketing: banner.querySelector('[data-cookie-marketing]').checked
    }));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
