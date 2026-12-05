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

const READY_TIMEOUT_MS = 12000;
const callbackRuns = new Map();
let welcomeRouteRun = null;
let platformScripts = null;

function withTimeout(promise, ms, message) {
    let timer;
    return Promise.race([
        Promise.resolve(promise),
        new Promise((_, reject) => {
            timer = window.setTimeout(() => reject(new Error(message)), ms);
        }),
    ]).finally(() => window.clearTimeout(timer));
}

async function waitForFamina() {
    if (!window.Famina?.ready) throw new Error('FAMINA authentication is unavailable. Please try again.');
    await withTimeout(
        window.Famina.ready,
        READY_TIMEOUT_MS,
        'FAMIPAY could not restore your session. Check your connection and try again.',
    );
    if (!window.Famina.client && window.Famina.retryAuth) {
        await withTimeout(
            window.Famina.retryAuth(),
            READY_TIMEOUT_MS,
            'FAMIPAY could not reconnect securely. Check your connection and try again.',
        );
    }
    if (!window.Famina.client) throw new Error('FAMIPAY authentication is unavailable. Please try again.');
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

    const key = callback.href;
    if (callbackRuns.has(key)) return callbackRuns.get(key);
    const run = (async () => {
        await waitForFamina();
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
        const {error} = await withTimeout(
            window.Famina.client.auth.exchangeCodeForSession(code),
            READY_TIMEOUT_MS,
            'FAMIPAY confirmation timed out. Check your connection and try again.',
        );
        if (error) throw error;
        await Browser.close().catch(() => {});
        location.replace(callback.searchParams.get('recovery') === '1'
            ? 'login.html?recovery=1'
            : 'verify-email.html');
        return true;
    })();
    callbackRuns.set(key, run);
    try {
        return await run;
    } catch (error) {
        callbackRuns.delete(key);
        throw error;
    }
}

async function loadPlatformScripts() {
    if (window.Famina?.ready) return;
    if (platformScripts) return platformScripts;
    const loadScript = src => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(new Error('Authentication setup could not be loaded.'));
        document.head.append(script);
    });
    platformScripts = loadScript('assets/js/config.js')
        .then(() => loadScript('assets/vendor/supabase.js'))
        .then(() => loadScript('assets/js/platform.js'))
        .catch(error => { platformScripts = null; throw error; });
    return platformScripts;
}

async function routeAuthenticatedWelcome({force = false} = {}) {
    if (!location.pathname.endsWith('/android-welcome.html')) return false;
    if (welcomeRouteRun) return welcomeRouteRun;
    welcomeRouteRun = (async () => {
        // Restore through the platform's configured authentication provider, not
        // a preliminary Firebase-only snapshot which can be empty during startup.
        await loadPlatformScripts();
        await waitForFamina();
        if ((force || window.Famina.authState !== 'unauthenticated') && !window.Famina.user && window.Famina.retryAuth) {
            await withTimeout(
                window.Famina.retryAuth(),
                READY_TIMEOUT_MS,
                'FAMIPAY could not restore your session. Check your connection and try again.',
            );
        }
        const user = window.Famina.user;
        if (user?.email_verified || user?.phone_verified) {
            location.replace(user.onboarding_complete ? 'famipay-app.html' : 'famipay-onboarding.html');
            return true;
        }
        if (window.Famina.authState !== 'unauthenticated') {
            throw new Error('FAMIPAY could not restore your session. Check your connection and try again.');
        }
        return false;
    })().finally(() => { welcomeRouteRun = null; });
    return welcomeRouteRun;
}

async function boot() {
    if (!Capacitor.isNativePlatform()) return;
    installPush(window, FirebaseMessaging).catch(() => console.warn('FAMIPAY notifications are unavailable.'));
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
    window.addEventListener('famipay:native-unlocked', () => {
        routeAuthenticatedWelcome({force:true}).catch(error => {
            console.warn('Could not restore session after unlock:', error);
            if (location.pathname.endsWith('/android-welcome.html')) location.reload();
        });
    });
    await App.addListener('appStateChange', ({isActive}) => {
        if (isActive) {
            routeAuthenticatedWelcome({force: true}).catch(error =>
                console.warn('Could not restore the Android welcome session:', error));
        }
    });
    const launch = await App.getLaunchUrl();
    if (launch?.url) await handleAuthCallback(launch.url);

    if (location.pathname.endsWith('/android-welcome.html')) {
        await routeAuthenticatedWelcome({force: true});
    }

    await window.Famina?.ready;

}

// Start authentication and routing without a custom full-screen loading overlay.
async function launchNative() {
    if (!Capacitor.isNativePlatform()) return;
    await SplashScreen.hide().catch(()=>{});
    const retryKey = 'famipay-native-startup-retries';
    try {
        await boot();
        sessionStorage.removeItem(retryKey);
    } catch(error) {
        console.error('FAMIPAY startup failed:', error?.message || 'Unknown startup error');
        const attempts = Number(sessionStorage.getItem(retryKey) || '0');
        if (attempts < 2) {
            sessionStorage.setItem(retryKey,String(attempts+1));
            setTimeout(()=>location.reload(),3000*(attempts+1));
        } else {
            const notice=document.createElement('button');
            const lang=(window.i18n?.getCurrentLanguage?.()||navigator.language||'en').slice(0,2);
            notice.textContent=lang==='fr'?'Connexion indisponible — Réessayer':lang==='ar'?'الاتصال غير متاح — إعادة المحاولة':'Connection unavailable — Retry';
            notice.style.cssText='position:fixed;bottom:24px;left:5%;width:90%;z-index:2147483000;padding:14px;border:0;border-radius:12px;background:#fff;color:#055542;box-shadow:0 2px 12px #0003';
            notice.onclick=()=>{sessionStorage.removeItem(retryKey);location.reload();};
            document.body.append(notice);
        }
    }
}
if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', launchNative, {once:true});
else launchNative();
