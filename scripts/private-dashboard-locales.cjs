// App-owned UI copy only. Names, account identifiers, providers and user input stay unchanged.
const fs=require('node:fs'),path=require('node:path');
const rows=`Available Balance|Solde disponible|الرصيد المتاح
Wallet not connected|Portefeuille non connecté|المحفظة غير متصلة
Add Money|Ajouter de l’argent|إضافة أموال
Quick Services|Services rapides|خدمات سريعة
Send Money|Envoyer de l’argent|إرسال أموال
Money|Argent|الأموال
Receive Money|Recevoir de l’argent|استلام أموال
Mobile Money|Mobile Money|الأموال عبر الهاتف
Airtime|Crédit téléphonique|رصيد الهاتف
Pay Bills|Payer des factures|دفع الفواتير
QR Payment|Paiement QR|الدفع برمز QR
More Services|Autres services|خدمات أخرى
Online Shop|Boutique en ligne|المتجر الإلكتروني
Open my profile|Ouvrir mon profil|فتح ملفي الشخصي
Help Center|Centre d’aide|مركز المساعدة
Scan QR code|Scanner un code QR|مسح رمز QR
Notifications|Notifications|الإشعارات
Show balance|Afficher le solde|إظهار الرصيد
Hide balance|Masquer le solde|إخفاء الرصيد
Wallet|Portefeuille|المحفظة
History|Historique|السجل
No wallet or balance provider is connected to this account.|Aucun fournisseur de portefeuille ou de solde n’est connecté à ce compte.|لا يوجد مزود محفظة أو رصيد متصل بهذا الحساب.
Cards|Cartes|البطاقات
Physical Card|Carte physique|بطاقة فعلية
Virtual Card|Carte virtuelle|بطاقة افتراضية
DEBIT|DÉBIT|خصم
PHYSICAL CARD|CARTE PHYSIQUE|بطاقة فعلية
NOT ISSUED|NON ÉMISE|لم تُصدر
No active physical card|Aucune carte physique active|لا توجد بطاقة فعلية نشطة
Not issued|Non émise|لم تُصدر
＋ Request Physical Card|＋ Demander une carte physique|＋ طلب بطاقة فعلية
Card Services|Services de carte|خدمات البطاقة
Details|Détails|التفاصيل
Card Settings|Paramètres de carte|إعدادات البطاقة
Manage Dispute|Gérer un litige|إدارة النزاع
Customize Card|Personnaliser la carte|تخصيص البطاقة
Online Merchants|Commerçants en ligne|التجار عبر الإنترنت
Transactions|Transactions|المعاملات
Card Support|Assistance carte|دعم البطاقة
Amount|Montant|المبلغ
Reference or name|Référence ou nom|المرجع أو الاسم
Amount / quantity|Montant / quantité|المبلغ / الكمية
Enter amount (FCFA)|Saisissez le montant (FCFA)|أدخل المبلغ (FCFA)
Withdraw|Retirer|سحب
Recipient phone (+235)|Téléphone du destinataire (+235)|هاتف المستلم (+235)
Amount (FCFA)|Montant (FCFA)|المبلغ (FCFA)
Bank Transfer|Virement bancaire|تحويل مصرفي
Choose provider|Choisir un fournisseur|اختيار مزود الخدمة
Bank account|Compte bancaire|حساب مصرفي
Bank|Banque|البنك
Account number|Numéro de compte|رقم الحساب
Operator|Opérateur|المشغّل
Review Payment|Vérifier le paiement|مراجعة الدفع
Verified payment details will appear here after a successful transaction. No payment has been recorded.|Les détails vérifiés du paiement apparaîtront ici après une transaction réussie. Aucun paiement n’a été enregistré.|ستظهر تفاصيل الدفع الموثقة هنا بعد نجاح المعاملة. لم يتم تسجيل أي دفعة.
Transaction Receipt|Reçu de transaction|إيصال المعاملة
Transaction History|Historique des transactions|سجل المعاملات
Mobile Data|Données mobiles|بيانات الهاتف
Water|Eau|المياه
Electricity|Électricité|الكهرباء
Internet|Internet|الإنترنت
Bill Details|Détails de la facture|تفاصيل الفاتورة
Scan|Scanner|مسح
Pay Me|Me payer|ادفع لي
Tap to turn light on|Appuyez pour allumer la lampe|اضغط لتشغيل المصباح
Album|Album|الألبوم
Toggle flashlight|Activer ou désactiver la lampe|تشغيل المصباح أو إيقافه
Your verified receiving account and QR code will appear when your wallet provider is connected.|Votre compte de réception vérifié et votre code QR apparaîtront lorsque votre fournisseur de portefeuille sera connecté.|سيظهر حساب الاستلام الموثق ورمز QR عند اتصال مزود المحفظة.
All Services|Tous les services|جميع الخدمات
Money & Transfers|Argent et transferts|الأموال والتحويلات
Bills & Payments|Factures et paiements|الفواتير والمدفوعات
Shopping & Lifestyle|Achats et quotidien|التسوق والحياة اليومية
Food Delivery|Livraison de repas|توصيل الطعام
Search services|Rechercher des services|البحث عن خدمات
Available items are loaded from the connected service.|Les articles disponibles sont chargés depuis le service connecté.|تُحمّل العناصر المتاحة من الخدمة المتصلة.
No published items available.|Aucun article publié disponible.|لا توجد عناصر منشورة متاحة.
Restaurant Menu|Carte du restaurant|قائمة المطعم
Restaurant menu|Carte du restaurant|قائمة المطعم
Food Cart|Panier de repas|سلة الطعام
Your food cart|Votre panier de repas|سلة طعامك
Your selected restaurant items appear here. No items have been added.|Vos articles de restaurant sélectionnés apparaissent ici. Aucun article n’a été ajouté.|تظهر هنا أصناف المطعم التي تختارها. لم تُضف أي أصناف.
Browse restaurants|Voir les restaurants|تصفح المطاعم
Food Checkout|Commande de repas|إتمام طلب الطعام
Select an available product before checkout.|Sélectionnez un produit disponible avant de commander.|اختر منتجًا متاحًا قبل إتمام الطلب.
Track Food Order|Suivre la commande de repas|تتبع طلب الطعام
Delivery tracking|Suivi de livraison|تتبع التوصيل
Your verified order status and delivery information appear in My Orders.|L’état vérifié de votre commande et les informations de livraison figurent dans Mes commandes.|تظهر حالة طلبك الموثقة ومعلومات التوصيل في طلباتي.
View My Orders|Voir mes commandes|عرض طلباتي
Farm Product|Produit agricole|منتج زراعي
Product details|Détails du produit|تفاصيل المنتج
Shop products|Produits de la boutique|منتجات المتجر
Product Details|Détails du produit|تفاصيل المنتج
Shop Checkout|Commande de la boutique|إتمام طلب المتجر
Browse shop|Voir la boutique|تصفح المتجر
Track your deliveries and purchases|Suivez vos livraisons et vos achats|تتبع توصيلاتك ومشترياتك
Completed|Terminées|مكتملة
Coming Soon|Bientôt disponible|قريبًا
Your FAMIPAY orders experience is on the way.|La gestion de vos commandes FAMIPAY arrive bientôt.|تجربة طلبات FAMIPAY قادمة قريبًا.
Explore Services|Découvrir les services|استكشف الخدمات
No notifications|Aucune notification|لا توجد إشعارات
Account|Compte|الحساب
Total Balance|Solde total|الرصيد الإجمالي
Account Limits|Plafonds du compte|حدود الحساب
Security Center|Centre de sécurité|مركز الأمان
Bank Card / Account|Carte / compte bancaire|بطاقة / حساب مصرفي
Pay MF|Payer MF|دفع MF
FAMIPAY USSD|FAMIPAY USSD|خدمة FAMIPAY USSD
FAMIPAY Support Assistant ›|Assistant d’aide FAMIPAY ›|مساعد دعم FAMIPAY ›
Successful but not credited|Réussie mais non créditée|ناجحة لكن لم يُضف الرصيد
Erroneous Transfer|Transfert erroné|تحويل خاطئ
Internet Fraud|Fraude sur Internet|احتيال عبر الإنترنت
Account Theft|Vol de compte|سرقة الحساب
Invitation|Invitation|دعوة
Invite friends|Inviter des amis|دعوة الأصدقاء
Profile Info|Informations du profil|معلومات الملف الشخصي
Name / ID|Nom / identifiant|الاسم / المعرّف
Security & Language|Sécurité et langue|الأمان واللغة
Sign Out|Se déconnecter|تسجيل الخروج
Show wallet status|Afficher l’état du portefeuille|إظهار حالة المحفظة
Quick payments and account services from your phone.|Paiements rapides et services de compte depuis votre téléphone.|مدفوعات سريعة وخدمات الحساب من هاتفك.
USSD code coming soon|Code USSD bientôt disponible|رمز USSD متاح قريبًا
FAMIPAY does not yet have an assigned operator USSD code. Do not dial OPay codes for FAMIPAY.|FAMIPAY n’a pas encore de code USSD attribué par un opérateur. N’utilisez pas les codes OPay pour FAMIPAY.|ليس لدى FAMIPAY رمز USSD مخصص من المشغّل بعد. لا تستخدم رموز OPay لخدمة FAMIPAY.
Allow USSD transactions|Autoriser les transactions USSD|السماح بمعاملات USSD
Enable this preference when the service launches|Activez cette préférence au lancement du service|فعّل هذا الخيار عند إطلاق الخدمة
Transfer to Bank Account|Transférer vers un compte bancaire|التحويل إلى حساب مصرفي
Requires operator and bank integration|Nécessite une intégration avec l’opérateur et la banque|يتطلب الربط بالمشغّل والبنك
Soon|Bientôt|قريبًا
Transfer to FAMIPAY Account|Transférer vers un compte FAMIPAY|التحويل إلى حساب FAMIPAY
Requires wallet and operator integration|Nécessite une intégration avec le portefeuille et l’opérateur|يتطلب الربط بالمحفظة والمشغّل
Airtime for Self|Crédit pour mon téléphone|رصيد لهاتفي
Requires telecom airtime integration|Nécessite une intégration pour le crédit téléphonique|يتطلب الربط بخدمة شحن رصيد الهاتف
Airtime for Others|Crédit pour un autre téléphone|رصيد لهاتف آخر
Requires data bundle integration|Nécessite une intégration pour les forfaits Internet|يتطلب الربط بخدمة باقات البيانات
Requires biller integration|Nécessite une intégration avec le facturier|يتطلب الربط بمزوّد الفواتير
SMS Alerts|Alertes SMS|تنبيهات الرسائل النصية
Requires operator SMS integration|Nécessite une intégration SMS avec l’opérateur|يتطلب الربط بخدمة رسائل المشغّل
Get Verification Code|Obtenir le code de vérification|الحصول على رمز التحقق
Use verified authentication channels|Utilisez les canaux d’authentification vérifiés|استخدم قنوات التحقق الموثقة
Restrict Account|Restreindre le compte|تقييد الحساب
Contact FAMIPAY support|Contacter l’assistance FAMIPAY|التواصل مع دعم FAMIPAY
Requires card issuer integration|Nécessite une intégration avec l’émetteur de la carte|يتطلب الربط بمُصدر البطاقة
No live dial code is published until an authorized provider confirms it. Turning on the preference does not activate a mobile-network service.|Aucun code actif n’est publié sans confirmation d’un fournisseur autorisé. Activer cette préférence n’active pas un service de réseau mobile.|لا يُنشر رمز اتصال فعّال حتى يؤكده مزود معتمد. تفعيل هذا الخيار لا يفعّل خدمة على شبكة الهاتف.
FAMIPAY Account|Compte FAMIPAY|حساب FAMIPAY
Verify phone to activate|Vérifiez votre téléphone pour activer|تحقق من الهاتف للتفعيل
Account Level|Niveau du compte|مستوى الحساب
View Account Limits ›|Voir les plafonds du compte ›|عرض حدود الحساب ›
Mobile Number|Numéro de téléphone|رقم الهاتف
Not set|Non renseigné|غير محدد
Nickname|Surnom|الاسم المستعار
Gender|Genre|الجنس
Date of Birth|Date de naissance|تاريخ الميلاد
Address|Adresse|العنوان
Change profile photo|Changer la photo de profil|تغيير صورة الملف الشخصي
Photo|Photo|صورة
Drag to position · Pinch or use the slider to zoom|Faites glisser pour positionner · Pincez ou utilisez le curseur pour zoomer|اسحب لتحديد الموضع · استخدم إصبعين أو شريط التمرير للتكبير
Done|Terminé|تم
Select from album|Choisir dans l’album|اختيار من الألبوم
Take a Photo|Prendre une photo|التقاط صورة
Zoom profile picture|Agrandir la photo de profil|تكبير صورة الملف الشخصي
Edit Nickname|Modifier le surnom|تعديل الاسم المستعار
Save changes|Enregistrer les modifications|حفظ التغييرات
Close editor|Fermer l’éditeur|إغلاق المحرر
Edit Address|Modifier l’adresse|تعديل العنوان
Please fill in your current address|Renseignez votre adresse actuelle|يرجى إدخال عنوانك الحالي
Province|Province|الولاية
Select province|Choisir une province|اختيار الولاية
Department / Commune|Département / commune|المحافظة / البلدية
Area / District|Zone / quartier|المنطقة / الحي
Landmark|Point de repère|معلم قريب
Enter department / commune|Saisissez le département / la commune|أدخل المحافظة / البلدية
Enter area / district|Saisissez la zone / le quartier|أدخل المنطقة / الحي
Enter landmark|Saisissez un point de repère|أدخل معلمًا قريبًا
Enter address|Saisissez l’adresse|أدخل العنوان
Account Info|Informations du compte|معلومات الحساب
Account number unavailable|Numéro de compte indisponible|رقم الحساب غير متاح
Linked ID|Identifiant associé|المعرّف المرتبط
Identity verification details are provided by your verified account provider.|Les détails de vérification d’identité sont fournis par le fournisseur vérifié de votre compte.|يقدم مزود حسابك الموثق تفاصيل التحقق من الهوية.
Daily Transaction Limit|Plafond quotidien des transactions|الحد اليومي للمعاملات
Not available until account limits are verified.|Indisponible tant que les plafonds du compte ne sont pas vérifiés.|غير متاح حتى يتم التحقق من حدود الحساب.
Level Benefits|Avantages du niveau|مزايا المستوى
Tier|Niveau|المستوى
Daily transaction limit|Plafond quotidien des transactions|الحد اليومي للمعاملات
Maximum account balance|Solde maximal du compte|الحد الأقصى لرصيد الحساب
Limits are displayed only when supplied by your verified account provider.|Les plafonds s’affichent uniquement s’ils sont fournis par le fournisseur vérifié de votre compte.|لا تُعرض الحدود إلا عندما يقدمها مزود حسابك الموثق.
Payment Settings|Paramètres de paiement|إعدادات الدفع
Login Settings|Paramètres de connexion|إعدادات تسجيل الدخول
Savings Settings|Paramètres d’épargne|إعدادات الادخار
Homepage Settings|Paramètres d’accueil|إعدادات الصفحة الرئيسية
Security Questions|Questions de sécurité|أسئلة الأمان
SMS Alert Settings|Paramètres des alertes SMS|إعدادات تنبيهات الرسائل
Security Plus|Sécurité renforcée|الأمان الإضافي
Access to Clipboard|Accès au presse-papiers|الوصول إلى الحافظة
Themes|Thèmes|المظاهر
Feedback and Suggestions|Avis et suggestions|الملاحظات والاقتراحات
Close Account|Clôturer le compte|إغلاق الحساب
About|À propos|حول التطبيق
Choose your preferred language|Choisissez votre langue préférée|اختر لغتك المفضلة
French|Français|الفرنسية
Arabic|Arabe|العربية
Payment PIN|Code PIN de paiement|رمز الدفع
Change Payment PIN|Changer le code PIN de paiement|تغيير رمز الدفع
Forgot Payment PIN|Code PIN de paiement oublié|نسيت رمز الدفع
Biometrics|Biométrie|القياسات الحيوية
Pay with Fingerprint|Payer par empreinte digitale|الدفع ببصمة الإصبع
Card Payment|Paiement par carte|الدفع بالبطاقة
Manage Virtual Card PIN|Gérer le code PIN de la carte virtuelle|إدارة رمز البطاقة الافتراضية
Change Password|Changer le mot de passe|تغيير كلمة المرور
Forgot Password|Mot de passe oublié|نسيت كلمة المرور
Auto-logout Setting|Verrouillage automatique|القفل التلقائي
Pattern|Schéma|النمط
Set Up Pattern|Configurer un schéma|إعداد نمط
Log in with Fingerprint|Connexion par empreinte digitale|الدخول ببصمة الإصبع
Savings|Épargne|الادخار
Savings Preferences|Préférences d’épargne|تفضيلات الادخار
Savings History|Historique de l’épargne|سجل الادخار
Homepage|Accueil|الصفحة الرئيسية
Home Shortcuts|Raccourcis d’accueil|اختصارات الصفحة الرئيسية
Dashboard Layout|Disposition du tableau de bord|تخطيط لوحة التحكم
Set up security questions|Configurer les questions de sécurité|إعداد أسئلة الأمان
Protect your account from unauthorized access|Protégez votre compte contre les accès non autorisés|احمِ حسابك من الوصول غير المصرح به
What is your mother's first name?|Quel est le prénom de votre mère ?|ما اسم والدتك الأول؟
In what city were you born?|Dans quelle ville êtes-vous né(e) ?|في أي مدينة وُلدت؟
What was the name of your first teacher?|Quel était le nom de votre premier enseignant ?|ما اسم أول معلم لك؟
When was your mother born?|Quand votre mère est-elle née ?|متى وُلدت والدتك؟
What is the name of your primary school?|Quel est le nom de votre école primaire ?|ما اسم مدرستك الابتدائية؟
Secure enrollment is not yet available; answers are not stored.|La configuration sécurisée n’est pas encore disponible ; les réponses ne sont pas enregistrées.|الإعداد الآمن غير متاح بعد؛ لا تُحفظ الإجابات.
Enter answer|Saisissez la réponse|أدخل الإجابة
Credit Alerts|Alertes de crédit|تنبيهات الإيداع
Card Transaction Alerts|Alertes de transactions par carte|تنبيهات معاملات البطاقة
Transfer & Withdrawal Alerts|Alertes de transfert et de retrait|تنبيهات التحويل والسحب
Other Alerts|Autres alertes|تنبيهات أخرى
I agree to receive the selected SMS notifications. Any provider charges will be disclosed before activation.|J’accepte de recevoir les notifications SMS sélectionnées. Les frais éventuels seront indiqués avant activation.|أوافق على تلقي إشعارات الرسائل النصية المحددة. ستُعلن أي رسوم للمزود قبل التفعيل.
Save preferences|Enregistrer les préférences|حفظ التفضيلات
Protection|Protection|الحماية
Trusted Devices|Appareils de confiance|الأجهزة الموثوقة
Login Activity|Activité de connexion|نشاط تسجيل الدخول
Privacy|Confidentialité|الخصوصية
Clipboard Access|Accès au presse-papiers|الوصول إلى الحافظة
Unavailable until device security is connected|Indisponible sans connexion à la sécurité de l’appareil|غير متاح حتى ربط أمان الجهاز
Light Mode|Mode clair|المظهر الفاتح
Dark Mode|Mode sombre|المظهر الداكن
System Default|Réglage du système|الإعداد الافتراضي للنظام
Security|Sécurité|الأمان
Send feedback|Envoyer un avis|إرسال ملاحظات
Tell us how we can improve FAMIPAY|Dites-nous comment améliorer FAMIPAY|أخبرنا كيف يمكن تحسين FAMIPAY
Request Account Closure|Demander la clôture du compte|طلب إغلاق الحساب
Terms & Conditions|Conditions générales|الشروط والأحكام
Version Information|Informations de version|معلومات الإصدار
Update your payment PIN|Modifiez votre code PIN de paiement|تحديث رمز الدفع
Enter your current PIN and choose a new six-digit PIN.|Saisissez votre code PIN actuel et choisissez un nouveau code à six chiffres.|أدخل رمزك الحالي واختر رمزًا جديدًا من ستة أرقام.
Current PIN|Code PIN actuel|الرمز الحالي
New PIN|Nouveau code PIN|الرمز الجديد
Confirm new PIN|Confirmer le nouveau code PIN|تأكيد الرمز الجديد
Enter six digits|Saisissez six chiffres|أدخل ستة أرقام
Show PIN|Afficher le code PIN|إظهار الرمز
Hide PIN|Masquer le code PIN|إخفاء الرمز
Recover your payment PIN|Récupérer votre code PIN de paiement|استعادة رمز الدفع
Verify your account before setting a new PIN.|Vérifiez votre compte avant de définir un nouveau code PIN.|تحقق من حسابك قبل تعيين رمز جديد.
Start Verification|Commencer la vérification|بدء التحقق
This feature requires a secure connected service before changes can be saved.|Cette fonctionnalité nécessite un service sécurisé connecté pour enregistrer les modifications.|تتطلب هذه الميزة خدمة آمنة متصلة قبل حفظ التغييرات.
New password (at least 8 characters)|Nouveau mot de passe (8 caractères minimum)|كلمة مرور جديدة (8 أحرف على الأقل)
Confirm new password|Confirmer le nouveau mot de passe|تأكيد كلمة المرور الجديدة
Send a password reset link to your verified email address.|Envoyer un lien de réinitialisation à votre adresse e-mail vérifiée.|إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني الموثق.
Send reset email|Envoyer l’e-mail de réinitialisation|إرسال رسالة إعادة التعيين
Open Terms & Conditions|Ouvrir les conditions générales|فتح الشروط والأحكام
Open Privacy Policy|Ouvrir la politique de confidentialité|فتح سياسة الخصوصية
Share FAMIPAY|Partager FAMIPAY|مشاركة FAMIPAY
Contact support for assistance with this issue.|Contactez l’assistance pour résoudre ce problème.|تواصل مع الدعم للمساعدة في هذه المشكلة.
For assistance with your account, orders or payments, use the official FAMIPAY support contact. Never share your password or verification code.|Pour votre compte, vos commandes ou vos paiements, contactez l’assistance officielle FAMIPAY. Ne partagez jamais votre mot de passe ni votre code de vérification.|للمساعدة في حسابك أو طلباتك أو مدفوعاتك، تواصل مع دعم FAMIPAY الرسمي. لا تشارك كلمة المرور أو رمز التحقق أبدًا.
Language Selection|Choix de la langue|اختيار اللغة
Account registration and verification are managed by the secure sign-in and onboarding flow.|L’inscription et la vérification du compte sont gérées par le parcours sécurisé de connexion et de configuration.|يتم التسجيل والتحقق من الحساب عبر مسار تسجيل الدخول والإعداد الآمن.
Onboarding|Configuration du compte|إعداد الحساب
Verify Phone|Vérifier le téléphone|التحقق من الهاتف
Identity Verification|Vérification d’identité|التحقق من الهوية
Login and PIN|Connexion et code PIN|الدخول والرمز
What service are you looking for?|Quel service recherchez-vous ?|ما الخدمة التي تبحث عنها؟
Opening FAMIPAY|Ouverture de FAMIPAY|جارٍ فتح FAMIPAY
Checking your account securely…|Vérification sécurisée de votre compte…|جارٍ التحقق من حسابك بأمان…
Try Again|Réessayer|حاول مجددًا
Complete your FAMIPAY account|Complétez votre compte FAMIPAY|أكمل حساب FAMIPAY
Save & Continue|Enregistrer et continuer|حفظ ومتابعة
Your verified profile is complete. Welcome to FAMIPAY.|Votre profil vérifié est complet. Bienvenue sur FAMIPAY.|اكتمل ملفك الشخصي الموثق. مرحبًا بك في FAMIPAY.
Download Android APK|Télécharger l’APK Android|تنزيل تطبيق Android
FAMIPAY APP|APPLICATION FAMIPAY|تطبيق FAMIPAY
FOR BUSINESS & MERCHANTS|POUR LES ENTREPRISES ET COMMERÇANTS|للشركات والتجار
Visit the Support & FAQ page|Consulter l’assistance et la FAQ|زيارة صفحة الدعم والأسئلة الشائعة
Simple. Local. Connected.|Simple. Local. Connecté.|بسيط. محلي. متصل.
Create your account in a few steps.|Créez votre compte en quelques étapes.|أنشئ حسابك بخطوات بسيطة.
Download FAMIPAY for Android (.apk)|Télécharger FAMIPAY pour Android (.apk)|تنزيل FAMIPAY لنظام Android (.apk)
Download FAMIPAY APK for Android|Télécharger l’APK FAMIPAY pour Android|تنزيل تطبيق FAMIPAY لنظام Android
Download for Android|Télécharger pour Android|التنزيل لنظام Android
Loading FAMIPAY|Chargement de FAMIPAY|جارٍ تحميل FAMIPAY
Unable to connect|Connexion impossible|تعذر الاتصال
Taking you to your account|Accès à votre compte|جارٍ الانتقال إلى حسابك
Opening your next page…|Ouverture de la page suivante…|جارٍ فتح الصفحة التالية…
Unable to load your account.|Impossible de charger votre compte.|تعذر تحميل حسابك.
Account verification timed out. Check your connection and try again.|Le délai de vérification du compte est dépassé. Vérifiez votre connexion et réessayez.|انتهت مهلة التحقق من الحساب. تحقق من اتصالك وحاول مجددًا.
Unable to verify your session. Please try again.|Impossible de vérifier votre session. Réessayez.|تعذر التحقق من جلستك. حاول مجددًا.
Device authentication was not completed. No settings changed.|L’authentification de l’appareil n’a pas abouti. Aucun paramètre n’a changé.|لم تكتمل مصادقة الجهاز. لم تتغير الإعدادات.
Unable to read device security.|Impossible de lire la sécurité de l’appareil.|تعذر قراءة أمان الجهاز.
Invalid security status|État de sécurité invalide|حالة الأمان غير صالحة
Service unavailable|Service indisponible|الخدمة غير متاحة
Endpoint not found.|Service introuvable.|الخدمة غير موجودة.
Checking device security…|Vérification de la sécurité de l’appareil…|جارٍ التحقق من أمان الجهاز…
Please wait…|Veuillez patienter…|يرجى الانتظار…
Device authentication enabled.|Authentification de l’appareil activée.|تم تفعيل مصادقة الجهاز.
Device authentication disabled.|Authentification de l’appareil désactivée.|تم إيقاف مصادقة الجهاز.`;
const extraRows=`My Cards|Mes cartes|بطاقاتي
Emerald Green — Signature|Vert émeraude — Signature|أخضر زمردي — سيغنتشر
Matte Black — Premium|Noir mat — Premium|أسود مطفي — بريميوم
Mint Green — Lifestyle|Vert menthe — Lifestyle|أخضر نعناعي — لايف ستايل
Midnight Blue|Bleu nuit|أزرق ليلي
Champagne Gold|Or champagne|ذهبي شامبانيا
Silver Platinum|Argent platine|فضي بلاتيني
Royal Purple|Violet royal|بنفسجي ملكي
Rose Gold|Or rose|ذهبي وردي
Valid thru|Valable jusqu’au|صالحة حتى
Cardholder name|Nom du titulaire|اسم حامل البطاقة
Choose an appearance. This does not issue or activate a card.|Choisissez un style. Cela n’émet ni n’active de carte.|اختر المظهر. هذا لا يصدر بطاقة ولا يفعّلها.
Card appearance|Apparence de la carte|مظهر البطاقة
Custom card color|Couleur personnalisée de la carte|لون البطاقة المخصص
Custom color|Couleur personnalisée|لون مخصص
Confirm appearance|Confirmer le style|تأكيد المظهر
Saving appearance…|Enregistrement du style…|جارٍ حفظ المظهر…
Card appearance saved.|Style de carte enregistré.|تم حفظ مظهر البطاقة.
Unable to save card appearance. Please try again.|Impossible d’enregistrer le style. Réessayez.|تعذر حفظ مظهر البطاقة. حاول مجددًا.
Sign in to save your card appearance.|Connectez-vous pour enregistrer le style de votre carte.|سجّل الدخول لحفظ مظهر بطاقتك.
Your session changed. Sign in again.|Votre session a changé. Reconnectez-vous.|تغيرت جلستك. سجّل الدخول مجددًا.
Card appearance could not be confirmed. Please retry.|Le style de carte n’a pas pu être confirmé. Réessayez.|تعذر تأكيد مظهر البطاقة. حاول مجددًا.
Emerald leather FAMIPAY wallet|Portefeuille FAMIPAY en cuir émeraude|محفظة FAMIPAY من الجلد الزمردي
Central African CFA franc banknotes and coins|Billets et pièces de francs CFA d’Afrique centrale|أوراق وعملات الفرنك الإفريقي لوسط إفريقيا
FAMIPAY virtual card floating above a wallet|Carte virtuelle FAMIPAY flottant au-dessus d’un portefeuille|بطاقة FAMIPAY افتراضية تطفو فوق محفظة
Smartphone displaying FAMIPAY with a verification checkmark|Smartphone affichant FAMIPAY avec une coche de vérification|هاتف يعرض FAMIPAY مع علامة التحقق
Welcome to FAMIPAY|Bienvenue sur FAMIPAY|مرحبًا بك في FAMIPAY
Built for your everyday life.|Conçu pour votre quotidien.|مصمم لحياتك اليومية.
Discover everyday financial services.|Découvrez les services financiers du quotidien.|اكتشف الخدمات المالية اليومية.
Your money. Your freedom.|Votre argent. Votre liberté.|أموالك. حريتك.
Manage your FCFA wallet.|Gérez votre portefeuille FCFA.|أدر محفظتك بالفرنك الإفريقي.
One wallet. More possibilities.|Un portefeuille. Plus de possibilités.|محفظة واحدة. إمكانيات أكثر.
Explore digital payments and upcoming virtual cards.|Découvrez les paiements numériques et les prochaines cartes virtuelles.|اكتشف المدفوعات الرقمية والبطاقات الافتراضية القادمة.
Discover more with FAMIPAY.|Découvrez davantage avec FAMIPAY.|اكتشف المزيد مع FAMIPAY.
Create your account and get started.|Créez votre compte et commencez.|أنشئ حسابك وابدأ.
Open FAMIPAY|Ouvrir FAMIPAY|افتح FAMIPAY
Pause|Pause|إيقاف مؤقت
Play|Reprendre|تشغيل
Welcome screen 1|Écran d’accueil 1|شاشة الترحيب 1
Welcome screen 2|Écran d’accueil 2|شاشة الترحيب 2
Welcome screen 3|Écran d’accueil 3|شاشة الترحيب 3
Welcome screen 4|Écran d’accueil 4|شاشة الترحيب 4
Send money with confidence|Envoyez de l’argent en toute confiance|أرسل المال بثقة
Check your recipient before transferring.|Vérifiez votre destinataire avant le transfert.|تحقق من المستلم قبل التحويل.
Recipient Account|Compte du destinataire|حساب المستلم
Next|Suivant|التالي
Select Bank|Sélectionner une banque|اختر البنك
Transfer service status|État du service de transfert|حالة خدمة التحويل
Live provider availability is not connected.|La disponibilité du fournisseur en temps réel n’est pas connectée.|توافر مزود الخدمة المباشر غير متصل.
Recents|Récents|الأخيرة
Connections|Contacts|جهات الاتصال
No verified recent recipients.|Aucun destinataire récent vérifié.|لا يوجد مستلمون حديثون موثقون.
Fingerprint payments are unavailable on this device or browser. Use your payment PIN.|Les paiements par empreinte sont indisponibles sur cet appareil ou navigateur. Utilisez votre code PIN de paiement.|الدفع بالبصمة غير متاح على هذا الجهاز أو المتصفح. استخدم رمز الدفع.
Verification unavailable|Vérification indisponible|التحقق غير متاح
Try again|Réessayer|حاول مجددًا
Create your account and sign in first. Then open Settings → Identity Verification.|Créez votre compte et connectez-vous d’abord. Ouvrez ensuite Paramètres → Vérification d’identité.|أنشئ حسابك وسجّل الدخول أولًا. ثم افتح الإعدادات ← التحقق من الهوية.
Full legal name|Nom légal complet|الاسم القانوني الكامل
Document type|Type de document|نوع المستند
Document reference|Référence du document|مرجع المستند
Transaction Details|Détails de la transaction|تفاصيل المعاملة
FAMIPAY — Transaction Receipt|FAMIPAY — Reçu de transaction|FAMIPAY — إيصال المعاملة
Transaction Type|Type de transaction|نوع المعاملة
Transaction No.|N° de transaction|رقم المعاملة
Transaction Date|Date de transaction|تاريخ المعاملة
Provider Reference|Référence du fournisseur|مرجع مزود الخدمة
Share Receipt|Partager le reçu|مشاركة الإيصال
Share as image|Partager en image|مشاركة كصورة
Share as PDF|Partager en PDF|مشاركة كملف PDF
Unable to share receipt|Impossible de partager le reçu|تعذرت مشاركة الإيصال
Loading transactions…|Chargement des transactions…|جارٍ تحميل المعاملات…
No transactions yet.|Aucune transaction pour le moment.|لا توجد معاملات بعد.
Transactions unavailable|Transactions indisponibles|المعاملات غير متاحة
Unable to load transaction history.|Impossible de charger l’historique des transactions.|تعذر تحميل سجل المعاملات.
Preferences are saved to your account. SMS delivery is not active until a provider is connected.|Les préférences sont enregistrées dans votre compte. L’envoi de SMS reste inactif tant qu’aucun fournisseur n’est connecté.|تُحفظ التفضيلات في حسابك. لا يتفعّل إرسال الرسائل حتى اتصال مزود خدمة.
Name:|Nom :|الاسم:
Email:|E-mail :|البريد الإلكتروني:
Phone:|Téléphone :|الهاتف:
Role:|Rôle :|الدور:
male|Homme|ذكر
female|Femme|أنثى
other|Autre|آخر
Good morning|Bonjour|صباح الخير
Good afternoon|Bon après-midi|مساء الخير
Good evening|Bonsoir|مساء الخير
Merchant|Commerçant|التاجر
Merchant Registration|Inscription commerçant|تسجيل التاجر
Merchant Dashboard|Tableau de bord commerçant|لوحة تحكم التاجر
Merchant QR|QR commerçant|رمز QR للتاجر
Merchant Orders|Commandes du commerçant|طلبات التاجر
Catalog Management|Gestion du catalogue|إدارة الكتالوج
Account information|Informations du compte|معلومات الحساب
Your verified account details.|Les informations vérifiées de votre compte.|تفاصيل حسابك الموثقة.
Profile Details|Détails du profil|تفاصيل الملف الشخصي
Profile Photo|Photo de profil|صورة الملف الشخصي
Support Topic|Sujet d’assistance|موضوع الدعم
Manage your assigned operations.|Gérez les opérations qui vous sont attribuées.|إدارة العمليات المسندة إليك.
Catalog|Catalogue|الكتالوج
Records will appear when they are available from your authorized account service.|Les données apparaîtront lorsqu’elles seront disponibles auprès du service autorisé de votre compte.|ستظهر السجلات عندما توفرها خدمة حسابك المعتمدة.
Agent|Agent|الوكيل
Find Agent|Trouver un agent|البحث عن وكيل
Agent Dashboard|Tableau de bord agent|لوحة تحكم الوكيل
Agent Float|Fonds de l’agent|رصيد الوكيل التشغيلي
Rider|Livreur|مندوب التوصيل
Delivery Details|Détails de livraison|تفاصيل التوصيل
Delivery Proof|Preuve de livraison|إثبات التوصيل
Delivery confirmation|Confirmation de livraison|تأكيد التوصيل
Delivery proof is available only for an assigned, verified delivery.|La preuve de livraison est disponible uniquement pour une livraison attribuée et vérifiée.|إثبات التوصيل متاح فقط لتوصيل مسند وموثق.
Admin|Administrateur|المسؤول
User Management|Gestion des utilisateurs|إدارة المستخدمين
KYC Review|Vérification d’identité client|مراجعة التحقق من هوية العميل
Payment Exceptions|Anomalies de paiement|استثناءات الدفع
Disputes and Fraud|Litiges et fraude|النزاعات والاحتيال
Service Configuration|Configuration des services|إعداد الخدمات
Permission denied|Autorisation refusée|تم رفض الإذن
Hi,|Bonjour,|مرحبًا،
Back|Retour|رجوع
Close|Fermer|إغلاق
Continue|Continuer|متابعة
This transaction is not available until an authorized payment provider is connected. No money was sent.|Cette transaction nécessite un fournisseur de paiement autorisé connecté. Aucun argent n’a été envoyé.|لا تتاح هذه المعاملة حتى يتصل مزود دفع معتمد. لم تُرسل أي أموال.
Loading notifications…|Chargement des notifications…|جارٍ تحميل الإشعارات…
Notifications are unavailable.|Les notifications sont indisponibles.|الإشعارات غير متاحة.
Notifications could not be loaded.|Impossible de charger les notifications.|تعذر تحميل الإشعارات.
Loading orders…|Chargement des commandes…|جارٍ تحميل الطلبات…
Orders are unavailable.|Les commandes sont indisponibles.|الطلبات غير متاحة.
No orders|Aucune commande|لا توجد طلبات
Orders could not be loaded.|Impossible de charger les commandes.|تعذر تحميل الطلبات.
‹ Back|‹ Retour|‹ رجوع
This feature requires an issued card and a connected card provider.|Cette fonctionnalité nécessite une carte émise et un fournisseur connecté.|تتطلب هذه الميزة بطاقة صادرة ومزود بطاقة متصلًا.
No active virtual card|Aucune carte virtuelle active|لا توجد بطاقة افتراضية نشطة
VIRTUAL CARD|CARTE VIRTUELLE|بطاقة افتراضية
＋ Request Virtual Card|＋ Demander une carte virtuelle|＋ طلب بطاقة افتراضية
FAMIPAY Support Assistant|Assistant d’aide FAMIPAY|مساعد دعم FAMIPAY
Are you sure to log out of FAMIPAY?|Voulez-vous vous déconnecter de FAMIPAY ?|هل تريد تسجيل الخروج من FAMIPAY؟
Are you sure you want to log out of FAMIPAY?|Voulez-vous vous déconnecter de FAMIPAY ?|هل تريد تسجيل الخروج من FAMIPAY؟
Yes|Oui|نعم
Unable to sign out. Please try again.|Impossible de vous déconnecter. Réessayez.|تعذر تسجيل الخروج. حاول مجددًا.
Submitting securely…|Envoi sécurisé…|جارٍ الإرسال بأمان…
View Account Limits|Voir les plafonds du compte|عرض حدود الحساب
Edit|Modifier|تعديل
Saving…|Enregistrement…|جارٍ الحفظ…
Save|Enregistrer|حفظ
Account updates are unavailable.|Les modifications du compte sont indisponibles.|تحديثات الحساب غير متاحة.
Could not save changes.|Impossible d’enregistrer les modifications.|تعذر حفظ التغييرات.
FCFA · FAMIPAY Wallet|FCFA · Portefeuille FAMIPAY|FCFA · محفظة FAMIPAY
Recent Activity|Activité récente|النشاط الأخير
No transactions yet|Aucune transaction pour le moment|لا توجد معاملات بعد
Your wallet activity will appear here when a provider is connected.|L’activité du portefeuille apparaîtra ici une fois un fournisseur connecté.|سيظهر نشاط المحفظة هنا عند اتصال مزود الخدمة.
No matching services.|Aucun service correspondant.|لا توجد خدمات مطابقة.
Orders could not be loaded. Please try again.|Impossible de charger les commandes. Réessayez.|تعذر تحميل الطلبات. حاول مجددًا.
Link copied|Lien copié|تم نسخ الرابط
Unable to share. Try again.|Partage impossible. Réessayez.|تعذرت المشاركة. حاول مجددًا.
Loading available items…|Chargement des articles disponibles…|جارٍ تحميل العناصر المتاحة…
Service connection unavailable.|Connexion au service indisponible.|الاتصال بالخدمة غير متاح.
View details|Voir les détails|عرض التفاصيل
Could not load available items. Please try again.|Impossible de charger les articles disponibles. Réessayez.|تعذر تحميل العناصر المتاحة. حاول مجددًا.
Available balance|Solde disponible|الرصيد المتاح
Financial actions require an authorized provider or existing backend service.|Les opérations financières nécessitent un fournisseur autorisé ou un service connecté existant.|تتطلب العمليات المالية مزودًا معتمدًا أو خدمة خلفية متصلة.
Language preferences|Préférences de langue|تفضيلات اللغة
Loading preferences…|Chargement des préférences…|جارٍ تحميل التفضيلات…
Verify your phone|Vérifiez votre téléphone|تحقق من هاتفك
Enter your Chad mobile number to receive a verification code by SMS. SMS delivery must be enabled in Supabase.|Saisissez votre numéro mobile tchadien pour recevoir un code par SMS. L’envoi de SMS doit être activé dans Supabase.|أدخل رقم هاتفك التشادي لتلقي رمز تحقق برسالة نصية. يجب تفعيل إرسال الرسائل في Supabase.
Send verification code|Envoyer le code de vérification|إرسال رمز التحقق
Verify code|Vérifier le code|التحقق من الرمز
Cancel|Annuler|إلغاء
Loading account…|Chargement du compte…|جارٍ تحميل الحساب…
Set Amount|Définir le montant|تحديد المبلغ
Save QR|Enregistrer le QR|حفظ رمز QR
Set Amount for QR Code|Définir le montant du code QR|تحديد مبلغ رمز QR
Confirm|Confirmer|تأكيد
Cards Help|Aide sur les cartes|مساعدة البطاقات
FAMIPAY cards require an issuing partner. No card has been issued.|Les cartes FAMIPAY nécessitent un partenaire émetteur. Aucune carte n’a été émise.|تتطلب بطاقات FAMIPAY شريك إصدار. لم تُصدر أي بطاقة.
Card Details|Détails de la carte|تفاصيل البطاقة
Card information becomes available after issuance.|Les informations de carte seront disponibles après son émission.|تتاح معلومات البطاقة بعد إصدارها.
Card security settings become available after issuance.|Les paramètres de sécurité de carte seront disponibles après son émission.|تتاح إعدادات أمان البطاقة بعد إصدارها.
Describe the transaction issue to prepare a support request.|Décrivez le problème de transaction pour préparer une demande d’assistance.|صف مشكلة المعاملة لإعداد طلب دعم.
Card appearance options become available after issuance.|Les options de personnalisation seront disponibles après l’émission de la carte.|تتاح خيارات مظهر البطاقة بعد إصدارها.
Connected merchant controls become available after issuance.|Les commandes des commerçants connectés seront disponibles après l’émission.|تتاح إعدادات التجار المتصلين بعد الإصدار.
Card Transactions|Transactions par carte|معاملات البطاقة
Card transactions become available after issuance.|Les transactions par carte seront disponibles après son émission.|تتاح معاملات البطاقة بعد إصدارها.
Tell us what you need help with.|Indiquez l’aide dont vous avez besoin.|أخبرنا بما تحتاج إلى مساعدة فيه.
Card Application|Demande de carte|طلب بطاقة
Enter your contact and delivery details. Card issuing is not yet available.|Saisissez vos coordonnées et informations de livraison. L’émission de cartes n’est pas encore disponible.|أدخل معلومات الاتصال والتوصيل. إصدار البطاقات غير متاح بعد.
Full name|Nom complet|الاسم الكامل
Phone number|Numéro de téléphone|رقم الهاتف
Region / Province|Région / province|المنطقة / الولاية
City|Ville|المدينة
Delivery address|Adresse de livraison|عنوان التوصيل
Nearby landmark|Point de repère proche|معلم قريب
Describe your issue|Décrivez votre problème|صف مشكلتك
Review request|Vérifier la demande|مراجعة الطلب
Card issuing is not yet available. Your details have not been submitted.|L’émission de cartes n’est pas encore disponible. Vos informations n’ont pas été envoyées.|إصدار البطاقات غير متاح بعد. لم تُرسل بياناتك.
Support submission is not connected yet. No request has been sent.|L’envoi à l’assistance n’est pas encore connecté. Aucune demande n’a été envoyée.|خدمة إرسال طلبات الدعم غير متصلة بعد. لم يُرسل أي طلب.
Male|Homme|ذكر
Female|Femme|أنثى
Other|Autre|آخر
Photography & credits|Photographies et crédits|الصور ونسب الحقوق
Electricity & water|Électricité et eau|الكهرباء والمياه
Bill service|Service de facture|خدمة الفواتير
Internet providers|Fournisseurs Internet|مزودو الإنترنت
Choose your home or business connection provider.|Choisissez votre fournisseur Internet résidentiel ou professionnel.|اختر مزود الإنترنت المنزلي أو التجاري.
Subscription or customer reference|Référence d’abonnement ou client|مرجع الاشتراك أو العميل
Your account details and exact renewal price will be requested from the provider.|Les informations du compte et le prix exact du renouvellement seront demandés au fournisseur.|سيتم طلب تفاصيل حسابك وسعر التجديد الدقيق من المزود.
This provider is not connected to FAMIPAY yet. Account verification and payments are unavailable. No amount will be estimated and no money can be debited.|Ce fournisseur n’est pas encore connecté à FAMIPAY. La vérification du compte et les paiements sont indisponibles. Aucun montant ne sera estimé et aucun argent ne sera débité.|هذا المزود غير متصل بـ FAMIPAY بعد. التحقق من الحساب والدفع غير متاحين. لن يتم تقدير أي مبلغ ولن يتم خصم أي أموال.
Back to providers|Retour aux fournisseurs|العودة إلى المزودين
Subscription verification|Vérification de l’abonnement|التحقق من الاشتراك
A live provider connection is required to confirm the customer account and exact subscription price.|Une connexion active au fournisseur est nécessaire pour confirmer le compte client et le prix exact de l’abonnement.|يلزم اتصال مباشر بالمزود لتأكيد حساب العميل والسعر الدقيق للاشتراك.
Coming soon — this provider cannot accept payments through FAMIPAY yet.|Bientôt disponible — ce fournisseur ne peut pas encore accepter les paiements via FAMIPAY.|قريبًا — لا يمكن لهذا المزود قبول المدفوعات عبر FAMIPAY بعد.
Choose another provider|Choisir un autre fournisseur|اختر مزودًا آخر
Choose transfer type|Choisir le type de transfert|اختر نوع التحويل
Select a local transfer or an international transfer.|Choisissez un transfert local ou international.|اختر تحويلًا محليًا أو دوليًا.
Local bank transfer|Virement bancaire local|تحويل مصرفي محلي
Transfer to a bank account in Chad.|Transférer vers un compte bancaire au Tchad.|التحويل إلى حساب مصرفي في تشاد.
International transfer|Transfert international|تحويل دولي
Send between supported countries and currencies.|Envoyer de l’argent entre les pays et les devises pris en charge.|أرسل الأموال بين البلدان والعملات المدعومة.
Cross-border service setup required|Configuration du service transfrontalier requise|يلزم إعداد خدمة التحويل عبر الحدود
Choose the direction of your transfer.|Choisissez le sens de votre transfert.|اختر اتجاه التحويل.
International payments are not available yet.|Les paiements internationaux ne sont pas encore disponibles.|المدفوعات الدولية غير متاحة بعد.
FAMIPAY must first connect and verify an authorised collection, foreign-exchange and payout partner for this corridor. No exchange rate, recipient details, wallet debit or payment confirmation will be simulated.|FAMIPAY doit d’abord connecter et vérifier un partenaire agréé pour l’encaissement, le change et le versement sur ce corridor. Aucun taux de change, détail de bénéficiaire, débit du portefeuille ou confirmation de paiement ne sera simulé.|يجب على FAMIPAY أولاً ربط والتحقق من شريك معتمد للتحصيل وصرف العملات والدفع في هذا المسار. لن تتم محاكاة أي سعر صرف أو تفاصيل مستفيد أو خصم من المحفظة أو تأكيد للدفع.
Chad to Nigeria|Du Tchad vers le Nigeria|من تشاد إلى نيجيريا
Send XAF and pay out in NGN.|Envoyer des XAF avec versement en NGN.|أرسل XAF واستلم بالـ NGN.
Nigeria to Chad|Du Nigeria vers le Tchad|من نيجيريا إلى تشاد
Send NGN and pay out in XAF.|Envoyer des NGN avec versement en XAF.|أرسل NGN واستلم بالـ XAF.
Back to transfer types|Retour aux types de transfert|العودة إلى أنواع التحويل`;
const root=path.resolve(__dirname,'..');
const preserved=['FAMIPAY','— FCFA','Airtel Money','Moov Money','Airtel','Moov','Français','English','العربية',
 'Batha','Borkou','Chari-Baguirmi','Ennedi-Est','Ennedi-Ouest','Hadjer-Lamis','Kanem','Lac','Logone Occidental','Logone Oriental','Mandoul','Mayo-Kebbi Est','Mayo-Kebbi Ouest','Moyen-Chari',"N'Djamena",'Ouaddaï','Salamat','Sila','Tandjilé','Tibesti','Wadi Fira','Barh El Gazel'];
const patterns=[['Tier {0}','Niveau {0}','المستوى {0}'],['Question {0}','Question {0}','السؤال {0}'],['Hi, {0}','Bonjour, {0}','مرحبًا، {0}'],['{0} · FAMIPAY','{0} · FAMIPAY','{0} · FAMIPAY'],['{0} - FAMIPAY','{0} - FAMIPAY','{0} - FAMIPAY'],['Unable to update fingerprint security: {0}','Impossible de modifier la sécurité par empreinte : {0}','تعذر تحديث أمان البصمة: {0}']];
['en','fr-TD','ar-TD'].forEach((locale,i)=>{
 const file=path.join(root,'assets/locales',locale+'.json'),data=JSON.parse(fs.readFileSync(file,'utf8'));
 for(const line of (rows+'\n'+extraRows).split('\n')){const parts=line.split('|');if(parts.length!==3)throw Error(line);data.text[parts[0]]=parts[i];}
 for(const [source,fr,ar] of [['Edit {0}','Modifier {0}','تعديل {0}'],['Enter {0}','Saisissez {0}','أدخل {0}']])data.patterns[source]=i===0?source:i===1?fr:ar;
 data.patterns['Camera access unavailable: {0}']=i===0?'Camera access unavailable: {0}':i===1?'Accès à la caméra indisponible : {0}':'الوصول إلى الكاميرا غير متاح: {0}';
 data.preserved=[...new Set([...(data.preserved||[]),...preserved])];
 for(const [source,fr,ar] of patterns)data.patterns[source]=i===0?source:i===1?fr:ar;
 fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
});
require('./build-locales.cjs');
