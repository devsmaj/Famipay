'use strict';
const { initFirebaseAdmin } = require('./firebase-auth');
const { getMessaging } = require('firebase-admin/messaging');

const EVENT_COPY = {
  payment_pin_changed: ['Payment PIN changed', 'Your FAMIPAY payment PIN was changed successfully. If this was not you, contact support immediately.'],
  account_setup_completed: ['Welcome to FAMIPAY', 'Your account setup is complete and your payment PIN is ready.'],
  identity_document_submitted: ['Identity document submitted', 'Your identity document was submitted for verification.'],
  identity_submitted: ['Identity verification submitted', 'Your identity verification is awaiting review.'],
  identity_verified: ['Identity verified', 'Your identity verification was approved.'],
  identity_rejected: ['Identity verification rejected', 'Your identity verification was not approved. Open FAMIPAY to review the result.'],
  identity_update_requested: ['KYC update required', 'Your identity information needs correction. Open FAMIPAY and use Edit KYC Information to resubmit it.'],
  payment_request_created: ['Payment request created', 'Your payment request is ready to share.'],
  payment_request_cancelled: ['Payment request cancelled', 'Your payment request was cancelled.'],
  successful_login: ['New account login', 'A new login was detected on your account.'],
  successful_logout: ['Signed out', 'Your FAMIPAY session was signed out.'],
  profile_updated: ['Profile updated', 'Your account profile was updated.'],
  card_issued: ['Virtual card ready', 'Your virtual card is ready to use.'],
  card_pending: ['Virtual card pending', 'Your virtual card request is still being processed.'],
  card_failed: ['Virtual card request failed', 'Your virtual card request could not be completed.'],
  card_terminated: ['Virtual card closed', 'Your virtual card has been closed.'],
  card_frozen: ['Virtual card frozen', 'Your virtual card has been frozen.'],
  card_unfrozen: ['Virtual card unfrozen', 'Your virtual card is active again.'],
  card_freeze_pending: ['Card freeze pending', 'Your card freeze request is awaiting confirmation.'],
  card_unfreeze_pending: ['Card unfreeze pending', 'Your card unfreeze request is awaiting confirmation.'],
  card_funding_success: ['Card funded', 'Your virtual card was funded successfully.'],
  card_funding_failed: ['Card funding failed', 'Your card funding failed and reserved funds were released.'],
  card_funding_pending: ['Card funding pending', 'Your card funding is pending. Your card balance updates automatically when confirmed.'],
  card_withdrawal_success: ['Card withdrawal complete', 'Your virtual card withdrawal succeeded.'],
  card_withdrawal_failed: ['Card withdrawal failed', 'Your virtual card withdrawal failed.'],
  card_withdrawal_pending: ['Card withdrawal pending', 'Your virtual card withdrawal is pending. Your card balance updates automatically when confirmed.'],
  card_transaction: ['Card transaction confirmed', 'A card transaction was confirmed by the issuer.'],
  card_transaction_failed: ['Card transaction declined', 'A card transaction was declined.'],
  card_transaction_pending: ['Card transaction pending', 'A card transaction is awaiting confirmation.'],
  card_authorization_declined: ['Card payment declined', 'A card payment authorization was declined.'],
  transfer_received: ['Money received', 'You received money in your FAMIPAY wallet.'],
  transfer_sent: ['Transfer successful', 'Your transfer was successful.'],
  transfer_created: ['Transfer sent', 'Your money transfer was created.'],
  transfer_successful: ['Transfer successful', 'Your money transfer completed successfully.'],
  transfer_failed: ['Transfer failed', 'Your money transfer could not be completed.'],
  mobile_money_pending: ['Mobile money pending', 'Your mobile money payment is pending.'],
  mobile_money_processing: ['Mobile money processing', 'Your mobile money payment is being processed.'],
  mobile_money_requires_otp: ['Payment confirmation required', 'Your mobile money payment needs confirmation.'],
  mobile_money_succeeded: ['Mobile money successful', 'Your mobile money payment completed successfully.'],
  mobile_money_successful: ['Mobile money successful', 'Your mobile money payment completed successfully.'],
  mobile_money_failed: ['Mobile money failed', 'Your mobile money payment failed.'],
  mobile_money_expired: ['Mobile money expired', 'Your mobile money payment expired.'],
  mobile_money_cancelled: ['Mobile money cancelled', 'Your mobile money payment was cancelled.'],
  mobile_money_rejected: ['Mobile money rejected', 'Your mobile money payment was rejected.'],
  mobile_money_reconciliation_required: ['Payment under review', 'Your payment is awaiting provider verification. Do not retry it yet.'],
};

const LOCALIZED_TITLES = {
  "payment_pin_changed": [
    "Code PIN modifié",
    "تم تغيير رمز الدفع"
  ],
  "account_setup_completed": [
    "Bienvenue sur FAMIPAY",
    "مرحبًا بك في FAMIPAY"
  ],
  "identity_document_submitted": [
    "Document envoyé",
    "تم إرسال وثيقة الهوية"
  ],
  "identity_submitted": [
    "Vérification d’identité envoyée",
    "تم إرسال طلب التحقق من الهوية"
  ],
  "identity_verified": [
    "Identité vérifiée",
    "تم التحقق من الهوية"
  ],
  "identity_rejected": [
    "Vérification refusée",
    "تم رفض التحقق من الهوية"
  ],
  "identity_update_requested": [
    "Mise à jour KYC requise",
    "تحديث بيانات الهوية مطلوب"
  ],
  "payment_request_created": [
    "Demande de paiement créée",
    "تم إنشاء طلب الدفع"
  ],
  "payment_request_cancelled": [
    "Demande de paiement annulée",
    "تم إلغاء طلب الدفع"
  ],
  "successful_login": [
    "Nouvelle connexion",
    "تسجيل دخول جديد"
  ],
  "successful_logout": [
    "Déconnexion réussie",
    "تم تسجيل الخروج"
  ],
  "profile_updated": [
    "Profil mis à jour",
    "تم تحديث الملف الشخصي"
  ],
  "card_issued": [
    "Carte virtuelle prête",
    "بطاقتك الافتراضية جاهزة"
  ],
  "card_pending": [
    "Carte en attente",
    "البطاقة قيد المعالجة"
  ],
  "card_failed": [
    "Échec de la demande de carte",
    "فشل طلب البطاقة"
  ],
  "card_terminated": [
    "Carte clôturée",
    "تم إغلاق البطاقة"
  ],
  "card_frozen": [
    "Carte bloquée",
    "تم تجميد البطاقة"
  ],
  "card_unfrozen": [
    "Carte débloquée",
    "تم إلغاء تجميد البطاقة"
  ],
  "card_freeze_pending": [
    "Blocage en attente",
    "تجميد البطاقة قيد الانتظار"
  ],
  "card_unfreeze_pending": [
    "Déblocage en attente",
    "إلغاء تجميد البطاقة قيد الانتظار"
  ],
  "card_funding_success": [
    "Recharge de carte réussie",
    "تم شحن البطاقة بنجاح"
  ],
  "card_funding_failed": [
    "Échec de la recharge",
    "فشل شحن البطاقة"
  ],
  "card_funding_pending": [
    "Recharge en attente",
    "شحن البطاقة قيد الانتظار"
  ],
  "card_withdrawal_success": [
    "Retrait de carte réussi",
    "تم السحب من البطاقة بنجاح"
  ],
  "card_withdrawal_failed": [
    "Échec du retrait de carte",
    "فشل السحب من البطاقة"
  ],
  "card_withdrawal_pending": [
    "Retrait de carte en attente",
    "السحب من البطاقة قيد الانتظار"
  ],
  "card_transaction": [
    "Transaction de carte confirmée",
    "تم تأكيد معاملة البطاقة"
  ],
  "card_transaction_failed": [
    "Transaction de carte refusée",
    "تم رفض معاملة البطاقة"
  ],
  "card_transaction_pending": [
    "Transaction de carte en attente",
    "معاملة البطاقة قيد الانتظار"
  ],
  "card_authorization_declined": [
    "Paiement par carte refusé",
    "تم رفض الدفع بالبطاقة"
  ],
  "transfer_received": [
    "Argent reçu",
    "تم استلام الأموال"
  ],
  "transfer_sent": [
    "Transfert réussi",
    "تم التحويل بنجاح"
  ],
  "transfer_created": [
    "Transfert créé",
    "تم إنشاء التحويل"
  ],
  "transfer_successful": [
    "Transfert réussi",
    "تم التحويل بنجاح"
  ],
  "transfer_failed": [
    "Échec du transfert",
    "فشل التحويل"
  ],
  "mobile_money_pending": [
    "Paiement mobile en attente",
    "الدفع عبر الهاتف قيد الانتظار"
  ],
  "mobile_money_processing": [
    "Paiement mobile en cours",
    "جارٍ معالجة الدفع عبر الهاتف"
  ],
  "mobile_money_requires_otp": [
    "Confirmation requise",
    "تأكيد الدفع مطلوب"
  ],
  "mobile_money_succeeded": [
    "Paiement mobile réussi",
    "تم الدفع عبر الهاتف بنجاح"
  ],
  "mobile_money_successful": [
    "Paiement mobile réussi",
    "تم الدفع عبر الهاتف بنجاح"
  ],
  "mobile_money_failed": [
    "Échec du paiement mobile",
    "فشل الدفع عبر الهاتف"
  ],
  "mobile_money_expired": [
    "Paiement mobile expiré",
    "انتهت صلاحية الدفع"
  ],
  "mobile_money_cancelled": [
    "Paiement mobile annulé",
    "تم إلغاء الدفع"
  ],
  "mobile_money_rejected": [
    "Paiement mobile refusé",
    "تم رفض الدفع"
  ],
  "mobile_money_reconciliation_required": [
    "Paiement en cours de vérification",
    "الدفع قيد التحقق"
  ]
};

function safeParam(value) {
  if (typeof value === 'string') return value.replace(/[\r\n]/g, ' ').slice(0, 80);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function notificationCopy(notification = {}, locale = 'en') {
  const event = String(notification.event_type || '').slice(0, 80);
  const language = ['fr','ar'].includes(String(locale || 'en').toLowerCase().split('-')[0]) ? String(locale).toLowerCase().split('-')[0] : 'en';
  let [title, defaultBody] = EVENT_COPY[event] || ['FAMIPAY account update', 'Your FAMIPAY account has a new update.'];
  const params = notification.params && typeof notification.params === 'object' ? notification.params : {};
  const amount = safeParam(params.amount);
  const currency = safeParam(params.currency || 'XAF');
  const counterparty = safeParam(params.counterparty_name);
  const reference = safeParam(params.reference || notification.related_reference);
  let body;
  if (event === 'identity_update_requested') {
    const correction = typeof params.correction_message === 'string' ? params.correction_message.replace(/[\r\n\u0000-\u001f]/g, ' ').slice(0, 220) : '';
    const fieldNames = typeof params.requested_fields === 'string' ? params.requested_fields.split(',').map(value => value.trim()).filter(Boolean) : [];
    const labels = {
      en: {surname:'surname',given_names:'given names',date_of_birth:'date of birth',sex:'sex',nationality:'nationality',country_of_residence:'country of residence',place_of_birth:'place of birth',document_type:'document type',document_number:'document number',document_issuing_country:'document issuing country',document_expiry_date:'document expiry date',residential_address:'residential address',city:'city',region:'region',postal_code:'postal code',email:'email',phone:'phone'},
      fr: {surname:'nom de famille',given_names:'prénoms',date_of_birth:'date de naissance',sex:'sexe',nationality:'nationalité',country_of_residence:'pays de résidence',place_of_birth:'lieu de naissance',document_type:'type de document',document_number:'numéro du document',document_issuing_country:'pays émetteur',document_expiry_date:'date d’expiration',residential_address:'adresse',city:'ville',region:'région',postal_code:'code postal',email:'e-mail',phone:'téléphone'},
      ar: {surname:'اسم العائلة',given_names:'الأسماء الأولى',date_of_birth:'تاريخ الميلاد',sex:'الجنس',nationality:'الجنسية',country_of_residence:'بلد الإقامة',place_of_birth:'مكان الميلاد',document_type:'نوع الوثيقة',document_number:'رقم الوثيقة',document_issuing_country:'بلد الإصدار',document_expiry_date:'تاريخ الانتهاء',residential_address:'عنوان السكن',city:'المدينة',region:'المنطقة',postal_code:'الرمز البريدي',email:'البريد الإلكتروني',phone:'الهاتف'}
    };
    const names = fieldNames.map(field => labels[language][field] || field).join(', ');
    const exactFields = fieldNames.join(', ');
    const fieldSummary = names ? names + (exactFields && exactFields !== names ? ' (field keys: ' + exactFields + ')' : '') : '';
    const copy = {
      en: {title:'KYC update required',intro:'Please update your KYC information.',fields:'Correct: ',instructions:' Instructions: ',fallback:' Open FAMIPAY to view the instructions.'},
      fr: {title:'Mise à jour KYC requise',intro:'Veuillez mettre à jour vos informations KYC.',fields:'À corriger : ',instructions:' Instructions : ',fallback:' Ouvrez FAMIPAY pour consulter les instructions.'},
      ar: {title:'تحديث بيانات التحقق مطلوب',intro:'يرجى تحديث معلومات التحقق من الهوية.',fields:'المطلوب تصحيحه: ',instructions:' التعليمات: ',fallback:' افتح FAMIPAY لعرض التعليمات.'}
    }[language];
    title = copy.title;
    body = copy.intro + (fieldSummary ? ' ' + copy.fields + fieldSummary + '.' : '') + (correction ? copy.instructions + correction : copy.fallback);
  } else if (event === 'transfer_sent' && amount) {
    body = `Your test transfer of ${amount} ${currency}${counterparty ? ` to ${counterparty}` : ''} succeeded.${reference ? ` Reference: ${reference}.` : ''}`;
  } else if (event === 'transfer_received' && amount) {
    body = `You received ${amount} ${currency}${counterparty ? ` from ${counterparty}` : ''}.${reference ? ` Reference: ${reference}.` : ''}`;
  } else if (event === 'identity_update_requested') {
    const correction = typeof params.correction_message === 'string' ? params.correction_message.replace(/[\r\n\u0000-\u001f]/g, ' ').slice(0, 220) : '';
    const fields = typeof params.requested_fields === 'string' ? params.requested_fields.replace(/[^a-zA-Z0-9_, -]/g, '').slice(0, 120) : '';
    body = 'Please update your KYC information.' + (fields ? ' Correct: ' + fields + '.' : '') + (correction ? ' Instructions: ' + correction : ' Open FAMIPAY to view the instructions.');
  } else if (event === 'identity_document_submitted') {
    body = params.document_type === 'td_passport' ? 'Your passport was submitted for identity verification.' : 'Your national identity card was submitted for verification.';
  } else if (event === 'profile_updated' && safeParam(params.changed_fields)) {
    const labels = {nickname:'nickname',gender:'gender',date_of_birth:'date of birth',avatar_url:'profile photo',address:'address',address_address:'address',address_area:'area',address_department:'department',address_landmark:'landmark',address_province:'province'};
    const fields = safeParam(params.changed_fields).split(', ').map(k=>labels[k]).filter(Boolean);
    body = fields.length ? 'Your '+[...new Set(fields)].join(', ')+' was updated.' : defaultBody;
  } else if (event.startsWith('mobile_money_') && amount) {
    const operator = {MOOV:'Moov Money',AIRTEL:'Airtel Money'}[String(params.operator||'').toUpperCase()] || 'mobile money';
    const direction = params.direction === 'deposit' ? 'Deposit from' : params.direction === 'withdrawal' ? 'Withdrawal to' : 'Payment via';
    body = direction+' '+operator+': '+amount+' '+currency+'. '+defaultBody;
  } else {
    const detail = amount ? ` Amount: ${amount} ${currency}.` : '';
    body = `${defaultBody}${detail}`;
    if (reference) body += ` Reference: ${reference}.`;
  }
  if (language !== 'en' && event !== 'identity_update_requested') {
    const index = language === 'fr' ? 0 : 1;
    title = (LOCALIZED_TITLES[event] || ['Mise à jour FAMIPAY','تحديث FAMIPAY'])[index];
    body = language === 'fr' ? 'Ouvrez FAMIPAY pour consulter les détails.' : 'افتح FAMIPAY للاطلاع على التفاصيل.';
    if (event === 'payment_pin_changed') body = language === 'fr' ? 'Si vous n’êtes pas à l’origine de cette modification, contactez immédiatement le support.' : 'إذا لم تقم بهذا التغيير، فاتصل بالدعم فورًا.';
    if (event === 'mobile_money_reconciliation_required') body = language === 'fr' ? 'Attendez la confirmation du fournisseur. Ne réessayez pas.' : 'انتظر تأكيد المزود ولا تعد المحاولة.';
  }
  return { title, body, event };
}

// Push payloads contain only sanitized event details. Sensitive card/PIN/identity data stays behind authentication.
function createAndroidPush(db, { env = process.env, messaging } = {}) {
  return async (customerId, notification = {}) => {
    if (!messaging && !initFirebaseAdmin(env)) return;
    const sender = messaging || getMessaging();
    const devices = await db.call(`/rest/v1/notification_devices?customer_id=eq.${customerId}&platform=eq.android&select=fcm_token,locale`, { service: true });
    const groups = new Map();
    for (const device of devices || []) {
      const language = ['fr','ar'].includes(String(device.locale || 'en').toLowerCase().split('-')[0]) ? String(device.locale).toLowerCase().split('-')[0] : 'en';
      if (!groups.has(language)) groups.set(language, []);
      groups.get(language).push(device);
    }
    for (const [language, localizedDevices] of groups) {
      const copy = notificationCopy(notification, language);
      for (let offset = 0; offset < localizedDevices.length; offset += 500) {
      const tokens = localizedDevices.slice(offset, offset + 500).map(device => device.fcm_token);
      const data = {
        screen: 'notifications', event_type: copy.event,
        notification_id: String(notification.id || ''),
        related_reference: String(notification.related_reference || ''),
        title: copy.title, body: copy.body,
      };
      const result = await sender.sendEachForMulticast({
        tokens, data,
        android: {
          priority: 'high',
          notification: {
            title: copy.title, body: copy.body,
            icon: 'ic_stat_famipay', color: '#00785C', channelId: 'famipay_updates',
            visibility: 'private', defaultSound: true,
          },
        },
      });
      for (const [index, response] of result.responses.entries()) {
        if (['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(response.error?.code)) {
          await db.call(`/rest/v1/notification_devices?customer_id=eq.${customerId}&fcm_token=eq.${encodeURIComponent(tokens[index])}`, { method: 'DELETE', service: true });
        }
      }
      }
    }
  };
}
module.exports = { createAndroidPush, notificationCopy };
