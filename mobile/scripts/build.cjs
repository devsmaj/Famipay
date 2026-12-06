const fs = require('node:fs');
const path = require('node:path');
const {build} = require('esbuild');

const root = path.resolve(__dirname, '../..');
const mobile = path.join(root, 'mobile');
const out = path.join(mobile, 'www');
const api = process.env.FAMIPAY_MOBILE_API_URL || 'https://faminaexpress.onrender.com/api';
const parsedApi = new URL(api);
if (parsedApi.protocol !== 'https:' || parsedApi.username || parsedApi.password)
    throw new Error('A public HTTPS API URL is required.');

const versionCode = Number(process.env.ANDROID_VERSION_CODE || 218642593);
if (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2100000000)
    throw new Error('Invalid Android version code.');

fs.rmSync(out, {recursive: true, force: true});
fs.mkdirSync(out, {recursive: true});

function copyTree(source, destination) {
    fs.cpSync(source, destination, {recursive: true});
}

for (const file of fs.readdirSync(root).filter(name =>
    name.endsWith('.html') && name !== 'famipay-private-preview.html')) {
    fs.copyFileSync(path.join(root, file), path.join(out, file));
}
copyTree(path.join(root, 'assets'), path.join(out, 'assets'));
copyTree(path.join(root, 'components'), path.join(out, 'components'));

fs.writeFileSync(
    path.join(out, 'index.html'),
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<title>FAMIPAY</title></head><body><script>' +
    '(function(){var target="android-welcome.html"+location.search+location.hash;try{' +
    'var user=JSON.parse(localStorage.getItem("currentUser")||"null");' +
    'var resume=localStorage.getItem("famipay-resume-route");' +
    'var candidate=resume?new URL(resume,location.href):null;' +
    'var dashboard=new URL("famipay-app.html",location.href);' +
    'if(localStorage.getItem("faminaAuthProvider")==="firebase"&&user&&user.onboarding_complete===true&&candidate&&candidate.origin===location.origin&&candidate.pathname===dashboard.pathname&&!candidate.search)target=candidate.pathname+candidate.hash;' +
    '}catch(_){}location.replace(target);})();' +
    '</script></body></html>',
);
fs.writeFileSync(
    path.join(out, 'native-config.js'),
    `window.FAMINA_API_BASE=${JSON.stringify(api)};` +
    `window.FAMIPAY_MOBILE_BUILD=${JSON.stringify({
        version: process.env.ANDROID_VERSION_NAME || require('../package.json').version,
        code: versionCode,
        releases: 'https://github.com/devsmaj/Famipay/releases/download/famipay-preview/FAMIPAY.apk',
    })};`,
);
fs.writeFileSync(
    path.join(out, 'native.css'),
    'html,body{min-height:100%;overscroll-behavior-y:none}' +
    'body.native-app{-webkit-tap-highlight-color:transparent}' +
    '.native-app a,.native-app button,.native-app input,.native-app select{touch-action:manipulation}',
);

for (const file of [
    'android-welcome.html',
    'famipay-app.html',
    'login.html',
    'register.html',
    'verify-email.html',
    'famipay-onboarding.html',
]) {
    const destination = path.join(out, file);
    let html = fs.readFileSync(destination, 'utf8');
    html = html.replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^\"]+\/firebase-app-compat\.js"><\/script>\s*/g, '');
    html = html.replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^\"]+\/firebase-auth-compat\.js"><\/script>\s*/g, '');
    html = html.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2"><\/script>/g,
        '<script src="assets/vendor/supabase.js"></script>');
    html = html.replace(
        '</head>',
        '    <link rel="stylesheet" href="native.css">\n' +
        '    <script src="native-config.js"></script>\n' +
        '    <script src="native.js"></script>\n</head>',
    );
    fs.writeFileSync(destination, html);
}

// Android-only authentication entrance transitions. Keep shared HTML and auth logic intact.
const authDirections = {
    'android-welcome.html': {'login.html':'left','register.html':'right'},
    'login.html': {'register.html':'left'},
    'register.html': {'login.html':'right'},
};
for (const [source, targets] of Object.entries(authDirections)) {
    const file = path.join(out, source);
    let page = fs.readFileSync(file, 'utf8');
    const script = '<script>(function(){var key="famipay-auth-transition";var current='+JSON.stringify(source)+';var routes='+JSON.stringify(targets)+';try{var pending=JSON.parse(sessionStorage.getItem(key)||"null");sessionStorage.removeItem(key);if(pending&&pending.target===current&&Date.now()-pending.at<10000){document.documentElement.classList.add("fp-auth-enter-"+pending.direction);}}catch(_){}document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||a.target&&a.target!=="_self")return;var url=new URL(a.href,location.href);var target=url.pathname.split("/").pop();if(url.origin!==location.origin||!routes[target])return;try{sessionStorage.setItem(key,JSON.stringify({target:target,direction:routes[target],at:Date.now()}));}catch(_){}},true);})();</script>';
    const css = '<style>@keyframes fpAuthLeft{from{transform:translateX(-100%)}to{transform:translateX(0)}}@keyframes fpAuthRight{from{transform:translateX(100%)}to{transform:translateX(0)}}.fp-auth-enter-left body{animation:fpAuthLeft .32s ease-out}.fp-auth-enter-right body{animation:fpAuthRight .32s ease-out}@media(prefers-reduced-motion:reduce){.fp-auth-enter-left body,.fp-auth-enter-right body{animation:none}}</style>';
    page = page.replace('</head>', css+script+'</head>');
    fs.writeFileSync(file,page);
}
// Preserve the official mark geometry; remove its tile only in packaged Android pages.
const markPath = path.join(out,'assets/branding/famipay-mark.svg');
const originalMark = fs.readFileSync(markPath,'utf8');
const transparentMark = originalMark.replace(/<rect[^>]*\/>/,'').replace('fill="#fff"','fill="url(#g)"');
if (transparentMark === originalMark) throw new Error('Review Android transparent branding asset.');
fs.writeFileSync(markPath,transparentMark);

const navigationPath = path.join(out, 'assets/js/famipay-navigation.js');
let navigation = fs.readFileSync(navigationPath, 'utf8');
const navigationMarker = 'const app = window.Capacitor?.Plugins?.App || window.Capacitor?.App;';
if (!navigation.includes(navigationMarker))
    throw new Error('Review the shared Android back-button integration before packaging.');
navigation = navigation.replace(
    navigationMarker,
    'const app = window.FaminaNativeApp || window.Capacitor?.Plugins?.App || window.Capacitor?.App;',
);
fs.writeFileSync(navigationPath, navigation);

const authPath = path.join(out, 'assets/js/firebase-auth.js');
let auth = fs.readFileSync(authPath, 'utf8');
fs.writeFileSync(authPath, auth);

const verifyPath = path.join(out, 'assets/js/verify-email.js');
let verify = fs.readFileSync(verifyPath, 'utf8');
const callbackMarker = "const url=new URL('verify-email.html',location.href).href;";
if (!verify.includes(callbackMarker))
    throw new Error('Review the shared email confirmation callback before packaging.');
verify = verify.replace(
    callbackMarker,
    "const url = window.Capacitor?.isNativePlatform() " +
    "? 'famipay://auth/login' : new URL('verify-email.html',location.href).href;",
);
fs.writeFileSync(verifyPath, verify);

const html = fs.readFileSync(path.join(out, 'famipay-app.html'), 'utf8');
for (const role of ['restaurant_owner', 'seller', 'rider', 'admin'])
    if (!html.includes(`${role}:`))
        throw new Error(`The shared app is missing the ${role} private role mapping.`);
for (const file of [
    'assets/js/famipay-app.js',
    'assets/js/platform.js',
    'assets/js/famipay-navigation.js',
    'assets/js/famipay-identity.js',
    'assets/js/firebase-config.js',
    'assets/js/firebase-auth.js',
    'assets/css/famipay-app.css',
    'assets/css/famipay-identity.css',
]) {
    if (!fs.existsSync(path.join(out, file)))
        throw new Error(`The shared web application is missing ${file}.`);
}

build({
    absWorkingDir: mobile,
    tsconfigRaw: {},
    entryPoints: ['src/native.js'],
    outfile: path.join(out, 'native.js'),
    bundle: true,
    // Android WebViews on older devices may not parse optional chaining or
    // nullish coalescing. Keep the native bootstrap broadly compatible.
    target: 'es2017',
    format: 'iife',
}).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
