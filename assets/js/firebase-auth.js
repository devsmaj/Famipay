(function () {
  const F = window.Famina, panel = document.getElementById('firebase-auth');
  if (!F || !panel || panel.dataset.authInitialized) return;
  panel.dataset.authInitialized = 'true';
  const $ = id => document.getElementById(id);
  const phoneForm = $('phone-form'), codeForm = $('phone-code-form'), resetForm = $('password-reset-form');
  const email = $('auth-email'), phone = $('auth-phone'), password = $('auth-password'), confirm = $('auth-confirm-password');
  const code = $('auth-code'), methodEmail = $('auth-use-email'), methodPhone = $('auth-use-phone');
  const emailGroup = $('auth-email-group'), phoneGroup = $('auth-phone-group'), terms = $('auth-terms');
  const isRegistration = document.body.dataset.authPage === 'register';
  let method = 'email', confirmationResult = null, busy = false, resendAt = 0, recovery = false;
  const t = (key, fallback) => window.i18n?.t(`auth.errors.${key}`, fallback) || fallback;
  const label = (key, fallback) => window.i18n?.t(`auth.${key}`, fallback) || fallback;
  const notify = (message, type = 'error') => F.notify(message, type);
  const nativeAuth = window.FaminaNativeFirebaseAuth;
  const isNativeAuth = Boolean(nativeAuth && window.Capacitor?.isNativePlatform?.());
  async function syncEmailLanguage() {
    const languageCode = ['fr','ar'].includes(document.documentElement.lang.slice(0,2)) ? document.documentElement.lang.slice(0,2) : 'en';
    if (isNativeAuth) await nativeAuth.setLanguageCode({languageCode});
    else auth.languageCode = languageCode;
  }
  const normalisePhone = value => {
    const compact = String(value || '').trim().replace(/[\s().-]/g, '');
    if (/^\d{8}$/.test(compact)) return `+235${compact}`;
    if (/^\+235\d{8}$/.test(compact)) return compact;
    throw Error(t('phone', 'Enter a valid Chad phone number.'));
  };
  const normaliseEmail = value => {
    const result = String(value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw Error(t('email', 'Enter a valid email address.'));
    return result;
  };
  const setMethod = value => {
    method = value === 'phone' ? 'phone' : 'email';
    const isEmail = method === 'email';
    emailGroup.hidden = !isEmail; phoneGroup.hidden = isEmail;
    email.required = isEmail; phone.required = !isEmail;
    methodEmail.setAttribute('aria-pressed', String(isEmail)); methodPhone.setAttribute('aria-pressed', String(!isEmail));
  };
  methodEmail.addEventListener('click', () => setMethod('email'));
  methodPhone.addEventListener('click', () => setMethod('phone'));
  phone.addEventListener('input', () => { phone.value = phone.value.replace(/^\s*\+235\s*/, ''); });
  const redirect = (path) => { location.replace(path); };
  const session = async user => {
    const token = isNativeAuth
      ? (await nativeAuth.getIdToken({forceRefresh: true})).token
      : await user.getIdToken(true);
    await F.ready;
    const identity = { access_token: token, user: { uid: user.uid, id: user.uid, email: user.email, email_verified: user.emailVerified, phone_number: user.phoneNumber } };
    for (let attempt = 0; ; attempt++) {
      try {
        if (isNativeAuth && !F.client && F.retryAuth) await F.retryAuth();
        await F.refreshUser(identity);
        if (F.user && F.authState === 'authenticated' && !F.authError) break;
        throw F.authError || Object.assign(Error(t('server', 'Could not verify your account. Please try again.')), {code:'profile_not_ready'});
      } catch (error) {
        const transient = ['network_error','timeout','profile_not_ready'].includes(error.code) || [502,503,504].includes(error.status);
        if (!transient || attempt >= 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        const current = isNativeAuth ? (await nativeAuth.getCurrentUser())?.user : auth?.currentUser;
        if (!current || current.uid !== user.uid) throw Error(t('failed', 'Authentication failed. Please try again.'));
      }
    }
    if (!F.user.onboarding_complete) return redirect('famipay-onboarding.html');
    redirect('famipay-app.html?login=success');
  };
  const run = async (button, action) => {
    if (busy) return;
    busy = true; if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
    const done = button ? (window.FaminaLoading?.button?.(button) || (() => {})) : (() => {});
    try { await ensureAuth(); await action(); } catch (error) {
      const code = error?.code || '';
      const mapped = code.includes('too-many') ? t('rate_limit', 'Too many attempts. Please wait before trying again.') :
        code.includes('email-already') || code.includes('account-exists') ? label('account_exists', 'This account is already registered. Please sign in instead.') :
        code.includes('invalid-verification-code') ? t('code', 'The verification code is invalid or expired.') :
        code.includes('requires-recent-login') ? t('recent_login', 'Please sign in again before changing your password.') :
        ['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].includes(code) ? F.t('Email or password is incorrect. You can reset your password.') :
        code === 'auth/user-disabled' ? F.t('Account access is disabled.') :
        error.status || code === 'network_error' || code === 'timeout' ? F.t('Account service is unavailable. Please try again shortly.') :
        code ? t('failed', 'Authentication failed. Please try again.') : error.message || t('failed', 'Authentication failed. Please try again.');
      notify(mapped, code.includes('email-already') ? 'info' : 'error');
    } finally { done(); busy = false; if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
  };
  let auth;
  async function ensureAuth() {
    if (isNativeAuth || auth) return;
    if (!window.firebase || !window.FAMINA_FIREBASE_CONFIG) throw Error(t('failed', 'Authentication is unavailable. Please reload and try again.'));
    const app = window.firebase.apps.length ? window.firebase.app() : window.firebase.initializeApp(window.FAMINA_FIREBASE_CONFIG);
    auth = app.auth();
    await auth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);
  }
  document.querySelectorAll('[data-password-toggle]').forEach(button => {
    button.addEventListener('click', () => {
      const field = $(button.dataset.passwordToggle);
      if (!field) return;
      const visible = field.type === 'password';
      field.type = visible ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(visible));
      button.setAttribute('aria-label', visible ? label('hide_password', 'Hide password') : label('show_password', 'Show password'));
    });
  });
  let verifier;
  let nativePhoneVerificationId = null;
  let nativePhoneListenersReady = false;
  async function ensureNativePhoneListeners() {
    if (!isNativeAuth || nativePhoneListenersReady) return;
    nativePhoneListenersReady = true;
    await nativeAuth.addListener('phoneCodeSent', event => {
      nativePhoneVerificationId = event.verificationId;
    });
    await nativeAuth.addListener('phoneVerificationCompleted', event => {
      if (event?.result?.user) session(event.result.user).catch(error => notify(error.message));
    });
    await nativeAuth.addListener('phoneVerificationFailed', () => {
      notify(t('failed', 'Authentication failed. Please try again.'));
    });
  }
  function getVerifier() {
    if (!verifier) verifier = new window.firebase.auth.RecaptchaVerifier('recaptcha-container', { size: 'invisible' });
    return verifier;
  }
  async function sendPhoneCode(number) {
    if (isNativeAuth) {
      await ensureNativePhoneListeners();
      nativePhoneVerificationId = null;
      await nativeAuth.signInWithPhoneNumber({phoneNumber: number});
      confirmationResult = {native: true};
      resendAt = Date.now() + 60000;
      $('sent-phone').textContent = number; phoneForm.hidden = true; codeForm.hidden = false; code.focus();
      notify(t('sent', 'Verification code sent.'), 'success');
      return;
    }
    confirmationResult = await auth.signInWithPhoneNumber(number, getVerifier());
    resendAt = Date.now() + 60000;
    $('sent-phone').textContent = number; phoneForm.hidden = true; codeForm.hidden = false; code.focus();
    notify(t('sent', 'Verification code sent.'), 'success');
  }
  phoneForm.addEventListener('submit', e => {
    e.preventDefault();
    run(e.submitter, async () => {
      if (method === 'email') {
        const value = normaliseEmail(email.value);
        if (isRegistration && password.value.length < 8) throw Error(t('password_length', 'Use at least 8 characters for your password.'));
        if (isRegistration) {
          if (!terms?.checked) throw Error(t('terms_required', 'Please agree to the terms and privacy policy.'));
          if (password.value !== confirm.value) throw Error(t('password_mismatch', 'Passwords do not match.'));
          const result = isNativeAuth
            ? await nativeAuth.createUserWithEmailAndPassword({email: value, password: password.value})
            : await auth.createUserWithEmailAndPassword(value, password.value);
          try { sessionStorage.setItem('famina-pending-email-verification', value); } catch (_) {}
          await syncEmailLanguage();
          if (isNativeAuth) await nativeAuth.sendEmailVerification({});
          else await result.user.sendEmailVerification({ url: new URL('verify-email.html', location.href).href });
          notify(label('verification_sent', 'Verification email sent. Please check your inbox.'), 'success');
          return redirect('verify-email.html');
        }
        const result = isNativeAuth
          ? await nativeAuth.signInWithEmailAndPassword({email: value, password: password.value})
          : await auth.signInWithEmailAndPassword(value, password.value);
        if (!result.user.emailVerified) { try { sessionStorage.setItem('famina-pending-email-verification', value); } catch (_) {} return redirect('verify-email.html'); }
        return session(result.user);
      }
      await sendPhoneCode(normalisePhone(phone.value));
    });
  });
  $('resend-code')?.addEventListener('click', e => run(e.currentTarget, async () => {
    if (!confirmationResult || Date.now() < resendAt) throw Error(t('wait', 'Please wait before requesting another code.'));
    await sendPhoneCode(normalisePhone(phone.value));
  }));
  $('change-phone')?.addEventListener('click', () => { confirmationResult = null; phoneForm.hidden = false; codeForm.hidden = true; });
  codeForm.addEventListener('submit', e => {
    e.preventDefault();
    run(e.submitter, async () => {
      if (!confirmationResult || !/^\d{6}$/.test(code.value.trim())) throw Error(t('code', 'Enter the six-digit SMS code.'));
      const result = isNativeAuth
        ? await nativeAuth.confirmVerificationCode({verificationId: nativePhoneVerificationId, verificationCode: code.value.trim()})
        : await confirmationResult.confirm(code.value.trim());
      if (isRegistration && password.value) {
        if (password.value !== confirm.value) throw Error(t('password_mismatch', 'Passwords do not match.'));
        if (isNativeAuth) await nativeAuth.updatePassword({newPassword: password.value});
        else await result.user.updatePassword(password.value);
      }
      await session(result.user);
    });
  });
  $('reset-password')?.addEventListener('click', e => run(e.currentTarget, async () => {
    const value = normaliseEmail(email.value);
    await syncEmailLanguage();
    if (isNativeAuth) await nativeAuth.sendPasswordResetEmail({email: value});
    else await auth.sendPasswordResetEmail(value, { url: new URL('login.html?recovery=1', location.href).href });
    notify(label('password_reset_email_sent', 'Password reset email sent.'), 'success');
  }));
  resetForm?.addEventListener('submit', e => e.preventDefault());
  F.ready.then(() => {
    if (isNativeAuth) nativeAuth.getCurrentUser().then(result => {
      if (result?.user && !isRegistration) session(result.user).catch(() => {});
    }).catch(() => {});
    else if (!isRegistration && !new URLSearchParams(location.search).has('recovery')) {
      ensureAuth().then(() => {
        const unsubscribe = auth.onAuthStateChanged(user => {
          queueMicrotask(() => unsubscribe());
          if (user && (user.emailVerified || user.phoneNumber)) session(user).catch(() => {});
        });
      }).catch(() => {});
    }
  });
})();
