const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ApiError, apiErrorCode } = require('./platform/supabase');
const root = path.resolve(__dirname, '..');
const catalogs = Object.fromEntries(['en','fr-TD','ar-TD'].map(locale => [locale,
    JSON.parse(fs.readFileSync(path.join(root, 'assets/locales', locale + '.json'), 'utf8'))]));
const i18nextSource = fs.readFileSync(path.join(root, 'assets/vendor/i18next.min.js'), 'utf8');

test('new translated business labels remain reversible after rendering',async()=>{
 const instance=await createI18n('fr-TD'),node={};let value=catalogs['fr-TD'].text['Delivery Addresses'];
 instance.localizeValue(node,'text',value,next=>value=next);
 instance.translations=catalogs['ar-TD'];await instance.i18next.changeLanguage('ar-TD');instance.buildTextCatalog();instance.localizeValue(node,'text',value,next=>value=next);
 assert.equal(value,catalogs['ar-TD'].text['Delivery Addresses']);
 instance.translations=catalogs.en;await instance.i18next.changeLanguage('en');instance.buildTextCatalog();instance.localizeValue(node,'text',value,next=>value=next);
 assert.equal(value,'Delivery Addresses');
});

async function createI18n(locale, storageThrows = false) {
    const engineSandbox = {};
    vm.runInNewContext(i18nextSource, engineSandbox);
    const sandbox = {
        window: { FAMINA_TRANSLATIONS: catalogs, i18next: engineSandbox.i18next.createInstance() },
        localStorage: { getItem: () => {if(storageThrows)throw Error('Storage blocked');return locale;}, setItem() {if(storageThrows)throw Error('Storage blocked');} },
        MutationObserver: class { disconnect() {} observe() {} },
        document: { documentElement: {}, body: { dataset: {} }, querySelectorAll: () => [],
            createTreeWalker: () => ({ nextNode: () => false }), dispatchEvent() {} },
        NodeFilter: { SHOW_TEXT: 4 }, CustomEvent: class {}, console
    };
    const source = fs.readFileSync(path.join(root, 'assets/js/i18n.js'), 'utf8').split('const i18n = new I18n();')[0];
    vm.runInNewContext(source + ';globalThis.instance = new I18n();', sandbox);
    const instance = sandbox.instance;
    await instance.engineReady;
    instance.translations = catalogs[locale];
    instance.currentLanguage = locale;
    await instance.i18next.changeLanguage(locale);
    instance.buildTextCatalog();
    return instance;
}

test('French and Arabic include every built-in message and template', () => {
    function keys(object, prefix = '') {
        return Object.entries(object).flatMap(([key, value]) =>
            typeof value === 'object' && !Array.isArray(value) ? keys(value, prefix + key + '.') : [prefix + key]);
    }
    const expected = keys(catalogs.en).sort();
    assert.deepEqual(keys(catalogs['fr-TD']).sort(), expected);
    assert.deepEqual(keys(catalogs['ar-TD']).sort(), expected);
    for (const data of Object.values(catalogs)) {
        for (const message of Object.values(data.text)) assert.equal(typeof message, 'string');
    }
});

test('dynamic phrases translate nested item names and statuses while preserving IDs', async () => {
    const fr = await createI18n('fr-TD');
    assert.equal(fr.translateText('Order #901'), 'Commande n° 901');
    assert.equal(fr.translateText('Margherita Pizza x2'), 'Pizza margherita ×2');
    assert.equal(fr.translateText('2 items found'), '2 plats trouvés');
    assert.equal(fr.translateText('Please fill in all required fields: name, email'), 'Veuillez remplir tous les champs obligatoires : Nom complet, E-mail');
    const ar = await createI18n('ar-TD');
    assert.equal(ar.translateText('Order Status: CONFIRMED'), 'حالة الطلب: مؤكد');
    assert.equal(ar.translateText('Estimated delivery: 12 minutes'), 'وقت التوصيل المتوقع: 12 دقيقة');
    assert.equal(ar.translateText('Italian Delight'), 'Italian Delight');
});

test('switching languages repeatedly restores the original source without losing node identity', async () => {
    const instance = await createI18n('fr-TD');
    const node = {};
    let current = 'Your Profile';
    const translate = () => instance.localizeValue(node, 'text', current, value => current = value);
    translate(); assert.equal(current, 'Votre profil');
    instance.currentLanguage = 'ar-TD'; instance.translations = catalogs['ar-TD']; await instance.i18next.changeLanguage('ar-TD'); instance.buildTextCatalog();
    translate(); assert.equal(current, 'ملفك الشخصي');
    instance.currentLanguage = 'en'; instance.translations = catalogs.en; await instance.i18next.changeLanguage('en'); instance.buildTextCatalog();
    translate(); assert.equal(current, 'Your Profile');
    current = 'Your Cart'; translate(); assert.equal(current, 'Your Cart');
    instance.currentLanguage = 'fr-TD'; instance.translations = catalogs['fr-TD']; await instance.i18next.changeLanguage('fr-TD'); instance.buildTextCatalog();
    translate(); assert.equal(current, 'Votre panier');
});

test('embedded catalog exactly matches the JSON source of truth', () => {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/locales/catalog.js'), 'utf8'), sandbox);
    assert.equal(JSON.stringify(sandbox.window.FAMINA_TRANSLATIONS), JSON.stringify(catalogs));
});

test('new keyed labels can switch from French to Arabic to English',async()=>{
 const instance=await createI18n('ar-TD'),node={};let value=catalogs['fr-TD'].auth.login_title;
 instance.localizeValue(node,'text',value,next=>value=next);
 assert.equal(value,catalogs['ar-TD'].auth.login_title);
 instance.currentLanguage='en';instance.translations=catalogs.en;await instance.i18next.changeLanguage('en');instance.buildTextCatalog();
 instance.localizeValue(node,'text',value,next=>value=next);
 assert.equal(value,catalogs.en.auth.login_title);
});
test('language self-names remain unchanged and storage failures do not disable language switching',async()=>{
 const instance=await createI18n('ar-TD',true),node={};let value='Français';
 instance.localizeValue(node,'text',value,next=>value=next);assert.equal(value,'Français');
 assert.equal(await instance.setLanguage('ar-TD'),true);assert.equal(instance.getCurrentLanguage(),'ar-TD');
});

test('every locale key is populated and interpolation tokens match English', () => {
    const sameText = {
        'fr-TD': new Set([
            'nav.menu','nav.restaurants','nav.services','categories.pizza','categories.burger',
            'footer.newsletter_title','cart.total','orders.date','orders.total','menu.title',
            'text.Message','text.Cookies','text.Description','text.Newsletter','text.Coca Cola',
            'text.Latitude','text.Longitude','text.Cuisines','text.Services - FAMIPAY',
            'text.Agriculture','text.Simple','text.Transparent','text.Mobile Money',
            'text.Notifications','text.Transactions','text.Internet','text.Album','text.FAMIPAY USSD',
            'text.Invitation','text.Photo','text.Province','text.Protection','text.Agent','text.Pause',
            'text.FCFA','text.Notification','patterns.Promotion {0}',
            'patterns.{0} x{1}','patterns.{0} min','patterns.{0} - FA-MINNA Express',
            'patterns.Question {0}','patterns.{0} · FAMIPAY','patterns.{0} - FAMIPAY',
            'Ramadan',
        ]),
        'ar-TD': new Set([
            'text.Coca Cola','patterns.{0} x{1}','patterns.{0} - FA-MINNA Express',
            'patterns.{0} · FAMIPAY','patterns.{0} - FAMIPAY',
        ]),
    };
    const leaves = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) =>
        value && typeof value === 'object' && !Array.isArray(value)
            ? leaves(value, `${prefix}${key}.`)
            : [[`${prefix}${key}`, value]]);
    const english = new Map(leaves(catalogs.en));
    for (const language of ['fr-TD','ar-TD']) {
        const translated = new Map(leaves(catalogs[language]));
        assert.deepEqual([...translated.keys()].sort(), [...english.keys()].sort(), `${language} key parity`);
        for (const [key, source] of english) {
            if (typeof source !== 'string') continue;
            const value = translated.get(key);
            assert.equal(typeof value, 'string', `${language} ${key} must be a string`);
            assert.notEqual(value.trim(), '', `${language} ${key} must not be empty`);
            if (value === source) assert.ok(sameText[language].has(key), `${language} ${key} needs translation or an explicit shared-term exception`);
            const tokens = text => [...text.matchAll(/\{([\w]+)\}/g)].map(match => match[1]).sort();
            assert.deepEqual(tokens(value), tokens(source), `${language} ${key} interpolation tokens`);
        }
    }
});

test('backend API errors expose stable, locale-independent codes', () => {
    assert.equal(new ApiError(400, 'Invalid phone.', 'phone').code, 'invalid_field');
    assert.equal(new ApiError(401, 'Please sign in.').code, 'auth_required');
    assert.equal(new ApiError(404, 'Not found.').code, 'not_found');
    assert.equal(apiErrorCode(503), 'service_unavailable');
    for (const language of ['en','fr-TD','ar-TD']) {
        assert.ok(catalogs[language].apiErrors.request_failed);
        assert.ok(catalogs[language].apiErrors.invalid_field);
        assert.ok(catalogs[language].apiErrors.service_unavailable);
    }
});

test('i18next resolves semantic keys, source text, stable API errors and locale formatting', async () => {
    const instance = await createI18n('ar-TD');
    assert.equal(instance.t('onboarding.continue'), catalogs['ar-TD'].onboarding.continue);
    assert.equal(instance.translateText('Blink naturally'), catalogs['ar-TD'].identity_verification.blink_prompt);
    assert.equal(instance.apiError('auth_required'), catalogs['ar-TD'].apiErrors.auth_required);
    assert.match(instance.formatCurrency(1250, 'XAF'), /١|1/);
    assert.ok(instance.formatDate('2026-01-02'));
});
