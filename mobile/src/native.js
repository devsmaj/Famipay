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
    window.FaminaNativeIconManager = registerPlugin('FamipayIconManager');
    window.FaminaNativeCamera = Camera;
    window.FaminaNativeAuthStorage = createSecureAuthStorage(window.FaminaNativeRuntime);
    window.FaminaNativeFirebaseAuth = FirebaseAuthentication;
    window.FaminaNativeMessaging = FirebaseMessaging;
}

const READY_TIMEOUT_MS = 12000;
const callbackRuns = new Map();
let welcomeRouteRun = null;
let platformScripts = null;
let retryListenerRegistered = false;
let reconnectReloadRegistered = false;

async function syncNativeIcon() {
    if (!Capacitor.isNativePlatform() || !window.FaminaNativeIconManager?.setIcon) return;
    try {
        const base = window.FAMINA_API_BASE || 'https://faminaexpress.onrender.com/api';
        const response = await fetch(base.replace(/\/$/, '') + '/app-icon/current', {
            method: 'GET', cache: 'no-store', credentials: 'omit',
            headers: {'Accept': 'application/json'},
        });
        if (!response.ok) throw new Error('icon service unavailable');
        const current = await response.json();
        const iconKey = current?.icon_key;
        if (!['original', 'christmas', 'new_year', 'ramadan', 'eid', 'chad_independence'].includes(iconKey)) throw new Error('invalid icon metadata');
        await window.FaminaNativeIconManager.setIcon({iconKey});
    } catch (error) {
        // Offline startup and an unavailable backend must never interrupt auth.
        console.warn('FAMIPAY launcher icon sync deferred:', error?.message || error);
        // Preserve the last successfully applied launcher icon until the service responds.
    }
}

function saveResumeRoute() {
    if (!Capacitor.isNativePlatform() || !location.pathname.endsWith('/famipay-app.html')) return;
    const profile = window.FaminaSession?.user?.();
    if (!profile?.id || profile.onboarding_complete !== true || window.FaminaSession?.provider?.() !== 'firebase') return;
    try { localStorage.setItem('famipay-resume-route', 'famipay-app.html' + location.hash); }
    catch (_) { /* A route hint is optional and never an authentication credential. */ }
}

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
    platformScripts = loadScript('assets/js/session.js')
        .then(() => loadScript('assets/js/config.js'))
        .then(() => loadScript('assets/vendor/supabase.js'))
        .then(() => loadScript('assets/js/platform.js'))
        .catch(error => { platformScripts = null; throw error; });
    return platformScripts;
}

async function cachedNativeCustomer() {
    const cached = window.FaminaSession?.user?.();
    const auth = window.FaminaNativeFirebaseAuth;
    if (!cached || window.FaminaSession?.provider?.() !== 'firebase' || !auth?.getCurrentUser) return null;
    try {
        const current = (await withTimeout(auth.getCurrentUser(), 4000, 'Firebase session lookup timed out.'))?.user;
        if (!current) return null;
        const cachedUid = cached.firebase_uid || cached.firebaseUid;
        const verified = cached.email_verified || cached.phone_verified || current.isEmailVerified || current.emailVerified || current.phoneNumber;
        return verified && cachedUid && cachedUid === current.uid ? cached : null;
    } catch (error) {
        console.warn('FAMIPAY could not inspect the saved native identity yet:', error?.message || error);
        return null;
    }
}

function dashboardResumeTarget() {
    try {
        const saved = localStorage.getItem('famipay-resume-route');
        const candidate = saved ? new URL(saved, location.href) : null;
        const dashboard = new URL('famipay-app.html', location.href);
        if (candidate && candidate.origin === location.origin && candidate.pathname === dashboard.pathname && !candidate.search)
            return candidate.pathname + candidate.hash;
    } catch (_) { /* Invalid route hints never affect authentication. */ }
    return 'famipay-app.html';
}

async function routeAuthenticatedWelcome({force = false} = {}) {
    if (!location.pathname.endsWith('/android-welcome.html')) return false;
    if (welcomeRouteRun) return welcomeRouteRun;
    welcomeRouteRun = (async () => {
        // Restore through the platform's configured authentication provider, not
        // a preliminary Firebase-only snapshot which can be empty during startup.
        await loadPlatformScripts();
        const cached = await cachedNativeCustomer();
        if (cached) {
            const user = window.Famina?.user || cached;
            location.replace(user.onboarding_complete ? dashboardResumeTarget() : 'famipay-onboarding.html');
            return true;
        }
        const savedProfile = window.FaminaSession?.user?.();
        if (savedProfile?.id && window.FaminaSession?.provider?.() === 'firebase' && window.FaminaNativeFirebaseAuth?.getCurrentUser) {
            try {
                const live = await withTimeout(window.FaminaNativeFirebaseAuth.getCurrentUser(), 4000, 'Firebase session lookup timed out.');
                if (live?.user) {
                    // Route to the dashboard shell so it can verify the live UID
                    // and load /auth/me; never render or authorize the legacy cache.
                    location.replace(dashboardResumeTarget());
                    return true;
                }
            } catch (_) { /* Fall through to the normal signed-out/retry path. */ }
        }
        await waitForFamina();
        if ((force || window.Famina.authState !== 'unauthenticated') && !window.Famina.user && window.Famina.retryAuth) {
            await withTimeout(window.Famina.retryAuth(), READY_TIMEOUT_MS,
                'FAMIPAY could not restore your session. Check your connection and try again.');
        }
        const user = window.Famina.user;
        if (user?.email_verified || user?.phone_verified) {
            location.replace(user.onboarding_complete ? 'famipay-app.html' : 'famipay-onboarding.html');
            return true;
        }
        if (window.Famina.authState !== 'unauthenticated' && window.Famina.authState !== 'error') {
            throw new Error('FAMIPAY could not restore your session. Check your connection and try again.');
        }
        return false;
    })().finally(() => { welcomeRouteRun = null; });
    return welcomeRouteRun;
}

function redirectAuthenticatedNativePage(user) {
    if (!user || (!user.email_verified && !user.phone_verified)) return false;
    const page = location.pathname.split('/').pop();
    if (!['android-welcome.html', 'famipay-onboarding.html', 'login.html', 'register.html', 'verify-email.html'].includes(page)) return false;
    if (page === 'verify-email.html' && new URL(location.href).searchParams.get('recovery') === '1') return false;
    const target = user.onboarding_complete ? 'famipay-app.html' : 'famipay-onboarding.html';
    if (page === target) return false;
    location.replace(target);
    return true;
}

let resumePromise = null;
async function handleNativeResume() {
    if (resumePromise) return resumePromise;
    resumePromise = (async () => {
        await window.Famina?.ready;
        if (typeof window.Famina?.retryAuth === 'function') await window.Famina.retryAuth();
        redirectAuthenticatedNativePage(window.Famina?.user);
    })().catch(error => console.warn('FAMIPAY could not restore the session after resume:', error?.message || error))
        .finally(() => { resumePromise = null; });
    return resumePromise;
}

async function boot() {
    if (!Capacitor.isNativePlatform()) return;
    syncNativeIcon();
    window.addEventListener('online', syncNativeIcon);
    window.setInterval(() => { if (!document.hidden) syncNativeIcon(); }, 60000);
    installPush(window, FirebaseMessaging).catch(() => console.warn('FAMIPAY notifications are unavailable.'));
    const syncLanguage = () => window.FaminaDeviceLock.setLanguage({language: window.i18n?.getCurrentLanguage() || 'en'})
        .catch(error => console.error('Could not update device language:', error));
    document.addEventListener('languagechange', syncLanguage);
    Promise.resolve(window.i18nReady).then(syncLanguage);
    document.body.classList.add('native-app');
    if (!retryListenerRegistered) {
        retryListenerRegistered = true;
        window.addEventListener('online', () => {
            const auth = window.Famina;
            if (auth?.retryAuth && auth.authState !== 'unauthenticated') auth.retryAuth().catch(() => {});
            if (location.pathname.endsWith('/android-welcome.html')) {
                routeAuthenticatedWelcome({force:true}).catch(error => console.warn('Could not route after reconnect:', error));
            }
        });
        window.addEventListener('famina-auth-updated', () => {
            if (location.pathname.endsWith('/android-welcome.html') && window.Famina?.user) {
                routeAuthenticatedWelcome({force:true}).catch(error => console.warn('Could not route after auth restore:', error));
            }
        });
        window.addEventListener('hashchange', saveResumeRoute);
        window.addEventListener('pagehide', saveResumeRoute);
        saveResumeRoute();
    }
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
            syncNativeIcon();
            const auth = window.Famina;
            if (auth?.retryAuth && auth.authState !== 'unauthenticated' && (auth.authError || !auth.client || auth.user)) {
                auth.retryAuth().catch(error => console.warn('Could not refresh the Android session:', error));
            }
            routeAuthenticatedWelcome({force: true}).catch(error =>
                console.warn('Could not restore the Android welcome session:', error));
            handleNativeResume();
        }
    });
    const launch = await App.getLaunchUrl();
    if (launch?.url) await handleAuthCallback(launch.url);

    if (location.pathname.endsWith('/android-welcome.html')) {
        await routeAuthenticatedWelcome({force: true});
    }

    await window.Famina?.ready;
    redirectAuthenticatedNativePage(window.Famina?.user);

}

// Start authentication and routing without a custom full-screen loading overlay.
async function launchNative() {
    if (!Capacitor.isNativePlatform()) return;
    await SplashScreen.hide().catch(()=>{});
    try {
        await boot();
    } catch(error) {
        console.error('FAMIPAY startup failed:', error?.message || 'Unknown startup error');
        let attempts = 0;
        try { attempts = Number(sessionStorage.getItem('famipay-native-startup-retries') || '0'); } catch (_) {}
        if (attempts < 2) {
            try { sessionStorage.setItem('famipay-native-startup-retries', String(attempts + 1)); } catch (_) {}
            setTimeout(() => { if (location.pathname.endsWith('/android-welcome.html')) location.reload(); }, 3000 * (attempts + 1));
        }
        if (!reconnectReloadRegistered) {
            reconnectReloadRegistered = true;
            window.addEventListener('online', () => location.reload(), {once:true});
        }
    }
}
if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', launchNative, {once:true});
else launchNative();
