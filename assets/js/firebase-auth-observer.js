(function (root) {
    'use strict';

    function subscribe(auth, callback) {
        return auth.onIdTokenChanged(user => {
            if (!user) {
                callback('SIGNED_OUT', null);
                return;
            }

            // Firebase invokes this observer repeatedly as tokens are restored or
            // refreshed. Never return an unhandled promise to the SDK if getIdToken
            // temporarily fails because the device is offline or Firebase is retrying.
            Promise.resolve()
                .then(() => user.getIdToken())
                .then(accessToken => {
                    callback('SIGNED_IN', {
                        user: { uid: user.uid },
                        access_token: accessToken,
                    });
                })
                .catch(error => {
                    root.console?.warn?.('FAMIPAY could not refresh the Firebase ID token; keeping the cached account view.', error);
                });
        });
    }

    root.FaminaFirebaseAuthObserver = { subscribe };
})(window);
