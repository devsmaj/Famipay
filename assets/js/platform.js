(function () {
  if (window.Famina?.ready) return;
  const F = (window.Famina = { client: null, user: null, config: null, authState: "checking", firebaseUid: null, firebase: false, nativeIdentityReady: Promise.resolve("not-native") });
  F.escape = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  F.t = (message) => window.i18n?.translateText(message) || message;
  F.money = (amount) => window.i18n?.formatCurrency(amount, 'XAF') ||
    new Intl.NumberFormat(window.i18n?.getCurrentLanguage() || 'en', {
      style: 'currency', currency: 'XAF', maximumFractionDigits: 0,
    }).format(Number(amount));
  F.notify = (message, type = "info") =>
    window.FaminaNotifications.show(message, type);
  F.safeImage = (url) => (/^https:\/\//.test(url || "") ? F.escape(url) : "");
  function sessionWithTimeout() {
    let timer;
    return Promise.race([
      F.client.auth.getSession(),
      new Promise((resolve, reject) => { timer = setTimeout(() => reject(Error("Service unavailable. Please try again.")), 15000); })
    ]).finally(() => clearTimeout(timer));
  }
  function apiUrl(path) {
    const base = new URL(window.FAMINA_API_BASE);
    base.pathname = base.pathname.replace(/\/+$/, "") + "/";
    return new URL(String(path).replace(/^\/+/, ""), base);
  }
  async function request(path, options = {}, token, foreground = true) {
    const finished = foreground
      ? window.FaminaLoading?.request?.() || (() => {})
      : () => {};
    try {
      const response = await fetch(apiUrl(path), {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...options.headers,
        },
        signal: options.signal || AbortSignal.timeout(20000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        // Keep actionable server messages (for example, a card-closure
        // balance requirement) instead of replacing every 409 with the
        // generic account-state translation.
        const serverMessage = typeof data.message === 'string'
          ? window.i18n?.translateText(data.message)
          : '';
        const message = serverMessage || (data.code
          ? window.i18n?.apiError(data.code, data.field, data.message)
          : window.i18n?.translateText(data.message || ''));
        const error = new Error(message || data.message || window.i18n?.t('apiErrors.request_failed', 'Service unavailable. Please try again.'));
        error.status = response.status;
        error.field = data.field || null;
        error.code = data.code || null;
        throw error;
      }
      return data;
    } catch (error) {
      if (error.status) throw error;
      const code = error.name === 'TimeoutError' ? 'timeout' : 'network_error';
      throw Object.assign(new Error(
        window.i18n?.t(`apiErrors.${code}`, 'Service unavailable. Please try again.') ||
          'Service unavailable. Please try again.',
      ), {code, cause: error});
    } finally {
      finished();
    }
  }
  const firebaseAuth = () => F.firebase && F.client?.auth;
  const confirmedFirebaseInvalidity = error => [
    "auth/invalid-user-token", "auth/user-disabled", "auth/user-not-found",
    "auth/invalid-refresh-token", "auth/user-token-expired", "auth/id-token-revoked",
  ].includes(error?.code);
  async function firebaseIdentityStatus(expectedUid) {
    if (!expectedUid) return "unknown";
    try {
      const nativeAuth = window.FaminaNativeFirebaseAuth;
      let currentUid;
      if (nativeAuth && window.Capacitor?.isNativePlatform?.())
        currentUid = (await nativeAuth.getCurrentUser())?.user?.uid || "";
      else currentUid = firebaseAuth()?.currentUser?.uid || "";
      return currentUid === expectedUid ? "same" : "different";
    } catch (_) {
      return "unavailable";
    }
  }
  async function invalidateFirebaseSession(expectedUid) {
    if (expectedUid) {
      const status = await firebaseIdentityStatus(expectedUid);
      if (status !== "same") {
        if (status === "different" && F.firebaseUid === expectedUid) await F.refreshUser(null);
        return false;
      }
    }
    try { await firebaseAuth()?.signOut?.(); } catch (_) { /* Local cache is still cleared below. */ }
    await F.refreshUser(null);
    return true;
  }
  async function freshFirebaseSession(expectedUid) {
    const auth = firebaseAuth();
    if (!auth?.refreshIdToken) return null;
    if (expectedUid) {
      const status = await firebaseIdentityStatus(expectedUid);
      if (status !== "same") return {identityChanged:status === "different",identityUnavailable:status === "unavailable"};
    }
    const refreshed = await auth.refreshIdToken();
    if (!refreshed) return null;
    if (expectedUid) {
      if (refreshed.user?.uid && refreshed.user.uid !== expectedUid) return {...refreshed,identityChanged:true};
      if (!refreshed.user?.uid) return {...refreshed,identityUnavailable:true};
      const status = await firebaseIdentityStatus(expectedUid);
      if (status !== "same") return {...refreshed,identityChanged:status === "different",identityUnavailable:status === "unavailable"};
    }
    return refreshed;
  }
  const apiRequest = async (path, options = {}, foreground = true) => {
    if (
      (options.method || "GET") === "GET" &&
      /^\/(menu|restaurants)(\?|$)/.test(path)
    ) {
      return request(path, options, undefined, foreground);
    }
    await F.ready;
    if (!F.user) { const error = F.authError || F.setupError || new Error("Please sign in again."); error.status ||= 401; throw error; }
    const session = F.client ? (await sessionWithTimeout()).data.session : null;
    if (!session) {
      if (F.user && window.FaminaNativeFirebaseAuth && window.Capacitor?.isNativePlatform?.()) {
        try {
          const current = await window.FaminaNativeFirebaseAuth.getCurrentUser();
          if (current?.user) throw Object.assign(new Error("Your session is reconnecting. Please try again shortly."), {code:"auth_session_unavailable"});
        } catch (error) {
          if (error.code === "auth_session_unavailable") throw error;
          throw Object.assign(new Error("Your session is reconnecting. Please try again shortly."), {code:"auth_session_unavailable", cause:error});
        }
      }
      await F.refreshUser(null);
      const error = new Error("Please sign in again."); error.status = 401; throw error;
    }
    const requestUid = session.user?.uid || F.firebaseUid;
    try {
      return await request(
        path,
        {
          ...options,
          body:
            options.body === undefined
              ? undefined
              : JSON.stringify(options.body),
        },
        session?.access_token,
        foreground,
      );
    } catch (error) {
      if (error.status === 401 && F.user && F.firebase) {
        if (requestUid && F.firebaseUid && requestUid !== F.firebaseUid) throw error;
        let refreshed;
        try {
          refreshed = await freshFirebaseSession(requestUid);
        } catch (refreshError) {
          if (confirmedFirebaseInvalidity(refreshError)) await invalidateFirebaseSession(requestUid);
          throw refreshError;
        }
        if (refreshed?.identityChanged) {
          if (requestUid && F.firebaseUid === requestUid) await F.refreshUser(null);
          throw error;
        }
        if (refreshed?.identityUnavailable)
          throw Object.assign(new Error("Your session is reconnecting. Please try again shortly."), {code:"auth_session_unavailable"});
        if (!refreshed?.access_token) {
          await invalidateFirebaseSession(requestUid);
          throw error;
        }
        try {
          return await request(path, {
            ...options,
            body: options.body === undefined ? undefined : JSON.stringify(options.body),
          }, refreshed.access_token, foreground);
        } catch (retryError) {
          if (retryError.status === 401) await invalidateFirebaseSession(requestUid);
          throw retryError;
        }
      }
      if (error.status === 401 && F.user && verifiedToken === session?.access_token && !F.firebase) {
        rejectedToken = session.access_token;
        await F.refreshUser(null);
      }
      throw error;
    }
  };
  F.api = (path, options = {}) => {
    const { background, ...requestOptions } = options;
    return apiRequest(path, requestOptions, !background);
  };
  F.require = async (role) => {
    await F.ready;
    if (F.Navigation && !(await F.Navigation.protect())) return false;
    if (!F.user) {
      window.FaminaSession.rememberPage();
      window.FaminaSession.gate(
        document.querySelector("main .container") ||
          document.querySelector("main"),
        "Please login to continue.",
      );
      return false;
    }
    if (role && F.user.role !== role) {
      F.notify("Access denied.", "error");
      return false;
    }
    return true;
  };
  F.busy = async (button, action) => {
    if (button?.disabled) return;
    const buttonDone = window.FaminaLoading.button(button);
    try {
      return await action();
    } catch (error) {
      F.notify(error.message, "error");
    } finally {
      buttonDone();
    }
  };
  let identityRevision = 0, verifiedToken = null, rejectedToken = null;
  let verification = null, restoring = null, initializing = false, authEventVersion = 0;
  const emitAuth = () => {
    window.updateAuthStatus?.();
    window.dispatchEvent(new Event("famina-auth-updated"));
  };
  F.refreshUser = (session, { force = true, tokenRefreshed = false } = {}) => {
    if (!session) {
      identityRevision++;
      verifiedToken = null;
      verification = null;
      const changed = F.user || F.authState !== "unauthenticated";
      const signedIn = Boolean(F.user);
      F.user = null;
      F.firebaseUid = null;
      F.authState = "unauthenticated";
      F.authError = null;
      if (changed) { window.FaminaSession.clear(); emitAuth(); }
      if (signedIn) window.dispatchEvent(new Event("famina-signed-out"));
      return Promise.resolve();
    }
    const token = session.access_token;
    if (verification?.token === token) return verification.promise;
    if (!force && verifiedToken === token && F.user) return Promise.resolve();
    if (!force && rejectedToken === token) return Promise.resolve();
    const sessionUserId = session.user?.uid || null;
    // Firebase UID and the Supabase customer UUID are different identifiers.
    // Keep the customer profile while Firebase rotates an ID token.
    if (F.firebaseUid && sessionUserId && F.firebaseUid !== sessionUserId) F.refreshUser(null);
    if (sessionUserId) F.firebaseUid = sessionUserId;
    const revision = ++identityRevision;
    const operation = (async () => {
      try {
        if (F.firebase && sessionUserId) {
          const before = await firebaseIdentityStatus(sessionUserId);
          if (revision !== identityRevision) return;
          if (before === "different") {
            if (F.firebaseUid === sessionUserId) await F.refreshUser(null);
            return;
          }
          if (before === "unavailable")
            throw Object.assign(new Error("Your session is reconnecting. Please try again shortly."), {code:"auth_session_unavailable"});
        }
        const data = await request("/auth/me", {}, token);
        if (revision !== identityRevision) return;
        if (F.firebase && sessionUserId) {
          const after = await firebaseIdentityStatus(sessionUserId);
          if (revision !== identityRevision) return;
          if (after === "different") {
            if (F.firebaseUid === sessionUserId) await F.refreshUser(null);
            return;
          }
          if (after === "unavailable")
            throw Object.assign(new Error("Your session is reconnecting. Please try again shortly."), {code:"auth_session_unavailable"});
        }
        if (!data.user?.id) throw Error("Service unavailable. Please try again.");
        const previous = F.user;
        window.FaminaSession.save(token, data.user, F.firebase ? "firebase" : "supabase", F.firebase ? sessionUserId : null);
        F.user = data.user;
        F.authState = "authenticated";
        F.authError = null;
        verifiedToken = token;
        rejectedToken = null;
        if (previous && previous.id !== data.user.id) window.dispatchEvent(new Event("famina-signed-out"));
        if (JSON.stringify(previous) !== JSON.stringify(data.user)) emitAuth();
      } catch (error) {
        if (revision !== identityRevision) return;
        if (error.status === 401 && F.firebase && !tokenRefreshed) {
          let refreshed;
          try {
            refreshed = await freshFirebaseSession(sessionUserId);
          } catch (refreshError) {
            if (confirmedFirebaseInvalidity(refreshError)) {
              await invalidateFirebaseSession(sessionUserId);
            } else {
              F.authError = refreshError;
              F.authState = F.user ? "authenticated" : "error";
              emitAuth();
              throw refreshError;
            }
          }
          if (refreshed?.identityChanged) {
            if (F.firebaseUid === sessionUserId) await F.refreshUser(null);
            return;
          }
          if (refreshed?.identityUnavailable) {
            const reconnecting = Object.assign(new Error("Your session is reconnecting. Please try again shortly."), {code:"auth_session_unavailable"});
            F.authError = reconnecting;
            F.authState = F.user ? "authenticated" : "error";
            emitAuth();
            throw reconnecting;
          }
          if (refreshed?.access_token && refreshed.access_token !== token)
            return F.refreshUser({user:refreshed.user || session.user,access_token:refreshed.access_token}, {force:true,tokenRefreshed:true});
          await invalidateFirebaseSession(sessionUserId);
          throw error;
        }
        if (error.status === 401 && F.firebase && tokenRefreshed) {
          await invalidateFirebaseSession(sessionUserId);
          throw error;
        }
        if (error.status === 401 && !F.firebase) {
          rejectedToken = token;
          await F.refreshUser(null);
        } else if (error.status === 403 && F.firebase) {
          F.authError = error;
          F.authState = F.user ? "authenticated" : "error";
          emitAuth();
        } else {
          F.authError = error;
          F.authState = F.user ? "authenticated" : "error";
          emitAuth();
        }
        throw error;
      } finally {
        if (verification?.promise === operation) verification = null;
      }
    })();
    verification = {token, promise: operation};
    return operation;
  };
  function restoreSession({force = false} = {}) {
    if (restoring) return restoring;
    restoring = (async () => {
      let version;
      do {
        version = authEventVersion;
        const { data, error } = await sessionWithTimeout();
        if (error) throw error;
        if (version !== authEventVersion) continue;
        await F.refreshUser(data.session, {force});
      } while (version !== authEventVersion);
    })().catch(error => {
      if (F.authState !== "unauthenticated") {
        F.authError = error;
        F.authState = F.user ? "authenticated" : "error";
      }
    }).finally(() => { restoring = null; });
    return restoring;
  }
  let booting = null, queuedAuth = false, queuedForce = false, observedToken;
  function firebaseTokenUid(token) {
    try {
      const payload = token.split(".")[1];
      if (!payload || typeof atob !== "function") return null;
      return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))).sub || null;
    } catch (_) { return null; }
  }
  function nativeFirebaseClient(config, nativeAuth) {
    let currentNativeUser = null;
    const nativeUser = async () => {
      currentNativeUser = (await nativeAuth.getCurrentUser())?.user || null;
      return currentNativeUser;
    };
    const nativeToken = async (forceRefresh = false) => {
      const result = await nativeAuth.getIdToken({forceRefresh});
      return result?.token || null;
    };
    const nativeSession = async (forceRefresh = false) => {
      const user = await nativeUser();
      if (!user) return null;
      const token = await nativeToken(forceRefresh);
      const current = await nativeUser();
      const tokenUid = firebaseTokenUid(token);
      if (!current || current.uid !== user.uid || (tokenUid && tokenUid !== user.uid))
        throw Object.assign(new Error("Firebase account changed while restoring the session."), {code:"auth_session_changed"});
      return {user:customerUser(user),access_token:token};
    };
    let dataToken = null, dataTokenUntil = 0;
    const customerUser = user => user ? {
      id: null,
      uid: user.uid,
      email: user.email || null,
      email_verified: Boolean(user.isEmailVerified !== undefined ? user.isEmailVerified : user.emailVerified),
      phone_number: user.phoneNumber || null,
      user_metadata: F.user?.user_metadata || {},
    } : null;
    const getDataToken = async () => {
      const user = await nativeUser();
      if (!user) return null;
      if (dataToken && Date.now() < dataTokenUntil) return dataToken;
      const firebaseToken = await nativeToken();
      const result = await request("auth/session", {}, firebaseToken, false);
      if (!result?.access_token) throw Error("Could not authorize customer data access.");
      dataToken = result.access_token;
      dataTokenUntil = Date.now() + Math.min(230000, (Number(result.expires_in) || 240) * 1000 - 10000);
      return dataToken;
    };
    const dataClient = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      accessToken: getDataToken,
      auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
    });
    const authCompat = {
      get currentUser() { return currentNativeUser; },
      getUser: async () => ({data: {user: customerUser(await nativeUser())}, error: null}),
      getSession: async () => ({data:{session:await nativeSession()},error:null}),
      refreshIdToken: async () => nativeSession(true),
      onAuthStateChange: callback => {
        let active = true;
        const emit = async event => {
          if (!active) return;
          const user = event?.user || null;
          currentNativeUser = user;
          if (!user) {
            try {
              const current = await nativeUser();
              if (current) {
                if (F.firebaseUid && current.uid !== F.firebaseUid) await F.refreshUser(null);
                return;
              }
            } catch (_) { return; }
            if (active) callback("SIGNED_OUT", null);
            return;
          }
            try {
              const token = await nativeToken();
              const current = await nativeUser();
              const tokenUid = firebaseTokenUid(token);
              if (!active) return;
              if (!current) {
                if (F.firebaseUid) await F.refreshUser(null);
                return;
              }
              if (current.uid !== user.uid || (tokenUid && tokenUid !== user.uid)) {
                if (F.firebaseUid && current.uid !== F.firebaseUid) await F.refreshUser(null);
                return;
              }
              callback("SIGNED_IN", {user: customerUser(current), access_token: token});
          } catch (error) {
            console.warn("FAMIPAY could not obtain the refreshed native Firebase token; retaining the saved session.", error);
          }
        };
        const listeners = [
          nativeAuth.addListener("authStateChange", emit),
          nativeAuth.addListener("idTokenChange", emit),
        ];
        return {unsubscribe: () => { active = false; Promise.all(listeners).then(handles => handles.forEach(handle => handle?.remove?.())); }};
      },
      updateUser: async payload => {
        if (payload?.password) await nativeAuth.updatePassword({newPassword: payload.password});
        if (payload?.email) await nativeAuth.verifyBeforeUpdateEmail({newEmail: payload.email});
        if (payload?.data && Object.keys(payload.data).length) {
          const token = await nativeToken();
          const result = await request("profile/metadata", {
            method: "PATCH",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({metadata: payload.data}),
          }, token);
          F.user = {...(F.user || {}), user_metadata: {...(F.user?.user_metadata || {}), ...(result.user_metadata || payload.data)}};
          emitAuth();
        }
        return {data: {user: customerUser(await nativeUser())}, error: null};
      },
      resetPasswordForEmail: async email => { await nativeAuth.sendPasswordResetEmail({email}); return {data: {}, error: null}; },
      signOut: async () => { dataToken = null; dataTokenUntil = 0; currentNativeUser = null; await nativeAuth.signOut(); return {error: null}; },
    };
    F.firebase = true;
    return new Proxy(dataClient, {
      get(target, property) {
        if (property === "auth") return authCompat;
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }
  async function restoreNativeCachedProfile() {
    const nativeAuth = window.FaminaNativeFirebaseAuth;
    const cached = window.FaminaSession?.user?.();
    if (!nativeAuth?.getCurrentUser || !cached || !cached.id ||
        window.FaminaSession?.provider?.() !== "firebase") return "no-cache";
    let timer;
    try {
      const result = await Promise.race([
        nativeAuth.getCurrentUser(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Error("Native identity lookup timed out.")), 4000); }),
      ]);
      const current = result?.user;
      if (!current) return "signed-out";
      const savedUid = cached.firebase_uid || cached.firebaseUid;
      const verified = cached.email_verified || cached.phone_verified || current.isEmailVerified || current.emailVerified || current.phoneNumber;
      if (savedUid && savedUid === current.uid && verified) {
        // Display/navigation cache only. F.api still requires the live Firebase SDK token.
        F.user = cached;
        F.firebaseUid = current.uid;
        return "matched";
      }
      return "different-user";
    } catch (error) {
      console.warn("FAMIPAY could not validate the cached native profile yet:", error?.message || error);
      return "unavailable";
    } finally {
      clearTimeout(timer);
    }
  }
  function initialize() {
    if (booting) return booting;
    booting = (async () => {
      initializing = true;
      try {
        if (!F.client) {
          if (window.FaminaNativeFirebaseAuth && window.Capacitor?.isNativePlatform?.()) {
            F.nativeIdentityReady = restoreNativeCachedProfile();
            await F.nativeIdentityReady;
          }
          F.config = await request("/config");
          if (window.FaminaNativeFirebaseAuth && window.Capacitor?.isNativePlatform?.()) {
            if (!window.supabase?.createClient || !F.config.configured) throw Error("Authentication setup is incomplete.");
            F.client = nativeFirebaseClient(F.config, window.FaminaNativeFirebaseAuth);
          } else if (!window.firebase || !window.FAMINA_FIREBASE_CONFIG) {
            // Test harnesses may inject the old SDK; deployed pages never load it.
            if (!window.supabase || !F.config.configured) throw Error("Authentication setup is incomplete.");
            F.client = window.supabase.createClient(F.config.supabaseUrl, F.config.supabaseAnonKey, {auth:{flowType:"pkce",persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
          } else {
            if (!firebase.apps.length) firebase.initializeApp(window.FAMINA_FIREBASE_CONFIG);
            const auth = firebase.auth();
            await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
            // On a full-page redirect Firebase restores its persisted user asynchronously.
            // Do not let the app's private-page guard mistake that initial loading window
            // for a signed-out session.
            if (typeof auth.authStateReady === "function") {
              await auth.authStateReady();
            } else {
              await new Promise((resolve, reject) => {
                let unsubscribe = null;
                const timer = setTimeout(() => {
                  unsubscribe?.();
                  reject(new Error("Timed out while restoring your sign-in session."));
                }, 10000);
                unsubscribe = auth.onAuthStateChanged(
                  () => { clearTimeout(timer); unsubscribe?.(); resolve(); },
                  error => { clearTimeout(timer); unsubscribe?.(); reject(error); },
                );
              });
            }
            if (!window.supabase?.createClient) throw Error("Secure customer data service is unavailable. Please reload and try again.");
            F.firebase = true;
            let dataToken = null, dataTokenUntil = 0, phoneConfirmation = null, phoneVerifier = null, phoneVerificationId = null, phoneChangeNumber = null;
            const customerUser = () => F.user ? { ...F.user, uid: auth.currentUser?.uid || F.firebaseUid, user_metadata: F.user.user_metadata || {} } : (auth.currentUser ? { id: null, uid: auth.currentUser.uid, email: auth.currentUser.email, user_metadata: {} } : null);
            const getDataToken = async () => {
              if (!auth.currentUser) return null;
              if (dataToken && Date.now() < dataTokenUntil) return dataToken;
              const firebaseToken = await auth.currentUser.getIdToken();
              const result = await request("auth/session", {}, firebaseToken, false);
              if (!result?.access_token) throw Error("Could not authorize customer data access.");
              dataToken = result.access_token;
              dataTokenUntil = Date.now() + Math.min(230000, (Number(result.expires_in) || 240) * 1000 - 10000);
              return dataToken;
            };
            const dataClient = window.supabase.createClient(F.config.supabaseUrl, F.config.supabaseAnonKey, {
              accessToken: getDataToken,
              auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
            });
            const authCompat = {
              get currentUser() { return auth.currentUser; },
              getUser: async () => ({ data: { user: customerUser() }, error: null }),
              getSession: async () => ({ data: { session: auth.currentUser ? { user: customerUser(), access_token: await auth.currentUser.getIdToken() } : null }, error: null }),
              refreshIdToken: async () => {
                const user = auth.currentUser;
                if (!user) return null;
                const access_token = await user.getIdToken(true);
                const tokenUid = firebaseTokenUid(access_token);
                if (auth.currentUser?.uid !== user.uid || (tokenUid && tokenUid !== user.uid))
                  return {user:{uid:auth.currentUser?.uid || null},access_token,identityChanged:true};
                return {user: {uid:user.uid}, access_token};
              },
              onAuthStateChange: callback => {
                const observer = window.FaminaFirebaseAuthObserver;
                if (observer?.subscribe) return observer.subscribe(auth, callback);
                // Keep authentication working if the optional observer script is
                // unavailable during a cached or offline page refresh.
                return auth.onIdTokenChanged(user => {
                  if (!user) {
                    callback('SIGNED_OUT', null);
                    return;
                  }
                  Promise.resolve(user.getIdToken())
                    .then(accessToken => callback('SIGNED_IN', {
                      user: { uid: user.uid },
                      access_token: accessToken,
                    }))
                    .catch(error => console.warn('FAMIPAY could not refresh the Firebase ID token.', error));
                });
              },
              updateUser: async payload => {
                const user = auth.currentUser;
                if (!user) throw Error("Please sign in again.");
                if (payload?.password) await user.updatePassword(payload.password);
                if (payload?.email) await user.verifyBeforeUpdateEmail(payload.email);
                if (payload?.phone) {
                  if (!document.getElementById("famipay-phone-recaptcha")) {
                    const node = document.createElement("div"); node.id = "famipay-phone-recaptcha"; document.body.append(node);
                  }
                  phoneVerifier = new firebase.auth.RecaptchaVerifier("famipay-phone-recaptcha", { size: "invisible" }, auth);
                  phoneChangeNumber = String(payload.phone);
                  if (user.phoneNumber) {
                    const provider = new firebase.auth.PhoneAuthProvider(auth);
                    phoneVerificationId = await provider.verifyPhoneNumber(phoneChangeNumber, phoneVerifier);
                    phoneConfirmation = null;
                  } else {
                    if (typeof user.linkWithPhoneNumber !== "function") throw Error("Phone number linking is not supported by this Firebase project configuration.");
                    phoneConfirmation = await user.linkWithPhoneNumber(phoneChangeNumber, phoneVerifier);
                    phoneVerificationId = null;
                  }
                }
                if (payload?.data && Object.keys(payload.data).length) {
                  const token = await user.getIdToken();
                  const result = await request("profile/metadata", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ metadata: payload.data }) }, token);
                  F.user = { ...(F.user || {}), user_metadata: { ...(F.user?.user_metadata || {}), ...(result.user_metadata || payload.data) } };
                  if (payload.data.nickname && user.displayName !== payload.data.nickname) await user.updateProfile({ displayName: payload.data.nickname });
                  if (payload.data.avatar_url && user.photoURL !== payload.data.avatar_url) await user.updateProfile({ photoURL: payload.data.avatar_url });
                  emitAuth();
                }
                return { data: { user: customerUser() }, error: null };
              },
              verifyOtp: async ({ token, type }) => {
                if (type !== "phone_change" || (!phoneConfirmation && !phoneVerificationId) || !/^\\d{4,8}$/.test(String(token || ""))) throw Error("Phone verification code is invalid or expired.");
                let verifiedUser;
                if (phoneVerificationId) {
                  const credential = firebase.auth.PhoneAuthProvider.credential(phoneVerificationId, String(token).trim());
                  await auth.currentUser.updatePhoneNumber(credential);
                  verifiedUser = auth.currentUser;
                } else {
                  const result = await phoneConfirmation.confirm(String(token).trim());
                  verifiedUser = result.user;
                }
                phoneConfirmation = null; phoneVerificationId = null;
                phoneVerifier?.clear?.(); phoneVerifier = null;
                const parts = String(F.user?.name || "").trim().split(/\\s+/).filter(Boolean);
                const firstName = F.user?.first_name || parts[0] || "";
                const lastName = F.user?.last_name || parts.slice(1).join(" ");
                if (!firstName || !lastName) throw Error("Complete your first and last name before changing your phone number.");
                const firebaseToken = await verifiedUser.getIdToken(true);
                await request("profile", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ firstName, lastName, phone: phoneChangeNumber }),
                }, firebaseToken);
                phoneChangeNumber = null;
                await F.refreshUser({ user: { uid: verifiedUser.uid }, access_token: firebaseToken }, { force: true });
                return { data: { user: customerUser() }, error: null };
              },
              resetPasswordForEmail: async email => { await auth.sendPasswordResetEmail(email); return { data: {}, error: null }; },
              signOut: async () => {
                dataToken = null; dataTokenUntil = 0;
                await auth.signOut();
                if (window.FaminaNativeFirebaseAuth) await window.FaminaNativeFirebaseAuth.signOut();
                return { error: null };
              },
            };
            F.client = new Proxy(dataClient, {
              get(target, property) {
                if (property === "auth") return authCompat;
                const value = Reflect.get(target, property, target);
                return typeof value === "function" ? value.bind(target) : value;
              },
            });
          }
          F.client.auth.onAuthStateChange((event, session) => {
            if (event === "INITIAL_SESSION" && initializing) return;
            const token = session?.access_token || null;
            if (event !== "USER_UPDATED" && (token === observedToken || (token === verifiedToken && F.user))) return;
            observedToken = token;
            authEventVersion++;
            if (event === "SIGNED_OUT") F.refreshUser(null);
            queuedForce ||= event === "USER_UPDATED";
            if (queuedAuth) return;
            queuedAuth = true;
            setTimeout(() => {
              queuedAuth = false;
              const force = queuedForce;
              queuedForce = false;
              restoreSession({force});
            }, 0);
          });
        }
        F.setupError = null;
        await restoreSession();
      } catch (error) {
        F.setupError = error;
        F.authError = error;
        F.authState = F.user ? "authenticated" : "error";
        emitAuth();
      } finally { initializing = false; }
    })().finally(() => { booting = null; });
    return booting;
  }
  F.retryAuth = () => F.client ? restoreSession({force:true}) : initialize();
  window.addEventListener("online", () => {
    if (F.authState !== "unauthenticated" && (F.authError || !F.client)) F.retryAuth();
  });
  F.ready = initialize();
  F.ready.then(() => window.FaminaLoading?.ready?.());
  // Firebase does not provide Supabase Realtime channels. Poll the authenticated
  // Render API instead; the server applies customer-scoped RLS for every request.
  F.subscribe = async (table, filter, callback, status) => {
    await F.ready;
    if (!F.client || !F.user) return () => {};
    if (table !== "notifications") return () => {};
    let active = true;
    let timer = null;
    let refreshing = false;
    let known = new Set();
    let initialized = false;
    const userId = F.user.id;
    const refresh = async () => {
      if (!active || F.user?.id !== userId || refreshing) return;
      refreshing = true;
      try {
        const rows = await F.api("/notifications", { background: true });
        const current = Array.isArray(rows) ? rows : [];
        for (const row of current) {
          const id = String(row.id || row.created_at || "");
          if (id && !known.has(id)) {
            if (initialized) callback({ eventType: "INSERT", new: row });
            known.add(id);
          }
        }
        if (known.size > 500) known = new Set([...known].slice(-250));
        initialized = true;
        status?.("SUBSCRIBED");
      } catch (error) {
        status?.("CHANNEL_ERROR");
        console.warn("Notification refresh failed", error);
      } finally {
        refreshing = false;
        if (active) timer = setTimeout(refresh, 30000);
      }
    };
    const pushed = () => { clearTimeout(timer); void refresh(); };
    const stop = () => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      window.removeEventListener("famina-signed-out", stop);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("famina-notifications-updated", pushed);
    };
    window.addEventListener("famina-signed-out", stop, { once: true });
    window.addEventListener("pagehide", stop, { once: true });
    window.addEventListener("famina-notifications-updated", pushed);
    await refresh();
    return stop;
  };
  async function showLoginSuccess() {
    await F.ready;
    if (!F.user || (!F.user.email_verified && !F.user.phone_verified) ||
        /\/(login|register)\.html$/.test(location.pathname) ||
        (!F.user.onboarding_complete && !/\/famipay-onboarding\.html$/.test(location.pathname))) return;
    const url = new URL(location.href);
    const querySuccess = url.searchParams.get("login") === "success";
    if (querySuccess) {
      url.searchParams.delete("login");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    let receipt = null;
    try {
      receipt = JSON.parse(sessionStorage.getItem("famina-login-success") || "null");
      sessionStorage.removeItem("famina-login-success");
    } catch (_) { /* A blocked storage area must not interrupt authentication. */ }
    const recentSuccess = receipt?.userId === F.user.id &&
      Date.now() - receipt.at >= 0 && Date.now() - receipt.at < 60000;
    if (recentSuccess || querySuccess) F.notify("Login successful!", "success");
  }
  document.addEventListener("DOMContentLoaded", showLoginSuccess);
  window.addEventListener("famina-auth-updated", showLoginSuccess);
  document.addEventListener("DOMContentLoaded", async () => {
    await F.ready;
    if (!F.user) return;
    const stop = await F.subscribe(
      "notifications",
      "user_id=eq." + F.user.id,
      (event) => {
        if (event.eventType === "INSERT") F.notify("Order updated.");
      },
    );
    window.addEventListener("pagehide", stop, { once: true });
  });
})();
