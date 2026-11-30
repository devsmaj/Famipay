(function () {
  if (window.Famina?.ready) return;
  const F = (window.Famina = { client: null, user: null, config: null, authState: "checking", firebaseUid: null, firebase: false });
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
        const message = data.code
          ? window.i18n?.apiError(data.code, data.field, data.message)
          : window.i18n?.translateText(data.message || '');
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
  const apiRequest = async (path, options = {}, foreground = true) => {
    if (
      (options.method || "GET") === "GET" &&
      /^\/(menu|restaurants)(\?|$)/.test(path)
    ) {
      return request(path, options, undefined, foreground);
    }
    await F.ready;
    if (!F.user) { const error = F.authError || F.setupError || new Error("Please sign in again."); error.status ||= 401; throw error; }
    const session = F.client
      ? (await sessionWithTimeout()).data.session
      : null;
    if (!session) {
      await F.refreshUser(null);
      const error = new Error("Please sign in again."); error.status = 401; throw error;
    }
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
      if (error.status === 401 && F.user && verifiedToken === session?.access_token) {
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
  F.refreshUser = (session, { force = true } = {}) => {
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
        const data = await request("/auth/me", {}, token);
        if (revision !== identityRevision) return;
        if (!data.user?.id) throw Error("Service unavailable. Please try again.");
        const previous = F.user;
        window.FaminaSession.save(token, data.user, window.firebase ? "firebase" : "supabase");
        F.user = data.user;
        F.authState = "authenticated";
        F.authError = null;
        verifiedToken = token;
        rejectedToken = null;
        if (previous && previous.id !== data.user.id) window.dispatchEvent(new Event("famina-signed-out"));
        if (JSON.stringify(previous) !== JSON.stringify(data.user)) emitAuth();
      } catch (error) {
        if (revision !== identityRevision) return;
        if ([401,403].includes(error.status)) {
          rejectedToken = token;
          await F.refreshUser(null);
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
  function initialize() {
    if (booting) return booting;
    booting = (async () => {
      initializing = true;
      try {
        if (!F.client) {
          F.config = await request("/config");
          if (!window.firebase || !window.FAMINA_FIREBASE_CONFIG) {
            // Test harnesses may inject the old SDK; deployed pages never load it.
            if (!window.supabase || !F.config.configured) throw Error("Authentication setup is incomplete.");
            F.client = window.supabase.createClient(F.config.supabaseUrl, F.config.supabaseAnonKey, {auth:{flowType:"pkce",persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
          } else {
            if (!firebase.apps.length) firebase.initializeApp(window.FAMINA_FIREBASE_CONFIG);
            const auth = firebase.auth();
            await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
            F.firebase = true;
            F.client = { auth: {
              get currentUser() { return auth.currentUser; },
              getUser: async () => ({ data: { user: auth.currentUser }, error: null }),
              getSession: async () => ({ data: { session: auth.currentUser ? { user: auth.currentUser, access_token: await auth.currentUser.getIdToken() } : null }, error: null }),
              onAuthStateChange: callback => auth.onIdTokenChanged(async user => callback(user ? "SIGNED_IN" : "SIGNED_OUT", user ? { user, access_token: await user.getIdToken() } : null)),
              signOut: async () => {
                await auth.signOut();
                if (window.FaminaNativeFirebaseAuth) await window.FaminaNativeFirebaseAuth.signOut();
                return { error: null };
              },
            }};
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
    if (F.authState === "error") return F.retryAuth();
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
    let known = new Set();
    const userId = F.user.id;
    const refresh = async () => {
      if (!active || F.user?.id !== userId) return;
      try {
        const rows = await F.api("/notifications", { background: true });
        const current = Array.isArray(rows) ? rows : [];
        for (const row of current) {
          const id = String(row.id || row.created_at || "");
          if (id && !known.has(id)) {
            if (known.size) callback({ eventType: "INSERT", new: row });
            known.add(id);
          }
        }
        if (known.size > 500) known = new Set([...known].slice(-250));
        status?.("SUBSCRIBED");
      } catch (error) {
        status?.("CHANNEL_ERROR");
        console.warn("Notification refresh failed", error);
      } finally {
        if (active) timer = setTimeout(refresh, 30000);
      }
    };
    const stop = () => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      window.removeEventListener("famina-signed-out", stop);
      window.removeEventListener("pagehide", stop);
    };
    window.addEventListener("famina-signed-out", stop, { once: true });
    window.addEventListener("pagehide", stop, { once: true });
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
