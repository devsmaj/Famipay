export function notificationCopyFromEvent(event = {}) {
    const message = event?.message || event?.payload || {};
    const notification = event?.notification || message?.notification || {};
    const data = {...(notification?.data || {}), ...(message?.data || {}), ...(event?.data || {})};
    return {
        title: String(data?.title || notification?.title || event?.title || message?.title || '').trim(),
        body: String(data?.body || notification?.body || event?.body || message?.body || '').trim(),
    };
}

export async function installPush(window, messaging) {
    let token = null;
    let registeredUser = null;
    let pending = Promise.resolve();
    let prompted = false;
    const report = () => console.warn('FAMIPAY notification setup could not be completed.');
    const unregister = async () => {
        try {
            if (token && window.Famina?.user) await window.Famina.api('/notifications/devices', {method: 'DELETE', body: {token}, background: true});
        } finally {
            token = null;
            registeredUser = null;
            await messaging.deleteToken();
        }
    };
    const register = async value => {
        const app = window.Famina;
        if (!value || !app?.user?.id) return;
        const locale = (window.navigator?.languages || [window.navigator?.language]).map(value => String(value || '').toLowerCase().split(/[-_]/)[0]).find(value => ['en','fr','ar'].includes(value)) || 'en';
        await app.api('/notifications/devices', {method: 'POST', body: {token: value, platform: 'android', locale: ['en','fr','ar'].includes(locale) ? locale : 'en'}, background: true});
        token = value;
        registeredUser = app.user.id;
    };
    const enable = async (prompt = true) => {
        if (!window.Famina?.user?.id) return null;
        let permission = await messaging.checkPermissions();
        if (prompt && !prompted && ['prompt', 'prompt-with-rationale'].includes(permission.receive)) {
            prompted = true;
            permission = await messaging.requestPermissions();
        }
        if (permission.receive !== 'granted') return null;
        const result = await messaging.getToken();
        await register(result.token);
        return result.token;
    };
    // Channels are unavailable below Android 8; token registration still works there.
    await messaging.createChannel({id: 'famipay_updates', name: 'FAMIPAY', importance: 4, visibility: 0, vibration: true}).catch(report);
    await messaging.addListener('tokenReceived', event => register(event?.token).catch(report));
    await messaging.addListener('notificationReceived', event => {
        const {title, body} = notificationCopyFromEvent(event);
        const message = [title, body].filter(Boolean).join(': ') || window.i18n?.translateText('You have a new notification.') || 'You have a new notification.';
        if (window.Famina?.user) window.Famina.notify?.(message, 'info');
        window.dispatchEvent(new window.CustomEvent('famina-fcm-notification', {detail: event}));
        window.dispatchEvent(new window.Event('famina-notifications-updated'));
    });
    await messaging.addListener('notificationActionPerformed', () => {
        window.location.assign('famipay-app.html#notifications');
    });
    const sync = () => {
        pending = pending.catch(report).then(async () => {
            const app = window.Famina;
            if (!app?.user) {
                if (registeredUser) await unregister();
                return;
            }
            const auth = app.client?.auth;
            if (auth?.signOut && !auth.signOut.famipayPush) {
                const original = auth.signOut.bind(auth);
                const wrapped = async (...args) => {
                    await unregister().catch(report);
                    return original(...args);
                };
                wrapped.famipayPush = true;
                auth.signOut = wrapped;
            }
            await enable();
        }).catch(report);
        return pending;
    };
    window.FaminaPushNotifications = {enable, getToken: () => enable(false), deleteToken: unregister};
    window.addEventListener('languagechange', sync);
    window.addEventListener('famina-auth-updated', sync);
    window.addEventListener('famina-signed-out', sync);
    window.document.addEventListener('visibilitychange', () => {
        if (window.document.visibilityState === 'visible') sync();
    });
    sync();
    // Authentication can finish before or after native listeners are installed.
    Promise.resolve(window.Famina?.ready).then(sync).catch(report);
}
