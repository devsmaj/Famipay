import {App} from '@capacitor/app';
import {Browser} from '@capacitor/browser';
import {Camera} from '@capacitor/camera';
import {Capacitor, registerPlugin} from '@capacitor/core';
import {FirebaseAuthentication} from '@capacitor-firebase/authentication';
import {FirebaseMessaging} from '@capacitor-firebase/messaging';
import {SplashScreen} from '@capacitor/splash-screen';
import {installPush} from './push.mjs';
import {createSecureAuthStorage} from './secure-auth-storage.mjs';

if (Capacitor.isNativePlatform()) {
    window.FaminaNativeApp = App;
    window.FaminaDeviceLock = registerPlugin('FamipayDeviceLock');
    window.FaminaNativeRuntime = registerPlugin('FamipayRuntime');
    window.FaminaNativeContacts = registerPlugin('FamipayContacts');
    window.FaminaNativeCamera = Camera;
    window.FaminaNativeAuthStorage = createSecureAuthStorage(window.FaminaNativeRuntime);
    window.FaminaNativeFirebaseAuth = FirebaseAuthentication;
    window.FaminaNativeMessaging = FirebaseMessaging;
}

async function handleAuthCallback(value) {
    let callback;
    try {
        callback = new URL(value);
    } catch {
        return false;
    }
    if (
        callback.protocol !== 'famipay:' ||
        callback.hostname !== 'auth' ||
        callback.pathname !== '/login'
    ) return false;

    await window.Famina?.ready;
    if (!window.Famina?.client)
        throw new Error('FAMIPAY authentication is unavailable. Please try again.');
    const errorCode = callback.searchParams.get('error_code');
    const errorDescription = callback.searchParams.get('error_description');
    if (errorCode || errorDescription) {
        window.FaminaNotifications?.show(
            errorDescription || errorCode || 'Email verification could not be completed.',
            'error',
        );
        location.replace('verify-email.html');
        return true;
    }
    const code = callback.searchParams.get('code');
    if (!code) throw new Error('The FAMIPAY confirmation link is incomplete.');
    const {error} = await window.Famina.client.auth.exchangeCodeForSession(code);
    if (error) throw error;
    await Browser.close().catch(() => {});
    location.replace(callback.searchParams.get('recovery') === '1'
        ? 'login.html?recovery=1'
        : 'verify-email.html');
    return true;
}

async function boot() {
    if (!Capacitor.isNativePlatform()) return;
    // Ask for coarse location on first launch, independently of registration.
    // Keep the permission dialog outside the startup timeout and serialize it with push setup.
    const locationPrompt = async () => {
        const key = 'famipay-launch-location-requested';
        if (localStorage.getItem(key)) return;
        await window.FaminaNativeRuntime.requestLocation();
        localStorage.setItem(key, '1');
    };
    locationPrompt().catch(() => console.warn('FAMIPAY location permission is unavailable.'))
        .then(() => installPush(window, FirebaseMessaging))
        .catch(() => console.warn('FAMIPAY notifications are unavailable.'));
    const syncLanguage = () => window.FaminaDeviceLock.setLanguage({language: window.i18n?.getCurrentLanguage() || 'en'})
        .catch(error => console.error('Could not update device language:', error));
    document.addEventListener('languagechange', syncLanguage);
    Promise.resolve(window.i18nReady).then(syncLanguage);
    document.body.classList.add('native-app');
    document.addEventListener('click', event => {
        const anchor = event.target.closest('a[href]');
        if (!anchor) return;
        const url = new URL(anchor.href, location.href);
        if (url.protocol === 'https:' && url.origin !== location.origin) {
            event.preventDefault();
            Browser.open({url: url.href}).catch(error =>
                window.FaminaNotifications?.show(error.message, 'error'));
        }
    });

    await App.addListener('appUrlOpen', event => {
        handleAuthCallback(event.url).catch(error =>
            window.FaminaNotifications?.show(error.message, 'error'));
    });
    const launch = await App.getLaunchUrl();
    if (launch?.url) await handleAuthCallback(launch.url);

    if (location.pathname.endsWith('/android-welcome.html')) {
        // A fresh install has no Firebase session to restore. Do not require
        // a remote SDK or a warm backend merely to display the welcome screen.
        const nativeSession = await FirebaseAuthentication.getCurrentUser();
        if (!nativeSession?.user) return;
        const loadScript = src => new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = () => reject(new Error('Authentication setup could not be loaded.'));
            document.head.append(script);
        });
        // Native Firebase persists its session independently of the WebView.
        // The shared platform adapter still needs the API base configuration and
        // Supabase client to exchange the native Firebase token for a data token.
        await loadScript('assets/js/config.js');
        await loadScript('assets/vendor/supabase.js');
        await loadScript('assets/js/platform.js');
        await window.Famina.ready;
        const user = window.Famina.user;
        if (user?.email_verified || user?.phone_verified) {
            location.replace(user.onboarding_complete ? 'famipay-app.html' : 'famipay-onboarding.html');
            return;
        }
        if (window.Famina.authState !== 'unauthenticated') {
            throw new Error('Could not restore your session. Please retry.');
        }
    }

    await window.Famina?.ready;

}

async function launchWithLoading() {
    if (!Capacitor.isNativePlatform()) return;
    const overlay = document.createElement('div');
    overlay.setAttribute('role','status');
    overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#055542;color:white;overflow:hidden;display:flex;align-items:center;justify-content:center;font-family:Arial,sans-serif';
    const style=document.createElement('style');
    style.textContent='@keyframes fpLaunchSpin{to{transform:rotate(360deg)}}';
    const brand=document.createElement('div');brand.style.cssText='position:absolute;top:29%;width:100%;display:flex;flex-direction:column;align-items:center;gap:16px';
    const logo=document.createElement('img');logo.src='assets/branding/famipay-mark.svg';logo.alt='';logo.style.cssText='width:116px;height:116px;object-fit:contain';
    const name=document.createElement('strong');name.textContent='FAMIPAY';name.style.cssText='font-size:32px;letter-spacing:1px';
    brand.append(logo,name);
    const loading=document.createElement('div');loading.style.cssText='position:absolute;top:67%;display:flex;flex-direction:column;align-items:center;gap:13px;font-size:14px';
    const spinner=document.createElement('div');spinner.style.cssText='width:27px;height:27px;border:3px solid #ffffff35;border-top-color:white;border-right-color:#a1e9c7;border-radius:50%;animation:fpLaunchSpin .85s linear infinite';
    const label=document.createElement('span');const lang=(window.i18n?.getCurrentLanguage?.()||localStorage.getItem('language')||navigator.language||'en').slice(0,2);
    label.textContent=lang==='fr'?'Chargement…':lang==='ar'?'جارٍ التحميل…':'Loading...';
    loading.append(spinner,label);
    const waves=document.createElement('div');waves.style.cssText='position:absolute;bottom:-65px;left:-10%;width:125%;height:150px;background:#07834b;border-radius:65% 0 0 0;transform:rotate(-12deg);pointer-events:none';
    overlay.append(style,brand,loading,waves);document.body.append(overlay);
    await SplashScreen.hide().catch(()=>{});
    let timeout;
    let retryTimer;
    const retryKey = 'famipay-native-startup-retries';
    try {
        await Promise.race([boot(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Startup timeout')),65000);})]);
        sessionStorage.removeItem(retryKey);
        overlay.remove();
    } catch(error) {
        console.error('FAMIPAY startup failed:', error?.message || 'Unknown startup error');
        const attempts = Number(sessionStorage.getItem(retryKey) || '0');
        const retryNow = () => {
            clearTimeout(retryTimer);
            sessionStorage.setItem(retryKey, String(attempts + 1));
            location.reload();
        };
        if (attempts < 2) {
            label.textContent=lang==='fr'?'Reconnexion sécurisée…':lang==='ar'?'جارٍ إعادة الاتصال الآمن…':'Reconnecting securely…';
            retryTimer=setTimeout(retryNow, 3000 * (attempts + 1));
        } else {
            spinner.remove();
            label.textContent=lang==='fr'?'Connexion indisponible':lang==='ar'?'الاتصال غير متاح':'Connection unavailable';
        }
        const retry=document.createElement('button');retry.textContent=lang==='fr'?'Réessayer':lang==='ar'?'إعادة المحاولة':'Retry';retry.style.cssText='padding:10px 24px;border:0;border-radius:8px;background:white;color:#055542';retry.onclick=()=>{sessionStorage.removeItem(retryKey);clearTimeout(retryTimer);location.reload();};loading.append(retry);
    } finally {clearTimeout(timeout);}
}
if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', launchWithLoading, {once:true});
else launchWithLoading();
