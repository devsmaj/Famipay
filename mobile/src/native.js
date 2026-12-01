import {App} from '@capacitor/app';
import {Browser} from '@capacitor/browser';
import {Camera} from '@capacitor/camera';
import {Capacitor, registerPlugin} from '@capacitor/core';
import {FirebaseAuthentication} from '@capacitor-firebase/authentication';
import {FirebaseMessaging} from '@capacitor-firebase/messaging';
import {SplashScreen} from '@capacitor/splash-screen';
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
    const messaging = window.FaminaNativeMessaging;
    if (messaging) {
        await messaging.addListener('tokenReceived', event => {
            if (event?.token) window.dispatchEvent(new CustomEvent('famina-fcm-token', {detail: event}));
        });
        await messaging.addListener('notificationReceived', event => {
            window.dispatchEvent(new CustomEvent('famina-fcm-notification', {detail: event}));
        });
        await messaging.addListener('notificationActionPerformed', event => {
            window.dispatchEvent(new CustomEvent('famina-fcm-action', {detail: event}));
        });
        window.FaminaPushNotifications = {
            async enable() {
                const permission = await messaging.checkPermissions();
                if (permission.receive !== 'granted') await messaging.requestPermissions();
                const result = await messaging.getToken();
                if (result?.token) window.dispatchEvent(new CustomEvent('famina-fcm-token', {detail: result}));
                return result?.token || null;
            },
            getToken: async () => (await messaging.getToken()).token,
            deleteToken: () => messaging.deleteToken(),
        };
    }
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
        const loadScript = src => new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = () => reject(new Error('Authentication setup could not be loaded.'));
            document.head.append(script);
        });
        try {
            await loadScript('assets/js/firebase-config.js');
            await loadScript('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
            await loadScript('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth-compat.js');
            await loadScript('assets/js/platform.js');
            await window.Famina.ready;
            const user = window.Famina.user;
            if (user?.email_verified || user?.phone_verified) {
                location.replace(user.onboarding_complete ? 'famipay-app.html' : 'famipay-onboarding.html');
            }
        } catch (error) {
            console.error('Could not restore the Android welcome session:', error);
        }
    }

    const ready = window.Famina?.ready || Promise.resolve();
    const splashTimeout = window.setTimeout(() => {
        SplashScreen.hide().catch(error => console.error('Could not hide the launch screen:', error));
    }, 8000);
    ready.finally(() => {
        window.clearTimeout(splashTimeout);
        SplashScreen.hide().catch(error => console.error('Could not hide the launch screen:', error));
    });
}

if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', () => boot().catch(error =>
        window.FaminaNotifications?.show(error.message, 'error')));
else
    boot().catch(error => window.FaminaNotifications?.show(error.message, 'error'));
