(() => {
    'use strict';
    // Session-memory only: never use a cached balance for payment authorization.
    let walletSnapshot = null, walletRequest = null;
    const walletAccount = () => window.Famina?.user?.id || null;
    function cachedWalletBalance() {
        const account = walletAccount();
        if (!account || walletSnapshot?.account !== account) return null;
        return walletSnapshot.wallet.available;
    }
    function refreshWalletSnapshot() {
        const account = walletAccount();
        if (!account) return Promise.reject(new Error('Sign in required.'));
        if (walletRequest?.account === account) return walletRequest.promise;
        const request = {account};
        request.promise = Promise.resolve().then(() => window.Famina.api('/wallet',{method:'GET',background:true})).then(wallet => {
            if (walletAccount() !== account) throw new Error('Account changed.');
            if (wallet?.sandbox !== true || wallet.available == null || !Number.isSafeInteger(Number(wallet.available))) throw new Error('Invalid wallet response.');
            const confirmed = {...wallet,available:Number(wallet.available)};
            walletSnapshot = {account,wallet:confirmed};
            return confirmed;
        }).finally(() => {if(walletRequest === request) walletRequest = null;});
        walletRequest = request;
        return request.promise;
    }
    window.addEventListener('pagehide',()=>{walletSnapshot=null;walletRequest=null;});


    // Solid green cards, scoped to services and the two reward tiles.
    const serviceCardTheme = document.createElement('style');
    serviceCardTheme.textContent = `
        .fp-premium-service-grid .fp-premium-service,
        .fp-shortcut-rewards .fp-shortcut-reward {
            background: #008a2e !important;
            border-color: #008a2e !important;
            color: #fff !important;
        }
        .fp-premium-service-grid .fp-premium-service span,
        .fp-shortcut-rewards .fp-shortcut-reward span,
        .fp-shortcut-rewards .fp-shortcut-reward strong {
            color: #fff !important;
        }
        .fp-premium-service-grid .fp-premium-service svg {
            color: #fff !important;
            filter: brightness(0) invert(1);
        }
    `;
    document.head.appendChild(serviceCardTheme);
    function applySolidServiceCard(card) {
        card.style.setProperty('background', '#008a2e', 'important');
        card.style.setProperty('background-color', '#008a2e', 'important');
        card.style.setProperty('border-color', '#008a2e', 'important');
        card.style.setProperty('color', '#ffffff', 'important');
        card.querySelectorAll('span, strong, svg').forEach(child => {
            child.style.setProperty('color', '#ffffff', 'important');
            if (child.tagName.toLowerCase() === 'svg') child.style.setProperty('filter', 'brightness(0) invert(1)', 'important');
        });
    }


    const screens = [
        {group:'Money',title:'Wallet',id:'wallet'},
        {group:'Cards',title:'My Cards',id:'my-cards'},
        {group:'Money',title:'Add Money',id:'add-money'},
        {group:'Money',title:'Withdraw',id:'withdraw'},
        {group:'Money',title:'Send Money',id:'send-money'},
        {group:'Money',title:'Bank Transfer',id:'bank-transfer'},
        {group:'Money',title:'Mobile Money',id:'mobile-money'},
        {group:'Money',title:'Mobile Money History',id:'mobile-money-history'},
        {group:'Money',title:'Review Payment',id:'review-payment'},
        {group:'Money',title:'Transaction Receipt',id:'transaction-receipt'},
        {group:'Money',title:'Transaction History',id:'transaction-history'},
        {group:'Money',title:'Account Details',id:'funding-account-details'},
        {group:'Money',title:'Moov Money Deposit',id:'moov-money-deposit'},
        {group:'Money',title:'Airtel Money Deposit',id:'airtel-money-deposit'},
        {group:'Money',title:'Review Deposit',id:'review-deposit'},
        {group:'Money',title:'Authorize Deposit',id:'authorize-deposit'},
        {group:'Money',title:'Process Deposit',id:'process-deposit'},
        {group:'Money',title:'Deposit Receipt',id:'deposit-receipt'},
        {group:'Payments',title:'Airtime',id:'airtime'},
        {group:'Payments',title:'Airtime review',id:'airtime-review'},
        {group:'Payments',title:'Airtime PIN',id:'airtime-pin'},
        {group:'Payments',title:'Airtime processing',id:'airtime-processing'},
        {group:'Payments',title:'Airtime success',id:'airtime-success'},
        {group:'Payments',title:'Airtime failure',id:'airtime-failure'},
        {group:'Payments',title:'Airtime receipt',id:'airtime-receipt'},
        {group:'Payments',title:'Airtime history',id:'airtime-history'},
        {group:'Payments',title:'Mobile Data',id:'mobile-data'},
        {group:'Payments',title:'Mobile Data review',id:'mobile-data-review'},
        {group:'Payments',title:'Mobile Data history',id:'mobile-data-history'},
        {group:'Payments',title:'Pay Bills',id:'pay-bills'},
        {group:'Payments',title:'Bill Details',id:'bill-details'},
        {group:'Payments',title:'QR Payment',id:'qr-payment'},
        {group:'Payments',title:'Receive Money',id:'receive-money'},
        {group:'FA-MINNA Express',title:'Express Home',id:'express-home'},
        {group:'FA-MINNA Express',title:'Restaurants',id:'restaurants'},
        {group:'FA-MINNA Express',title:'Restaurant Menu',id:'restaurant-menu'},
        {group:'FA-MINNA Express',title:'Food Cart',id:'food-cart'},
        {group:'FA-MINNA Express',title:'Food Checkout',id:'food-checkout'},
        {group:'FA-MINNA Express',title:'Track Food Order',id:'track-food-order'},
        {group:'FA-MINNA Express',title:'Agriculture',id:'agriculture'},
        {group:'FA-MINNA Express',title:'Farm Product',id:'farm-product'},
        {group:'FA-MINNA Express',title:'Online Shop',id:'online-shop'},
        {group:'FA-MINNA Express',title:'Product Details',id:'product-details'},
        {group:'FA-MINNA Express',title:'Shop Checkout',id:'shop-checkout'},
        {group:'FA-MINNA Express',title:'My Orders',id:'my-orders'},
        {group:'Account',title:'Notifications',id:'notifications'},
        {group:'Account',title:'My Profile',id:'my-profile'},
        {group:'Account',title:'FAMIPAY USSD',id:'famipay-ussd'},
        {group:'Account',title:'Profile Details',id:'profile-details'},
        {group:'Account',title:'Profile Photo',id:'profile-photo'},
        {group:'Account',title:'Edit Profile Field',id:'profile-edit'},
        {group:'Account',title:'Edit Address',id:'profile-address'},
        {group:'Account',title:'Account Limits',id:'account-limits'},
        {group:'Account',title:'Settings',id:'settings'},
        {group:'Account',title:'Language',id:'settings-language'},
        {group:'Account',title:"Payment Settings",id:'settings-payment-settings'},
        {group:'Account',title:"Login Settings",id:'settings-login-settings'},
        {group:'Account',title:"Savings Settings",id:'settings-savings-settings'},
        {group:'Account',title:"Homepage Settings",id:'settings-homepage-settings'},
        {group:'Account',title:"Security Questions",id:'settings-security-questions'},
        {group:'Account',title:"SMS Alert Settings",id:'settings-sms-alert-settings'},
        {group:'Account',title:"Security Plus",id:'settings-security-plus'},
        {group:'Account',title:"Access to Clipboard",id:'settings-access-to-clipboard'},
        {group:'Account',title:"Themes",id:'settings-themes'},
        {group:'Account',title:"Security Center",id:'settings-security-center'},
        {group:'Account',title:'Identity Verification',id:'settings-identity-verification'},
        {group:'Account',title:"Feedback and Suggestions",id:'settings-feedback-and-suggestions'},
        {group:'Account',title:"Close Account",id:'settings-close-account'},
        {group:'Account',title:"About",id:'settings-about'},
        {group:'Account',title:"Change Payment PIN",id:'settings-change-payment-pin'},
        {group:'Account',title:"Forgot Payment PIN",id:'settings-forgot-payment-pin'},
        {group:'Account',title:"Manage Virtual Card PIN",id:'settings-manage-virtual-card-pin'},
        {group:'Account',title:"Change Password",id:'settings-change-password'},
        {group:'Account',title:"Forgot Password",id:'settings-forgot-password'},
        {group:'Account',title:"Auto-logout Setting",id:'settings-auto-logout-setting'},
        {group:'Account',title:"Log in with Fingerprint",id:'settings-log-in-with-fingerprint'},
        {group:'Account',title:"Set Up Pattern",id:'settings-set-up-pattern'},
        {group:'Account',title:"Trusted Devices",id:'settings-trusted-devices'},
        {group:'Account',title:"Login Activity",id:'settings-login-activity'},
        {group:'Account',title:"Home Shortcuts",id:'settings-home-shortcuts'},
        {group:'Account',title:"Dashboard Layout",id:'settings-dashboard-layout'},
        {group:'Account',title:"Savings Preferences",id:'settings-savings-preferences'},
        {group:'Account',title:"Savings History",id:'settings-savings-history'},
        {group:'Account',title:"Terms & Conditions",id:'settings-terms-conditions'},
        {group:'Account',title:"Privacy Policy",id:'settings-privacy-policy'},
        {group:'Account',title:"Version Information",id:'settings-version-information'},
        {group:'Account',title:"Request Account Closure",id:'settings-request-account-closure'},
        {group:'Account',title:'Invitation',id:'invitation'},
        {group:'Account',title:'Support Topic',id:'support-topic'},
        {group:'Account',title:'Help Center',id:'help-center'},
        {group:'Account',title:'Chat Support',id:'chat-support'},
        {group:'Merchant',title:'Merchant Registration',id:'merchant-registration'},
        {group:'Merchant',title:'Merchant Dashboard',id:'merchant-dashboard'},
        {group:'Merchant',title:'Merchant QR',id:'merchant-qr'},
        {group:'Merchant',title:'Merchant Orders',id:'merchant-orders'},
        {group:'Merchant',title:'Catalog Management',id:'catalog-management'},
        {group:'Merchant',title:'Refunds',id:'refunds'},
        {group:'Agent',title:'Find Agent',id:'find-agent'},
        {group:'Agent',title:'Agent Dashboard',id:'agent-dashboard'},
        {group:'Agent',title:'Agent Float',id:'agent-float'},
        {group:'Rider',title:'Rider Dashboard',id:'rider-dashboard'},
        {group:'Rider',title:'Delivery Details',id:'delivery-details'},
        {group:'Rider',title:'Delivery Proof',id:'delivery-proof'},
        {group:'Admin',title:'Admin Dashboard',id:'admin-dashboard'},
        {group:'Admin',title:'User Management',id:'user-management'},
        {group:'Admin',title:'KYC Review',id:'kyc-review'},
        {group:'Admin',title:'Payment Exceptions',id:'payment-exceptions'},
        {group:'Admin',title:'Disputes and Fraud',id:'disputes-and-fraud'},
        {group:'Admin',title:'Service Configuration',id:'service-configuration'},
        {group:'Admin',title:'Seasonal Icons',id:'seasonal-icons'},
        {group:'Admin',title:'Audit Log',id:'audit-log'},
        {group:'Getting started',title:'Language Selection',id:'language-selection'},
        {group:'Getting started',title:'Onboarding',id:'onboarding'},
        {group:'Getting started',title:'Create Account',id:'create-account'},
        {group:'Getting started',title:'Verify Phone',id:'verify-phone'},
        {group:'Account',title:'Identity Verification',id:'identity-verification'},
        {group:'Getting started',title:'Login and PIN',id:'login-and-pin'},
    ];
    const fields = {
        default: ['Reference or name', 'Amount / quantity'],
        'Send Money': ['Recipient phone (+235)', 'Amount (FCFA)'],
        'Bank Transfer': ['Bank', 'Account number', 'Amount (FCFA)'],
        'Mobile Money': ['Operator', 'Phone number', 'Amount (FCFA)'],
        'Food Checkout': ['Delivery address', 'Contact phone', 'Payment method'],
        'Shop Checkout': ['Delivery address', 'Contact phone', 'Payment method'],
        'Farm Product': ['Product unit (kg / bag)', 'Quantity'],
        'Catalog Management': ['Product name', 'Price (FCFA)', 'Quantity'],
        'Identity Verification': ['Full legal name', 'Document type', 'Document reference'],
    };
    const iconPaths = {
        'shield-check': 'M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6ZM8 12l3 3 5-6',
        search: 'M21 21l-5-5M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
        shield: 'M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6ZM8 12l3 3 5-6',
        gauge: 'M3 18a9 9 0 1 1 18 0ZM12 13l4-5',
        receipt: 'M5 3h14v18l-4-3-3 3-3-3-4 3ZM8 8h8M8 12h8',
        gift: 'M3 8h18v4H3ZM5 12v9h14v-9M12 8v13M12 8C2 8 6-2 12 8M12 8c10 0 6-10 0 0',
        gear: 'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
        home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
        wallet: 'M3 6h17v15H3V4h15v2M16 12h4v5h-4Z',
        cards: 'M3 6h18v12H3zM3 11h18M7 15h4',
        services: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
        orders: 'm3 7 9-4 9 4v11l-9 4-9-4ZM3 7l9 4 9-4M12 11v11',
        profile: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',
        'send-money': 'm3 10 18-7-7 18-3-8-8-3ZM11 13 21 3',
        'receive-money': 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v10M7 12h10',
        'mobile-money': 'M7 2h10v20H7ZM11 18h2',
        airtime: 'M7 2h10v20H7ZM11 18h2',
        'pay-bills': 'M5 3h14v19l-4-3-3 3-3-3-4 3ZM8 8h8M8 12h8',
        'qr-payment': 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zM19 15h2v6h-6v-2',
        restaurants: 'M4 3v7a3 3 0 0 0 6 0V3M7 3v19M20 22V3c-5 0-6 6-6 11h6',
        'online-shop': 'M4 7h16l-1 15H5ZM8 8V6a4 4 0 0 1 8 0v2',
        agriculture: 'M12 22V12M12 16C3 16 3 9 3 5c7 0 9 4 9 11ZM12 12c0-7 4-9 10-9 0 6-3 9-10 9Z',
        eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
        'eye-off': 'm3 3 18 18M10 5c7-1 12 7 12 7l-3 4M6 6l-4 6s4 7 10 7l4-1',
        help: 'M3 13v-1a9 9 0 0 1 18 0v1M3 13h3v6H5a2 2 0 0 1-2-2v-4Zm18 0h-3v6h1a2 2 0 0 0 2-2v-4ZM18 19a6 6 0 0 1-6 3',
        scan: 'M4 8V5a1 1 0 0 1 1-1h3m8 0h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3m-8 0H5a1 1 0 0 1-1-1v-3M8 8h8v8H8z',
        bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0',
        phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM9 6h6M10 18h4M9 11h2m3 0h2m-7 3h2m3 0h2',
        store: 'M3 10V6l2-3h14l2 3v4l-2 2-3-2-4 2-4-2-3 2-2-2ZM5 12v9h14v-9M9 21v-6h6v6',
        loan: 'M3 8h18v12H3zM5 8V5h14v3M8 13h8M12 11v6',
    };
    const screenSymbols = {
        wallet: '◈', 'add-money': '+', withdraw: '↓', 'send-money': '↗',
        'bank-transfer': '⇄', 'mobile-money': '▣', airtime: '☎',
        'mobile-data': '◉', 'pay-bills': '▤', 'qr-payment': '▦',
        restaurants: '♨', agriculture: '❀', 'online-shop': '▧',
        'my-orders': '□', notifications: '♢', 'my-profile': '●',
    };
    const role = window.FAMIPAY_AUTH_ROLE || 'customer';
    const groups = role === 'customer'
        ? ['Getting started', 'Money', 'Cards', 'Payments', 'FA-MINNA Express', 'Account']
        : [role[0].toUpperCase() + role.slice(1), 'Cards', 'Account'];
    const visible = screens.filter(screen => groups.includes(screen.group));
    const byId = Object.fromEntries(visible.map(screen => [screen.id, screen]));
    if (byId['express-home']) byId['service-search'] = {group:'FA-MINNA Express',title:'Search',id:'service-search'};
    let previousPrivateRoute = 'home';
    const app = document.getElementById('app');
    const shell = element('div', null, 'app');
    const side = element('aside', null, 'side');
    const main = element('main', null, 'main');
    const bottom = element('nav', null, 'bottom');
    const notificationsPath = byId.notifications ? 'notifications' : 'my-profile';
    const helpPath = byId['help-center'] ? 'help-center' : 'my-profile';
    const qrPath = byId['qr-payment'] ? 'qr-payment' : (byId['merchant-qr'] ? 'merchant-qr' : 'my-profile');
    let unreadCount = 0;
    let refreshDashboardBalance = () => {};
    let avatarCacheKey = 'famipay-avatar:' + (window.Famina?.user?.id || window.Famina?.user?.user_id || 'unknown');
    function refreshAvatarCacheKey(){
        const id=window.Famina?.user?.id||window.Famina?.user?.user_id;
        if(id)avatarCacheKey='famipay-avatar:'+id;
    }
    let avatarUrl = safePhoto(window.Famina?.user?.user_metadata?.avatar_url || window.Famina?.user?.user_metadata?.picture || '');
    try { if (!avatarUrl && avatarCacheKey !== 'famipay-avatar:unknown') avatarUrl = safePhoto(localStorage.getItem(avatarCacheKey) || ''); } catch (_) {}
    const balancePreferences = new Map();
    function balancePreferenceKey(scope) {
        const id = window.Famina?.user?.id || window.Famina?.user?.user_id;
        return id ? 'famipay-balance-hidden:' + id + ':' + scope : null;
    }
    function isBalanceHidden(scope = 'wallet') {
        const key = balancePreferenceKey(scope);
        if (!key) return true;
        if (balancePreferences.has(key)) return balancePreferences.get(key);
        try { return localStorage.getItem(key) === 'true'; } catch (_) { return false; }
    }
    function toggleBalancePreference(scope = 'wallet') {
        const key = balancePreferenceKey(scope);
        if (!key) return;
        const hidden = !isBalanceHidden(scope);
        balancePreferences.set(key, hidden);
        try { localStorage.setItem(key, String(hidden)); } catch (_) {}
    }
    let activeIdentityCleanup = null;

    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== null && text !== undefined) node.textContent = text;
        if (className) node.className = className;
        return node;
    }
    function personalValue(tag, value, className) {
        const node = element(tag, value, className);
        node.setAttribute('translate', 'no');
        return node;
    }

    // Profile edits live in Supabase Auth metadata; the API's user object can omit it.
    let profileAuthMetadata = {};
    let profileHydrationGeneration = 0;
    function profileMetadata(){
        return {...(window.Famina?.user?.user_metadata||{}),...profileAuthMetadata};
    }
    function profileDisplayName(){
        const user=window.Famina?.user||{};
        const nickname=profileMetadata().nickname;
        return (typeof nickname==='string'&&nickname.trim())?nickname.trim():(user.name||user.full_name||user.user_metadata?.full_name||'FAMIPAY');
    }
    async function hydrateProfile(){
        try{
            // The app shell can render from its cached account before Firebase finishes
            // restoring. Wait for the real client before reading the server profile.
            await window.Famina?.ready;
            refreshAvatarCacheKey();
            const client=window.Famina?.client;
            if(!client?.auth?.getUser)return;
            const hydrationGeneration=profileHydrationGeneration;
            const {data,error}=await client.auth.getUser();
            if(hydrationGeneration!==profileHydrationGeneration)return;
            if(error||!data?.user||!window.Famina?.user)return;
            const metadata=data.user.user_metadata||{};
            const photo=safePhoto(metadata.avatar_url||metadata.picture||window.Famina.user.avatar_url||'');
            const photoChanged=Boolean(photo&&photo!==avatarUrl);
            if(photoChanged){
                avatarUrl=photo;
                try{if(avatarCacheKey!=='famipay-avatar:unknown')localStorage.setItem(avatarCacheKey,photo);}catch(_){}
            }
            if(JSON.stringify(profileAuthMetadata)===JSON.stringify(metadata)&&!photoChanged)return;
            profileAuthMetadata={...metadata};
            window.Famina.user.user_metadata={...(window.Famina.user.user_metadata||{}),...metadata};
            if(metadata.nickname)window.Famina.user.nickname=metadata.nickname;
            render();
        }catch(error){console.warn('Profile metadata unavailable',error);}
    }

    function firstName() {
        const user = window.Famina?.user || {};
        const name = [profileMetadata().nickname, user.first_name, user.firstName, user.full_name, user.name, user.display_name, user.user_metadata?.full_name, user.user_metadata?.name].find(value => typeof value === 'string' && value.trim());
        return name ? name.trim().split(/\s+/)[0] : 'there';
    }

    function greeting() {
        const hour = new Date().getHours();
        return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    }

    const dashboardIconShapes = {
    "send-money": "<rect x=\"5\" y=\"18\" width=\"38\" height=\"24\" rx=\"6\" fill=\"#008a2e\"/><rect x=\"10\" y=\"23\" width=\"28\" height=\"14\" rx=\"3\" fill=\"#78DAB0\"/><circle cx=\"24\" cy=\"30\" r=\"5\" fill=\"#008a2e\"/><path d=\"M24 19V4 M17 11L24 4L31 11\" stroke=\"#008a2e\" stroke-width=\"4\" fill=\"none\"/>",
    "receive-money": "<rect x=\"5\" y=\"18\" width=\"38\" height=\"24\" rx=\"6\" fill=\"#008a2e\"/><rect x=\"10\" y=\"23\" width=\"28\" height=\"14\" rx=\"3\" fill=\"#78DAB0\"/><circle cx=\"24\" cy=\"30\" r=\"5\" fill=\"#008a2e\"/><path d=\"M24 3V17 M17 10L24 17L31 10\" stroke=\"#008a2e\" stroke-width=\"4\" fill=\"none\"/>",
    "mobile-money": "<rect x=\"8\" y=\"3\" width=\"25\" height=\"42\" rx=\"6\" fill=\"#008a2e\"/><rect x=\"11\" y=\"8\" width=\"19\" height=\"29\" rx=\"3\" fill=\"#A4E8CA\"/><rect x=\"21\" y=\"20\" width=\"24\" height=\"17\" rx=\"4\" fill=\"#008a2e\" stroke=\"#E7F7EF\" stroke-width=\"2\"/><rect x=\"34\" y=\"25\" width=\"11\" height=\"7\" rx=\"2\" fill=\"#008a2e\"/><circle cx=\"37\" cy=\"28.5\" r=\"1.5\" fill=\"#F7CD68\"/>",
    "airtime": "<rect x=\"8\" y=\"3\" width=\"28\" height=\"42\" rx=\"6\" fill=\"#008a2e\"/><rect x=\"12\" y=\"8\" width=\"20\" height=\"30\" rx=\"3\" fill=\"#A4E8CA\"/><path d=\"M16 31V27 M22 31V22 M28 31V17\" stroke=\"#008a2e\" stroke-width=\"4\"/><circle cx=\"35\" cy=\"12\" r=\"10\" fill=\"#008a2e\" stroke=\"#E7F7EF\" stroke-width=\"2\"/><path d=\"M35 7V17 M30 12H40\" stroke=\"white\" stroke-width=\"2.8\"/>",
    "pay-bills": "<path d=\"M10 4H37V44L30 39L24 44L17 39L10 44Z\" fill=\"#008a2e\"/><path d=\"M16 28H31 M16 34H26\" stroke=\"#B8EBD6\" stroke-width=\"3\"/><path d=\"M25 9L17 20H24L22 26L32 15H25Z\" fill=\"#FFE09A\"/>",
    "qr-payment": "<path d=\"M4 15V5H14 M34 5H44V15 M44 34V44H34 M14 44H4V34\" stroke=\"#008a2e\" stroke-width=\"3.5\" fill=\"none\"/><rect x=\"10\" y=\"10\" width=\"12\" height=\"12\" rx=\"2\" fill=\"#008a2e\"/><rect x=\"14\" y=\"14\" width=\"4\" height=\"4\" rx=\"1\" fill=\"#E7F7EF\"/><rect x=\"27\" y=\"10\" width=\"12\" height=\"12\" rx=\"2\" fill=\"#008a2e\"/><rect x=\"31\" y=\"14\" width=\"4\" height=\"4\" rx=\"1\" fill=\"#E7F7EF\"/><rect x=\"10\" y=\"27\" width=\"12\" height=\"12\" rx=\"2\" fill=\"#008a2e\"/><rect x=\"14\" y=\"31\" width=\"4\" height=\"4\" rx=\"1\" fill=\"#E7F7EF\"/><path d=\"M28 28H33V33H28Z M35 35H40V40H35Z M28 36H32V40H28Z M36 27H40V32H36Z\" fill=\"#008a2e\"/>",
    "restaurants": "<path d=\"M7 5V16Q7 23 15 23Q23 23 23 16V5 M15 5V42\" fill=\"none\" stroke=\"#008a2e\" stroke-width=\"4.5\"/><ellipse cx=\"34\" cy=\"14\" rx=\"9\" ry=\"11\" fill=\"#008a2e\"/><path d=\"M34 24V42\" stroke=\"#008a2e\" stroke-width=\"5\"/><path d=\"M15 31V42 M34 31V42\" stroke=\"#008a2e\" stroke-width=\"5\"/>",
    "online-shop": "<path d=\"M5 15H43L39 44H9Z\" fill=\"#008a2e\"/><path d=\"M16 19V11A8 8 0 0 1 32 11V19\" fill=\"none\" stroke=\"#008a2e\" stroke-width=\"4\"/><path d=\"M18 29L23 34L32 25\" fill=\"none\" stroke=\"#A4E8CA\" stroke-width=\"3.5\"/>",
    "agriculture": "<path d=\"M24 39V19\" stroke=\"#008a2e\" stroke-width=\"4\"/><path d=\"M24 26Q5 28 4 8Q24 7 24 26Z\" fill=\"#008a2e\"/><path d=\"M24 21Q23 3 44 3Q45 23 24 21Z\" fill=\"#008a2e\"/><path d=\"M24 38L13 18 M24 27L35 12\" stroke=\"#A4E8CA\" stroke-width=\"2\"/><path d=\"M4 44Q24 26 44 44Z\" fill=\"#008a2e\"/>"
};

    Object.assign(dashboardIconShapes, {
        'bank-transfer': '<path d="M3 15L24 3L45 15Z M4 39H44V44H4Z" fill="#008a2e"/><path d="M12 19V35 M24 19V35 M36 19V35" stroke="#008a2e" stroke-width="6"/>',
        'withdraw': '<rect x="4" y="5" width="40" height="27" rx="5" fill="#008a2e"/><rect x="9" y="10" width="30" height="17" rx="3" fill="#8ADDB7"/><circle cx="24" cy="18" r="6" fill="#008a2e"/><path d="M24 25V44 M16 36L24 44L32 36" stroke="#008a2e" stroke-width="4" fill="none"/>',
        'mobile-data': '<path d="M4 15Q24 -1 44 15 M11 24Q24 13 37 24 M18 32Q24 26 30 32" fill="none" stroke="#008a2e" stroke-width="5"/><circle cx="24" cy="41" r="4" fill="#008a2e"/>'
    });

    function dashboardServiceIcon(id) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 48 48');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.classList.add('fp-dashboard-service-icon');
        const outlines = {"send-money":"<path d=\"M4 8h15m-5-5 5 5-5 5M20 16H5m5-5-5 5 5 5\"/>","receive-money":"<path d=\"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5\"/>","mobile-money":"<rect x=\"5\" y=\"2\" width=\"14\" height=\"20\" rx=\"3\"/><path d=\"M10 18h4\"/>","bank-transfer":"<path d=\"m3 8 9-5 9 5H3Zm2 3v7m7-7v7m7-7v7M3 21h18\"/>","withdraw":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"11\" rx=\"2\"/><path d=\"M12 15v7m-4-4 4 4 4-4\"/>","qr-payment":"<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\"/><path d=\"M14 14h3v3h4v4h-7v-3\"/>","airtime":"<path d=\"m7 3-3 2c-2 4 8 16 13 16l3-3-5-4-2 2c-3-1-5-3-6-6l2-2-2-5ZM14 3h7v7m0-7-7 7\"/>","mobile-data":"<rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"2\"/><path d=\"M10 18h4\"/>","pay-bills":"<path d=\"M5 3h14v19l-3-2-4 2-4-2-3 2V3Zm4 5h6m-6 4h6m-6 4h3\"/>","restaurants":"<path d=\"M4 3v6a3 3 0 0 0 6 0V3M7 3v19M19 3c-5 2-5 10 0 10h1V3h-1Zm1 10v9\"/>","online-shop":"<path d=\"M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 8H6\"/><circle cx=\"10\" cy=\"21\" r=\"1.3\"/><circle cx=\"18\" cy=\"21\" r=\"1.3\"/>","agriculture":"<path d=\"M12 22V11M12 16C4 16 2 11 2 5c6 0 10 4 10 11Zm0-4C12 5 16 2 22 2c0 7-4 10-10 10Z\"/>","more":"<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/>"};
        if (!outlines[id] && !dashboardIconShapes[id]) id = 'more';
        if (outlines[id]) { svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('fill','none'); svg.setAttribute('stroke','currentColor'); svg.setAttribute('stroke-width','1.8'); svg.innerHTML=outlines[id]; } else svg.innerHTML = dashboardIconShapes[id];
        return svg;
    }

    function svgIcon(name) {
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('focusable', 'false');
        icon.classList.add('fp-icon');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', iconPaths[name]);
        icon.append(path);
        return icon;
    }

    function safePhoto(value) {
        try {
            const url = new URL(value);
            return url.protocol === 'https:' ? url.href : '';
        } catch {
            return '';
        }
    }

    function buildHeader() {
        const header = element('header', null, 'fp-app-header');
        const greetingText = element('p', greeting(), 'fp-greeting-period');
        const title = element('h1', null, 'fp-greeting-name');
        title.append(element('span', 'Hi, '), personalValue('bdi', firstName()));
        const greetingBlock = element('div', null, 'fp-greeting');
        greetingBlock.append(greetingText, title);
        const actions = element('div', null, 'fp-header-actions');
        const profile = element('a', null, 'fp-header-action fp-profile-action');
        profile.href = '#my-profile';
        profile.setAttribute('aria-label', 'Profile');
        profile.title = 'Profile';
        const avatar = element('span', firstName().slice(0, 1).toUpperCase(), 'fp-avatar-fallback');
        if (avatarUrl) {
            const image = document.createElement('img');
            image.src = avatarUrl;
            image.alt = '';
            image.referrerPolicy = 'no-referrer';
            image.addEventListener('error', () => image.replaceWith(avatar), {once: true});
            profile.append(image);
        } else {
            profile.append(avatar);
        }

        const help = linkButton(helpPath, 'Help Center', 'help');
        const notifications = linkButton(notificationsPath, 'Notifications', 'bell');
        notifications.classList.add('fp-notification-action');
        const badge = element('span', '', 'fp-notification-badge');
        badge.hidden = true;
        badge.setAttribute('aria-hidden', 'true');
        notifications.append(badge);
        actions.append(profile, help, notifications);
        header.append(greetingBlock, actions);
        return header;
    }

    function linkButton(id, label, icon) {
        const link = element('a', null, 'fp-header-action');
        link.href = `#${id}`;
        link.setAttribute('aria-label', label);
        link.title = label;
        link.append(svgIcon(icon));
        return link;
    }

    async function loadProfilePhoto() {
        try {
            // This runs while the cached shell is visible. Do not return just because
            // Firebase has not finished creating the authenticated Supabase client.
            await window.Famina?.ready;
            refreshAvatarCacheKey();
            const client=window.Famina?.client;
            if(!client?.auth?.getSession)return;
            const {data,error}=await client.auth.getSession();
            if(error)throw error;
            const metadata=data?.session?.user?.user_metadata||{};
            const savedMetadata=profileMetadata();
            const cached=(()=>{try{return avatarCacheKey==='famipay-avatar:unknown'?'':localStorage.getItem(avatarCacheKey)||'';}catch(_){return '';}})();
            const next=safePhoto(metadata.avatar_url||metadata.picture||savedMetadata.avatar_url||savedMetadata.picture||window.Famina?.user?.avatar_url||avatarUrl||cached);
            if(!next)return;
            avatarUrl=next;
            try{if(avatarCacheKey!=='famipay-avatar:unknown')localStorage.setItem(avatarCacheKey,next);}catch(_){}
            // Re-render the current route so both the header and every profile avatar
            // use the photo restored from the authenticated account metadata.
            render();
        } catch(error) {
            console.error('Could not load the FAMIPAY profile photo:',error);
        }
    }

    function loadUnreadNotifications() {
        if (!window.Famina?.user) { unreadCount=0; updateNotificationBadge(); return; }
        const account=window.Famina.user.id || window.Famina.user.user_id;
        window.Famina.api('/notifications/unread-count',{background:true}).then(async result => {
            if (!window.Famina?.user || account !== (window.Famina.user.id || window.Famina.user.user_id)) return;
            if (Array.isArray(result)) {
                const legacy = await fetchNotificationItems();
                unreadCount = legacy.filter(item => item.read_at == null && item.is_read !== true && item.read !== true).length;
            } else unreadCount = Math.max(0, Number(result?.unread_count) || 0);
            updateNotificationBadge();
        }).catch(error => console.error('Could not load the unread notification count:', error));
    }

    function updateNotificationBadge() {
        const badge = main.querySelector('.fp-notification-badge');
        const button = main.querySelector('.fp-notification-action');
        if (!badge || !button) return;
        badge.hidden = unreadCount === 0;
        badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
        button.setAttribute('aria-label', unreadCount
            ? `Notifications, ${unreadCount} unread`
            : 'Notifications');
    }

    const tabRoutes = {
        customer: ['home', 'my-cards', 'express-home', 'my-orders', 'my-profile'],
        merchant: ['home', 'merchant-dashboard', 'catalog-management', 'merchant-orders', 'my-profile'],
        agent: ['home', 'agent-float', 'find-agent', 'agent-dashboard', 'my-profile'],
        rider: ['home', 'rider-dashboard', 'delivery-details', 'delivery-proof', 'my-profile'],
        admin: ['home', 'payment-exceptions', 'service-configuration', 'admin-dashboard', 'my-profile'],
    }[role] || ['home', 'wallet', 'express-home', 'my-orders', 'my-profile'];
    const tabNames = role === 'customer' ? ['Home', 'Cards', 'Services', 'Orders', 'Me'] : ['Home', 'Wallet', 'Services', 'Orders', 'Me'];
    const tabIcons = ['⌂', '◈', '▦', '▤', '●'];

    function getActiveTab(id) {
        const exact = tabRoutes.lastIndexOf(id);
        if (exact >= 0) return exact;
        const group = byId[id]?.group;
        if (group === 'Money') return 1;
        if (['Payments', 'FA-MINNA Express', 'Merchant', 'Agent', 'Rider', 'Admin'].includes(group)) {
            return group === 'Merchant' && id === 'merchant-orders' ? 3 : 2;
        }
        if (group === 'Account') return id === 'notifications' || id === 'help-center' ? 4 : 4;
        return 0;
    }

    const privateRouteStack = [];
    const addMoneyFlowRoutes = new Set([
        'add-money', 'funding-account-details', 'moov-money-deposit', 'airtel-money-deposit',
        'review-deposit', 'authorize-deposit', 'process-deposit', 'deposit-receipt',
    ]);
    const addMoneyFlow = {
        operator: 'moov_money',
        phoneMode: 'registered',
        alternatePhone: '',
        amount: 0,
        idempotencyKey: null,
        intent: null,
        quote: null,
        payment: null,
        providerEnabled: false,
        quoteEnabled: false,
        statusMessage: '',
        statusKind: 'info',
        pollTimer: null,
    };
    let observedRoute=decodeURIComponent(location.hash.slice(1)||'home');
    let backTarget=null;
    function navigate(id) {
        if ((!byId[id] && id !== 'home') || id===decodeURIComponent(location.hash.slice(1)||'home')) return;
        location.hash=id;
    }
    function navigateBack() {
        const current=decodeURIComponent(location.hash.slice(1)||'home');
        if (['process-deposit','deposit-receipt'].includes(current)) {
            privateRouteStack.length=0; backTarget='home'; location.hash='home'; return;
        }
        let target;
        while(privateRouteStack.length){const candidate=privateRouteStack.pop();if(candidate!==current&&(candidate==='home'||byId[candidate])){target=candidate;break;}}
        target=target||'home';
        if(target===current)return;
        backTarget=target;
        location.hash=target;
    }

    function addSideNavigation() {
        side.append(element('div', 'FAMIPAY', 'brand'));
        for (const group of groups) {
            side.append(element('h3', group));
            for (const screen of visible.filter(item => item.group === group)) {
                const link = element('a', screen.title);
                link.href = `#${screen.id}`;
                side.append(link);
            }
        }
    }

    function addBottomNavigation() {
        bottom.setAttribute('aria-label', 'Private application navigation');
        tabRoutes.forEach((id, index) => {
            if (index === 2 && role === 'customer' && byId['qr-payment']) {
                const scan = element('a', null, 'fp-tab fp-tab-scan');
                scan.href = '#qr-payment';
                scan.setAttribute('aria-label', translateText('Scan'));
                scan.title = translateText('Scan');
                const scanIcon = element('span', null, 'fp-tab-icon');
                scanIcon.innerHTML='<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11V4h7M21 4h7v7M28 21v7h-7M11 28H4v-7"/><rect x="10" y="10" width="5" height="5"/><rect x="19" y="10" width="5" height="5"/><rect x="10" y="19" width="5" height="5"/><path d="M19 19v3h5v3M19 26h1"/></svg>';
                scan.append(scanIcon);
                scan.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();if(scan.classList.contains('fp-scan-pulse'))return;scan.classList.add('fp-scan-pulse');setTimeout(()=>{scan.classList.remove('fp-scan-pulse');navigate('qr-payment');},matchMedia('(prefers-reduced-motion: reduce)').matches?0:400);});
                bottom.append(scan);
                return;
            }
            const link = element('a', null, 'fp-tab');
            link.href = `#${id}`;
            link.dataset.fpTab = String(index);
            const icon = element('span', null, 'fp-tab-icon');
            icon.append(svgIcon((role === 'customer' ? ['home', 'cards', 'services', 'orders', 'profile'] : ['home', 'wallet', 'services', 'orders', 'profile'])[index]));
            if (role === 'customer' && index === 2 && byId['qr-payment']) {
                link.href = '#qr-payment';
                link.classList.add('fp-scan-nav');
                link.setAttribute('aria-label', translateText('Scan'));
                icon.innerHTML = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11V4h7M21 4h7v7M28 21v7h-7M11 28H4v-7"/><rect x="10" y="10" width="5" height="5" rx=".5"/><rect x="19" y="10" width="5" height="5" rx=".5"/><rect x="10" y="19" width="5" height="5" rx=".5"/><path d="M19 19v3h5v3M24 19v1M19 26h1"/></svg>';
                link.append(icon);
            } else link.append(icon, element('span', tabNames[index], 'fp-tab-label'));
            bottom.append(link);
        });
    }

    function card(screen) {
        const button = element('button', null, 'card');
        button.type = 'button';
        button.append(
            element('span', screenSymbols[screen.id] || '•'),
            element('strong', screen.title),
            element('small', screen.group),
        );
        button.onclick = () => navigate(screen.id);
        return button;
    }

    function cards(items) {
        const grid = element('div', null, 'cards');
        items.forEach(item => grid.append(card(item)));
        return grid;
    }

    function translateText(value) {
        // Keep a canonical source on every new node. The shared DOM localizer
        // translates text and attributes together and can restore them exactly.
        const lang=(document.documentElement.lang||'en').slice(0,2);
        const operationErrorTranslations={
            'Withdrawal amount exceeds the card minimum balance':['Le montant du retrait dépasse le solde minimum requis sur la carte','مبلغ السحب يتجاوز الحد الأدنى المطلوب في البطاقة'],
            'Card provider test limit reached':['Limite de test du fournisseur de carte atteinte','تم بلوغ حد الاختبار لدى مزود البطاقة'],
            'Monerails requires at least $1 to remain on your card. Choose a smaller withdrawal.':['Monerails exige qu’il reste au moins 1 $ sur votre carte. Choisissez un montant de retrait inférieur.','يشترط Monerails بقاء دولار واحد على الأقل في بطاقتك. اختر مبلغ سحب أقل.'],
            'The provider test-mode card limit has been reached. No card balance was added and any reserved wallet funds were released. Please contact FAMIPAY support to review the test limit.':['La limite de carte en mode test du prestataire a été atteinte. Aucun solde n’a été ajouté à la carte et les fonds réservés dans le portefeuille ont été libérés. Contactez l’assistance FAMIPAY pour vérifier cette limite.','تم بلوغ حد البطاقة التجريبي لدى مزود الخدمة. لم تتم إضافة أي رصيد إلى البطاقة، وتم تحرير أي أموال محجوزة في المحفظة. يُرجى التواصل مع دعم FAMIPAY لمراجعة الحد التجريبي.']
        };
        if((lang==='fr'||lang==='ar')&&Object.prototype.hasOwnProperty.call(operationErrorTranslations,value))return operationErrorTranslations[value][lang==='fr'?0:1];
        const copy={...{"Amount":["Montant","المبلغ"],"Fee":["Frais","الرسوم"],"Reference":["Référence","المرجع"],"withdrawal":["Retrait","سحب"],"requested":["Demandé","مطلوب"],"Wallet credit":["Crédit du portefeuille","المبلغ المضاف إلى المحفظة"],"Total debit":["Total débité","إجمالي الخصم"],"Back to Home":["Retour à l’accueil","العودة إلى الرئيسية"]},...{"Withdraw funds":["Retirer des fonds","سحب الأموال"],"Fund card":["Recharger la carte","شحن البطاقة"],"Card transactions":["Transactions de la carte","معاملات البطاقة"],"Card funding":["Recharge de carte","شحن البطاقة"],"Card withdrawal":["Retrait de carte","سحب من البطاقة"],"Amount unavailable":["Montant indisponible","المبلغ غير متاح"],"Funding":["Recharge","الشحن"],"Active":["Active","نشطة"],"active":["Active","نشطة"],"succeeded":["Réussi","ناجح"],"successful":["Réussi","ناجح"],"reconciliation_required":["En attente de confirmation du prestataire","بانتظار تأكيد المزود"],"pending":["En attente","قيد الانتظار"],"failed":["Échec","فشلت"],"processing":["En cours","قيد المعالجة"],"Conversion":["Conversion","التحويل"],"Authorize":["Autoriser","التفويض"],"Complete":["Terminé","الإكمال"],"Continue to conversion":["Continuer vers la conversion","متابعة إلى التحويل"],"Confirm and authorize":["Confirmer et autoriser","تأكيد وتفويض"],"Back to conversion":["Retour à la conversion","العودة إلى التحويل"],"Loading verified fees and exchange rate…":["Chargement des frais et du taux de change vérifiés…","جارٍ تحميل الرسوم وسعر الصرف الموثّق…"],"Processing your request…":["Traitement de votre demande…","جارٍ معالجة طلبك…"],"No wallet or card balance changes are shown as complete until the provider confirms them.":["Les changements de solde ne sont finalisés qu’après confirmation du prestataire.","لا تُعتبر تغييرات رصيد المحفظة أو البطاقة مكتملة حتى يؤكدها المزود."],"Your request is awaiting provider confirmation. Do not submit it again.":["Votre demande attend la confirmation du prestataire. Ne la soumettez pas à nouveau.","طلبك بانتظار تأكيد المزود. لا ترسله مرة أخرى."],"FAMIPAY Wallet → Card":["Portefeuille FAMIPAY → Carte","محفظة FAMIPAY ← إلى البطاقة"],"Card → FAMIPAY Wallet":["Carte → Portefeuille FAMIPAY","البطاقة ← إلى محفظة FAMIPAY"],"Transaction type":["Type de transaction","نوع المعاملة"],"Payment route":["Circuit de paiement","مسار الدفع"],"Awaiting provider confirmation":["En attente de confirmation du prestataire","بانتظار تأكيد المزود"],"Operation confirmed":["Opération confirmée","تم تأكيد العملية"],"Operation failed":["Échec de l’opération","فشلت العملية"],"Provider confirmed this operation.":["Le prestataire a confirmé cette opération.","أكد المزود هذه العملية."],"Operation status unavailable.":["Statut de l’opération indisponible.","حالة العملية غير متاحة."],"View transaction history":["Voir l’historique des transactions","عرض سجل المعاملات"],"View transaction receipt":["Voir le reçu de transaction","عرض إيصال المعاملة"],"Card transaction":["Transaction de carte","معاملة البطاقة"],"Online payment":["Paiement en ligne","دفع عبر الإنترنت"],"Card refund":["Remboursement de carte","استرداد البطاقة"],"Card reversal":["Annulation de transaction de carte","عكس معاملة البطاقة"],"Card fee":["Frais de carte","رسوم البطاقة"],"Card fee refund":["Remboursement des frais de carte","استرداد رسوم البطاقة"],"Card issuing fee":["Frais d’émission de carte","رسوم إصدار البطاقة"],"Card funding reversal":["Annulation de recharge","عكس شحن البطاقة"],"Check status":["Vérifier le statut","تحقق من الحالة"],"Quote expired.":["Le devis a expiré.","انتهت صلاحية عرض السعر."],"Card operation could not be confirmed. Do not start another operation.":["Impossible de confirmer l’opération. Ne lancez pas une autre opération.","تعذر تأكيد العملية. لا تبدأ عملية أخرى."],"The operation failed. Any wallet reservation was released.":["L’opération a échoué. Toute réservation de fonds a été libérée.","فشلت العملية وتم تحرير أي مبلغ محجوز في المحفظة."]},"Pay":["Payer","ادفع"],"Free":["Gratuit","مجانًا"],"Account Number":["Numéro de compte","رقم الحساب"],"Recipient Bank":["Banque du bénéficiaire","بنك المستلم"],"Transfer to":["Transfert vers","تحويل إلى"],"Transfer from":["Transfert de","تحويل من"],"Recheck":["Revérifier","إعادة التحقق"],"Report Issue":["Signaler un problème","الإبلاغ عن مشكلة"],"Back to Home":["Retour à l’accueil","العودة إلى الرئيسية"],"Awaiting settlement":["En attente de règlement","في انتظار التسوية"],"Expected wallet credit":["Crédit attendu du portefeuille","المبلغ المتوقع إضافته إلى المحفظة"],"Payment initiated":["Paiement initié","تم بدء الدفع"],"Provider processed":["Traité par le prestataire","تمت المعالجة لدى مزود الخدمة"],"Wallet credited":["Portefeuille crédité","تم إيداع المبلغ في المحفظة"],"All Status":["Tous les statuts","جميع الحالات"],"All Types":["Tous les types","جميع الأنواع"],"Analysis":["Analyse","التحليل"],"In":["Entrées","الوارد"],"Out":["Sorties","الصادر"],"Deposit from":["Dépôt depuis","إيداع من"],"Withdrawal to":["Retrait vers","سحب إلى"],"Provider fee (estimated)":["Frais estimés du prestataire","رسوم مزود الخدمة المقدرة"],"Confirmed by provider after payment":["Confirmé par le prestataire après paiement","يؤكدها مزود الخدمة بعد الدفع"],"A verified phone number is not available on your account.":["Aucun numéro de téléphone vérifié sur votre compte.","لا يتوفر رقم هاتف موثّق في حسابك."],"We are checking your payment with the provider. Do not repeat this transaction.":["Nous vérifions votre paiement auprès du prestataire. Ne répétez pas cette transaction.","نتحقق من دفعتك لدى مزود الخدمة. لا تكرر هذه المعاملة."],"Kindly review the details before proceeding. Successful transfers cannot be reversed.":["Vérifiez les détails avant de continuer. Les transferts réussis sont irréversibles.","يرجى مراجعة التفاصيل قبل المتابعة. لا يمكن التراجع عن التحويلات الناجحة."],"Wallet":["Portefeuille","المحفظة"],"Withdrawal initiated":["Retrait initié","تم بدء السحب"],"Provider rejected":["Rejeté par le prestataire","رفض مزود الخدمة"],"Provider expired":["Délai du prestataire expiré","انتهت مهلة مزود الخدمة"],"Recipient credited":["Bénéficiaire crédité","تم إيداع المبلغ للمستلم"],"Recipient not paid":["Bénéficiaire non payé","لم يتم الدفع للمستلم"],"Wallet credit not completed":["Crédit non effectué","لم يكتمل إيداع المبلغ"],"Your transaction has been completed successfully.":["Votre transaction a réussi.","تمت معاملتك بنجاح."],"Your FAMIPAY balance has not changed.":["Votre solde FAMIPAY reste inchangé.","لم يتغير رصيدك في FAMIPAY."],"This transaction has reached a final status.":["Cette transaction a atteint un statut final.","وصلت المعاملة إلى حالة نهائية."],"Payment Authorization":["Autorisation de paiement","تفويض الدفع"],"Forgot Payment PIN?":["Code PIN de paiement oublié ?","هل نسيت رمز الدفع؟"],"Please wait":["Veuillez patienter","يرجى الانتظار"],"Transfer successful":["Transfert réussi","تم التحويل بنجاح"],"Share Receipt":["Partager le reçu","مشاركة الإيصال"],"Transaction Receipt":["Reçu de transaction","إيصال المعاملة"],"Successful":["Réussi","ناجح"],"Recipient":["Bénéficiaire","المستلم"],"Transaction Type":["Type de transaction","نوع المعاملة"],"Sent":["Envoyé","تم الإرسال"],"Received":["Reçu","تم الاستلام"],"Payment Method":["Mode de paiement","طريقة الدفع"],"FAMIPAY fee":["Frais FAMIPAY","رسوم FAMIPAY"],"Total debit":["Total débité","إجمالي الخصم"],"Transaction No.":["Numéro de transaction","رقم المعاملة"],"Transaction Date":["Date de transaction","تاريخ المعاملة"],"SANDBOX — no real funds":["TEST — aucun fonds réel","تجريبي — لا توجد أموال حقيقية"],"Default":["Par défaut","افتراضي"],"Enjoy Life":["Profitez de la vie","استمتع بالحياة"],"Urgent":["Urgent","عاجل"],"Christmas":["Noël","عيد الميلاد"],"Ramadan":["Ramadan","رمضان"],"Deposit":["Dépôt","إيداع"],"Withdrawal":["Retrait","سحب"],"Thank you for choosing FAMIPAY.":["Merci d’avoir choisi FAMIPAY.","شكرًا لاختيارك FAMIPAY."]};
        if(lang==='fr'||lang==='ar'){
            const i=lang==='fr'?0:1;
            if(Object.prototype.hasOwnProperty.call(copy,value))return copy[value][i];
            if(typeof value==='string')for(const prefix of ['Deposit from','Withdrawal to','Transfer from','Transfer to','All Types','All Status'])if(value.startsWith(prefix+' '))return copy[prefix][i]+value.slice(prefix.length);
        }
        return window.i18n?.translateText(value) ?? value;
    }

    function openPaymentProcessing(amountLabel) {
        const dialog=document.createElement('dialog');
        dialog.className='fp-transfer-processing-dialog';
        const lang=(document.documentElement.lang||'en').slice(0,2);
        const title=lang==='ar'?'جارٍ معالجة الدفع':lang==='fr'?'Traitement du paiement':'Payment processing';
        const wait=lang==='ar'?'يرجى الانتظار':lang==='fr'?'Veuillez patienter':'Please wait';
        dialog.setAttribute('aria-label',title);
        dialog.addEventListener('cancel',e=>e.preventDefault());
        const ring=element('div',null,'fp-transfer-processing-ring');
        const logo=document.createElement('img');logo.src='assets/branding/famipay-mark.svg';logo.alt='FAMIPAY';ring.append(logo);
        dialog.append(ring,element('h2',title),element('strong',amountLabel),element('p',wait));
        document.body.append(dialog);dialog.showModal();
        return ()=>{if(dialog.open)dialog.close();dialog.remove();};
    }

    function backIcon() {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M15 18l-6-6 6-6');
        svg.append(path);
        return svg;
    }

    function historyDestination(screenId) {
        if (byId[screenId]?.group === 'Account') return 'notifications';
        if (screenId === 'wallet') return 'transaction-history';
        if (['restaurants', 'agriculture', 'online-shop', 'my-orders'].includes(screenId))
            return 'my-orders';
        return 'transaction-history';
    }

    function buildServiceHeader(screen) {
        const header = element('header', null, 'fp-service-header');
        const back = element('button', null, 'fp-service-back');
        back.type = 'button';
        back.setAttribute('aria-label', translateText('Back'));
        back.append(backIcon());
        back.onclick = () => {
            navigateBack();
        };
        const title = element('h1', translateText(screen.title), 'fp-service-header-title');
        const historyAction = element('button', translateText('History'), 'fp-service-history');
        historyAction.type = 'button';
        historyAction.onclick = () => navigate(historyDestination(screen.id));
        if(screen.id==='agriculture'){
            historyAction.textContent='';historyAction.setAttribute('aria-label',translateText('Search products'));historyAction.setAttribute('aria-expanded','false');
            const drawIcon=open=>{historyAction.innerHTML=open?'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 6 12 12M18 6 6 18"/></svg>':'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg>';};drawIcon(false);
            historyAction.onclick=()=>{const input=header.parentElement.querySelector('.fp-farm-search');if(!input)return;input.hidden=!input.hidden;input.style.display=input.hidden?'none':'block';historyAction.setAttribute('aria-expanded',String(!input.hidden));drawIcon(!input.hidden);if(input.hidden){input.value='';input.dispatchEvent(new Event('input'));}else input.focus();};
        }
        header.append(back, title, historyAction);
        return header;
    }

    function openBottomSheet(title, rows) {
        const old = document.querySelector('.fp-bottom-sheet-backdrop');
        if (old) old.remove();
        const backdrop = element('div', null, 'fp-bottom-sheet-backdrop');
        backdrop.setAttribute('aria-label', translateText('Close'));
        const sheet = element('section', null, 'fp-bottom-sheet');
        sheet.addEventListener('click', event => event.stopPropagation());
        sheet.append(element('div', null, 'fp-sheet-grip'));
        sheet.append(element('h2', translateText(title)));
        rows.forEach(([label, value]) => {
            const row = element('div', null, 'fp-sheet-row');
            row.append(element('span', translateText(label)), element('span', String(value)));
            sheet.append(row);
        });
        backdrop.append(sheet);
        backdrop.onclick = () => backdrop.remove();
        document.body.append(backdrop);
        sheet.querySelector('h2').tabIndex = -1;
        sheet.querySelector('h2').focus();
        return sheet;
    }

    function showSheetStatus(message, state = 'error') {
        const status = document.querySelector('.fp-sheet-status');
        if (!status) return;
        status.textContent = translateText(message);
        status.className = `fp-inline-status ${state}`;
    }

    function providerNames(screenId) {
        if (screenId === 'mobile-money') return ['Airtel Money', 'Moov Money'];
        if (screenId === 'bank-transfer') return ['Bank account'];
        if (screenId === 'pay-bills') return ['Water', 'Electricity', 'Internet'];
        if (screenId === 'airtime' || screenId === 'mobile-data') return ['Airtel', 'Moov'];
        return [];
    }

    function nativeProviderCard(screen) {
        const providers = providerNames(screen.id);
        if (!providers.length) return null;
        const cardNode = element('section', null, 'fp-native-card');
        cardNode.append(element('h2', translateText('Choose provider')));
        const list = element('div', null, 'fp-provider-list');
        let selected = '';
        providers.forEach(provider => {
            const button = element('button', provider, 'fp-provider-option');
            button.type = 'button';
            button.setAttribute('aria-pressed', 'false');
            button.onclick = () => {
                selected = provider;
                list.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
                cardNode.dispatchEvent(new CustomEvent('providerchange', {detail: provider}));
            };
            list.append(button);
        });
        cardNode.append(list);
        cardNode.getSelected = () => selected;
        return cardNode;
    }

    function transferRecipientForm(screen) {
        const isBank = screen.id === 'bank-transfer';
        const root = element('section', null, 'fp-transfer-page');
        root.style.cssText='width:100%;max-width:none;min-height:100dvh;background:#fff;box-sizing:border-box;margin:0;padding:0';
        const state = { step: 0, account: '', bank: isBank ? '' : 'FAMIPAY', recipient: '', amount: '', narration: '', recurring: false, previewNotice: false, transferType: isBank ? '' : 'local' };
        const currency = value => {
            const amount = Number(value || 0);
            try { return window.i18n?.formatCurrency(amount, 'XAF') || amount.toLocaleString() + ' FCFA'; }
            catch (_) { return amount.toLocaleString() + ' FCFA'; }
        };
        const clear = () => { root.replaceChildren(); };
        const makeButton = (label, cls, fn) => {
            const button = element('button', translateText(label), cls);
            button.type = 'button';
            button.addEventListener('click', fn);
            return button;
        };
        const providerLogos = {
            'Coris Bank International Tchad':'assets/coris.png',
            "UBA":"assets/uba.webp",
            "Ecobank":"assets/ecobank.webp",
            "Orabank Tchad":"assets/orabank.jpg",
            "Vista Bank Tchad":"assets/vista.webp",
            "Commercial Bank Tchad (CBT)":"assets/cbt.webp",
            "Banque Commerciale du Chari (BCC)":"assets/bcc.webp",
            "BSIC Tchad":"assets/bsic.webp",
            "Banque de l’Habitat du Tchad (BHT)":"assets/bht.webp",
            'FAMIPAY':'assets/branding/famipay-mark.svg',
            'Airtel Money':'https://commons.wikimedia.org/wiki/Special:FilePath/Airtel%20Africa%20logo.svg',
            'Moov Money':'https://commons.wikimedia.org/wiki/Special:FilePath/Moov_Africa_Togo.jpg'
        };
        const providerMark = name => {
            const mark = element('span', null, 'fp-transfer-provider-mark');
            const fallback = () => {mark.replaceChildren(element('span',name==='UBA'?'UBA':name==='Ecobank'?'ECO':name.split(/\s+/).slice(0,2).map(x=>x[0]).join('')));mark.style.cssText='display:grid;place-items:center;background:#e4f4ec;color:#008a2e;font-size:10px;font-weight:700;min-width:32px;min-height:32px';};
            if (!providerLogos[name]) { fallback(); return mark; }
            const img = document.createElement('img');
            img.src = providerLogos[name]; img.alt = ''; img.referrerPolicy = 'no-referrer';
            img.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain;border-radius:6px';
            img.addEventListener('error', fallback, {once:true});
            mark.append(img); return mark;
        };
        const go = step => { state.step = step; state.previewNotice = false; render(); };
        const shell = (title, subtitle) => {
            const heading = element('div', null, 'fp-transfer-stage-heading');
            heading.append(element('strong', translateText(title)));
            if (subtitle) heading.append(element('span', translateText(subtitle)));
            return heading;
        };
        const walletCard = () => {
            const card = element('section', null, 'fp-transfer-wallet');
            card.append(element('span', translateText('Paying from'), 'fp-transfer-label'));
            const row = element('div', null, 'fp-transfer-wallet-row');
            const mark = element('span', firstName().slice(0, 1).toUpperCase() || 'U', 'fp-transfer-source-mark');
            const photoUrl = safePhoto(avatarUrl || window.Famina?.user?.avatar_url || window.Famina?.user?.user_metadata?.avatar_url || window.Famina?.user?.user_metadata?.picture || '');
            if (photoUrl) {
                const photo = document.createElement('img');
                photo.src = photoUrl;
                photo.alt = translateText('Your profile photo');
                photo.referrerPolicy = 'no-referrer';
                photo.loading = 'eager';
                photo.addEventListener('error', () => {mark.textContent=firstName().slice(0,1).toUpperCase()||'U';}, {once: true});
                mark.replaceChildren(photo);
            }
            const info = element('div', null, 'fp-transfer-source-info');
            info.append(element('strong', translateText('FAMIPAY Wallet')), element('span', translateText('Available balance')));
            const balance = element('strong', '••••••', 'fp-transfer-source-balance');
            row.append(mark, info, balance);
            card.append(row);
            return card;
        };
        const banner = () => {
            const box = element('div', null, 'fp-transfer-banner');
            const icon = element('span', null, 'fp-transfer-banner-icon');
            icon.append(svgIcon('shield-check'));
            const copy = element('div', null, 'fp-transfer-banner-copy');
            copy.append(element('strong', translateText('Send money with confidence')), element('span', translateText('Check the recipient details before you continue.')));
            box.append(icon, copy);
            return box;
        };
        const renderEntry = () => {
            root.append(banner());
            const entry = element('section', null, 'fp-transfer-entry');
            entry.append(shell(state.bank === 'FAMIPAY' ? 'Recipient Account' : 'Enter recipient’s account number'));
            const account = document.createElement('input');
            account.type = 'tel'; account.inputMode = 'numeric'; account.autocomplete = 'off';
            account.placeholder = state.bank === 'FAMIPAY' || /Money$/.test(state.bank) ? '00 00 00 00' : translateText('Account number');
            account.maxLength = 64; account.value = state.account;
            account.setAttribute('aria-label', translateText('Recipient account number'));
            const mobile = /^(Moov Money|Airtel Money)$/.test(state.bank);
            const normalizeExternal = value => {
                const n = value.trim().replace(/[\s-]/g,'');
                if (mobile) {
                    if (/^\d{8}$/.test(n)) return '235'+n;
                    if (/^\+?235\d{8}$/.test(n)) return n.replace(/^\+/,'');
                    if (/^00235\d{8}$/.test(n)) return n.slice(2);
                    return '';
                }
                return /^\d{6,34}$/.test(n) ? n : '';
            };
            account.addEventListener('input', () => {
                state.account = account.value;
                state.recipient=''; state.recipientProfile=null;
                if (state.bank === 'FAMIPAY') lookup();
                else next.disabled = !normalizeExternal(state.account);
            });
            const inputWrap = element('div', null, 'fp-transfer-input-wrap');
            inputWrap.append(account); entry.append(inputWrap);
            const resultBox=element('div'); resultBox.setAttribute('aria-live','polite'); resultBox.style.cssText='position:relative;width:100%;margin:0;padding:0';entry.append(resultBox);
            if(state.bank==='FAMIPAY'){
                inputWrap.style.cssText='position:relative';
                account.style.paddingInlineEnd='44px';
                const clearInput=makeButton('×','',()=>{account.value='';account.dispatchEvent(new Event('input'));account.focus();});
                clearInput.setAttribute('aria-label',translateText('Clear'));
                clearInput.style.cssText='position:absolute;inset-inline-end:10px;top:50%;transform:translateY(-50%);border:0;background:#e3e5e5;color:#888;border-radius:50%;width:24px;height:24px;min-height:0;padding:0;font-size:18px;line-height:24px';
                clearInput.hidden=!account.value;account.addEventListener('input',()=>{clearInput.hidden=!account.value;});inputWrap.append(clearInput);
            }
            const bankButton = makeButton(state.bank || (isBank ? 'Select recipient bank' : 'FAMIPAY'), 'fp-transfer-provider', () => {
                const choices = ['FAMIPAY', 'Moov Money', 'Airtel Money', 'UBA', 'Ecobank', 'Orabank Tchad', 'Vista Bank Tchad', 'Coris Bank International Tchad', 'Commercial Bank Tchad (CBT)', 'Banque Commerciale du Chari (BCC)', 'BSIC Tchad', 'Banque de l’Habitat du Tchad (BHT)', 'Banque Agricole et Commerciale (BAC)'];
                const lang = (document.documentElement.lang || 'en').slice(0,2);
                const copy = (en,fr,ar) => lang==='fr'?fr:lang==='ar'?ar:en;
                const page=document.createElement('dialog');
                page.style.cssText='position:fixed;inset:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;border:0;border-radius:0;padding:0;background:#fff;color:#172b31;box-sizing:border-box;overflow:hidden';
                const frame=element('div');frame.style.cssText='height:100%;display:flex;flex-direction:column;min-height:0;background:white';
                const header=element('div');header.style.cssText='display:flex;align-items:center;gap:12px;padding:12px 16px;flex-shrink:0';
                const close=makeButton('×','',()=>page.close());close.setAttribute('aria-label',copy('Close','Fermer','إغلاق'));close.style.cssText='border:0;background:white;font-size:30px;width:40px;height:40px;color:inherit';
                header.append(close,element('strong',copy('Select bank or wallet','Choisir une banque ou un portefeuille','اختر البنك أو المحفظة')));
                const search=document.createElement('input');search.type='search';search.placeholder=copy('Search bank name','Rechercher une banque','ابحث عن اسم البنك');search.setAttribute('aria-label',search.placeholder);search.style.cssText='margin:0 16px 12px;padding:12px;border:0;border-radius:8px;background:#f4f5f5;font-size:16px;flex-shrink:0';
                const body=element('div');body.style.cssText='display:flex;flex:1;min-height:0';
                const list=element('div',null,'fp-bank-picker-scroll');list.style.cssText='flex:1;overflow:auto;scrollbar-width:none;min-width:0;padding:0 16px 16px';
                const index=element('div');index.style.cssText='display:flex;flex-direction:column;justify-content:space-evenly;overflow:auto;width:24px;flex-shrink:0';
                const select=name=>{if(state.bank!==name){state.account='';state.recipient='';state.recipientProfile=null;}state.bank=name;page.close();render();};
                const option=(name,tile=false)=>{const btn=makeButton(name,'fp-transfer-provider-option',()=>select(name));btn.prepend(providerMark(name));btn.style.cssText=tile?'display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:8px;padding:10px 2px;border:0;background:transparent;color:inherit;font-size:12px;white-space:normal;text-align:center;min-width:0':'display:flex;align-items:center;gap:12px;width:100%;min-height:58px;border:0;border-bottom:1px solid #f0f1f1;background:white;color:inherit;text-align:start';return btn;};
                const draw=()=>{list.replaceChildren();index.replaceChildren();const q=search.value.trim().toLowerCase();if(!q){list.append(element('strong',copy('Popular banks and wallets','Banques et portefeuilles populaires','البنوك والمحافظ الشائعة')));const grid=element('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));background:#f6f7f7;border-radius:10px;margin:12px 0 18px;padding:8px';choices.slice(0,6).forEach(n=>grid.append(option(n,true)));list.append(grid);}const groups=new Map();choices.filter(n=>n.toLowerCase().includes(q)).sort((a,b)=>a.localeCompare(b)).forEach(n=>{const k=n[0].toUpperCase();if(!groups.has(k))groups.set(k,[]);groups.get(k).push(n);});if(!groups.size)list.append(element('p',copy('No banks found','Aucune banque trouvée','لم يتم العثور على بنوك')));groups.forEach((names,k)=>{const heading=element('div',k);heading.style.cssText='background:#f5f6f6;padding:6px 8px;color:#65736f;font-size:13px';list.append(heading);names.forEach(n=>list.append(option(n)));const jump=makeButton(k,'',()=>heading.scrollIntoView({block:'start'}));jump.style.cssText='border:0;background:white;color:#53645e;font-size:11px;padding:3px 0;min-height:0';index.append(jump);});};
                search.addEventListener('input',draw);body.append(list,index);frame.append(header,search,body);page.append(frame);page.addEventListener('close',()=>page.remove(),{once:true});document.body.append(page);draw();page.showModal();
            });
            bankButton.prepend(providerMark(state.bank || 'FAMIPAY'));
            const bankHint=element('span', (document.documentElement.lang||'en').startsWith('fr')?'Choisir la banque':(document.documentElement.lang||'en').startsWith('ar')?'اختر البنك':'Select bank');
            bankHint.style.cssText='margin-inline-start:auto;font-size:12px;font-weight:500;color:#008a2e';
            const bankArrow=document.createElementNS('http://www.w3.org/2000/svg','svg');bankArrow.setAttribute('viewBox','0 0 24 24');bankArrow.setAttribute('aria-hidden','true');bankArrow.style.cssText='width:20px;height:20px;flex:none;color:#008a2e';const arrowPath=document.createElementNS(bankArrow.namespaceURI,'path');arrowPath.setAttribute('d','m6 9 6 6 6-6');arrowPath.setAttribute('fill','none');arrowPath.setAttribute('stroke','currentColor');arrowPath.setAttribute('stroke-width','2');arrowPath.setAttribute('stroke-linecap','round');bankArrow.append(arrowPath);bankButton.append(bankHint,bankArrow);
            bankButton.style.cssText='display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:8px 0;border:0;border-top:1px solid #eee;background:transparent;color:#008a2e;text-align:start';
            entry.append(bankButton);
            const next=makeButton('Continue','fp-transfer-primary',()=>{const n=normalizeExternal(account.value);if(!n)return;state.account=n;state.recipient='';go(1);});
            next.disabled=!normalizeExternal(state.account);
            if(state.bank!=='FAMIPAY')entry.append(next);
            root.append(entry);
            let request=0;
            const avatar = data => {
                const mark=element('span',data.account_holder_name.trim().split(/\s+/).slice(0,2).map(v=>v[0]).join('').toUpperCase());
                mark.style.cssText='display:grid;place-items:center;width:48px;height:48px;border-radius:50%;background:#e0f4e9;color:#008a2e;font-weight:700;overflow:hidden;flex-shrink:0';
                const url=safePhoto(data.avatar_url||'');
                if(url){const img=document.createElement('img');img.src=url;img.alt='';img.referrerPolicy='no-referrer';img.style.cssText='width:100%;height:100%;object-fit:cover';img.onerror=()=>img.remove();mark.append(img);}
                return mark;
            };
            const popup=data=>{
                const dialog=document.createElement('dialog');
                dialog.style.cssText='width:calc(100% - 32px);max-width:440px;border:0;border-radius:16px;padding:24px;box-sizing:border-box;background:white;color:#202725;text-align:center';
                const close=()=>dialog.close();
                const x=makeButton('×','',close);x.style.cssText='position:absolute;right:14px;top:12px;border:0;background:none;font-size:24px';
                const title=element('h2',translateText('Transfer to'));const pic=avatar(data);pic.style.margin='20px auto';pic.style.width='64px';pic.style.height='64px';
                const name=element('h2',data.account_holder_name);
                const details=element('div');details.style.cssText='background:#f5f6f7;border-radius:14px;padding:18px;margin:20px 0;display:grid;justify-items:center;gap:12px';
                details.append(element('span',translateText('Recipient Bank')),providerMark('FAMIPAY'),element('strong','FAMIPAY'),element('span',translateText('Account Number')),element('strong',data.account_number));
                const actions=element('div');actions.style.cssText='display:flex;gap:12px;margin-top:20px';
                const recheck=makeButton('Recheck','fp-transfer-secondary',close), confirm=makeButton('Confirm','fp-transfer-primary',()=>{if(state.account!==data.account_number)return close();state.recipient=data.account_holder_name;state.recipientProfile=data;close();go(2);});
                for(const b of [recheck,confirm])b.style.cssText='flex:1;min-height:54px;border-radius:30px;padding:14px 8px;font-size:17px';
                actions.append(recheck,confirm);dialog.append(x,title,pic,name,details,element('p',translateText('Kindly review the details before proceeding. Successful transfers cannot be reversed.')),actions);
                dialog.addEventListener('close',()=>dialog.remove(),{once:true});root.append(dialog);dialog.showModal();
            };
            const lookup=async()=>{
                const token=++request, number=state.account;state.recipient='';resultBox.replaceChildren();
                if(state.bank!=='FAMIPAY'||!number)return;
                const showError=message=>{const error=element('p',translateText(message));error.style.cssText='color:#df2857;font-size:14px;margin:12px 0 0;padding:0;text-align:start';resultBox.replaceChildren(error);};
                if(!/^\d{8}$/.test(number)){showError('Invalid phone or account number');return;}
                resultBox.append(element('p',translateText('Checking recipient…')));
                try{await window.Famina.ready;const data=await window.Famina.api('/receiving/lookup?account_number='+encodeURIComponent(number),{method:'GET',background:true});
                    if(token!==request||!resultBox.isConnected||state.account!==number||state.step!==0)return;
                    if(data.account_number!==number||!String(data.account_holder_name||'').trim())throw Error('Recipient unavailable');
                    const row=makeButton('','',()=>popup(data));row.style.cssText='width:100%;display:flex;align-items:center;gap:14px;text-align:start;background:white;border:0;border-radius:0 0 14px 14px;padding:16px 12px;color:#242424;box-shadow:0 5px 12px #0000000b;margin:0';
                    const info=element('div');const accountText=element('div',data.account_number.replace(/(\d{4})(\d{4})/,'$1 $2'));accountText.style.cssText='color:#888;margin-top:6px';info.append(element('strong',data.account_holder_name),accountText);row.append(avatar(data),info);resultBox.replaceChildren(row);
                }catch(error){if(token!==request||!resultBox.isConnected||state.account!==number||state.step!==0)return;if(error.status===404)showError('Account not found');else if(error.status===400)showError('Invalid phone or account number');else showError('Recipient unavailable');}
            };
            if(state.bank==='FAMIPAY'&&state.account.length===8)queueMicrotask(lookup);


            const recipients = element('section', null, 'fp-transfer-recipients');
            const top = element('div', null, 'fp-transfer-recipient-top');
            top.append(element('strong', translateText('Select recipient')));
            const searchWrap = element('div', null, 'fp-transfer-search-wrap');
            searchWrap.append(svgIcon('search'));
            const search = document.createElement('input');
            search.type = 'search'; search.placeholder = translateText('Search accounts');
            search.setAttribute('aria-label', search.placeholder);
            searchWrap.append(search);
            const tabs = element('div', null, 'fp-transfer-tabs');
            const recentOwner=window.Famina?.user?.id;const recentCache=window.FamipayRecentRecipientCache||(window.FamipayRecentRecipientCache=new Map());for(const key of recentCache.keys())if(key!==recentOwner)recentCache.delete(key);let active='Recent', recent=recentOwner?(recentCache.get(recentOwner)||[]):[], loading=!recent.length, failed=false, expanded=false;
            const list=element('div');
            const normalized=v=>String(v||'').replace(/[^0-9]/g,'').replace(/^(?:00235|235)(?=\d{8}$)/,'');
            const paint=()=>{
                if(!list.isConnected)return;
                list.replaceChildren();
                const q=search.value.trim().toLowerCase(), number=normalized(account.value);
                const rows=active==='Recent'?recent.filter(p=>(!number||p.account_number.startsWith(number))&&(!q||p.account_holder_name.toLowerCase().includes(q)||p.account_number.includes(normalized(q)||q))):[];
                if(loading&&!recent.length&&active==='Recent'){list.append(element('p',translateText('Loading transactions…')));return;}
                if(failed&&active==='Recent'){list.append(element('p',translateText('Unable to load transaction history.')),makeButton('Retry','fp-transfer-secondary',loadRecent));}
                if(!rows.length&&!failed){const empty=element('div',null,'fp-transfer-empty');empty.append(svgIcon('users'),element('span',translateText(active==='Saved'?'Saved recipients will appear here when available.':q||number?'No matching accounts.':'No transactions yet.')));list.append(empty);}
                for(const data of rows.slice(0,expanded?50:5)){const row=makeButton('','',()=>{account.value=data.account_number;account.dispatchEvent(new Event('input'));});row.style.cssText='display:flex;align-items:center;gap:12px;width:100%;background:white;border:0;border-bottom:1px solid #edf1ef;padding:12px 4px;text-align:start;color:#17392d';const info=element('div');info.style.cssText='display:grid;gap:4px;flex:1';info.append(element('strong',data.account_holder_name),element('span',data.account_number));row.append(avatar(data),info,svgIcon('chevron-down'));list.append(row);}
            };
            async function loadRecent(){loading=!recent.length;failed=false;paint();try{await preloadRecentRecipients();if(window.Famina?.user?.id!==recentOwner)return;recent=recentCache.get(recentOwner)||[];}catch{failed=!recent.length;}finally{loading=false;paint();}}
            ['Recent','Saved'].forEach(label=>{const tab=makeButton(label,'fp-transfer-tab'+(active===label?' is-active':''),()=>{active=label;Array.from(tabs.children).forEach((b,i)=>b.classList.toggle('is-active',i===(active==='Recent'?0:1)));paint();});tabs.append(tab);});
            top.append(makeButton('View all','fp-transfer-view-all',()=>{expanded=!expanded;paint();}));
            recipients.append(top,searchWrap,tabs,list);search.addEventListener('input',paint);account.addEventListener('input',paint);root.append(recipients);paint();if(state.bank==='FAMIPAY')loadRecent();else{loading=false;paint();}
            account.focus({ preventScroll: true });
        };
        const renderRecipient = () => {
            root.append(shell('Confirm it’s the right recipient', ''));
            const card = element('section', null, 'fp-transfer-recipient-confirm');
            const mark = element('span', null, 'fp-transfer-recipient-logo');
            mark.append(svgIcon('user-round'));
            card.append(mark);
            if (state.bank === 'FAMIPAY') {
                const number = state.account;
                const name = element('strong', translateText('Checking recipient…'));
                const message = element('span', '', 'fp-transfer-unverified');
                mark.textContent = '…';
                mark.style.cssText = 'display:grid;place-items:center;font-size:32px;font-weight:700;color:#008a2e';
                card.append(name, element('strong','FAMIPAY','fp-transfer-confirm-bank'), element('strong',number,'fp-transfer-confirm-account'),message);
                root.append(card);
                const actions = element('div',null,'fp-transfer-dual-actions');
                const confirm = makeButton('Confirm','fp-transfer-primary',()=>go(2));
                confirm.disabled = true;
                actions.append(makeButton('Change','fp-transfer-secondary',()=>go(0)),confirm);
                root.append(actions);
                state.recipient = '';
                const lookup = async () => {
                    confirm.disabled = true;
                    name.textContent = translateText('Checking recipient…');
                    message.textContent = '';
                    try {
                        await window.Famina.ready;
                        const result = await window.Famina.api('/receiving/lookup?account_number='+encodeURIComponent(number),{method:'GET',background:true});
                        if (!card.isConnected || state.account !== number || state.step !== 1) return;
                        if (result.account_number !== number || !String(result.account_holder_name||'').trim()) throw Error('Recipient unavailable');
                        state.recipient = result.account_holder_name;
                        name.textContent = state.recipient;
                        mark.textContent = state.recipient.trim().split(/\s+/).slice(0,2).map(v=>Array.from(v)[0]).join('').toUpperCase();
                        message.textContent = translateText('FAMIPAY account confirmed');
                        message.style.color = '#008a2e';
                        confirm.disabled = false;
                    } catch (_) {
                        if (!card.isConnected) return;
                        name.textContent = translateText('Recipient unavailable');
                        mark.textContent = '?';
                        message.textContent = translateText('Check the account number or try again.');
                        const retry = makeButton('Retry','fp-transfer-secondary',()=>{retry.remove();lookup();});
                        card.append(retry);
                    }
                };
                lookup();
                return;
            }
            const recipientName = document.createElement('input');
            recipientName.type = 'text'; recipientName.value = state.recipient;
            recipientName.placeholder = translateText('Recipient name (as shown by their bank)');
            recipientName.setAttribute('aria-label', translateText('Recipient name'));
            recipientName.addEventListener('input', () => { state.recipient = recipientName.value; });
            card.append(recipientName);
            card.append(element('strong', state.bank || (isBank ? 'Selected bank' : 'FAMIPAY'), 'fp-transfer-confirm-bank'));
            card.append(element('strong', state.account, 'fp-transfer-confirm-account'));
            card.append(element('span', translateText('Recipient name has not been verified by a bank.'), 'fp-transfer-unverified'));
            root.append(card);
            const actions = element('div', null, 'fp-transfer-dual-actions');
            actions.append(makeButton('Change', 'fp-transfer-secondary', () => go(0)));
            const confirm = makeButton('Confirm', 'fp-transfer-primary', () => {
                if (!state.recipient.trim()) {
                    recipientName.focus();
                    recipientName.classList.add('is-invalid');
                    return;
                }
                go(2);
            });
            actions.append(confirm); root.append(actions);
        };
        const renderAmount = () => {
            root.style.cssText='width:100%;max-width:none;height:calc(100dvh - 64px);min-height:0;background:#f6f6f8;box-sizing:border-box;margin:0;padding:0;display:flex;flex-direction:column;overflow:hidden';
            const content=element('div');content.style.cssText='flex:1;min-height:0;overflow:auto;padding:0 10px';root.append(content);
            const section=()=>{const e=element('section');e.style.cssText='background:white;padding:12px 15px;border-radius:13px;margin-bottom:8px;box-sizing:border-box';content.append(e);return e;};
            const person=section();person.style.background='transparent';person.style.padding='10px 7px';person.style.marginBottom='0';person.style.display='flex';person.style.alignItems='center';person.style.gap='14px';
            const avatar=element('span',state.recipient.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase());avatar.style.cssText='width:52px;height:52px;border-radius:50%;background:#e0f4e9;color:#008a2e;display:grid;place-items:center;overflow:hidden;flex-shrink:0';
            const photo=safePhoto(state.recipientProfile?.avatar_url||'');if(photo){const img=document.createElement('img');img.src=photo;img.alt='';img.style.cssText='width:100%;height:100%;object-fit:cover';img.onerror=()=>img.remove();avatar.append(img);}
            const info=element('div');info.append(element('strong',state.recipient),element('div',state.account));person.append(avatar,info);
            const area=section();const head=element('div');head.style.cssText='display:flex;justify-content:space-between;align-items:center';head.append(element('strong',translateText('Amount')));if(state.bank==='FAMIPAY'){const free=element('span',translateText('No Transaction Fees'));free.style.cssText='color:#008a2e;background:#e0f4e9;border-radius:16px;padding:5px 9px;font-size:12px';head.append(free);}area.append(head);
            const amount=document.createElement('input');amount.type='text';amount.inputMode='none';amount.value=state.amount;amount.placeholder=state.bank==='FAMIPAY'?'50 - 1,000,000 FCFA':'0 FCFA';amount.style.cssText='width:100%;border:0;border-bottom:1px solid #ddd;font-size:clamp(18px,5.5vw,28px);font-weight:600;padding:12px 0;min-height:0;height:auto;box-sizing:border-box;outline:none;background:white';area.append(amount);
            const presets=element('div');presets.style.cssText='display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin-top:10px';area.append(presets);
            const remark=section();remark.append(element('strong',translateText('Remark')));const note=document.createElement('input');note.value=state.narration;note.placeholder=translateText("What's this for? (Optional)");note.style.cssText='width:100%;border:0;border-bottom:1px solid #eee;padding:12px 0 6px;font-size:14px;min-height:0;height:auto;box-sizing:border-box;background:white';note.oninput=()=>state.narration=note.value;remark.append(note);
            const cat=section();const catHead=element('div');catHead.style.cssText='display:flex;justify-content:space-between;align-items:center';catHead.append(element('strong',translateText('Category')));const more=makeButton('More ›','',()=>{extra.hidden=!extra.hidden;});more.style.cssText='border:0;background:none;color:#777;padding:0;min-height:0';catHead.append(more);const hint=element('p',translateText('Only visible to you (optional)'));hint.style.cssText='font-size:12px;color:#999;margin:8px 0';cat.append(catHead,hint);const cats=element('div');cats.style.cssText='display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px';cat.append(cats);
            const paths=['M3 20 9 3Q18 5 21 11L3 20ZM8 7Q14 8 17 13M9 12h.01M12 9h.01','M12 7C5 1 0 11 5 18Q8 22 12 19Q16 22 19 18C24 11 19 1 12 7ZM12 7Q11 2 17 2','M9 18h6M10 21h4M8 15a7 7 0 1 1 8 0l-1 3H9ZM13 6l-3 5h4l-3 5','M8 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6M17 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6M2 21v-3a6 6 0 0 1 12 0v3M15 15q7-1 7 6'];
            const extra=element('div');extra.hidden=true;extra.style.cssText='grid-template-columns:repeat(4,minmax(0,1fr));gap:5px';cat.append(extra);
            ['Food & Dining','Groceries','Bills & Utilities','Family & Friends','Transport','Shopping','Education','Other'].forEach((label,k)=>{const b=makeButton(label,'',()=>{state.category=label;for(const c of [...cats.children,...extra.children]){c.setAttribute('aria-pressed',String(c===b));c.firstChild.style.background=c===b?'#d9f3e8':'#f6f6f8';}});b.style.cssText='border:0;background:white;color:#555;font-size:10px;display:grid;justify-items:center;gap:5px;padding:3px 0;min-height:0';const mark=element('span');mark.style.cssText='width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:'+(state.category===label?'#d9f3e8':'#f6f6f8');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','24');svg.setAttribute('height','24');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[k%4]);path.setAttribute('fill','none');path.setAttribute('stroke','#292929');path.setAttribute('stroke-width','1.7');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);mark.append(svg);b.prepend(mark);(k<4?cats:extra).append(b);});
            const keypad=element('div');keypad.style.cssText='direction:ltr;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(4,clamp(36px,6dvh,52px));gap:5px;padding:6px 8px max(6px,env(safe-area-inset-bottom));background:#f6f6f8;flex-shrink:0';root.append(keypad);
            const confirm=makeButton('Confirm','fp-transfer-primary',()=>go(3));confirm.style.cssText='grid-column:4;grid-row:2 / 5;border-radius:8px;font-size:15px;min-width:0;min-height:0;background:#008a2e;color:white';
            const update=v=>{state.amount=String(v).replace(/\D/g,'').slice(0,state.bank==='FAMIPAY'?16:9);amount.value=state.amount;confirm.disabled=!(Number(state.amount)>=(state.bank==='FAMIPAY'?50:1)&&Number.isSafeInteger(Number(state.amount))&&(state.bank==='FAMIPAY'||Number(state.amount)<=100000000));confirm.style.background=confirm.disabled?'#b1e4d4':'#008a2e';};
            amount.oninput=()=>update(amount.value);
            for(const n of (state.bank==='FAMIPAY'?[1000,5000,10000,20000,50000]:[500,1000,2000,5000,10000])){const b=makeButton(n.toLocaleString(),' ',()=>update(n));b.style.cssText='border:0;border-radius:8px;background:#f5f6f7;padding:6px 1px;font-size:clamp(10px,3vw,12px);min-height:0;height:30px;min-width:0;white-space:nowrap;box-sizing:border-box';presets.append(b);}
            for(const [n,col,row] of [['1',1,1],['2',2,1],['3',3,1],['⌫',4,1],['4',1,2],['5',2,2],['6',3,2],['7',1,3],['8',2,3],['9',3,3],['0',2,4]]){const b=makeButton(n,'',()=>update(n==='⌫'?state.amount.slice(0,-1):state.amount+n));b.style.cssText='grid-column:'+col+(n==='0'?' / 4':'')+';grid-row:'+row+';border:0;background:white;border-radius:6px;font-size:24px;color:#202725;min-height:0;padding:0';keypad.append(b);}const blank=makeButton('–','',()=>{});blank.disabled=true;blank.style.cssText='grid-area:4 / 1;background:white;border:0;border-radius:6px;color:#aaa;min-height:0';keypad.append(blank,confirm);update(state.amount);
        };
        const renderReview = () => {
            const provider = {'Airtel Money':'airtel_money','Moov Money':'moov_money'}[state.bank];
            if (provider) {
                root.replaceChildren();
                renderSandboxPayment(root, {provider, phone:state.account, name:state.recipient, amount:state.amount});
                return;
            }
            const internal=state.bank==='FAMIPAY'; let quote=null;
            const top = element('div', null, 'fp-transfer-review-top');
            top.append(makeButton('Back', 'fp-transfer-back-link', () => go(2)), element('strong', translateText('Confirm payment')), makeButton('Cancel', 'fp-transfer-cancel-link', () => go(0)));
            const sheet=document.createElement('dialog');sheet.style.cssText='position:fixed;inset:auto 0 0;margin:0;width:100%;max-width:none;max-height:90dvh;border:0;border-radius:18px 18px 0 0;padding:20px 16px;box-sizing:border-box;background:white;color:#202725;overflow:auto';const close=makeButton('×','',()=>sheet.close());close.style.cssText='border:0;background:white;font-size:26px';sheet.append(close);sheet.addEventListener('close',()=>{if(state.step===3)go(2);},{once:true});root.append(sheet);sheet.showModal();
            const total = element('strong', currency(state.amount), 'fp-transfer-review-total');
            const words = element('span', translateText('Review the transfer details before proceeding.'), 'fp-transfer-review-words');
            sheet.append(total);
            const summary=element('section');summary.style.cssText='background:#f7f8f8;border-radius:14px;padding:14px';
            const line=(label,value)=>{const row=element('div');row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;padding:13px 0;font-size:13px';const l=element('span',translateText(label));l.style.color='#777';row.append(l,value);summary.append(row);};
            line('Account Number',element('strong',state.account));
            const name=element('span');name.style.cssText='display:flex;align-items:center;gap:6px;text-align:end';const av=element('span',state.recipient.split(/\s+/).slice(0,2).map(x=>x[0]).join(''));av.style.cssText='width:25px;height:25px;border-radius:50%;background:#e0f4e9;color:#008a2e;display:grid;place-items:center;overflow:hidden;flex-shrink:0;font-size:10px';const photo=safePhoto(state.recipientProfile?.avatar_url||'');if(photo){const img=document.createElement('img');img.src=photo;img.style.cssText='width:100%;height:100%;object-fit:cover';img.onerror=()=>img.remove();av.append(img);}name.append(av,element('strong',state.recipient));line('Name',name);line('Amount',element('strong',currency(state.amount)));line('Transfer fee',element('strong',internal?translateText('Free'):translateText('Unavailable')));
            const method=element('p',translateText('Payment Method'));method.style.cssText='color:#888;margin:23px 0 16px';
            const wallet=walletCard();wallet.style.cssText='background:#f7f8f8;border:0;border-radius:14px;padding:14px';wallet.querySelector('.fp-transfer-label')?.remove();const info=wallet.querySelector('.fp-transfer-source-info');info.replaceChildren(element('strong',translateText('Available balance')));const bal=wallet.querySelector('.fp-transfer-source-balance');bal.textContent=translateText('Loading');const walletBottom=element('div');walletBottom.style.cssText='display:flex;justify-content:space-between;align-items:center;border-top:1px dashed #ddd;margin-top:16px;padding-top:16px;color:#888;font-size:13px';const walletAmount=element('span',translateText('FAMIPAY Wallet'));const add=makeButton('Add Money','',()=>{sheet.close();navigate('add-money');});add.style.cssText='border:0;background:none;color:#008a2e;padding:8px';walletBottom.append(walletAmount,add);const warning=element('p');warning.style.cssText='color:#ce2451;margin:12px 0 0';wallet.append(warning,walletBottom);sheet.append(summary,method,wallet);
            const narration = element('section', null, 'fp-transfer-narration');
            narration.append(element('span', translateText('Narration'), 'fp-transfer-label'));
            const note = document.createElement('textarea');
            note.rows = 2; note.placeholder = translateText('What is this payment for?');
            note.value = state.narration;
            note.addEventListener('input', () => { state.narration = note.value; });
            narration.append(note);
            const chips = element('div', null, 'fp-transfer-narration-chips');
            ['Gift', 'Transportation', 'Food', 'Family Support'].forEach(label => {
                chips.append(makeButton(label, 'fp-transfer-chip', () => {
                    state.narration = label; note.value = label;
                }));
            });
            narration.append(chips);
            const popup=(title,message,after)=>{
                const d=document.createElement('dialog');d.style.cssText='border:0;border-radius:18px;padding:24px;width:min(88vw,360px);background:white;color:#173c30;text-align:center;box-sizing:border-box';
                d.append(element('h3',translateText(title)),element('p',translateText(message)),makeButton('OK','fp-transfer-primary',()=>d.close()));
                d.addEventListener('close',()=>{d.remove();after?.();},{once:true});document.body.append(d);d.showModal();
            };
            const busy=(b,on,label)=>{b.disabled=on;b.replaceChildren();if(on){const spin=element('span');spin.style.cssText='display:inline-block;width:18px;height:18px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;vertical-align:middle;margin-inline-end:8px';spin.animate([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:700,iterations:Infinity});b.append(spin);}b.append(document.createTextNode(translateText(label)));};
            const payLabel='Pay';
            const pay=makeButton(payLabel,'fp-transfer-primary fp-transfer-pay',()=>{
                if(!internal||!quote){popup('Payment unavailable','A confirmed payment quote is required.');return;}
                if(!quote.sufficient_balance){popup('Insufficient balance','Your wallet does not have enough money.');return;}
                state.step=4;sheet.close();root.replaceChildren();root.classList.remove('fp-transfer-review-mode');root.style.cssText='position:fixed;inset:0;z-index:1000;width:100%;max-width:none;height:100dvh;min-height:0;background:white;display:flex;flex-direction:column;overflow:hidden;padding:clamp(4px,1.5dvh,16px) 16px max(8px,env(safe-area-inset-bottom));box-sizing:border-box';
                const cancel=makeButton('‹','',()=>go(3));cancel.setAttribute('aria-label',translateText('Back'));cancel.style.cssText='align-self:flex-start;border:0;background:white;font-size:28px;min-height:0';
                const panel=element('div');panel.style.cssText='flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:clamp(3px,1.2dvh,12px);min-height:0';
                const lock=element('span');const lockSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');lockSvg.setAttribute('viewBox','0 0 24 24');lockSvg.setAttribute('width','30');lockSvg.setAttribute('height','30');const lockPath=document.createElementNS(lockSvg.namespaceURI,'path');lockPath.setAttribute('d','M5 10h14v11H5z M8 10V6a4 4 0 0 1 8 0v4 M12 14v3');lockPath.setAttribute('fill','none');lockPath.setAttribute('stroke','#008a2e');lockPath.setAttribute('stroke-width','1.7');lockPath.setAttribute('stroke-linejoin','round');lockSvg.append(lockPath);lock.append(lockSvg);lock.style.cssText='width:clamp(36px,8dvh,68px);height:clamp(36px,8dvh,68px);flex-shrink:0;border-radius:50%;background:#e0f4e9;display:grid;place-items:center;font-size:26px';
                const title=element('h2',translateText('Enter Payment PIN'));title.style.margin='0';const hint=element('p',translateText('Enter your six-digit payment PIN'));hint.style.cssText='color:#888;margin:0;font-size:14px';const total=element('h1',currency(quote.total_debit));total.style.cssText='font-size:30px;margin:10px 0';
                const dots=element('div');dots.style.cssText='direction:ltr;display:flex;gap:8px;justify-content:center';const feedback=element('p');feedback.setAttribute('aria-live','polite');feedback.style.color='#008a2e';const recipient=element('p',translateText('Transfer to')+' '+state.recipient);recipient.style.cssText='font-size:13px;color:#888;margin:0';const forgot=makeButton('Forgot Payment PIN?','',()=>{pin.value='';navigate('settings-forgot-payment-pin');});forgot.style.cssText='background:white;border:0;color:#008a2e;font-size:14px;min-height:0;padding:8px';panel.append(lock,title,hint,total,recipient,dots,forgot);let stopProcessing=()=>{};
                const keys=element('div');keys.style.cssText='direction:ltr;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px 12px';const pin={value:''};let processing=false;
                const paint=()=>{dots.replaceChildren();for(let k=0;k<6;k++){const dot=element('span',k<pin.value.length?'●':'');dot.style.cssText='width:clamp(30px,10vw,40px);height:40px;border:'+(k===pin.value.length?'2px solid #008a2e':'1px solid #d9e0dc')+';background:#f8faf9;color:#008a2e;border-radius:8px;display:grid;place-items:center;font-size:22px';dots.append(dot);}};
                const submit=async()=>{if(processing||!/^\d{6}$/.test(pin.value))return;
                    const fingerprint=state.account+':'+state.amount;
                    if(state.transferFingerprint!==fingerprint){state.transferKey=crypto.randomUUID();state.transferFingerprint=fingerprint;}
                    processing=true;keys.querySelectorAll('button').forEach(b=>b.disabled=true);cancel.disabled=true;forgot.disabled=true;stopProcessing=openPaymentProcessing(currency(quote.total_debit));
                    try{const result=await window.Famina.api('/transfers',{method:'POST',background:true,headers:{'Idempotency-Key':state.transferKey},body:{recipient_account_number:state.account,amount:Number(state.amount),payment_pin:pin.value}});
                        if(result?.transfer?.status!=='successful'||!result.transfer.id)throw Error('Transfer not confirmed. Check transaction history before retrying.');
                        stopProcessing();pin.value='';state.step=5;root.style.cssText='position:fixed;inset:0;z-index:1000;width:100%;height:100dvh;background:white;overflow:hidden;box-sizing:border-box;padding:16px';root.replaceChildren();const success=element('section');success.style.cssText='height:100%;display:flex;flex-direction:column;gap:clamp(8px,2dvh,20px);text-align:center;background:white';const done=makeButton('Done','',()=>navigate('home'));done.style.cssText='align-self:flex-end;border:0;background:white;color:#008a2e;font-weight:700';const tick=element('div','✓');tick.style.cssText='margin:8px auto 0;width:48px;height:48px;border-radius:50%;background:#008a2e;color:white;display:grid;place-items:center;font-size:30px';const title=element('h2',translateText('Transfer successful'));title.style.margin='0';const amount=element('h1',currency(state.amount));amount.style.margin='0';const actions=element('div');actions.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px';for(const [label,icon,fn] of [['Share Receipt','receipt',()=>{root.style.cssText='';root.replaceChildren();renderRealTransactions(root,'internal_transfer',result.transfer.id,true);}],['Add Money','plus',()=>navigate('add-money')],['View Details','receipt',()=>{root.style.cssText='';root.replaceChildren();renderRealTransactions(root,'internal_transfer',result.transfer.id,false);} ]]){const b=makeButton(label,'',fn);b.style.cssText='display:flex;align-items:center;justify-content:center;gap:8px;background:#f4f8f6;border:0;border-radius:12px;min-height:52px;color:#17392d;font-size:14px';const i=svgIcon(icon);if(i)b.prepend(i);actions.append(b);}success.append(done,tick,title,amount,actions);if(result.sandbox)success.append(element('p',translateText('SANDBOX — no real funds')));root.append(success);(async()=>{try{if(!window.PublicKeyCredential||!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()||!success.isConnected)return;const userId=window.Famina?.user?.id||window.Famina?.user?.user_id;if(!userId||localStorage.getItem('famipay-payment-biometric:'+userId))return;const offer=document.createElement('dialog');offer.style.cssText='border:0;border-radius:20px 20px 0 0;width:100%;max-width:480px;margin:auto auto 0;padding:20px;box-sizing:border-box;text-align:center;background:white;color:#222';const close=makeButton('×','',()=>offer.close());close.style.cssText='display:block;margin-inline-start:auto;border:0;background:white;font-size:24px';const icon=svgIcon('shield');offer.append(close,icon,element('h2',translateText('Enable Fingerprint Payment')),element('p',translateText('Set up device security for future payments. Payment PIN remains required.')),makeButton('Enable Fingerprint Payment','fp-transfer-primary',()=>{offer.close();navigate('settings-payment-settings');}));offer.addEventListener('close',()=>offer.remove(),{once:true});root.append(offer);offer.showModal();}catch{}})();
                    }catch(e){stopProcessing();pin.value='';popup('Transfer not confirmed',e?.message||'Check transaction history before retrying.');processing=false;paint();keys.querySelectorAll('button').forEach(b=>b.disabled=false);cancel.disabled=false;forgot.disabled=false;feedback.textContent='';}
                };
                for(const v of ['1','2','3','4','5','6','7','8','9','','0','⌫']){const b=makeButton(v,'',()=>{if(processing||!v)return;pin.value=v==='⌫'?pin.value.slice(0,-1):(pin.value+v).slice(0,6);paint();if(pin.value.length===6)submit();});b.style.cssText='height:clamp(30px,6.5dvh,55px);border:0;background:#f6f6f8;border-radius:6px;font-size:24px;color:#242424;min-height:0';if(!v)b.style.visibility='hidden';keys.append(b);}
                const header=element('div');header.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px';const heading=element('strong',translateText('Payment Authorization'));const shield=svgIcon('shield');shield.style.cssText='width:24px;height:24px;color:#008a2e';header.append(cancel,heading,shield);root.append(header,panel,keys);const foot=element('p',translateText('Secured by FAMIPAY'));foot.style.cssText='text-align:center;color:#999;font-size:12px';root.append(foot);paint();
            });
            pay.style.cssText='display:block;width:86%;margin:26px auto 4px;border-radius:32px;min-height:54px;font-size:18px';sheet.append(pay);
            if(!internal){pay.disabled=true;popup('Payment unavailable','External bank transfer is not connected yet.');return;}
            const load=async()=>{busy(pay,true,'Checking payment');try{await window.Famina.ready;const q=await window.Famina.api('/transfers/quote',{method:'POST',body:{recipient_account_number:state.account,amount:Number(state.amount)}});
                if(!pay.isConnected)return;
                if(q.recipient?.account_number!==state.account||q.recipient?.account_holder_name!==state.recipient||q.amount!==Number(state.amount)||q.fee!==0||q.total_debit!==q.amount)throw Error('Payment details changed. Recheck the recipient.');
                if(!Number.isSafeInteger(q.available)||q.available<0)throw Error('Wallet balance unavailable.');
                quote=q;bal.textContent=currency(q.available);walletAmount.textContent=translateText('Wallet')+' ('+currency(q.available)+')';busy(pay,false,payLabel);pay.disabled=!q.sufficient_balance;warning.textContent=q.sufficient_balance?'':translateText('Insufficient balance');
            }catch(e){if(!pay.isConnected)return;quote=null;bal.textContent=translateText('Unavailable');busy(pay,false,payLabel);pay.disabled=true;popup('Payment unavailable',e?.message||'Unable to load payment details.',()=>{if(sheet.open)sheet.close();});}};
            load();
        };

        const renderBankTransferChoice = () => {
            root.append(shell('Choose transfer type', 'Select a local transfer or an international transfer.'));
            const options = element('div', null, 'fp-transfer-methods');
            const option = (title, description, icon, onClick, status = '') => {
                const button = makeButton('', 'fp-transfer-method-card', onClick);
                button.append(svgIcon(icon), element('strong', translateText(title)), element('span', translateText(description)));
                if (status) button.append(element('small', translateText(status)));
                options.append(button);
            };
            option('Local bank transfer', 'Transfer to a bank account in Chad.', 'landmark', () => { state.transferType = 'local'; renderEntry(); });
            option('International transfer', 'Send between supported countries and currencies.', 'globe', () => { state.step = 10; render(); }, 'Cross-border service setup required');
            root.append(options);
        };
        const renderInternationalTransfer = () => {
            root.append(shell('International transfer', 'Choose the direction of your transfer.'));
            const routes = element('div', null, 'fp-transfer-methods');
            const route = (title, subtitle, flagFrom, flagTo, currencyFrom, currencyTo) => {
                const button = makeButton('', 'fp-transfer-method-card fp-transfer-method-card--route', () => {
                    const note = element('div', null, 'fp-transfer-unavailable');
                    note.append(element('strong', translateText('International payments are not available yet.')),
                        element('span', translateText('FAMIPAY must first connect and verify an authorised collection, foreign-exchange and payout partner for this corridor. No exchange rate, recipient details, wallet debit or payment confirmation will be simulated.')));
                    routes.querySelectorAll('.fp-transfer-unavailable').forEach(item => item.remove());
                    button.after(note);
                });
                const pair = element('div', null, 'fp-transfer-route-pair');
                pair.append(element('strong', flagFrom + ' ' + title), element('span', '→'), element('strong', flagTo));
                button.append(pair, element('span', translateText(subtitle)), element('small', currencyFrom + ' → ' + currencyTo));
                routes.append(button);
            };
            route('Chad to Nigeria', 'Send XAF and pay out in NGN.', '🇹🇩', '🇳🇬', 'XAF', 'NGN');
            route('Nigeria to Chad', 'Send NGN and pay out in XAF.', '🇳🇬', '🇹🇩', 'NGN', 'XAF');
            root.append(routes);
            root.append(makeButton('Back to transfer types', 'fp-transfer-secondary', () => { state.step = 0; render(); }));
        };
        function render() {
            clear();
            root.style.cssText='width:100%;max-width:none;min-height:100dvh;background:#fff;box-sizing:border-box;margin:0;padding:0';
            root.classList.toggle('fp-transfer-review-mode', state.step === 3);
            if (isBank && !state.transferType && state.step === 0) renderBankTransferChoice();
            else if (state.step === 10) renderInternationalTransfer();
            else if (state.step === 0) renderEntry();
            else if (state.step === 1) renderRecipient();
            else if (state.step === 2) renderAmount();
            else {renderAmount();renderReview();}
        }
        render();
        return root;
    }

    function nativeServiceForm(screen) {
        if(['send-money','bank-transfer'].includes(screen.id)) return transferRecipientForm(screen);
        const formCard = element('section', null, 'fp-native-card');
        const form = element('form');
        form.noValidate = true;
        formCard.append(form);

        const providerCard = nativeProviderCard(screen);
        if (providerCard) formCard.insertAdjacentElement ? formCard.prepend(providerCard) : formCard.append(providerCard);

        const amountIds = ['send-money', 'add-money', 'withdraw', 'mobile-money', 'airtime', 'mobile-data', 'pay-bills'];
        if (amountIds.includes(screen.id)) {
            const amountCard = element('div', null, 'fp-native-card');
            amountCard.append(element('h2', translateText('Amount')));
            const amounts = element('div', null, 'fp-amount-grid');
            let chosenAmount = '';
            [1000, 2500, 5000, 10000].forEach(amount => {
                const button = element('button', amount.toLocaleString(window.i18n?.getCurrentLanguage() || 'fr-TD') + ' FCFA', 'fp-amount-option');
                button.type = 'button';
                button.setAttribute('aria-pressed', 'false');
                button.onclick = () => {
                    chosenAmount = String(amount);
                    amounts.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
                    customInput.value = chosenAmount;
                    validate();
                };
                amounts.append(button);
            });
            amountCard.append(amounts);
            const customInput = document.createElement('input');
            customInput.type = 'number';
            customInput.inputMode = 'numeric';
            customInput.min = '100';
            customInput.step = '100';
            customInput.name = 'amount';
            customInput.placeholder = translateText('Enter amount (FCFA)');
            customInput.className = 'fp-custom-amount';
            customInput.style.marginTop = '10px';
            customInput.style.width = '100%';
            customInput.style.minHeight = '48px';
            customInput.style.padding = '12px';
            customInput.style.border = '1px solid #cad9d3';
            customInput.style.borderRadius = '10px';
            customInput.addEventListener('input', () => {
                chosenAmount = customInput.value;
                amounts.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', 'false'));
                validate();
            });
            amountCard.append(customInput);
            form.append(amountCard);
            amountCard.getAmount = () => chosenAmount;
        }

        (fields[screen.title] || fields.default).forEach((name, index) => {
            const label = element('label', translateText(name), 'field');
            const input = document.createElement('input');
            input.required = true;
            input.name = 'f' + index;
            input.placeholder = translateText(name);
            if (/phone/i.test(name)) {
                input.type = 'tel';
                input.inputMode = 'tel';
                input.autocomplete = 'tel';
            }
            label.append(input);
            form.append(label);
            input.addEventListener('input', validate);
        });

        const status = element('p', '', 'fp-inline-status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        const submit = element('button', translateText('Continue'), 'fp-native-primary');
        submit.type = 'submit';
        submit.disabled = true;
        form.append(status, submit);

        function validate() {
            const providerValid = !providerCard || Boolean(providerCard.getSelected());
            const amountValid = !amountIds.includes(screen.id) ||
                (Number(form.elements.amount?.value || 0) >= 100);
            const requiredValid = [...form.querySelectorAll('input[required]')]
                .every(input => input.value.trim().length > 0);
            submit.disabled = !(providerValid && amountValid && requiredValid);
        }
        validate();

        form.addEventListener('submit', event => {
            event.preventDefault();
            if (submit.disabled) return;
            const rows = [];
            [...form.querySelectorAll('input')].forEach(input => {
                if (input.name) rows.push([input.placeholder || input.name, input.value]);
            });
            if (providerCard?.getSelected()) rows.unshift(['Provider', providerCard.getSelected()]);
            // Never imply a payment was submitted when no transaction API is connected.
            const status = form.querySelector('.fp-inline-status');
            if (status) {
                status.textContent = translateText('This transaction is not available until an authorized payment provider is connected. No money was sent.');
                status.className = 'fp-inline-status error';
                status.setAttribute('role', 'alert');
            }
        });

        return formCard;
    }

    function renderHelpCenter(container, directContact=false) {
        const root=element('section');root.style.cssText='background:#f5f7f6;padding:16px;min-height:70dvh;color:#172d25';container.append(root);
        const tr=translateText;
        const card=()=>{const c=element('section');c.style.cssText='background:white;border-radius:14px;padding:14px;margin-bottom:12px';return c;};
        const button=(label,fn)=>{const b=element('button',tr(label));b.type='button';b.style.cssText='background:white;border:0;border-radius:12px;padding:14px;color:#008a2e;font:inherit;font-weight:600;cursor:pointer;text-align:start';b.onclick=fn;return b;};
        const heading=t=>{const h=element('h3',tr(t));h.style.cssText='font-size:15px;margin:22px 0 12px';root.append(h);};
        const topics=[['Transfers','send-money','Check transaction history before repeating a pending payment.'],['Add & Withdraw','withdraw','Check your wallet and payment status before retrying.'],['Mobile Money','mobile-money','Check the recipient number and transaction status.'],['Account & KYC','my-profile','Use the official identity verification screen to verify your account.'],['Cards','my-cards','Review your card activity and report unauthorized payments.'],['PIN & Security','settings','Never share your payment PIN, password or verification code.']];
        function article(t){root.replaceChildren(button('Back to Help Center',home));const c=card();c.append(element('h2',tr(t[0])),element('p',tr(t[2])),button('Open related service',()=>navigate(t[1])),button('Contact support',contact));root.append(c);}
        function contact(){root.replaceChildren(button('Back to Help Center',home));const c=card();c.append(element('h2',tr('Contact support')),element('p',tr('In-app support is not connected yet. Do not send passwords, PINs, OTPs or identity documents.')));root.append(c);}
        function history(){root.replaceChildren(button('Back to Help Center',home));const c=card();c.append(element('h2',tr('Support history')),element('p',tr('Support history is not connected yet.')));root.append(c);}
        function home(){root.replaceChildren();const hero=card();hero.style.background='#e3f3eb';hero.append(svgIcon('help'),element('h2',tr('How can we help?')),element('p',tr('Find answers or contact FAMIPAY support.')));root.append(hero);const search=element('input');search.type='search';search.placeholder=tr('Search for help');search.setAttribute('aria-label',search.placeholder);search.style.cssText='width:100%;padding:14px;border:1px solid #dce5df;border-radius:12px;background:white;color:#172d25';root.append(search);heading('What do you need help with?');const grid=element('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px';root.append(grid);const paint=()=>{grid.replaceChildren();const q=search.value.toLowerCase();topics.filter(t=>(tr(t[0])+' '+tr(t[2])).toLowerCase().includes(q)).forEach(t=>{const b=button(t[0],()=>article(t));b.style.cssText+=';min-height:88px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-size:12px;color:#172d25';const icon=dashboardServiceIcon(t[1]);if(icon)b.prepend(icon);grid.append(b);});if(!grid.children.length)grid.append(element('p',tr('No matching questions.')));};search.oninput=paint;paint();heading('Popular questions');const faq=card();topics.slice(0,3).forEach(t=>{const b=button(t[2],()=>article(t));b.style.width='100%';faq.append(b);});root.append(faq);heading('Contact us');const c=card();[['Chat with us',contact],['Submit a complaint',contact],['My support requests',history],['Report fraud',contact]].forEach(([label,fn])=>{const b=button(label,fn);b.style.width='100%';c.append(b);});root.append(c);const safe=card();safe.append(element('p',tr('FAMIPAY will never ask for your password, payment PIN or verification code.')));root.append(safe);}
        if(directContact) contact(); else home();
    }
    function renderRealTransactions(container, serviceFilter=null, selectedId=null, shareSelected=false){
        const root=element('section');root.style.cssText='background:#f5f6f8;padding:12px;min-height:75dvh';container.append(root);
        const card=()=>{const c=element('section');c.style.cssText='background:white;border-radius:16px;padding:18px;margin-bottom:12px';return c;};
        const button=(label,fn)=>{const b=element('button',translateText(label),'fp-native-primary');b.type='button';b.style.cssText='width:100%;border-radius:30px;margin-top:12px';b.onclick=fn;return b;};
        const money=n=>window.i18n?.formatCurrency(n,'XAF')||Number(n).toLocaleString('en')+' FCFA';
        const status=t=>translateText(({succeeded:'Successful',successful:'Successful',pending:'Payment pending',processing:'Payment processing',requires_otp:'Complete authorization on your phone',failed:'Payment failed',expired:'Payment expired',cancelled:'Payment cancelled',reversed:'Payment reversed',reconciliation_required:'Payment status is being reconciled',initiated:'Awaiting authorization',authorized:'Awaiting authorization'})[t.status]||'Status unavailable');
        const fields=t=>[['Recipient',t.counterparty_name||t.recipient||'—'],['Transaction Type',({deposit:'Deposit',withdrawal:'Withdrawal',sent:'Sent',received:'Received'})[t.direction]||t.direction],[t.service==='internal_transfer'?'Payment Method':'Payment Provider',t.service==='internal_transfer'?'FAMIPAY':t.operator==='AIRTEL'?'Airtel Money':t.operator==='MOOV'?'Moov Money':'—'],['Amount',money(t.amount)],['FAMIPAY fee',money(t.famipay_fee??t.fee)],...(t.service==='internal_transfer'?[]:[['Provider fee',t.provider_fee==null?'—':money(t.provider_fee)]]),['Balance Before',t.balance_before==null?'—':money(t.balance_before)],['Balance After',t.balance_after==null?'—':money(t.balance_after)],['Total debit',money(t.total_debit ?? (t.direction==='withdrawal'?t.amount+(t.famipay_fee??t.fee):t.amount))],['Transaction No.',t.client_reference||t.id],['Transaction Date',t.created_at?(window.i18n?.formatDateTime(t.created_at)||t.created_at):translateText('Not available')],...(t.service==='internal_transfer'?[]:[['Provider Reference',t.provider_reference||translateText('Not available')]]),['Environment',t.sandbox?'Sandbox':'Not available']];
        function detail(t,share=false){if(share){receiptDesign(t);return;}root.replaceChildren();const top=card();top.style.textAlign='center';top.append(element('h2',share?'FAMIPAY — Transaction Receipt':'Transaction Details'),element('h1',money(t.amount)),element('p',status(t)));top.lastChild.style.color=t.status==='successful'?'#008a2e':['failed','expired','cancelled','reversed'].includes(t.status)?'#c43d3d':'#66736e';if(t.sandbox)top.append(element('p',translateText('SANDBOX — no real funds')));root.append(top);const body=card();fields(t).forEach(([k,v])=>{const row=element('div');row.style.cssText='display:flex;justify-content:space-between;gap:16px;padding:12px 0;overflow-wrap:anywhere';const label=element('span',translateText(k));label.style.color='#888';const value=element('span',['Transaction Type','Environment'].includes(k)?translateText(String(v)):String(v));value.style.textAlign='end';row.append(label,value);if(k==='Transaction No.'&&navigator.clipboard){const copy=element('button','Copy');copy.type='button';copy.onclick=()=>navigator.clipboard.writeText(String(v)).catch(()=>{});row.append(copy);}body.append(row);});root.append(body);
        if(!share){root.append(button('Share Receipt',()=>detail(t,true)));}else{root.append(button('Share as image',()=>exportReceipt(t,'png')),button('Share as PDF',()=>exportReceipt(t,'pdf')));}root.append(small('Back',paint));}
        async function exportReceipt(t,kind){try{const canvas=await receiptCanvas(t,receiptTheme,receiptMessage);let blob;if(kind==='png'){blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));}else{const jpeg=atob(canvas.toDataURL('image/jpeg',0.92).split(',')[1]);let pdf='%PDF-1.4\n',offsets=[0];const add=(n,x)=>{offsets[n]=pdf.length;pdf+=n+' 0 obj\n'+x+'\nendobj\n';};add(1,'<< /Type /Catalog /Pages 2 0 R >>');add(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');add(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 450 750] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');add(4,'<< /Type /XObject /Subtype /Image /Width 900 /Height 1500 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n'+jpeg+'\nendstream');const stream='q 450 0 0 750 0 0 cm /Im0 Do Q';add(5,'<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');const xref=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';blob=new Blob([Uint8Array.from(pdf,c=>c.charCodeAt(0))],{type:'application/pdf'});}const file=new File([blob],'FAMIPAY-receipt.'+kind,{type:blob.type});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});}else{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}}catch(e){if(e.name!=='AbortError'){const sheet=openBottomSheet('Unable to share receipt',[]);sheet.append(element('p',translateText('Please try again.')));}}}

        let receiptTheme=0,receiptMessage='';
        const receiptThemes=['Default','Enjoy Life','Urgent','Christmas','Ramadan'];
        const receiptColors=['#ffffff','#008a2e','#192c49','#008a2e','#008a2e'];
        const receiptDefaults=['','Enjoy life.','Urgent payment sent. Hope it helps.','Merry Christmas!','Wishing you a blessed and joyful Eid.'];
        const receiptKey=(t,i)=>'fp-receipt-message:'+String(window.Famina?.user?.id||'')+':'+t.id+':'+i;
        async function receiptCanvas(t,theme,message){
            const canvas=document.createElement('canvas');canvas.width=900;canvas.height=1500;const c=canvas.getContext('2d');
            const fg=theme?'#ffffff':'#222222';c.fillStyle='#f5f5f7';c.fillRect(0,0,900,1500);
            c.save();c.beginPath();c.rect(15,15,870,1470);for(let x=30;x<885;x+=60){c.moveTo(x+17,15);c.arc(x,15,17,0,Math.PI*2);c.moveTo(x+17,1485);c.arc(x,1485,17,0,Math.PI*2);}c.clip('evenodd');c.fillStyle=receiptColors[theme];c.fillRect(0,0,900,1500);
            const logo=new Image();logo.src='assets/branding/famipay-mark.svg';try{await logo.decode();c.save();c.globalAlpha=theme?.08:.045;c.translate(450,750);c.rotate(-.45);for(let y=-1100;y<1100;y+=150)for(let x=-1000;x<1000;x+=260){c.drawImage(logo,x,y,35,38);c.font='bold 25px sans-serif';c.fillStyle=theme?'white':'#008a2e';c.fillText('FAMIPAY',x+43,y+28);}c.restore();c.drawImage(logo,48,55,52,56);}catch{}
            c.fillStyle=theme?'white':'#008a2e';c.font='bold 38px sans-serif';c.fillText('FAMIPAY',112,95);c.textAlign='right';c.font='25px sans-serif';c.fillStyle=fg;c.fillText(translateText('Transaction Receipt'),850,95);c.textAlign='center';c.font='bold 55px sans-serif';c.fillStyle=theme?'white':'#008a2e';c.fillText(money(t.amount),450,185);c.font='34px sans-serif';c.fillStyle=fg;c.fillText(status(t),450,240);
            let y=310;if(theme){c.font='110px sans-serif';c.fillText(['','🌴','⚡','🎁','🌙'][theme],450,425);c.font='bold 32px sans-serif';c.fillText(message,450,490,780);y=555;}
            c.textAlign='left';const rows=fields(t).filter(([k])=>!['Balance Before','Balance After','Amount','Environment'].includes(k));for(const [k,v] of rows){c.globalAlpha=.7;c.font='23px sans-serif';c.fillText(translateText(k),48,y,350);c.globalAlpha=1;c.textAlign='right';c.font='25px sans-serif';c.fillText(['Transaction Type','Environment'].includes(k)?translateText(String(v)):String(v),850,y,450);c.textAlign='left';y+=65;}c.font='24px sans-serif';c.fillText(t.sandbox?translateText('SANDBOX — no real funds'):translateText('Thank you for choosing FAMIPAY.'),48,1420,800);c.restore();return canvas;
        }
        function receiptDesign(t){root.replaceChildren();const header=button('‹  '+translateText('Share Receipt'),()=>detail(t));header.style.cssText='background:white;border:0;color:#222;text-align:start;padding:12px;width:100%';root.append(header);const preview=element('div');preview.style.cssText='display:grid;place-items:center';root.append(preview);const choices=element('div');choices.style.cssText='display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin:10px 0';const edit=element('textarea');edit.maxLength=120;edit.setAttribute('aria-label',translateText('Edit message'));edit.style.cssText='width:100%;box-sizing:border-box;border:1px solid #ddd;border-radius:8px;padding:8px';let generation=0;const paint=async()=>{const n=++generation;const canvas=await receiptCanvas(t,receiptTheme,receiptMessage);if(n!==generation)return;canvas.style.cssText='width:100%;max-width:420px;height:auto;display:block';preview.replaceChildren(canvas);};const select=i=>{receiptTheme=i;try{receiptMessage=localStorage.getItem(receiptKey(t,i))??translateText(receiptDefaults[i]);}catch{receiptMessage=translateText(receiptDefaults[i]);}edit.value=receiptMessage;edit.hidden=!i;Array.from(choices.children).forEach((b,j)=>b.style.borderColor=i===j?'#008a2e':'transparent');paint();};receiptThemes.forEach((name,i)=>{const b=button(name,()=>select(i));b.style.cssText='background:'+receiptColors[i]+';color:'+(i?'white':'#008a2e')+';border:2px solid transparent;border-radius:8px;font-size:10px;min-height:48px;padding:3px;overflow-wrap:anywhere';choices.append(b);});edit.oninput=()=>{receiptMessage=edit.value;try{localStorage.setItem(receiptKey(t,receiptTheme),receiptMessage);}catch{}paint();};root.append(choices,edit);const actions=element('div');actions.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:8px';actions.append(button('Share as image',()=>exportReceipt(t,'png')),button('Share as PDF',()=>exportReceipt(t,'pdf')));root.append(actions);select(0);}
        let rows=[], type='All Types', state='All Status', month='', from='', to='', min='', max='', view='history';
        const small=(label,fn,active=false)=>{const b=element('button',translateText(label));b.type='button';b.style.cssText='border:0;border-radius:8px;background:'+(active?'#def3e8':'#f5f6f7')+';color:'+(active?'#008a2e':'#333')+';font:inherit;font-size:12px;padding:5px 8px;min-height:32px;cursor:pointer';b.onclick=fn;return b;};
        const incoming=t=>['received','deposit'].includes(t.direction);
        const successful=t=>['successful','succeeded'].includes(t.status);
        const kind=t=>{
            if(t.service==='internal_transfer')return incoming(t)?'Transfer from':'Transfer to';
            const operator=String(t.operator||'').toUpperCase();
            const method=operator==='AIRTEL'?'Airtel Money':operator==='MOOV'?'Moov Money':null;
            if(method||t.service==='mobile_money')return (incoming(t)?'Deposit from':'Withdrawal to')+' '+(method||'Mobile Money');
            return String(t.service||t.direction||'Transaction').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
        };
        const statusKind=t=>successful(t)?'Successful':['failed','expired','cancelled'].includes(t.status)?'Failed':t.status==='reversed'?'Reversed':['initiated','requires_otp','authorized'].includes(t.status)?'To be paid':'Pending';
        const types=()=>['All Types',...new Set(rows.map(kind))];
        const statuses=['All Status','Successful','Pending','Failed','To be paid','Reversed'];
        const filtered=()=>rows.filter(t=>(type==='All Types'||kind(t)===type)&&(state==='All Status'||statusKind(t)===state)&&(!month||String(t.created_at).startsWith(month))&&(!from||String(t.created_at).slice(0,10)>=from)&&(!to||String(t.created_at).slice(0,10)<=to)&&(!min||Number(t.amount)>=Number(min))&&(!max||Number(t.amount)<=Number(max)));
        const bar=()=>{const b=element('div');b.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px';return b;};
        function overlay(anchor,mode){const d=document.createElement('dialog');d.style.cssText='position:fixed;inset:auto 0 0;margin:0;width:100%;max-width:none;max-height:85dvh;overflow:auto;border:0;border-radius:16px 16px 0 0;padding:12px;box-sizing:border-box;background:white;color:#222';if(mode!=='advanced'){d.style.top=Math.min(anchor.getBoundingClientRect().bottom,innerHeight-100)+'px';d.style.bottom='auto';d.style.borderRadius='0 0 14px 14px';}const close=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom)close();}});const chips=(items,current,choose)=>{const g=element('div');g.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 12px';items.forEach(x=>g.append(small(x,()=>{choose(x);if(mode!=='advanced'){close();paint();}else{Array.from(g.children).forEach(b=>{b.style.background='#f5f6f7';b.style.color='#333'});const b=Array.from(g.children).find(b=>b.textContent===translateText(x));if(b){b.style.background='#def3e8';b.style.color='#008a2e';}}},x===current)));return g;};let dt=type,ds=state; if(mode==='advanced'){const h=bar();h.append(element('strong',translateText('Filters')),small('×',close));d.append(h,element('p',translateText('All Types')),chips(types(),dt,x=>dt=x),element('p',translateText('Status')),chips(statuses,ds,x=>ds=x));const inputs=[];for(const [label,vals,typ] of [['Time Range',[from,to],'date'],['Amount (FCFA)',[min,max],'number']]){d.append(element('p',translateText(label)));const b=bar();vals.forEach((v,k)=>{const n=document.createElement('input');n.type=typ;n.value=v;n.placeholder=translateText(k?'Max Amount':'Min Amount');n.style.cssText='width:48%;min-width:0;font-size:13px;padding:6px;border:0;background:#f5f6f7;border-radius:8px';inputs.push(n);b.append(n);});d.append(b);}const b=bar();b.append(small('Reset',()=>{type='All Types';state='All Status';from=to=min=max='';close();paint();}),small('Apply',()=>{type=dt;state=ds;[from,to,min,max]=inputs.map(n=>n.value);if(from||to)month='';close();paint();},true));d.append(b);}else d.append(chips(mode==='type'?types():statuses,mode==='type'?type:state,x=>{if(mode==='type')type=x;else state=x;}));document.body.append(d);d.showModal();}
        function paint(){view='history';root.replaceChildren();const h=bar();h.append(element('strong',translateText('Transactions')),small('Download',download,true));root.append(h);const f=bar();for(const [label,mode] of [[type+' ▾','type'],[state+' ▾','status'],['☰','advanced']]){const b=small(label,()=>overlay(b,mode));b.style.flex=mode==='advanced'?'0':'1';f.append(b);}root.append(f);const c=card();c.style.padding='12px';const top=bar();const m=document.createElement('input');m.type='month';m.value=month;m.style.cssText='border:0;background:white;font-size:14px;max-width:55%';m.onchange=()=>{month=m.value;paint();};top.append(m,small('Analysis',()=>{const d=filtered().filter(successful);const p=card();p.append(element('strong',translateText('Analysis')),element('p',translateText('In')+': '+money(d.filter(incoming).reduce((a,t)=>a+Number(t.amount),0))),element('p',translateText('Out')+': '+money(d.filter(t=>!incoming(t)).reduce((a,t)=>a+Number(t.total_debit??t.amount),0))),small('Back',paint));root.replaceChildren(p);},true));c.append(top);const list=filtered(), ok=list.filter(successful);const summary=element('div',translateText('In')+': '+money(ok.filter(incoming).reduce((a,t)=>a+Number(t.amount),0))+'   '+translateText('Out')+': '+money(ok.filter(t=>!incoming(t)).reduce((a,t)=>a+Number(t.total_debit??t.amount),0)));summary.style.cssText='font-size:12px;color:#666;padding-bottom:10px;border-bottom:1px solid #eee';c.append(summary);for(const t of list){const b=element('button');b.type='button';b.style.cssText='display:flex;align-items:center;gap:9px;width:100%;border:0;background:white;text-align:start;padding:10px 0;color:#222';b.onclick=()=>detail(t);const ico=element('span',incoming(t)?'↙':'↗');ico.style.cssText='display:grid;place-items:center;width:34px;height:34px;flex-shrink:0;border-radius:50%;background:#e6f6ef;color:#008a2e;font-size:20px';const info=element('span');info.style.cssText='flex:1;min-width:0;display:grid;gap:4px;font-size:13px';info.append(element('span',translateText(kind(t))+(t.counterparty_name?' '+t.counterparty_name:'')),element('small',t.created_at?new Date(t.created_at).toLocaleString(document.documentElement.lang||'en'):''));info.lastChild.style.color='#999';const value=element('span');value.style.cssText='display:grid;gap:4px;text-align:end;font-size:12px;flex-shrink:0';const amt=element('strong',(incoming(t)?'+':'−')+money(t.amount));amt.style.color=incoming(t)?'#008a2e':'#222';const st=element('small',translateText(statusKind(t)));st.style.cssText='color:'+(successful(t)?'#008a2e':statusKind(t)==='Failed'?'#b43a3a':'#9a681e')+';background:#f4f7f5;border-radius:4px';value.append(amt,st);b.append(ico,info,value);c.append(b);}if(!list.length)c.append(element('p',translateText('No transactions yet.')));root.append(c);}
        function download(){view='download';root.replaceChildren();const h=bar();h.append(small('‹',paint),element('strong',translateText('Download Statement')));root.append(h);const c=card();c.append(element('strong',translateText('Time Frame')));const b=bar();let fmt='PDF';const dates=[document.createElement('input'),document.createElement('input')];dates.forEach(n=>{n.type='date';n.style.cssText='width:48%;min-width:0;padding:6px;border:0;background:#f5f6f7';});const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');for(const [label,n] of [['Custom',0],['Last month',1],['Last 2 months',2]])b.append(small(label,()=>{if(n){const d=new Date();dates[0].value=iso(new Date(d.getFullYear(),d.getMonth()-n,1));dates[1].value=iso(new Date(d.getFullYear(),d.getMonth(),0));}else dates.forEach(x=>x.value='');Array.from(b.children).forEach(x=>x.style.background=x.textContent===translateText(label)?'#def3e8':'#f5f6f7');},!n));c.append(b,element('p',translateText('Start Date')+' / '+translateText('End Date')));const db=bar();db.append(...dates);c.append(db);root.append(c);const file=card();file.append(element('strong',translateText('File Type')));const fb=bar();for(const x of ['PDF','Excel'])fb.append(small(x,()=>{fmt=x;Array.from(fb.children).forEach(z=>z.style.background=z.textContent===x?'#def3e8':'#f5f6f7');},x===fmt));file.append(fb);root.append(file);root.append(small('Continue',()=>{if(!dates[0].value||!dates[1].value||dates[0].value>dates[1].value){window.FaminaNotifications?.show(translateText('Select a valid date range'),'error');return;}const data=rows.filter(t=>String(t.created_at).slice(0,10)>=dates[0].value&&String(t.created_at).slice(0,10)<=dates[1].value);if(fmt==='PDF'){const w=window.open('','_blank');if(!w)return;w.document.title='FAMIPAY Statement';const heading=w.document.createElement('h1');heading.textContent='FAMIPAY — Statement';w.document.body.append(heading);for(const t of data){const p=w.document.createElement('p');p.textContent=[t.created_at,kind(t),money(t.amount),status(t),t.client_reference||t.id].join(' | ');w.document.body.append(p);}w.print();}else{const esc=v=>'"'+String(v??'').replace(/^[=+@-]/,"'").replace(/"/g,'""')+'"';const csv=[['Date','Type','Amount','Status','Reference'],...data.map(t=>[t.created_at,kind(t),t.amount,status(t),t.client_reference||t.id])].map(row=>row.map(esc).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='FAMIPAY-statement.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}},true));}
        async function load(){root.replaceChildren(element('p',translateText('Loading transactions…')));try{const all=await window.Famina.api('/transactions',{method:'GET'});if(!Array.isArray(all))throw Error('Invalid response');rows=(serviceFilter?all.filter(t=>t.service===serviceFilter):all).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));month=String(rows[0]?.created_at||new Date().toISOString()).slice(0,7);if(selectedId){const t=rows.find(t=>t.id===selectedId);selectedId=null;if(t){detail(t,shareSelected);return;}}paint();}catch{root.replaceChildren(small('Retry',load));}}
        load();
    }

    function renderSandboxPayment(container) {
        const initial = arguments[1] || null;
        const payoutProvider = initial?.provider === 'airtel_money' ? 'airtel_money' : 'moov_money';
        const payoutLabel = payoutProvider === 'airtel_money' ? 'Airtel Money' : 'Moov Money';
        const direction = 'withdrawal';
        const root = element('section', null, 'fp-native-card');
        root.style.cssText = 'width:100%;max-width:640px;min-height:calc(100dvh - 100px);border:0;box-shadow:none;background:white;box-sizing:border-box';
        root.style.marginInline = 'auto';
        const secondaryStyle = 'appearance:none;background:white;color:#008a2e;border:1px solid #c8ddd1;border-radius:14px;padding:14px 18px;font:inherit;font-weight:600;cursor:pointer;width:100%;box-sizing:border-box';
        const styleSecondary = button => { button.style.cssText = secondaryStyle; return button; };
        const sandbox = element('p', translateText('Sandbox testing only — no real funds are used.'), 'fp-inline-status');
        sandbox.dataset.kind = 'sandbox';
        const stageHeading = element('h2', ''); stageHeading.hidden = true; root.append(stageHeading, sandbox);
        const status = element('p', '', 'fp-inline-status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        root.append(status);
        if (!window.Famina?.api) {
            status.textContent = translateText('Payment service is unavailable.');
            container.append(root);
            return;
        }

        const form = element('form');
        form.noValidate = true;
        const field = (labelText, type, name, inputmode) => {
            const label = element('label', translateText(labelText), 'field');
            const input = document.createElement('input');
            input.type = type;
            input.name = name;
            input.required = true;
            input.autocomplete = 'off';
            input.inputMode = inputmode || '';
            input.placeholder = translateText(labelText);
            input.setAttribute('aria-label', input.placeholder);
            label.append(input);
            form.append(label);
            return input;
        };
        const phone = field(direction === 'deposit' ? 'Moov Money phone number' : 'Recipient phone number', 'tel', 'phone', 'tel');
        phone.placeholder = '+235';
        const local = /^(?:235)?(\d{8})$/.exec(String(window.Famina?.user?.phone || '').replace(/[^\d]/g,''))?.[1];
        if (direction === 'deposit' && local) {
            const account = element('div');
            account.style.cssText = 'background:#e8f5ee;border-radius:20px;padding:20px;display:grid;gap:8px;color:#008a2e';
            const label = element('small', translateText('FAMIPAY account number'));
            const number = element('strong', local.replace(/(\d{2})(?=\d)/g,'$1 '));
            number.style.cssText = 'font-size:28px;letter-spacing:1px';
            const copy = element('button', translateText('Copy'), 'fp-native-secondary');
            styleSecondary(copy); copy.type = 'button'; copy.onclick = async () => { try { await navigator.clipboard.writeText(local); copy.textContent = translateText('Copied'); } catch { copy.textContent = translateText('Copy unavailable'); } };
            account.append(label, number, copy); root.append(account);
            phone.value = '+235' + local;
        }
        const heading = root.querySelector('h2');
        const showStep = (title, panel) => {
            heading.textContent = translateText(title);
            heading.hidden = false;
            form.style.display = 'none';
            if (direction === 'deposit') chooser.style.display = 'none';
            root.querySelectorAll('.fp-payment-review, .fp-payment-status-card').forEach(node => node.remove());
            panel.style.cssText += ';border:0;box-shadow:none;padding:0;min-height:55vh';
            root.append(panel, status);
            root.scrollIntoView({block:'start'});
        };
        const showForm = () => {
            heading.hidden = true;
            form.style.display = '';
            root.querySelectorAll('.fp-payment-review, .fp-payment-status-card').forEach(node => node.remove());
            form.append(status, submit, cancel);
            if (direction === 'deposit') depositPage(2);
        };
        const recipientName = direction === 'withdrawal'
            ? field('Recipient name', 'text', 'recipient_name')
            : null;
        const amount = field('Amount (FCFA)', 'number', 'amount', 'numeric');
        amount.style.cssText = 'font-size:32px;font-weight:700;text-align:center;min-height:84px;border-radius:18px;color:#008a2e';
        if (initial) { phone.value = initial.phone || ''; recipientName.value = initial.name || ''; amount.value = String(initial.amount || ''); }
        amount.min = '100';
        amount.step = '100';
        const quickAmounts = element('div', null, 'fp-amount-grid');
        [1000, 2500, 5000, 10000].forEach(value => {
            const option = element('button', (window.i18n?.formatCurrency(value, 'XAF') || `${value} FCFA`), 'fp-amount-option');
            option.type = 'button';
            option.onclick = () => { amount.value = String(value); amount.dispatchEvent(new Event('input')); [...quickAmounts.children].forEach(b => { b.style.background = b === option ? '#e6f5ec' : ''; b.style.borderColor = b === option ? '#008a2e' : ''; }); };
            quickAmounts.append(option);
        });
        if (direction === 'withdrawal') {
            root.style.maxWidth = '640px';
            form.style.cssText='display:grid;gap:12px';sandbox.style.cssText='background:#f5f7f6;border-radius:8px;padding:8px;text-align:center;font-size:12px;margin:0 0 10px';
            root.style.padding = '16px';
            const provider = element('div');
            provider.style.cssText = 'display:flex;align-items:center;gap:12px;background:white;border:1px solid #dce5df;border-radius:12px;padding:10px;margin:0;color:#173b2d';
            const providerText = element('div');
            providerText.append(element('strong', payoutLabel), element('p', 'Chad · FCFA'));
            const mark=element('span',payoutProvider === 'airtel_money' ? 'Airtel' : 'Moov');mark.style.cssText='background:#1457a4;color:white;border-radius:8px;padding:12px 8px;font-weight:700;font-size:12px';providerText.style.flex='1';providerText.lastChild.style.cssText='margin:3px 0;font-size:12px';const check=element('span','✓');check.style.color='#008a2e';provider.append(mark,providerText,check);
            form.prepend(provider);
            phone.style.cssText = 'font-size:18px;min-height:48px;border-radius:12px';
            phone.placeholder = '+235 XX XX XX XX';
            amount.placeholder = '0';
            amount.style.cssText = 'font-size:28px;font-weight:700;text-align:start;min-height:58px;border-radius:12px;color:#008a2e';
            quickAmounts.style.cssText = 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:0';
            [...quickAmounts.children].forEach(b => { b.style.cssText = 'min-height:40px;padding:5px;font-size:12px;border-radius:8px;white-space:normal'; });
            recipientName.style.cssText = 'min-height:44px;border-radius:10px';phone.style.minHeight='44px';amount.style.minHeight='52px';[...quickAmounts.children].forEach((b,i)=>b.textContent=[1000,2500,5000,10000][i].toLocaleString());
        }
        form.append(quickAmounts);
        const submit = element('button', translateText('Review payment'), 'fp-native-primary');
        submit.type = 'submit';
        const cancel = element('button', translateText('Cancel'), 'fp-native-secondary');
        styleSecondary(cancel); cancel.type = 'button';
        cancel.hidden = true;
        form.append(status, submit, cancel);
        root.append(form);
        let depositStage = 0;
        const chooser = element('section');
        const stepButton = (label, action, secondary = false) => {
            const b = element('button', translateText(label), secondary ? 'fp-native-secondary' : 'fp-native-primary');
            b.type = 'button'; if (secondary) styleSecondary(b); b.onclick = action; return b;
        };
        const phoneLabel = phone.parentElement, amountLabel = amount.parentElement;
        const testHelp = element('p', translateText('For sandbox testing, enter the full +235 number with eight digits after the country code.'));
        testHelp.style.cssText = 'font-size:14px;color:#526c60;line-height:1.5';
        const normalizeFundingPhone = () => { const raw = phone.value.replace(/[\s().-]/g,''); return /^\d{8}$/.test(raw) ? '+235'+raw : /^235\d{8}$/.test(raw) ? '+'+raw : raw; };
        const fundingNext = stepButton('Continue', () => {
            phone.value = normalizeFundingPhone();
            if (!/^\+235\d{8}$/.test(phone.value)) {
                setStatus('Enter eight digits after +235. Check for missing digits.', 'error'); phone.focus(); return;
            }
            setStatus(''); depositPage(2);
        });
        const previous = stepButton('Back', () => depositPage(depositStage - 1), true);
        const depositPage = stage => {
            depositStage = stage;
            heading.textContent = translateText(['Add Money','Funding phone number','Enter amount'][stage]);
            chooser.style.display = stage === 0 ? 'grid' : 'none';
            form.style.display = stage === 0 ? 'none' : '';
            phoneLabel.style.display = testHelp.style.display = stage === 1 ? '' : 'none';
            amountLabel.style.display = quickAmounts.style.display = submit.style.display = stage === 2 ? '' : 'none';
            fundingNext.style.display = stage === 1 ? '' : 'none';
            previous.style.display = stage === 0 ? 'none' : '';
            root.append(status);
            root.scrollIntoView({block:'start'});
        };
        if (direction === 'deposit') {
            chooser.style.cssText = 'display:grid;gap:16px;padding:16px 0';
            chooser.append(element('p', translateText('Choose how to fund your FAMIPAY wallet.')));
            const methodRow = (name, description, iconName, action) => {
                const b = element('button'); b.type = 'button';
                b.style.cssText = 'display:flex;align-items:center;gap:14px;text-align:start;width:100%;padding:16px;border:1px solid #dce7e0;border-radius:18px;background:white;color:#173b2d';
                const icon = element('span'); icon.style.cssText = 'display:grid;place-items:center;width:46px;height:46px;flex-shrink:0;border-radius:14px;background:#e6f5ec;color:#008a2e';
                const graphic = dashboardServiceIcon(iconName); if (graphic) icon.append(graphic); else icon.textContent = '＋';
                const labels = element('span'); labels.style.cssText = 'display:grid;gap:5px;flex:1';
                const title = element('strong', translateText(name)); title.style.fontSize = '16px';
                const detail = element('small', translateText(description)); detail.style.color = '#65766e';
                labels.append(title,detail); b.append(icon,labels,element('span', action ? '›' : ''));
                if (action) b.onclick = action; else { b.disabled = true; b.style.opacity = '.65'; }
                chooser.append(b);
            };
            methodRow('Moov Money','Deposit from a mobile money wallet','mobile-money',() => depositPage(1));
            methodRow('Airtel Money','Coming soon','mobile-money');
            methodRow('Bank transfer','Coming soon','bank-transfer');
            methodRow('Debit or credit card','Coming soon','cards');
            root.insertBefore(chooser, form);
            form.insertBefore(testHelp, amountLabel);
            form.append(fundingNext, previous);
            depositPage(0);
        }

        container.append(root);

        let submissionKey = null;
        let payment = null;
        let busy = false;
        let pollCount = 0;
        let pollTimer = null;
        const changed = () => { if (!payment && !busy) submissionKey = null; };
        [phone, recipientName, amount].filter(Boolean).forEach(input => input.addEventListener('input', changed));
        const money = value => window.i18n?.formatCurrency(Number(value), 'XAF') || `${Number(value).toLocaleString()} FCFA`;
        const setStatus = (message, kind = 'info') => {
            status.textContent = translateText(message);
            status.dataset.kind = kind;
        };
        const makeKey = () => {
            if (window.crypto?.randomUUID) return window.crypto.randomUUID();
            const bytes = new Uint8Array(16);
            window.crypto.getRandomValues(bytes);
            bytes[6] = (bytes[6] & 15) | 64;
            bytes[8] = (bytes[8] & 63) | 128;
            const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
            return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
        };
        const displayPayment = current => {
            payment = current;
            const labels = {
                initiated: 'Awaiting authorization',
                authorized: 'Awaiting authorization',
                pending: 'Payment pending',
                processing: 'Payment processing',
                requires_otp: 'Complete authorization on your phone',
                successful: 'Payment successful',
                failed: 'Payment failed',
                expired: 'Payment expired',
                cancelled: 'Payment cancelled',
                reversed: 'Payment reversed',
                reconciliation_required: 'Payment status is being reconciled',
            };
            root.querySelectorAll('.fp-payment-review, .fp-payment-status-card').forEach(node => node.remove());
            const panel = element('section', null, 'fp-payment-status-card fp-native-card');
            const symbol = element('div', current.status === 'successful' ? '✓' : ['failed','expired','cancelled','reversed'].includes(current.status) ? '×' : '…'); symbol.style.cssText = 'margin:24px auto;width:76px;height:76px;display:grid;place-items:center;border-radius:50%;background:#e6f5ec;color:#008a2e;font-size:42px'; panel.append(symbol); panel.style.textAlign = 'center';
            panel.append(element('h3', translateText(labels[current.status] || 'Payment status unavailable')));
            panel.append(element('p', `${translateText('Reference')}: ${current.client_reference || current.id}`));
            panel.append(element('p', `${money(current.amount)} ${current.direction === 'deposit' ? translateText('requested') : translateText('withdrawal')}`));
            panel.append(element('p', translateText('Sandbox transaction')));
            if (current.status === 'successful') panel.dataset.kind = 'success';
            if (['failed', 'expired', 'cancelled'].includes(current.status)) panel.dataset.kind = 'error';
            if (current.status === 'reconciliation_required') panel.append(element('p', translateText('Do not repeat this payment while the provider confirms its status.')));
            if (['successful', 'failed', 'expired', 'cancelled', 'reversed'].includes(current.status)) {
                cancel.hidden = true;
                const history = element('button', translateText('View transaction history'), 'fp-native-primary');
                history.type = 'button';
                history.onclick = () => navigate('transaction-history');
                panel.append(history);
                window.dispatchEvent(new Event('famipay-wallet-updated'));
            }
            const done = element('button', translateText('Back to Home'), 'fp-native-primary');
            done.type='button'; done.onclick=()=>{stopPolling();navigate('home');};
            panel.append(done);
            showStep(labels[current.status] || 'Payment status unavailable', panel);
        };
        const poll = async () => {
            if (!payment || !root.isConnected || ['successful','failed','expired','cancelled','reversed'].includes(payment.status) || pollCount++ >= 30) return;
            try {
                const result = await window.Famina.api(`/payments/${encodeURIComponent(payment.id)}`, {method:'GET', background:true});
                if (!result?.payment) throw new Error('Invalid payment status');
                displayPayment(result.payment);
            } catch {
                if (root.isConnected) setStatus('Payment status could not be refreshed yet. Do not start another payment.', 'warning');
            }
            if (payment && ['pending', 'processing', 'requires_otp', 'reconciliation_required'].includes(payment.status) && root.isConnected) {
                pollTimer = setTimeout(poll, 5000);
            }
        };
        const stopPolling = () => { if (pollTimer) clearTimeout(pollTimer); };
        const confirm = async quote => {
            const panel = element('section', null, 'fp-payment-review fp-native-card');
            panel.append(element('h3', translateText('Confirm sandbox payment')));
            panel.append(element('p', `${translateText('Amount')}: ${money(quote.amount)}`));
            panel.append(element('p', `${translateText('Fee')}: ${money(quote.fee)}`));
            if (direction === 'deposit') panel.append(element('p', `${translateText('Wallet credit')}: ${money(quote.wallet_credit)}`));
            else panel.append(element('p', `${translateText('Total debit')}: ${money(quote.total_debit)}`));
            panel.append(element('p', translateText(payoutLabel + ' Chad · Sandbox')));
            const pin = document.createElement('input');
            pin.type = 'password';
            pin.inputMode = 'numeric';
            pin.autocomplete = 'off';
            pin.maxLength = 6;
            pin.dir = 'ltr';
            pin.style.cssText = 'box-sizing:border-box;width:100%;min-height:58px;border:1px solid #c9ddd0;border-radius:14px;padding:14px;text-align:center;font-size:20px;background:#fff;color:#173b2d;';
            pin.addEventListener('input',()=>{pin.value=pin.value.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=1776?1776:1632))).replace(/[^0-9]/g,'').slice(0,6);});
            pin.placeholder = translateText('Six-digit payment PIN');
            pin.setAttribute('aria-label', pin.placeholder);
            pin.style.display = 'none';
            panel.append(pin);
            const authorize = element('button', translateText('Authorize payment'), 'fp-native-primary');
            authorize.type = 'button';
            const back = styleSecondary(element('button', translateText('Back'), 'fp-native-secondary'));
            back.type = 'button';
            authorize.style.display = 'none';
            const next = element('button', translateText('Continue'), 'fp-native-primary');
            next.type = 'button';
            next.onclick = () => { heading.textContent = translateText('Authorize payment'); [...panel.children].forEach(n => { n.style.display = n === pin || n === authorize || n === back ? '' : 'none'; }); pin.focus(); };
            panel.append(next, authorize, back);
            showStep('Review payment', panel);
            cancel.hidden = false;
            cancel.onclick = () => {
                payment = null;
                submissionKey = null;
                showForm();
                cancel.hidden = true;
                submit.disabled = false;
                setStatus('Payment was not authorized.');
            };
            back.onclick = cancel.onclick;
            authorize.onclick = async () => {
                if (busy || !/^\d{6}$/.test(pin.value)) {
                    setStatus('Enter your six-digit payment PIN.', 'error');
                    pin.focus();
                    return;
                }
                busy = true;
                authorize.disabled = true;
                back.disabled = true;
                cancel.hidden = true;
                setStatus('Authorizing payment…');
                const paymentPin = pin.value;
                pin.value = '';
                const closeProcessing=openPaymentProcessing(money(quote.amount));
                try {
                    const result = await window.Famina.api(`/payments/${encodeURIComponent(quote.id)}/authorize`, {
                        method: 'POST',
                        body: {payment_pin: paymentPin, ...(recipientName ? {recipient_name:recipientName.value.trim()} : {})},
                    });
                    if (!result?.payment) throw new Error('Payment status is unavailable.');
                    displayPayment(result.payment);
                    setStatus('Payment status received from the server.', 'success');
                    pollCount = 0;
                    if (['pending', 'processing', 'requires_otp', 'reconciliation_required'].includes(result.payment.status)) {
                        pollTimer = setTimeout(poll, 3000);
                    }
                } catch (error) {
                    try {
                        const recovered = await window.Famina.api('/payments/'+encodeURIComponent(quote.id),{method:'GET',background:true});
                        if (!recovered?.payment) throw Error('Missing payment status');
                        if (recovered.payment.status === 'initiated') {
                            setStatus(error?.message || 'Authorization was not completed.', 'error');
                            authorize.disabled = false; back.disabled = false;
                        } else {
                            displayPayment(recovered.payment); setStatus('');
                            pollCount=0; pollTimer=setTimeout(poll,3000);
                        }
                    } catch {
                        displayPayment({...payment,id:quote.id,status:'reconciliation_required'});
                        setStatus('Payment status could not be refreshed yet. Do not start another payment.','warning');
                        pollCount=0; pollTimer=setTimeout(poll,3000);
                    }
                } finally {
                    closeProcessing();
                    busy = false;
                }
            };
        };
        let providerEnabled = false;
        submit.disabled = true;
        window.Famina.api('/config', {method:'GET', background:true}).then(config => {
            providerEnabled = config?.payments?.some(item => item.id === payoutProvider && item.enabled && item.sandbox) === true;
        }).catch(() => { providerEnabled = false; }).finally(() => { submit.disabled = false; });
        const previewWithdrawal = parsedAmount => {
            const panel = element('section', null, 'fp-payment-review fp-native-card');
            panel.append(element('p', translateText('Recipient phone number') + ': ' + phone.value));
            panel.append(element('p', translateText('Recipient name') + ': ' + recipientName.value.trim()));
            panel.append(element('p', translateText('Withdrawal amount') + ': ' + money(parsedAmount)));
            panel.append(element('p', translateText('Withdrawal fee') + ': ' + translateText('Not available')));
            panel.append(element('p', translateText('Total debit') + ': ' + translateText('Not available')));
            panel.append(element('p', translateText(payoutLabel + ' sandbox is not enabled for this account.')));
            const back = styleSecondary(element('button', translateText('Back'), 'fp-native-secondary'));
            back.type = 'button'; back.onclick = () => { showForm(); setStatus(''); };
            panel.append(back);
            setStatus('');
            showStep('Review payment', panel);
        };

        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (busy || submit.disabled) return;
            phone.value = normalizeFundingPhone();
            const parsedAmount = Number(amount.value);
            if (!/^\+?235\d{8}$/.test(phone.value.replace(/[\s().-]/g, '')) ||
                !Number.isSafeInteger(parsedAmount) || parsedAmount < 100 || parsedAmount > 1000000 ||
                (recipientName && recipientName.value.trim().length < 2)) {
                setStatus('Enter a valid Chad phone number, recipient name and amount.', 'error');
                return;
            }
            if (!providerEnabled) { previewWithdrawal(parsedAmount); return; }
            busy = true;
            submit.disabled = true;
            submissionKey ||= makeKey();
            setStatus('Getting a secure payment quote…');
            try {
                const result = await window.Famina.api('/payments/' + payoutProvider, {
                    method: 'POST',
                    headers: {'Idempotency-Key':submissionKey},
                    body: {
                        direction,
                        phone: phone.value,
                        amount: parsedAmount,
                        ...(recipientName ? {recipient_name:recipientName.value.trim()} : {}),
                    },
                });
                if (!result?.payment || result.sandbox !== true) throw new Error('Sandbox quote is unavailable.');
                payment = result.payment;
                setStatus('');
                await confirm({...result.quote, id:result.payment.id});
            } catch (error) {
                submit.disabled = false;
                setStatus(error?.message || 'Payment quote could not be created.', 'error');
            } finally {
                busy = false;
            }
        });
        container.addEventListener('DOMNodeRemoved', stopPolling, {once:true});
    }

    function renderWalletStatus(container) {
        const card = element('section', null, 'fp-native-card');
        card.append(element('h2', translateText('Wallet')));
        const balance = element('p', translateText('Loading sandbox balance…'));
        const note = element('p', translateText('Sandbox balance is isolated and cannot be withdrawn as real money.'));
        card.append(balance, note);
        const actions = element('div', null, 'fp-wallet-actions');
        [['Add Money','add-money'],['Withdraw','withdraw'],['Transaction History','transaction-history']].forEach(([label, destination]) => {
            const button = element('button', translateText(label), 'fp-native-primary');
            button.type = 'button';
            button.onclick = () => navigate(destination);
            actions.append(button);
        });
        card.append(actions);
        container.append(card);
        if (!window.Famina?.api) {
            balance.textContent = translateText('Wallet service is unavailable.');
            return;
        }
        window.Famina.api('/wallet', {method:'GET', background:true}).then(wallet => {
            if (!card.isConnected) return;
            if (wallet?.sandbox !== true || !Number.isSafeInteger(Number(wallet.available))) throw new Error('Invalid wallet response');
            balance.textContent = `${translateText('Sandbox available')}: ${window.i18n?.formatCurrency(Number(wallet.available), wallet.currency || 'XAF') || `${Number(wallet.available).toLocaleString()} FCFA`}`;
        }).catch(() => {
            if (card.isConnected) balance.textContent = translateText('Sandbox balance is unavailable. Try again.');
        });
    }

    async function fetchNotificationItems(options = {}) {
        let timer;
        try {
            const query = new URLSearchParams({limit:String(options.limit || 30),offset:String(options.offset || 0)});
            if(options.category)query.set('category',options.category);
            if(options.read)query.set('read',options.read);
            const response=await Promise.race([Promise.resolve().then(async()=>{await window.Famina?.ready;if(!window.Famina?.api)throw Error('Unavailable');return window.Famina.api('/notifications?'+query.toString(),{background:true});}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Timeout')),12000);})]);
            const items=Array.isArray(response)?response:response?.notifications;
            if(!Array.isArray(items))throw Error('Invalid notification response');
            return items;
        } finally {clearTimeout(timer);}
    }
    function renderNotifications(container, header) {
        const root=element('section',null,'fp-notifications-redesign');
        container.append(root);
        let activeTab='Transactions'; const group=item=>item.category==='transaction'&&!/^card_/.test(item.event_type||'')?'Transactions':/^(card_|cardholder_|kyc_|verification_|order_)/.test(item.event_type||'')||item.category==='support'?'Services':'Activities';
        let items=[], offset=0, selecting=false, selected=new Set(), busy=false, hasMore=false;
        const api=async(path,options={})=>{await window.Famina.ready;return window.Famina.api(path,{background:true,...options});};
        const button=(label,fn)=>{const b=element('button',translateText(label),'fp-notif-text-action');b.type='button';b.onclick=fn;return b;};
        const report=()=>window.FaminaNotifications?.show(translateText('Notifications could not be updated.'),'error');
        const mutate=async(fn)=>{if(busy)return;busy=true;try{await fn();selected.clear();selecting=false;}catch(_){report();}finally{busy=false;await load(true);loadUnreadNotifications();}};
        const remove=ids=>mutate(async()=>{for(const id of ids)await api('/notifications/'+encodeURIComponent(id),{method:'DELETE'});});
        const confirmDelete=(ids,all=false)=>{if(!window.confirm(translateText(all?'Delete all notifications? This cannot be undone.':'Delete these notifications?')))return;if(all)mutate(()=>api('/notifications',{method:'DELETE'}));else remove(ids);};
        const more=element('button',null,'fp-service-history');
        more.type='button';more.setAttribute('aria-label',translateText('More actions'));more.setAttribute('aria-expanded','false');
        more.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';
        const host=header||element('div',null,'fp-notif-toolbar');
        if(!header)container.insertBefore(host,root);
        host.style.position='relative';host.style.zIndex='5';
        const old=host.querySelector('.fp-service-history');if(old)old.replaceWith(more);else host.append(more);
        let menu=null;
        const close=()=>{menu?.remove();menu=null;more.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
        const outside=e=>{if(!menu?.contains(e.target)&&!more.contains(e.target))close();};
        const escape=e=>{if(e.key==='Escape'){close();more.focus();}};
        more.onclick=()=>{if(menu){close();return;}menu=element('div',null,'fp-notif-menu');menu.style.cssText='position:absolute;inset-inline-end:12px;top:100%;width:230px;z-index:20;background:white;box-shadow:0 6px 24px #0002;border-radius:12px;padding:8px;';const add=(label,fn,danger=false)=>{const b=button(label,()=>{close();fn();});b.className='fp-notif-menu-action'+(danger?' is-danger':'');menu.append(b);};add('Mark all as read',()=>mutate(()=>api('/notifications/read-all',{method:'POST'})));add('Select notifications',()=>{selecting=true;selected.clear();paint();});add('Delete all notifications',()=>confirmDelete([],true),true);host.append(menu);more.setAttribute('aria-expanded','true');document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);};
        function paint(){
            if(!root.isConnected)return;
            root.replaceChildren();root.style.padding='12px';root.style.background='#f5f8f6';
            const tabs=element('div');tabs.style.cssText='display:flex;gap:6px;margin-bottom:12px';for(const name of ['Transactions','Services','Activities']){const b=button(name,()=>{activeTab=name;paint();});b.style.cssText='flex:1;min-width:0;border:0;border-radius:24px;padding:6px 2px;font-size:12px;background:'+(activeTab===name?'#def3e8':'#ededf0')+';color:'+(activeTab===name?'#008a2e':'#555');if(items.some(t=>group(t)===name&&t.read_at==null)){const dot=element('span',' •');dot.style.color='#dc3545';b.append(dot);}tabs.append(b);}root.append(tabs);
            if(selecting){const bar=element('div',null,'fp-notif-bulk-bar');bar.append(element('span',String(selected.size)+' '+translateText('selected')),button('Select all',()=>{items.forEach(i=>selected.add(i.id));paint();}),button('Cancel',()=>{selecting=false;selected.clear();paint();}));root.append(bar);}
            for(const item of items.filter(t=>group(t)===activeTab)){
                const unread=item.read_at==null;
                const card=element('article',null,'fp-notif-card'+(unread?' is-unread':''));
                card.style.cssText='display:block;padding:12px;margin:0 0 12px;border:0;border-radius:12px;background:#fff;min-height:0;';
                if(selecting){const check=element('input');check.type='checkbox';check.checked=selected.has(item.id);check.setAttribute('aria-label',translateText('Select notification'));check.onchange=()=>{check.checked?selected.add(item.id):selected.delete(item.id);paint();};card.append(check);}
                const glyph=element('div',null,'fp-notif-card-icon');glyph.style.cssText='width:36px;height:36px;flex:0 0 36px;';glyph.append(svgIcon(({security:'shield',account:'user',transaction:'wallet',support:'help'})[item.category]||'bell'));
                const body=element('div',null,'fp-notif-card-body');body.style.flex='1';
                const cardMessages={
                  card_issued:['Your virtual card is ready.','Votre carte virtuelle est prête.','بطاقتك الافتراضية جاهزة.'],
                  card_pending:['Your virtual card request is pending.','Votre demande de carte virtuelle est en attente.','طلب بطاقتك الافتراضية قيد الانتظار.'],
                  cardholder_verified:['Your identity was verified by the card issuer.','Votre identité a été vérifiée par l’émetteur de la carte.','تم التحقق من هويتك من جهة إصدار البطاقة.'],
                  cardholder_rejected:['The card issuer could not verify your identity.','L’émetteur de la carte n’a pas pu vérifier votre identité.','تعذّر على جهة إصدار البطاقة التحقق من هويتك.'],
                  cardholder_pending:['Your card identity review is pending.','La vérification de votre identité par l’émetteur est en attente.','التحقق من هويتك لدى جهة إصدار البطاقة قيد الانتظار.'],
                  identity_update_requested:['Your KYC needs correction. Edit the requested information and resubmit.','Votre dossier KYC doit être corrigé. Modifiez les informations demandées et soumettez-les à nouveau.','تحتاج بيانات التحقق إلى تصحيح. عدّل المعلومات المطلوبة وأعد إرسالها.'],
                  card_failed:['Your virtual card request was unsuccessful.','Votre demande de carte virtuelle a échoué.','لم ينجح طلب بطاقتك الافتراضية.'],
                  card_terminated:['Your virtual card has been closed.','Votre carte virtuelle a été clôturée.','تم إغلاق بطاقتك الافتراضية.'],
                  card_frozen:['Your virtual card has been frozen.','Votre carte virtuelle a été bloquée.','تم تجميد بطاقتك الافتراضية.'],
                  card_unfrozen:['Your virtual card has been unfrozen.','Votre carte virtuelle a été débloquée.','تم إلغاء تجميد بطاقتك الافتراضية.'],
                  card_freeze_pending:['Your card freeze request is awaiting issuer confirmation.','La mise en blocage de la carte attend la confirmation de l’émetteur.','طلب تجميد البطاقة بانتظار تأكيد جهة الإصدار.'],
                  card_unfreeze_pending:['Your card unfreeze request is awaiting issuer confirmation.','La réactivation de la carte attend la confirmation de l’émetteur.','طلب إلغاء تجميد البطاقة بانتظار تأكيد جهة الإصدار.'],
                  card_funding_success:['Your virtual card funding succeeded.','Votre carte virtuelle a été rechargée.','تم شحن بطاقتك الافتراضية بنجاح.'],
                  card_funding_failed:['Your card funding failed. Any wallet reservation was released.','Le rechargement de la carte a échoué. Les fonds réservés ont été libérés.','فشل شحن البطاقة وتم تحرير المبلغ المحجوز من المحفظة.'],
                  card_funding_pending:['Your card funding is awaiting issuer confirmation.','Le rechargement attend la confirmation de l’émetteur.','شحن البطاقة بانتظار تأكيد جهة الإصدار.'],
                  card_transaction_pending:['A card transaction is awaiting issuer confirmation.','Une transaction par carte attend la confirmation de l’émetteur.','معاملة البطاقة بانتظار تأكيد جهة الإصدار.'],
                  card_withdrawal_success:['Your virtual card withdrawal succeeded.','Le retrait de votre carte virtuelle a réussi.','تم السحب من بطاقتك الافتراضية بنجاح.'],
                  card_withdrawal_failed:['Your card withdrawal failed.','Le retrait de la carte a échoué.','فشل السحب من البطاقة.'],
                  card_withdrawal_pending:['Your card withdrawal is awaiting issuer confirmation.','Le retrait attend la confirmation de l’émetteur.','السحب من البطاقة بانتظار تأكيد جهة الإصدار.'],
                  card_transaction:['A card transaction was confirmed by the issuer.','Une transaction par carte a été confirmée par l’émetteur.','أكدت جهة الإصدار معاملة البطاقة.'],
                  card_transaction_failed:['A card transaction was declined.','Une transaction par carte a été refusée.','رُفضت معاملة البطاقة.'],
                  card_authorization_declined:['A card payment authorization was declined.','Une autorisation de paiement par carte a été refusée.','رُفض طلب تفويض الدفع بالبطاقة.']
                };
                Object.assign(cardMessages,{
                  mobile_money_pending:['Your mobile money payment is pending.','Votre paiement mobile est en attente.','دفعتك عبر الهاتف قيد الانتظار.'],
                  mobile_money_processing:['Your mobile money payment is processing.','Votre paiement mobile est en cours.','تتم معالجة دفعتك.'],
                  mobile_money_requires_otp:['Your payment requires confirmation.','Votre paiement nécessite une confirmation.','تتطلب دفعتك التأكيد.'],
                  mobile_money_succeeded:['Your mobile money payment succeeded.','Votre paiement mobile a réussi.','تم الدفع بنجاح.'],
                  mobile_money_failed:['Your mobile money payment failed.','Votre paiement mobile a échoué.','فشلت دفعتك.'],
                  mobile_money_expired:['Your mobile money payment expired.','Votre paiement mobile a expiré.','انتهت صلاحية دفعتك.'],
                  mobile_money_cancelled:['Your mobile money payment was cancelled.','Votre paiement mobile a été annulé.','تم إلغاء دفعتك.'],
                  mobile_money_rejected:['Your mobile money payment was rejected.','Votre paiement mobile a été rejeté.','تم رفض دفعتك.'],
                  mobile_money_reconciliation_required:['Your payment is awaiting provider verification. Do not retry yet.','Votre paiement attend la vérification du prestataire. Ne réessayez pas encore.','دفعتك بانتظار التحقق من المزود. لا تعد المحاولة الآن.'],
                  card_request_unconfirmed:['Your card request could not be confirmed. Check your cards before retrying.','Votre demande de carte reste non confirmée. Vérifiez vos cartes avant de réessayer.','لم يتم تأكيد طلب البطاقة. تحقق من بطاقاتك قبل إعادة المحاولة.']
                });cardMessages.mobile_money_successful=cardMessages.mobile_money_succeeded;
                const messages=cardMessages[item.event_type],lang=(document.documentElement.lang||'en').split('-')[0];
                const fallback=messages?messages[lang==='fr'?1:lang==='ar'?2:0]:null;
                const params=item.params||{};let message=fallback||window.i18n?.t(item.translation_key||'',{...params,defaultValue:item.message||'Notification'})||item.message||'Notification';message=String(message).replace(/\{\{\s*(\w+)\s*\}\}/g,(_,key)=>params[key]==null?'':String(params[key]));if(item.event_type==='identity_update_requested'){if(params.requested_fields)message+=' '+translateText('Please correct: ') + String(params.requested_fields);if(params.correction_message)message+=' '+String(params.correction_message);}if(/\{\{|notifications\./.test(message)||!message.trim()||(/sandbox/i.test(message)&&params.amount==null))message=translateText('View your account update.');if(/sandbox/i.test(message))message=message.replace(/sandbox wallet/gi,'FAMIPAY test wallet').replace(/sandbox transfer/gi,'test transfer');const title=element('strong',translateText(item.event_type==='successful_login'?'New account login':group(item)==='Transactions'?'Transaction update':group(item)==='Services'?'Service update':'Account activity'),'fp-notif-card-title');title.style.fontSize='14px';if(item.event_type==='successful_login'&&params.device)message=[params.device,params.browser,params.os].filter(Boolean).join(' · ')+' — '+translateText('If this was not you, secure your account.');
                const meta=element('div',null,'fp-notif-card-meta');meta.style.fontSize='12px';if(item.created_at)meta.append(element('span',new Date(item.created_at).toLocaleString(document.documentElement.lang||'en')));if(item.category)meta.append(element('span',translateText(item.category)));const heading=element('div');heading.style.cssText='display:flex;align-items:center;gap:8px';heading.append(glyph,title);body.append(heading);const msg=element('p',message);msg.style.cssText='font-size:13px;color:#555;font-weight:400;margin:10px 0';body.append(msg);meta.style.cssText='display:flex;justify-content:space-between;align-items:center;border-top:1px solid #eee;padding-top:8px;font-size:11px;color:#999';const view=element('span',translateText('View')+' ›');view.style.color='#008a2e';meta.append(view);body.append(meta);if(item.event_type==='identity_update_requested'){const edit=button('Edit KYC Information',()=>navigate('settings-identity-verification'));edit.style.cssText='margin-top:10px;background:#008a2e;color:#fff;border:0;border-radius:9px;padding:10px 14px;font-weight:700';edit.addEventListener('click',event=>event.stopPropagation());body.append(edit);}card.append(body);
                if(unread){const dot=element('span');dot.style.cssText='width:7px;height:7px;border-radius:50%;background:#dc3545;display:inline-block;flex:0 0 7px;';dot.setAttribute('aria-label',translateText('Unread'));card.append(dot);}
                if(!selecting){card.tabIndex=0;card.setAttribute('role','button');card.onclick=async()=>{try{if(unread){await api('/notifications/'+encodeURIComponent(item.id)+'/read',{method:'PATCH'});item.read_at=new Date().toISOString();loadUnreadNotifications();paint();}const event=item.event_type||'';if(group(item)==='Transactions'){const result=await api('/transactions');const list=Array.isArray(result)?result:result.transactions||[];const ref=item.related_reference||params.reference;const tx=ref&&list.find(t=>[t.id,t.client_reference,t.reference].includes(ref));if(tx){root.replaceChildren();renderRealTransactions(root,null,tx.id);return;}navigate('transaction-history');}else if(event==='identity_update_requested'||/^cardholder_|^kyc_|^verification_/.test(event))navigate('settings-identity-verification');else if(/^card_/.test(event))navigate('my-cards');else if(/pin|fingerprint|biometric/.test(event))navigate('settings-payment-settings');else if(event==='successful_login')navigate('settings-login-activity');else if(item.category==='security')navigate('settings-security-center');else if(item.category==='support')navigate('help-center');else navigate('my-profile');}catch(_){report();}};card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click();}};}
                root.append(card);
            }
            if(!items.some(t=>group(t)===activeTab))root.append(element('div',translateText('No notifications'),'fp-empty-state'));
            if(hasMore)root.append(button('Load more',()=>load(false)));
            if(selecting){const bar=element('div',null,'fp-notif-bulk-bar');const read=button('Mark as read',()=>mutate(async()=>{for(const id of selected)await api('/notifications/'+encodeURIComponent(id)+'/read',{method:'PATCH'});}));const del=button('Delete selected',()=>confirmDelete([...selected]));read.disabled=del.disabled=!selected.size;del.style.color='#c43d3d';bar.append(read,del);root.append(bar);}
        }
        async function load(reset){if(busy)return;busy=true;try{const next=await fetchNotificationItems({limit:30,offset:reset?0:offset});if(!root.isConnected)return;items=reset?next:[...items,...next];offset=items.length;hasMore=next.length===30;paint();}catch(_){if(root.isConnected){if(!items.length)root.replaceChildren(element('div',translateText('Notifications could not be loaded.'),'fp-empty-state'));root.append(button('Try again',()=>load(reset)));}}finally{busy=false;}}
        load(true);
        const refreshTimer=setInterval(()=>{if(!root.isConnected){clearInterval(refreshTimer);return;}if(!document.hidden&&!selecting&&!busy&&offset<=30)load(true);},15000);
    }
    window.addEventListener('famina-signed-out',()=>{unreadCount=0;updateNotificationBadge();});
    window.addEventListener('famina-auth-updated',()=>{if(window.Famina?.user)loadUnreadNotifications();else{unreadCount=0;updateNotificationBadge();}});
    window.addEventListener('famina-notifications-updated',loadUnreadNotifications);
    window.addEventListener('famina-notifications-updated',loadUnreadNotifications);
    window.addEventListener('famina-wallet-updated',()=>refreshDashboardBalance());
    window.addEventListener('focus',loadUnreadNotifications);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadUnreadNotifications();});
    setInterval(()=>{if(!document.hidden)loadUnreadNotifications();},30000);
    setInterval(()=>{if(!document.hidden&&location.hash==='#home')refreshDashboardBalance();},15000);

    function renderOrders(container) {
        const shell = element('section', null, 'fp-orders-page');
        const heading = element('div', null, 'fp-orders-heading');
        heading.append(element('h1', translateText('My Orders')));
        const searchWrap = element('label', null, 'fp-orders-search');
        const searchIcon = svgIcon('search');
        const search = element('input');
        search.type = 'search';
        search.placeholder = translateText('Search orders');
        search.setAttribute('aria-label', translateText('Search orders'));
        searchWrap.append(searchIcon, search);
        heading.append(svgIcon('receipt'));
        const toolbar=element('div',null,'fp-orders-toolbar');
        const filter=element('button',null,'fp-orders-filter');
        filter.type='button';filter.setAttribute('aria-label',translateText('Filter orders'));
        filter.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/><path stroke="white" stroke-width="5" d="M9 6h1M15 12h1M8 18h1"/><path d="M9 4v4M15 10v4M8 16v4"/></svg>';
        toolbar.append(searchWrap,filter);
        const dialog=element('dialog',null,'fp-orders-dialog');
        let activeStatus='All orders',activePeriod='All time',loaded=false;
        const makeSelect=(label,values)=>{const wrap=element('label',translateText(label));const select=element('select');values.forEach(v=>{const opt=element('option',translateText(v));opt.value=v;select.append(opt);});wrap.append(select);dialog.append(wrap);return select;};
        const top=element('div',null,'fp-orders-dialog-top');const close=element('button','×');close.type='button';close.setAttribute('aria-label',translateText('Close'));close.onclick=()=>dialog.close();top.append(element('strong',translateText('Filter orders')),close);dialog.append(top);
        const statusSelect=makeSelect('Order status',['All orders','Pending','Processing','Completed','Failed','Cancelled']);
        const periodSelect=makeSelect('Date range',['All time','Today','Last 7 days','Last 30 days','This month']);
        const apply=element('button',translateText('Apply filters'),'fp-orders-apply');apply.type='button';
        const reset=element('button',translateText('Reset filters'),'fp-orders-reset');reset.type='button';
        dialog.append(apply,reset);
        filter.onclick=()=>{statusSelect.value=activeStatus;periodSelect.value=activePeriod;dialog.showModal();};
        const summary=element('div',null,'fp-orders-summary');summary.hidden=true;
        const updateFilters=()=>{const enabled=activeStatus!=='All orders'||activePeriod!=='All time';filter.classList.toggle('active',enabled);summary.hidden=!enabled;summary.textContent=enabled?translateText(activeStatus)+' · '+translateText(activePeriod):'';if(loaded)renderList();};
        apply.onclick=()=>{activeStatus=statusSelect.value;activePeriod=periodSelect.value;dialog.close();updateFilters();};
        reset.onclick=()=>{activeStatus='All orders';activePeriod='All time';dialog.close();updateFilters();};
        const list = element('div', null, 'fp-orders-list');
        shell.append(heading, toolbar, summary, list, dialog);
        container.append(shell);
        if (!window.Famina?.api) {
            list.append(element('div', translateText('Orders are unavailable.'), 'fp-orders-state'));
            return;
        }
        let orders = [];
        let selected = false;
        const formatDate = value => {
            if (!value) return '';
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, {dateStyle:'medium',timeStyle:'short'}).format(date);
        };
        const titleFor = order => order.reference || order.order_number || order.id || translateText('Order');
        const statusFor = order => String(order.status || 'pending').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
        const renderList = () => {
            list.replaceChildren();
            const term = search.value.trim().toLowerCase();
            const matchesFilter=order=>{
                const status=String(order.status||'pending').toLowerCase();
                const groups={Pending:['pending'],Processing:['processing','confirmed','preparing','shipped','in_transit','out_for_delivery'],Completed:['completed','delivered'],Failed:['failed'],Cancelled:['cancelled','canceled']};
                if(activeStatus!=='All orders'&&!groups[activeStatus]?.includes(status))return false;
                if(activePeriod==='All time')return true;
                const date=new Date(order.created_at),now=new Date(),start=new Date(now);
                start.setHours(0,0,0,0);
                if(activePeriod==='Last 7 days')start.setDate(start.getDate()-6);
                if(activePeriod==='Last 30 days')start.setDate(start.getDate()-29);
                if(activePeriod==='This month')start.setDate(1);
                return date>=start&&date<=now;
            };
            const filtered = orders.filter(matchesFilter).filter(order => [titleFor(order),order.status,order.id,order.tracking_id,order.service,order.delivery_address].filter(Boolean).join(' ').toLowerCase().includes(term));
            if (!filtered.length) {
                const empty=element('div',null,'fp-orders-empty');const art=element('div',null,'fp-orders-art');art.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="28" y="23" width="49" height="62" rx="7" fill="#cce9d9"/><path d="M19 14H69V80L61 75L53 80L44 75L36 80L27 75L19 80Z" fill="white" stroke="#008a2e" stroke-width="2.5"/><path d="M30 30H58 M30 41H58 M30 52H49" stroke="#008a2e" stroke-width="3" stroke-linecap="round"/><circle cx="72" cy="70" r="16" fill="#008a2e" stroke="white" stroke-width="3"/><path d="M65 70L70 75L79 65" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"/></svg>';empty.append(art,element('strong',translateText(orders.length||term||activeStatus!=='All orders'||activePeriod!=='All time'?'No matching orders':'No orders yet')),element('small',translateText('Your orders will appear here.')));list.append(empty);
                return;
            }
            filtered.forEach(order => {
                const card = element('button', null, 'fp-order-card');
                card.type = 'button';
                card.setAttribute('aria-label', translateText('View order details') + ' ' + titleFor(order));
                const top = element('div', null, 'fp-order-card-top');
                const copy = element('div', null, 'fp-order-copy');
                copy.append(element('strong', titleFor(order)), element('span', [order.service, (order.order_items || []).length ? (order.order_items.length + ' items') : ''].filter(Boolean).join(' · ') || ('#' + String(order.id).slice(0,8))));
                const arrow = element('span', null, 'fp-order-arrow'); arrow.append(svgIcon('chevron-right'));
                top.append(copy,arrow);
                const bottom = element('div', null, 'fp-order-card-bottom');
                const status = element('span', statusFor(order), 'fp-order-status');
                status.dataset.status = String(order.status || 'pending').toLowerCase();
                bottom.append(status,element('span', formatDate(order.created_at)));
                if (order.estimated_delivery_at || order.delivery_eta) bottom.append(element('span', translateText('Expected') + ': ' + formatDate(order.estimated_delivery_at || order.delivery_eta)));
                card.append(top,bottom);
                card.addEventListener('click',()=>loadDetails(order.id));
                list.append(card);
            });
        };
        const loadDetails = async id => {
            list.replaceChildren(element('div', translateText('Loading order details…'), 'fp-orders-state'));
            try {
                const order = await window.Famina.api('/orders/' + encodeURIComponent(id), {background:true});
                renderDetails(order);
            } catch (error) {
                list.replaceChildren();
                const state = element('div', translateText('Order details could not be loaded.'), 'fp-orders-state');
                const retry = element('button', translateText('Try again'), 'fp-orders-retry');
                retry.type='button'; retry.onclick=()=>loadDetails(id);
                list.append(state,retry);
            }
        };
        const renderDetails = order => {
            list.replaceChildren();
            const back = element('button', null, 'fp-orders-back');
            back.type='button'; back.append(svgIcon('arrow-left'),element('span',translateText('My Orders')));
            back.onclick=renderList;
            const card=element('section',null,'fp-order-detail');
            card.append(element('h2',titleFor(order)));
            const status=element('span',statusFor(order),'fp-order-status');
            status.dataset.status=String(order.status||'pending').toLowerCase();
            card.append(status);
            const fields=[
                [translateText('Tracking ID'),order.tracking_id || order.tracking_number || order.id],
                [translateText('Order date'),formatDate(order.created_at)],
                [translateText('Expected delivery'),formatDate(order.estimated_delivery_at || order.delivery_eta)],
                [translateText('Delivery address'),order.delivery_address || order.address?.address || order.address || ''],
                [translateText('Delivery time'),order.delivery_time || '']
            ].filter(x=>x[1]);
            fields.forEach(([label,value])=>{const row=element('div',null,'fp-order-detail-row');row.append(element('span',label),element('strong',String(value)));card.append(row);});
            const items=Array.isArray(order.order_items)?order.order_items:[];
            if(items.length){card.append(element('h3',translateText('Items')));items.forEach(item=>{const row=element('div',null,'fp-order-detail-row');row.append(element('span',item.product_name||item.name||translateText('Item')),element('strong',String(item.quantity||1)));card.append(row);});}
            const events=Array.isArray(order.order_events)?order.order_events:[];
            if(events.length){card.append(element('h3',translateText('Tracking history')));const history=element('div',null,'fp-order-history');events.forEach(event=>{const row=element('div',null,'fp-order-history-item');row.append(element('strong',String(event.status||event.event_type||translateText('Update')).replace(/_/g,' ')),element('span',formatDate(event.created_at)),event.note?element('p',event.note):element('span',''));history.append(row);});card.append(history);}
            list.append(back,card);
        };
        search.addEventListener('input',()=>{if(loaded)renderList();});
        list.append(element('div',translateText('Loading orders…'),'fp-orders-state'));
        window.Famina.api('/orders',{background:true}).then(items=>{orders=Array.isArray(items)?items:[];loaded=true;renderList();}).catch(()=>{
            list.replaceChildren();
            const state=element('div',translateText('Orders could not be loaded.'),'fp-orders-state');
            const retry=element('button',translateText('Try again'),'fp-orders-retry');
            retry.type='button';retry.onclick=()=>{list.replaceChildren(state);window.Famina.api('/orders',{background:true}).then(items=>{orders=Array.isArray(items)?items:[];loaded=true;renderList();}).catch(()=>{state.textContent=translateText('Orders could not be loaded.');});};
            list.append(state,retry);
        });
    }

    // Customer's primary tabs use a dedicated, compact mobile layout.
    function premiumTitle(container, title, subtitle) {
        const heading = element('div', null, 'fp-premium-heading');
        heading.append(element('h1', translateText(title)), element('p', translateText(subtitle)));
        container.append(heading);
    }

    function premiumAction(container, label, destination, symbol, subtitle = '') {
        if (!byId[destination]) return;
        const button = element('button', null, 'fp-premium-action');
        button.type = 'button';
        const icon = element('span', null, 'fp-premium-action-icon');
        if (iconPaths[symbol]) icon.append(svgIcon(symbol));
        else icon.textContent = symbol;
        const content = element('span', null, 'fp-premium-action-copy');
        content.append(element('strong', translateText(label)));
        if (subtitle) content.append(element('small', translateText(subtitle)));
        button.append(icon, content);
        button.onclick = () => navigate(destination);
        container.append(button);
    }

    function premiumService(container, id, label) {
        if (!byId[id]) return;
        const button = element('button', null, 'fp-premium-service');
        button.type = 'button';
        const symbol = element('span', null, 'fp-premium-service-icon');
        if (dashboardIconShapes[id] || id === 'mobile-data' || id === 'more') symbol.append(dashboardServiceIcon(id));
        else if (iconPaths[id]) symbol.append(svgIcon(id));
        else symbol.textContent = screenSymbols[id] || '•';
        button.append(symbol, element('span', translateText(label || byId[id].title)));
        applySolidServiceCard(button);
        button.onclick = () => navigate(id);
        container.append(button);
    }

    function renderCardsPage(page) {
        page.classList.add('fp-cards-redesign');
        const header = element('div',null,'fp-card-header');
        
        const createCard = element('button',translateText('Create new card'),'fp-card-create');
        createCard.type='button'; createCard.onclick=()=>showDetail('apply');
        header.append(createCard);
        createCard.textContent=translateText('New card');
        let promoTimer;
        const theme=element('style',`
          .fp-cards-redesign .fp-card-header:not([hidden]){display:flex!important;justify-content:flex-end!important;align-items:center!important}
          .fp-cards-redesign .fp-card-body .fp-card-toolbar{justify-content:center!important}
          .fp-cards-redesign .fp-owned-card-rail{max-width:340px!important;margin-inline:auto!important}
          .fp-cards-redesign .fp-owned-card-rail>.fp-card-preview.fp-realistic-card{height:auto!important;min-height:0!important;aspect-ratio:1.66!important;border-radius:19px!important;padding:16px!important;display:flex!important;flex-direction:column!important;justify-content:space-between!important;color:white!important}
          .fp-cards-redesign .fp-owned-card-rail .fp-card-number{font-size:13px!important;letter-spacing:1px!important;white-space:nowrap!important;margin:0!important}
          .fp-cards-redesign .fp-owned-card-rail .fp-realistic-holder strong{font-size:10px!important}
          .fp-cards-redesign .fp-owned-card-rail .fp-card-preview-bottom{gap:5px!important}
          .fp-cards-redesign .fp-card-body>.fp-card-status{justify-content:center!important;text-align:center!important;gap:10px!important;border:0!important}
          .fp-cards-redesign .fp-card-status .fp-card-amount-line{justify-content:center!important}
          .fp-cards-redesign .fp-card-body .fp-card-status strong{font-size:32px!important}

          .fp-cards-redesign .fp-card-tabs{display:flex!important;width:auto!important;gap:6px!important;margin:0!important}
          .fp-cards-redesign .fp-card-tabs .fp-card-tab{width:68px!important;min-width:0!important;height:36px!important;min-height:0!important;padding:5px 10px!important;border-radius:20px!important}
          .fp-cards-redesign .fp-card-tab svg,.fp-cards-redesign .fp-card-tab img{max-width:42px!important;max-height:22px!important}
          .fp-cards-redesign .fp-card-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0 14px}
          .fp-cards-redesign .fp-card-create,.fp-cards-redesign .fp-card-help,.fp-cards-redesign .fp-balance-eye{width:auto!important;min-width:0!important;min-height:36px!important;padding:6px 10px!important;background:transparent!important;color:#008a2e!important;border:0!important;box-shadow:none!important;font-size:13px!important}
          .fp-cards-redesign .fp-card-status{display:flex!important;align-items:center;justify-content:space-between;gap:10px;border:1px solid #e0e9e4;border-radius:14px;padding:14px!important;margin:12px 0!important}
          .fp-cards-redesign .fp-card-status strong{font-size:25px;color:#173d30;display:block}
          .fp-cards-redesign .fp-card-services{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:16px 8px!important;border:1px solid #e0e9e4!important;padding:16px 8px!important;border-radius:16px!important}
          .fp-cards-redesign .fp-card-service{background:#fff!important;border:0!important;box-shadow:none!important;min-width:0!important;color:#173d30!important;font-size:12px!important}
          .fp-cards-redesign .fp-card-service-icon{background:#e3f5ed!important;border:0!important;color:#008a2e!important;width:44px!important;height:44px!important}
          .fp-cards-redesign .fp-promo{margin:16px 0;overflow:hidden;border-radius:14px;background:#e2f5eb}
          .fp-cards-redesign .fp-promo-slide{display:flex;align-items:stretch;min-height:138px}
          .fp-cards-redesign .fp-promo-copy{flex:1;min-width:0;padding:14px;color:#008a2e}
          .fp-cards-redesign .fp-promo-copy strong{font-size:17px;line-height:1.2;display:block}
          .fp-cards-redesign .fp-promo-copy p{font-size:12px;line-height:1.4;margin:7px 0}
          .fp-cards-redesign .fp-promo-photo{width:40%;object-fit:cover;background:#cce6db}
          .fp-cards-redesign .fp-promo-dots{display:flex;justify-content:center;gap:6px;padding:7px}
          .fp-cards-redesign .fp-promo-dots button{width:24px!important;height:24px!important;min-height:0!important;padding:0!important;border:0!important;background:transparent!important;display:grid;place-items:center}
          .fp-cards-redesign .fp-promo-dots button:after{content:'';width:7px;height:7px;border-radius:50%;background:#b6d9ca}
          .fp-cards-redesign .fp-promo-dots button[aria-current=true]:after{background:#008a2e}
        `);page.append(theme);
        const compact=element('style',`
          .fp-cards-redesign:has(.fp-card-toolbar){padding-top:4px!important}
          .fp-cards-redesign .fp-card-header{margin-top:0!important;padding-top:0!important;padding-bottom:4px!important;min-height:40px!important}
          .fp-cards-redesign .fp-card-heading h1{margin:0!important;font-size:26px!important;line-height:1.2!important}
          .fp-cards-redesign .fp-card-body:has(.fp-card-toolbar){gap:10px!important}
          .fp-cards-redesign .fp-card-body>.fp-card-status,.fp-cards-redesign .fp-card-body>.fp-card-services{box-sizing:border-box!important;width:100vw!important;max-width:100vw!important;position:relative!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;margin:8px 0!important;border-radius:0!important;border-left:0!important;border-right:0!important}
          .fp-cards-redesign .fp-card-body>.fp-card-services{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;grid-auto-flow:row!important;gap:14px 4px!important;padding:14px 4px!important}
          .fp-cards-redesign .fp-card-services>.fp-card-service{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;width:100%!important;max-width:none!important;min-width:0!important;min-height:72px!important;padding:4px 2px!important;gap:6px!important}
          .fp-cards-redesign .fp-card-service>span:last-child{white-space:normal!important;overflow-wrap:normal!important;word-break:normal!important;text-align:center!important;font-size:12px!important}
          .fp-cards-redesign .fp-card-service>.fp-card-service-icon{display:grid!important;place-items:center!important;background:#e3f5ed!important;color:#008a2e!important;border-radius:50%!important;width:44px!important;height:44px!important}
          .fp-cards-redesign .fp-card-status{min-height:76px!important;padding:10px 16px!important}
          .fp-cards-redesign .fp-card-loading{position:relative;display:grid;place-items:center;width:36px;height:36px}
          .fp-cards-redesign .fp-card-loading:before{content:'';position:absolute;inset:0;border:3px solid #dceee5;border-top-color:#008a2e;border-radius:50%;animation:fpCardLoading .8s linear infinite}
          .fp-cards-redesign .fp-card-loading img{width:22px;height:22px}
          @keyframes fpCardLoading{to{transform:rotate(360deg)}}
          @media(prefers-reduced-motion:reduce){.fp-cards-redesign .fp-card-loading:before{animation:none}}
          .fp-cards-redesign .fp-promo{margin:8px 0!important;border-radius:10px!important}
          .fp-cards-redesign .fp-promo-slide{height:88px!important;min-height:0!important;display:block!important}
          .fp-cards-redesign .fp-promo-slide a{display:block;width:100%;height:100%}
          .fp-cards-redesign .fp-promo-photo{display:block;width:100%!important;height:100%!important;object-fit:cover!important}
          .fp-cards-redesign .fp-promo-dots{padding:0!important}
          .fp-cards-redesign .fp-card-header{position:sticky!important;top:0!important;z-index:20;background:#fff!important;min-height:54px!important;padding:8px 18px!important}
          .fp-cards-redesign .fp-owned-card-rail{display:flex;position:relative;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;gap:12px;width:100%;min-width:0}
          .fp-cards-redesign .fp-owned-card-rail::-webkit-scrollbar{display:none}
          .fp-cards-redesign .fp-owned-card-rail>.fp-card-preview{flex:0 0 100%;width:100%!important;min-width:0!important;height:180px!important;min-height:180px!important;aspect-ratio:auto!important;scroll-snap-align:start;margin:0!important}
          .fp-cards-redesign .fp-owned-card-dots{display:flex;justify-content:center;gap:6px}
          .fp-cards-redesign .fp-owned-card-dots button{width:7px!important;height:7px!important;min-height:0!important;padding:0!important;border:0!important;border-radius:8px;background:#cedbd4}
          .fp-cards-redesign .fp-owned-card-dots button[aria-current=true]{width:18px!important;background:#008a2e}
          .fp-cards-redesign .fp-card-amount-line{display:flex;align-items:center;gap:5px}
          .fp-cards-redesign .fp-clean-card-offer{background:transparent!important;padding:0!important;margin:6px 0!important}
          .fp-cards-redesign .fp-clean-card-offer button{width:100%;min-height:44px;border-radius:10px;background:#008a2e;color:white;border:0}
          .fp-cards-redesign .fp-promo-slide{height:48px!important}
          .fp-cards-redesign .fp-promo-dots{display:none!important}
         
          .fp-cards-redesign .fp-card-header .fp-card-toolbar{width:100%!important;justify-content:space-between!important;margin:0!important}
          .fp-cards-redesign .fp-card-body>.fp-card-status{flex-direction:column!important;width:100%!important;left:auto!important;transform:none!important;border:0!important;gap:4px!important}
          .fp-cards-redesign .fp-card-status>div>div:first-child{justify-content:center!important}
          .fp-cards-redesign .fp-card-body>.fp-card-services{display:flex!important;overflow-x:auto!important;scroll-snap-type:x mandatory;scrollbar-width:none;width:100%!important;left:auto!important;transform:none!important;border:0!important;border-radius:20px!important;gap:0!important;padding:14px 0!important}
          .fp-cards-redesign .fp-card-services>.fp-card-service{flex:0 0 33.333333%!important;scroll-snap-align:start;min-width:0!important}
          .fp-cards-redesign .fp-card-services::-webkit-scrollbar{display:none}
          .fp-action-pages{display:flex;justify-content:center;gap:6px}
          .fp-action-pages button{width:14px!important;height:4px!important;min-height:0!important;padding:0!important;border:0!important;background:#d7e4dc!important;border-radius:5px}
          .fp-action-pages button[aria-current=true]{background:#008a2e!important}
          .fp-card-recent{padding:14px 8px 22px}
          .fp-card-recent-head,.fp-card-recent-row{display:flex;align-items:center;justify-content:space-between;gap:10px}
          .fp-card-recent-head button{background:transparent;border:0;color:#008a2e;font-size:12px}
          .fp-card-recent-row{padding:12px 0;font-size:12px}
          .fp-card-recent-row>div{flex:1;min-width:0}
          .fp-card-recent-row small{display:block;color:#75867e;margin-top:4px}
          .fp-card-recent-row svg{width:24px;height:24px;color:#008a2e}
          .fp-pin-popup{width:min(310px,90vw);border:0;border-radius:24px;padding:22px;text-align:center;color:#17392e;background:white}.fp-pin-popup::backdrop{background:#102b2370;backdrop-filter:blur(4px)}.fp-pin-popup input{box-sizing:border-box;width:100%;text-align:center;letter-spacing:8px;padding:12px;border:1px solid #d8e5de;border-radius:10px;margin:10px 0}.fp-pin-popup button{width:100%;margin-top:8px}
          .fp-cards-redesign .fp-owned-card-rail>.fp-card-preview.fp-realistic-card{background:linear-gradient(118deg,transparent 14%,#ffffff08 30%,#ffffff26 43%,#ffffff09 51%,transparent 65%),repeating-radial-gradient(ellipse at 112% 145%,transparent 0 15px,#bcebdc12 16px 17px,transparent 18px 29px),repeating-linear-gradient(0deg,#ffffff03 0px,#ffffff03 1px,transparent 1px,transparent 3px),linear-gradient(145deg,#173f36 0%,#008a2e 35%,#008a2e 66%,#032f26 100%)!important;gap:5px!important;box-sizing:border-box;overflow:hidden}.fp-landscape-brand{display:flex;align-items:center;gap:6px;font-size:20px;letter-spacing:-.7px}.fp-landscape-brand .fp-card-brand-mark{width:26px!important;height:26px!important;background:transparent!important;padding:0!important;border-radius:0!important;box-shadow:none!important}.fp-landscape-number,.fp-landscape-meta>div{display:flex;flex-direction:column;gap:3px}.fp-landscape-number small,.fp-landscape-meta small{font-size:10px;color:#d8ebe2}.fp-landscape-meta{display:grid;grid-template-columns:1fr 1fr;gap:8px}.fp-landscape-meta strong{font-size:13px}.fp-landscape-number .fp-card-number{font-size:clamp(12px,4vw,18px)!important}.fp-cards-redesign .fp-owned-card-rail>.fp-card-preview.fp-revealed{min-height:240px!important;aspect-ratio:auto!important}
          .fp-cards-redesign .fp-owned-card-dots{margin-top:14px!important;margin-bottom:8px!important}.fp-cards-redesign .fp-card-recent{background:#fff!important;background-image:none!important;color:#173d30!important;min-height:0!important;height:auto!important;aspect-ratio:auto!important;padding:16px!important;position:relative!important}.fp-cards-redesign .fp-card-recent *{color:inherit}.fp-cards-redesign .fp-promo{display:none!important}.fp-cards-redesign .fp-card-number,.fp-cards-redesign .fp-secure-value strong{color:white!important}.fp-cards-redesign .fp-revealed>[hidden]{display:none!important}.fp-cards-redesign .fp-owned-card-rail>.fp-card-preview.fp-revealed{aspect-ratio:1.66!important;min-height:0!important;height:auto!important}.fp-secure-card-back{height:100%;display:grid!important;grid-template-columns:1fr 1fr;gap:3px!important}.fp-secure-head,.fp-secure-field:first-of-type,.fp-secure-count{grid-column:1/-1}.fp-secure-head{justify-content:flex-end!important}.fp-pin-busy:before{content:'';display:inline-block;width:16px;height:16px;border:2px solid #ffffff66;border-top-color:white;border-radius:50%;margin-inline-end:8px;vertical-align:middle;animation:fpCardLoading .8s linear infinite}
          .fp-secure-card-back{width:100%;min-width:0;display:flex;flex-direction:column;gap:5px;color:white;animation:fpRevealFlip .45s ease-out}.fp-secure-head,.fp-secure-value{display:flex;justify-content:space-between;align-items:center;gap:4px;min-width:0}.fp-secure-field small{font-size:10px;color:#c3d9ce}.fp-secure-value strong{font-size:11px;overflow-wrap:anywhere;min-width:0}.fp-secure-card-back button{flex-shrink:0;border:0;border-radius:6px;background:#ffffff20;color:white;padding:4px;min-width:26px;min-height:26px}.fp-secure-card-back svg{width:16px;height:16px}.fp-secure-count{text-align:center;font-size:10px}.fp-revealed>[hidden]{display:none!important}@keyframes fpRevealFlip{from{transform:rotateY(-90deg)}to{transform:rotateY(0)}}@media(prefers-reduced-motion:reduce){.fp-secure-card-back{animation:none}}
        `);page.append(compact);
        function promo(){
          const wrap=element('section',null,'fp-promo');wrap.setAttribute('aria-label','FAMIPAY promotions');
          const slides=[
            ['From Chad to the world.','Shop online. Pay globally with your FAMIPAY virtual card.','Guelta d’Archeï, Chad.jpg','Valerian Guillot','2.0','Guelta d’Archeï, Chad'],
            ['Your card. Your world.','Discover a smarter way to pay online.','Place de la Nation - N\'djamena.jpg','Rossignol Georges','4.0','Place de la Nation, Chad']
          ];
          const panel=element('div',null,'fp-promo-slide'),dots=element('div',null,'fp-promo-dots');let index=0,x=0;
          const paint=()=>{const [, ,file,author,license,alt]=slides[index];const link=element('a');link.href='https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(file.replace(/ /g,'_'));link.target='_blank';link.rel='noopener noreferrer';link.title=alt+' · '+author+' · CC '+(index?'BY-SA':'BY')+' '+license;link.setAttribute('aria-label',link.title);const photo=document.createElement('img');photo.className='fp-promo-photo';photo.alt=alt;photo.referrerPolicy='no-referrer';photo.src='https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(file.replace(/ /g,'_'))+'?width=500';link.append(photo);panel.replaceChildren(link);Array.from(dots.children).forEach((b,i)=>b.setAttribute('aria-current',String(i===index)));};
          const move=n=>{index=(n+slides.length)%slides.length;paint();};
          slides.forEach((_,i)=>{const b=element('button');b.type='button';b.setAttribute('aria-label','Promotion '+(i+1));b.onclick=()=>move(i);dots.append(b);});
          wrap.addEventListener('touchstart',e=>{x=e.changedTouches[0].clientX;},{passive:true});wrap.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-x;if(Math.abs(dx)>35)move(index+(dx<0?1:-1));},{passive:true});
          wrap.append(panel,dots);paint();
          if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)promoTimer=setInterval(()=>{if(!wrap.isConnected){clearInterval(promoTimer);return;}if(!document.hidden&&!wrap.matches(':focus-within'))move(index+1);},5000);
          return wrap;
        }
        const switcher=element('div');
        const content=element('div',null,'fp-card-body');
        let type='virtual';
        let network='visa';
        let cardPolicy={concurrent:5,monthly:5};
        const cardLimitReached=()=>{const month=new Date();month.setUTCDate(1);month.setUTCHours(0,0,0,0);return issuedCards.filter(c=>['active','pending','frozen'].includes(c.status)).length>=cardPolicy.concurrent||issuedCards.filter(c=>Date.parse(c.created_at)>=month.getTime()).length>=cardPolicy.monthly;};
        let issuedCards=[],cardLoadState='loading',cardTransactions=new Map(),cardRefreshVersion=0;
        const cardHistoryRequests=new Set();
        const selectedIds={};
        const cardCacheKey=()=>{const account=window.Famina?.user?.id;return account?'famipay:cards:snapshot:'+account:null;};
        function restoreCardSnapshot(){
            try{
                const key=cardCacheKey();if(!key)return false;
                const cached=JSON.parse(localStorage.getItem(key)||'null');
                if(!cached||!Array.isArray(cached.cards)||Date.now()-Number(cached.savedAt)>7*86400000)return false;
                issuedCards=cached.cards.filter(card=>card&&typeof card.id==='string'&&['active','frozen','pending'].includes(card.status));
                if(Number.isInteger(cached.limits?.concurrent)&&Number.isInteger(cached.limits?.monthly))cardPolicy=cached.limits;
                cardLoadState='ready';return true;
            }catch{return false;}
        }
        function saveCardSnapshot(result,account){
            try{
                const key=cardCacheKey();if(!key||account!==window.Famina?.user?.id)return;
                const cards=result.cards.map(card=>({id:card.id,network:card.network,status:card.status,masked_number:card.masked_number,balance_minor:card.balance_minor,currency:card.currency,created_at:card.created_at}));
                localStorage.setItem(key,JSON.stringify({savedAt:Date.now(),cards,limits:result.limits||null}));
            }catch{}
        }
        const networkCards=()=>issuedCards.filter(c=>c.network===network&&['active','frozen','pending'].includes(c.status));
        const selectedCard=()=>networkCards().find(c=>c.id===selectedIds[network])||networkCards()[0];
        function refreshSelectedCardHistory(){
            const current=selectedCard();
            if(!current||cardTransactions.has(current.id)||cardHistoryRequests.has(current.id))return;
            cardHistoryRequests.add(current.id);
            window.Famina.api('/cards/'+encodeURIComponent(current.id)+'/transactions',{background:true}).then(history=>{
                if(history?.sandbox!==true||!Array.isArray(history.transactions))throw Error('Invalid card history');
                if(window.Famina?.user?.id&&page.isConnected){cardTransactions.set(current.id,history);if(selectedCard()?.id===current.id&&!header.hidden)draw();}
            }).catch(()=>{if(page.isConnected){cardTransactions.set(current.id,{error:true});if(selectedCard()?.id===current.id&&!header.hidden)draw();}})
              .finally(()=>cardHistoryRequests.delete(current.id));
        }
        async function refreshCards(){
            const version=++cardRefreshVersion;
            try{
                await window.Famina.ready;
                const account=window.Famina?.user?.id;
                if(!account)throw new Error('Please sign in again.');
                const result=await window.Famina.api('/cards',{background:true});
                if(version!==cardRefreshVersion||account!==window.Famina?.user?.id)return;
                if(!Array.isArray(result.cards))throw Error('Invalid card list');
                issuedCards=result.cards;if(Number.isInteger(result.limits?.concurrent)&&Number.isInteger(result.limits?.monthly))cardPolicy=result.limits;cardTransactions=new Map();cardLoadState='ready';
                saveCardSnapshot(result,account);
                const repaint=()=>{if(page.isConnected&&!header.hidden)draw();};
                if(page.isConnected)repaint();else setTimeout(repaint,0);
            }catch{if(version===cardRefreshVersion&&cardLoadState!=='ready')cardLoadState='error';}
            finally{if(page.isConnected&&version===cardRefreshVersion&&!header.hidden)draw();}
        }
        page.addEventListener('famipay-card-refresh',refreshCards);
        const cardAutoRefresh=setInterval(()=>{if(!page.isConnected){clearInterval(cardAutoRefresh);return;}if(!document.hidden)refreshCards();},20000);
        const cardVisibilityRefresh=()=>{if(!document.hidden&&page.isConnected)refreshCards();};
        document.addEventListener('visibilitychange',cardVisibilityRefresh);
        const cardPageObserver=new MutationObserver(()=>{if(!page.isConnected){clearInterval(cardAutoRefresh);document.removeEventListener('visibilitychange',cardVisibilityRefresh);cardPageObserver.disconnect();}});
        cardPageObserver.observe(document.body,{childList:true,subtree:true});
        const cardAppearanceKey='famipay_card_appearances';
        let cardAppearances=profileMetadata()[cardAppearanceKey]&&typeof profileMetadata()[cardAppearanceKey]==='object'?profileMetadata()[cardAppearanceKey]:{version:1,cards:{}};
        const appearanceForCard=card=>window.FamipayCard.normalize(cardAppearances.cards?.[card?.id]??card?.appearance);
        const holder=()=>profileDisplayName();
        const services=[
            ['Fund card','plus','fund'],['Withdraw','download','withdraw'],['Card details','eye','details'],['Freeze card','snowflake','freeze'],['Transactions','receipt','transactions'],['Settings','shield','settings']
        ];
        let sensitiveTimeout,clearSensitiveDetails;
        function cardSystemAlert(message,type='error'){
            systemPaymentFeedback(message,type);
        }
        function operationScreen(id){
            if(clearSensitiveDetails)clearSensitiveDetails();
            clearInterval(promoTimer);shell.classList.add('fp-card-subscreen');header.hidden=true;content.replaceChildren();
            const detail=element('section',null,'fp-card-detail fp-operation-screen');
            if(id==='fund'||id==='withdraw'){const style=element('style', '.fp-funding-hero{text-align:center;background:#eff8f3;border-radius:16px;padding:20px!important;display:grid;justify-items:center;gap:9px}.fp-funding-hero h2{font-size:28px;color:#008a2e}.fp-funding-dots{text-align:center;letter-spacing:12px;color:#008a2e;font-size:24px;padding:16px 0}.fp-funding-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}.fp-funding-keys button{min-height:48px;font-size:22px;background:#f3f7f5;border:0;border-radius:12px}.fp-operation-screen .fp-op-progress small{font-size:10px}');detail.append(style);}
            const t=s=>translateText(s);
            const popup=cardSystemAlert;
            const actions=(...buttons)=>{const e=element('div',null,'fp-card-inline-actions');e.append(...buttons);return e;};
            const statusLabel=value=>t(({reconciliation_required:'Pending',pending:'Pending',successful:'Operation confirmed',failed:'Operation failed'})[value]||value||'Pending');
            const usdMoney=cents=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(Number(cents)/100);
            const button=(label,fn,secondary=false)=>{const b=element('button',t(label),secondary?'fp-op-secondary':'fp-card-submit');b.type='button';b.onclick=async()=>{if(b.disabled)return;const result=fn();if(!result||typeof result.then!=='function')return;b.setAttribute('aria-busy','true');try{await result;}catch(error){popup(error.message||t('Operation failed'));}finally{b.removeAttribute('aria-busy');}};return b;};
            const home=()=>{if(clearSensitiveDetails)clearSensitiveDetails();if(['limits','online','bell','close'].includes(id)){operationScreen('settings');return;}if(id==='settings'){operationScreen('details');return;}header.hidden=false;draw();};
            const titles={fund:'Fund card',withdraw:'Withdraw funds',freeze:'Freeze card',details:'Card details',transactions:'Card transactions',apply:'Virtual card application',settings:'Card Settings',close:'Close virtual card',limits:'Spending limits',online:'Online payments',bell:'Card notifications'};
            const icon=(name)=>{const e=element('span',null,'fp-op-icon');const paths={wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M21 10h-6v5h6"/>',card:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/>',receipt:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h5"/>',shield:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6zM9 12l2 2 4-4"/>',back:'<path d="m12 5-7 7 7 7M5 12h15"/>',user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',check:'<path d="m5 12 4 4L19 6"/>'};e.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';return e;};
            const route=(name,label,value,sub)=>{const e=element('div',null,'fp-op-route');const info=element('div');info.append(element('small',t(label)),element('strong',value));if(sub)info.append(element('small',sub));e.append(icon(name),info);return e;};
            const head=element('div',null,'fp-op-header');const back=button('‹',home,true);back.replaceChildren(icon('back').firstElementChild);back.setAttribute('aria-label',t('Back'));head.append(back,element('h2',t(titles[id])),icon('shield').firstElementChild);detail.append(head);
            const body=element('div',null,'fp-op-body');detail.append(body);content.append(detail);
            const panel=()=>element('div',null,'fp-op-panel');
            const row=(label,value)=>{const e=element('div',null,'fp-op-row');e.append(element('span',t(label)),element('strong',value));return e;};
            let securePayload=null,sensitivePanel=null;
            const clearDetails=()=>{
                if(sensitiveTimeout){clearTimeout(sensitiveTimeout);sensitiveTimeout=null;}
                if(securePayload){for(const key of Object.keys(securePayload))securePayload[key]='';securePayload=null;}
                if(sensitivePanel?.isConnected)sensitivePanel.replaceChildren(row('Cardholder',''),row('Card number','•••• •••• •••• ••••'),row('Expiry date','•• / ••'),row('CVV','•••'),row('Currency','USD'),row('Card status',t(selectedCard()?.status||'Unavailable')));
                sensitivePanel=null;
                if(clearSensitiveDetails===clearDetails)clearSensitiveDetails=null;
            };
            clearSensitiveDetails=clearDetails;
            const notice=msg=>element('div',t(msg),'fp-card-notice');
            const unavailable='An issued card and connected card provider are required. No money will be moved.';
            const cardName=network==='visa'?'Visa':'Mastercard';
            const progress=n=>{const p=element('div',null,'fp-op-progress');['Amount','Conversion','Authorize','Complete'].forEach((label,i)=>{if(i)p.append(element('i'));const step=element('span',null,i<n?'active':'');step.append(element('b',String(i+1)),element('small',t(label)));p.append(step);});return p;};
            if(id==='fund'||id==='withdraw'){
                detail.classList.add('fp-compact-funding');const fund=id==='fund';let amount='',quote=null,quoteKey=null,pollTimer=null,operationKey=null;
                let processing=null,lastStatus=null;
                const closeProcessing=()=>{if(processing){processing.close();processing.remove();processing=null;}};
                const showProcessing=message=>{closeProcessing();const d=document.createElement('dialog');d.className='fp-pin-popup fp-card-alert';d.append(element('h3',t('Please wait')),element('p',t(message)));d.addEventListener('cancel',e=>e.preventDefault());document.body.append(d);processing=d;d.showModal();};
                const clearPoll=()=>{if(pollTimer)clearTimeout(pollTimer);pollTimer=null;};
                function entry(){
                    clearPoll();body.replaceChildren(progress(1));
                    const current=selectedCard();
                    const source=panel();
                    source.append(route(fund?'wallet':'card','From',fund?'FAMIPAY Wallet':cardName,fund?t('Balance loads securely from your sandbox wallet.'):current?usdMoney(current.balance_minor):t('Unavailable')),element('div',null,'fp-op-connector'),route(fund?'card':'wallet','To',fund?cardName+' · USD':'FAMIPAY Wallet · XAF',fund&&current?usdMoney(current.balance_minor):''));
                    const inputPanel=panel(),label=element('label',t('Enter amount in FCFA'),'fp-card-field'),input=document.createElement('input');
                    input.type='number';input.inputMode='numeric';input.min='100';input.step='1';input.placeholder='0';input.value=amount;input.required=true;
                    label.append(input);inputPanel.append(label);
                    const chips=element('div',null,'fp-op-chips');
                    [5000,10000,25000,50000].forEach(value=>chips.append(button(value.toLocaleString()+' FCFA',()=>{input.value=String(value);amount=String(value);},true)));
                    inputPanel.append(chips);

                    const continueButton=button('Continue to conversion',async()=>{
                        const xaf=Number(input.value);
                        if(!Number.isSafeInteger(xaf)||xaf<100){popup(t('Enter at least 100 XAF.'));return;}
                        if(!current){popup(t('An active issued card is required.'));return;}
                        continueButton.disabled=true;showProcessing('Loading verified fees and exchange rate…');
                        try{
                            quoteKey=crypto.randomUUID();
                            const result=await window.Famina.api('/cards/quote',{method:'POST',background:true,headers:{'Idempotency-Key':quoteKey},body:{card_id:current.id,direction:fund?'fund':'withdraw',xaf_amount:xaf}});
                            if(result?.sandbox!==true||!result.quote?.id)throw Error('Verified sandbox quote unavailable.');
                            if(!body.isConnected)return;quote=result.quote;operationKey=crypto.randomUUID();amount=String(xaf);review();
                        }catch(error){popup(error.code==='card_minimum_balance'?t('Monerails requires at least $1 to remain on your card. Choose a smaller withdrawal.'):error.message||t('A verified rate and fee schedule are required.'));continueButton.disabled=false;}finally{closeProcessing();}
                    });
                    body.append(source,inputPanel,notice('Card funding and withdrawal use sandbox funds only.'),actions(button('Back to cards',home,true),continueButton));
                    if(fund)window.Famina.api('/wallet',{background:true}).then(wallet=>{if(body.isConnected&&wallet?.sandbox===true&&Number.isSafeInteger(Number(wallet.available)))source.firstElementChild.lastElementChild.textContent=t('Available balance')+': '+window.i18n?.formatCurrency(Number(wallet.available),'XAF');}).catch(()=>{});
                }
                function review(){
                    body.replaceChildren(progress(2));
                    const hero=panel();hero.classList.add('fp-funding-hero');
                    hero.append(element('small',t(fund?'Your card receives':'Card withdrawal')),element('h2',usdMoney(quote.usd_cents)),element('p',cardName+' · USD'));
                    const summary=panel(),fee=Number(quote.famipay_fee_xaf),walletAmount=fund?Number(quote.xaf_amount):Number(quote.wallet_credit_xaf);
                    summary.append(row(fund?'Amount to fund':'Card debit',String(quote.xaf_amount)+' XAF'),row('Verified rate','1 USD = '+(Number(quote.exchange_rate_numerator)/Number(quote.exchange_rate_denominator)).toLocaleString(undefined,{maximumFractionDigits:2})+' XAF'),row('FAMIPAY fee',String(fee)+' XAF'),row(fund?'Wallet reservation':'Amount credited to wallet',String(walletAmount)+' XAF'),row('Quote expires',new Date(quote.expires_at).toLocaleString()));

                    body.append(hero,summary,notice('Review the verified quote, then authorize with your payment PIN.'),actions(button('Back to amount',entry,true),button('Confirm and authorize',authorizePage)));
                }
                function authorizePage(){
                    body.replaceChildren(progress(3));
                    const hero=panel();hero.classList.add('fp-funding-hero');hero.append(icon('shield'),element('h2',t('Enter payment PIN')),element('p',t('Enter your six-digit payment PIN.')),element('strong',String(fund?quote.xaf_amount:quote.wallet_credit_xaf)+' XAF'));
                    let pin='',busy=false;
                    const dots=element('div',null,'fp-funding-dots'),keys=element('div',null,'fp-funding-keys');
                    const authorize=button('Authorize sandbox operation',async()=>{
                        if(busy||!/^\d{6}$/.test(pin))return;
                        if(Date.parse(quote.expires_at)<=Date.now()){pin='';entry();popup(t('Quote expired.'));return;}
                        busy=true;const secret=pin;pin='';update();back.disabled=true;closeProcessing();const closePaymentProcessing=openPaymentProcessing(String(fund?quote.xaf_amount:quote.wallet_credit_xaf)+' XAF');
                        try{
                            const result=await window.Famina.api('/cards/operations/'+encodeURIComponent(quote.id)+'/authorize',{method:'POST',background:true,headers:{'Idempotency-Key':operationKey},body:{payment_pin:secret}});
                            if(result?.sandbox!==true||!result.operation)throw Error('Provider operation status could not be verified.');
                            closePaymentProcessing();await showOperationStatus(result.operation);
                        }catch(error){
                            // A rejected provider operation can still be a confirmed, final
                            // result. Recover the operation from the authorization response
                            // when available instead of leaving the customer on a blank screen.
                            const operation=error?.data?.operation||error?.response?.operation||error?.operation;
                            if(operation?.id){closePaymentProcessing();await showOperationStatus(operation);return;}
                            popup(t('Card operation could not be confirmed. Do not start another operation.'));
                            body.replaceChildren(progress(3));
                            const waiting=panel();waiting.append(icon('shield'),element('h3',t(fund?'Checking card funding status':'Checking card withdrawal status')),element('p',t(fund?'We are checking the provider result. Do not submit another funding request.':'We are checking the provider result. Do not submit another withdrawal request.')));
                            body.append(waiting,actions(button('Back to cards',home,true),button('View transaction history',()=>navigate('transaction-history'),true)));
                        }finally{closePaymentProcessing();}
                    });
                    const update=()=>{dots.textContent='●'.repeat(pin.length)+'○'.repeat(6-pin.length);dots.setAttribute('aria-label',pin.length+' / 6');authorize.disabled=busy||pin.length!==6;Array.from(keys.children).forEach(k=>k.disabled=busy);};
                    ['1','2','3','4','5','6','7','8','9','','0','⌫'].forEach(k=>{if(!k){keys.append(element('span'));return;}keys.append(button(k,()=>{if(busy)return;pin=k==='⌫'?pin.slice(0,-1):(pin+k).slice(0,6);update();},true));});
                    const back=button('Back to conversion',()=>{if(!busy){pin='';review();}},true);
                    body.append(hero,dots,keys,actions(back,authorize));update();
                }
                async function showOperationStatus(operation,attempt=0){
                    if(!body.isConnected)return;
                    clearPoll();body.replaceChildren(progress(operation.status==='successful'?4:3));
                    const actionTitle=fund?'Card funding':'Card withdrawal';
                    const amountXaf=fund?quote.xaf_amount:quote.wallet_credit_xaf;
                    const amountUsd=usdMoney(quote.usd_cents);
                    const failureTitle=operation.failure_code==='card_minimum_balance'?t('Withdrawal amount exceeds the card minimum balance'):operation.failure_code==='test_limit_reached'?t('Card provider test limit reached'):t(fund?'Card funding failed':'Card withdrawal failed');
                    const failureDetail=operation.failure_code==='card_minimum_balance'?t('Monerails requires at least $1 to remain on your card. Choose a smaller withdrawal.'):operation.failure_code==='test_limit_reached'?t('The provider test-mode card limit has been reached. No card balance was added and any reserved wallet funds were released. Please contact FAMIPAY support to review the test limit.'):t(fund?'The provider declined this funding request. Any reserved wallet funds were released. No card balance was added.':'The provider declined this withdrawal request. Any reserved card funds were released. Your card balance was not reduced and your FAMIPAY wallet was not credited.');
                    if(lastStatus!==operation.status){lastStatus=operation.status;popup(operation.status==='successful'?t('Operation confirmed'):operation.status==='failed'?failureDetail:t(fund?'Your card funding is pending. Your card balance will update automatically when it is confirmed. Do not submit it again.':'Your card withdrawal is pending. Your wallet credit will update automatically when it is confirmed. Do not submit it again.'),operation.status==='successful'?'success':operation.status==='failed'?'error':'info');}
                    const state=panel();state.append(element('h3',operation.status==='successful'?t(fund?'Card funding successful':'Card withdrawal successful'):operation.status==='failed'?failureTitle:t(fund?'Card funding pending':'Card withdrawal pending')),row('Operation',actionTitle),row(fund?'Amount funded':'Card debit',String(quote.xaf_amount)+' XAF'),row(fund?'Wallet reservation':'Amount credited to wallet',String(amountXaf)+' XAF'),row('Reference',operation.id),row('Status',statusLabel(operation.status)),row('Environment','SANDBOX'));
                    body.append(state,notice(operation.status==='failed'?failureDetail:fund?'Your card balance updates automatically when funding is confirmed.':'Your wallet credit updates automatically when the withdrawal is confirmed.'));
                    if(operation.status==='successful'){
                        const success=panel();success.classList.add('fp-funding-hero');success.append(icon('check'),element('h2',t(fund?'Card funding successful':'Card withdrawal successful')),element('strong',amountUsd),element('p',t('Provider confirmed this operation.')));body.insertBefore(success,state);state.append(row('Amount',String(amountXaf)+' XAF'),row('FAMIPAY fee',String(quote.famipay_fee_xaf)+' XAF'));body.append(button('Back to cards',home),button('View transaction receipt',()=>{state.scrollIntoView({block:'center'});},true));
                        window.dispatchEvent(new Event('famina-wallet-updated'));
                        window.dispatchEvent(new Event('famina-notifications-updated'));
                        await refreshCards();
                        return;
                    }
                    if(operation.status==='failed'){body.append(button('Back to cards',home,true));return;}
                    body.append(actions(button('Back to cards',home,true),button('Check status',async()=>{clearPoll();const result=await window.Famina.api('/cards/operations/'+encodeURIComponent(operation.id),{background:true});if(result?.operation)await showOperationStatus(result.operation,12);})));
                    if(attempt>=12){return;}
                    pollTimer=setTimeout(async()=>{try{const result=await window.Famina.api('/cards/operations/'+encodeURIComponent(operation.id),{background:true});if(result?.operation)await showOperationStatus(result.operation,attempt+1);}catch(error){popup(error.message||t('Operation status unavailable.'));if(body.isConnected&&attempt<11)pollTimer=setTimeout(()=>showOperationStatus(operation,attempt+1),5000);else if(body.isConnected)body.append(button('Check status',async()=>{try{const result=await window.Famina.api('/cards/operations/'+encodeURIComponent(operation.id),{background:true});await showOperationStatus(result.operation);}catch(retryError){popup(retryError.message||t('Operation status unavailable.'));}},true));}},5000);
                }
                entry();
            }else if(id==='freeze'){
                const current=selectedCard(),action=current?.status==='frozen'?'unfreeze':'freeze',p=panel(),feedback=element('p',null,'fp-card-feedback');
                p.append((()=>{const e=element('div',null,'fp-op-symbol');e.innerHTML='<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7"/></svg>';return e;})(),element('h3',t(action==='freeze'?'Temporarily lock your card':'Unfreeze your card')),element('p',t(action==='freeze'?'Prevent new card purchases until you choose to unfreeze it.':'Allow your card to make purchases again.')),row('Card',cardName),row('Current status',t(current?.status||'Not issued')));
                if(current&&['active','frozen'].includes(current.status)){
                    const pinLabel=element('label',t('Six-digit payment PIN'),'fp-card-field'),pin=document.createElement('input');pin.type='password';pin.inputMode='numeric';pin.autocomplete='off';pin.maxLength=6;pinLabel.append(pin);
                    async function waitForStatus(operation,attempt=0){
                        for(let i=attempt;i<12;i++){
                            if(!body.isConnected)return;
                            await new Promise(resolve=>setTimeout(resolve,5000));
                            try{
                                const result=await window.Famina.api('/cards/operations/'+encodeURIComponent(operation.id),{background:true});
                                if(result?.operation?.status==='successful'){
                                    popup(t(action==='freeze'?'Card frozen by the provider.':'Card unfrozen by the provider.'),'success');
                                    submit.disabled=false;await refreshCards();window.dispatchEvent(new Event('famina-notifications-updated'));return;
                                }
                                if(result?.operation?.status==='failed'){
                                    popup(t('The provider did not complete this card status change.'));submit.disabled=false;return;
                                }
                            }catch(error){popup(error.message||t('Card status is still being verified.'));}
                        }
                        if(body.isConnected){popup(t('Card status is still being verified.'),'info');body.append(button('Check provider status',()=>waitForStatus(operation),true));}
                    }
                    const submit=button(action==='freeze'?'Freeze card':'Unfreeze card',async()=>{
                        if(!/^\d{6}$/.test(pin.value)){popup(t('Enter your six-digit payment PIN.'));return;}
                        submit.disabled=pin.disabled=true;
                        try{const result=await window.Famina.api('/cards/'+encodeURIComponent(current.id)+'/'+action,{method:'POST',background:true,headers:{'Idempotency-Key':crypto.randomUUID()},body:{payment_pin:pin.value}});pin.value='';if(!result?.sandbox)throw Error('Provider status was not confirmed.');if(result.operation&&['pending','reconciliation_required'].includes(result.operation.status)){popup(t('Waiting for provider confirmation.'),'info');await waitForStatus(result.operation);return;}if(!result.card)throw Error('Provider status was not confirmed.');popup(result.card.status==='frozen'?t('Card frozen by the provider.'):t('Card unfrozen by the provider.'),'success');submit.disabled=false;await refreshCards();window.dispatchEvent(new Event('famina-notifications-updated'));}
                        catch(error){pin.value='';popup(error.message||t('Card status could not be updated.'));submit.disabled=pin.disabled=false;}
                    });
                    body.append(p,pinLabel,submit);
                }else{popup(t('An active issued card is required.'));body.append(p);}
                body.append(notice(unavailable),button('Back to cards',home,true));
            }else if(id==='close'){
                const current=selectedCard();
                body.append(notice('Closing your card is permanent. Transaction records are retained. Cards with remaining funds require support to reconcile the balance before closure.'));
                if(current&&['active','frozen'].includes(current.status)){
                    const label=element('label',t('Six-digit payment PIN'),'fp-card-field'),pin=document.createElement('input');pin.type='password';pin.inputMode='numeric';pin.autocomplete='off';pin.maxLength=6;label.append(pin);
                    let idem=null,operationId=null,busy=false;
                    const status=element('p',null,'fp-card-feedback');status.setAttribute('role','status');
                    const finishClosure=async()=>{operationId=null;busy=false;popup(t('Your virtual card has been closed.'),'success');await refreshCards();home();};
                    let submit,check;
                    const checkStatus=async()=>{
                        if(!operationId||check.disabled)return;
                        check.disabled=true;
                        try{
                            const result=await window.Famina.api('/cards/operations/'+encodeURIComponent(operationId),{background:true});
                            const operation=result?.operation;
                            if(operation?.operation==='terminate'&&operation.status==='successful'){await finishClosure();return;}
                            if(operation&&['failed','cancelled','successful'].includes(operation.status)){
                                operationId=null;idem=null;busy=false;await refreshCards();
                                status.textContent=t(operation.status==='successful'?'A previous card status change is complete. You can now retry card closure.':'The previous card status change failed. You can now retry card closure.');
                                submit.disabled=pin.disabled=false;check.hidden=true;return;
                            }
                            status.textContent=t('Card status is still being verified.');
                        }catch(error){status.textContent=error.message||t('Card status is still being verified.');}
                        finally{if(check.isConnected)check.disabled=false;}
                    };
                    check=button('Check provider status',checkStatus,true);check.hidden=true;
                    submit=button('Permanently close card',async()=>{
                        if(busy)return;
                        if(!/^\d{6}$/.test(pin.value)){popup(t('Enter your six-digit payment PIN.'));return;}
                        if(!window.confirm(t('Permanently close this card? This cannot be undone.')))return;
                        let holdForReconcile=false;
                        busy=true;submit.disabled=pin.disabled=true;idem ||= crypto.randomUUID();
                        try{
                            const result=await window.Famina.api('/cards/'+encodeURIComponent(current.id)+'/terminate',{method:'POST',background:true,headers:{'Idempotency-Key':idem},body:{payment_pin:pin.value}});
                            const operation=result?.operation;
                            if(result?.card?.status==='terminated'||operation?.status==='successful'){await finishClosure();return;}
                            if(operation?.id&&['pending','reconciliation_required'].includes(operation.status)){
                                operationId=operation.id;holdForReconcile=true;status.textContent=t(operation.operation==='terminate'?'Your card closure is awaiting issuer confirmation. Do not submit another closure request.':'A previous card status change is still being verified. Do not submit another closure request.');check.hidden=false;await checkStatus();return;
                            }
                            throw Error(t('Card status could not be updated.'));
                        }catch(error){
                            if(error.status===409){
                                await refreshCards();
                                const latest=issuedCards.find(card=>card.id===current.id);
                                if(latest?.status==='terminated'){await finishClosure();return;}
                            }
                            if(!error.status&&['network_error','timeout'].includes(error.code)){
                                holdForReconcile=true;
                                status.textContent=t('Closure could not be confirmed. Return to cards and reopen closure to check before trying again.');
                                return;
                            }
                            popup(error.message||t('Card status could not be updated.'));
                        }finally{
                            pin.value='';
                            if(!operationId&&!holdForReconcile){busy=false;submit.disabled=pin.disabled=false;}
                        }
                    });body.append(label,submit,status,check);
                }
                body.append(button('Back to cards',home,true));
            }else if(id==='details'){
                const current=selectedCard(),p=panel(),feedback=element('p',null,'fp-card-feedback');
                p.append(row('Cardholder',holder()||t('Unavailable')),row('Card number',current?.masked_number||'•••• •••• •••• ••••'),row('Expiry date','•• / ••'),row('CVV','•••'),row('Currency','USD'),row('Card status',t(current?.status||'Unconfirmed')));
                if(current&&['active','frozen'].includes(current.status)){
                    const pinLabel=element('label',t('Six-digit payment PIN'),'fp-card-field'),pin=document.createElement('input');pin.type='password';pin.inputMode='numeric';pin.autocomplete='off';pin.maxLength=6;pinLabel.append(pin);
                    const reveal=button('Verify PIN and reveal details',async()=>{
                        if(!/^\d{6}$/.test(pin.value)){popup(t('Enter your six-digit payment PIN.'));return;}
                        reveal.disabled=pin.disabled=true;
                        try{
                            const result=await window.Famina.api('/cards/'+encodeURIComponent(current.id)+'/details',{method:'POST',background:true,headers:{'Idempotency-Key':crypto.randomUUID()},body:{payment_pin:pin.value}});
                            pin.value='';
                            if(result?.sandbox!==true||!result.details?.number||!result.details?.cvc)throw Error('Issuer card details could not be confirmed.');
                            const d=result.details;
                            securePayload={number:String(d.number),cvc:String(d.cvc),exp_month:String(d.exp_month),exp_year:String(d.exp_year),cardholder_name:String(d.cardholder_name)};
                            sensitivePanel=p;
                            p.replaceChildren(row('Cardholder',securePayload.cardholder_name),row('Card number',securePayload.number),row('Expiry date',securePayload.exp_month.padStart(2,'0')+' / '+securePayload.exp_year),row('CVV',securePayload.cvc),row('Currency','USD'),row('Card status',t(current.status)));
                            p.setAttribute('autocomplete','off');p.setAttribute('data-sensitive','true');
                            sensitiveTimeout=setTimeout(()=>clearSensitiveDetails?.(),30000);
                            popup(t('Details are visible temporarily and will be cleared in 30 seconds.'),'info');
                        }catch(error){pin.value='';popup(error.message||t('Secure card details are unavailable.'));}
                        finally{reveal.disabled=pin.disabled=false;}
                    });
                    body.append(p,pinLabel,reveal,notice('Card details are retrieved directly from the issuer and automatically cleared.'));
                }else body.append(p,notice('An active issued card is required to reveal secure details.'));
                body.append(button('Back to cards',home,true));
             }else if(['limits','online','bell'].includes(id)){
                if(id==='limits'){
                    body.append(notice('Proposed USD account ceilings. These are not active card limits. Provider approval and enforcement are required.'));
                    for(const [tier,values] of [['Personal',[1000,1000,10000,120000]],['Business',[5000,5000,50000,600000]],['Enterprise',[10000,20000,200000,2400000]]]){
                        const section=element('section',null,'fp-settings-group');section.append(element('h3',t(tier)));
                        ['Per transaction','Daily limit','Monthly limit','Annual limit'].forEach((label,i)=>section.append(row(label,'USD '+values[i].toLocaleString('en-US'))));body.append(section);
                    }
                }else if(id==='online'){
                    body.append(notice('Online-only payment controls are not currently supported by the card provider. Freeze your card to block all card payments.'),button('Freeze card',()=>showDetail('freeze')));
                }else{
                    body.append(notice('Card transaction alerts remain enabled. Individual card notification preferences are not yet supported.'));
                }
                body.append(button('Back to card settings',()=>showDetail('settings'),true));
            }else if(id==='settings'){
 const face=element('div',null,'fp-settings-card');const top=element('div',null,'fp-settings-card-row');top.append(icon('card'),element('strong',t('Virtual Card')),element('strong',cardName));face.append(top,element('strong','•••• •••• •••• ••••','fp-settings-number'),row('Card status',t(selectedCard()?.status||'Unconfirmed')));body.append(face);
 const paths={freeze:'<path d="M12 2v20M3 7l18 10M3 17 21 7"/>',limits:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="white"/><circle cx="16" cy="12" r="2" fill="white"/><circle cx="10" cy="18" r="2" fill="white"/>',online:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',report:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6zM12 8v5M12 16h.01"/>',support:'<path d="M3 13v-2a9 9 0 0 1 18 0v2M3 13h4v7H3zM17 13h4v7h-4z"/>',close:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>'};
 const group=(title,items)=>{const g=element('section',null,'fp-settings-group');g.append(element('h3',t(title)));items.forEach(([key,label,desc,action])=>{const b=element('button',null,'fp-settings-row'+(key==='close'?' danger':''));b.type='button';const mark=element('span',null,'fp-settings-icon');mark.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[key]+'</svg>';const copy=element('span',null,'fp-settings-copy');copy.append(element('strong',t(label)),element('small',t(desc)));const arrow=element('span',null,'fp-settings-arrow');arrow.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m9 6 6 6-6 6"/></svg>';b.append(mark,copy,arrow);if(action)b.onclick=action;else{b.disabled=true;b.title=t('Available after card issuance');}g.append(b);});body.append(g);};
 group('Security & controls',[['freeze','Freeze card','Temporarily block card payments',()=>showDetail('freeze')],['limits','Spending limits','Manage your card spending',()=>showDetail('limits')],['online','Online payments','Control online card purchases',()=>showDetail('online')],['bell','Card notifications','Manage transaction alerts',()=>showDetail('bell')]]);
 group('Personalization',[['settings','Customize card','20 free card designs',()=>showDetail('customize')]]);
 group('Card management',[['close','Close virtual card','Permanently terminate your card', ['active','frozen'].includes(selectedCard()?.status)?()=>showDetail('close'):null]]);
 body.append(notice('Card controls become available after issuance and provider confirmation.'));
 }else if(id==='apply'){
                const target=element('section',null,'fp-card-detail');body.append(target);
                if(window.FamipayVirtualCards?.renderApplication) window.FamipayVirtualCards.renderApplication(target);
                else target.append(notice('Card application service unavailable. Refresh and try again.'));
            }else{
                const current=selectedCard(),list=element('div',null,'fp-history-list');let filter='All',history=null;
                const renderHistory=()=>{list.replaceChildren();const summary=element('div',null,'fp-history-summary');summary.append(element('small',t('Available card balance')),element('h2',usdMoney(history.balance_minor)));list.append(summary);
                    const filters=element('div',null,'fp-history-filters');for(const [key,label] of [['All','All'],['card_funding','Funding'],['card_withdrawal','Withdrawal'],['card_payment','Payments'],['card_fee','Fees'],['card_refund','Refunds']]){const b=button(label,()=>{filter=key;renderHistory();},true);b.classList.toggle('active',filter===key);filters.append(b);}list.append(filters);
                    const entries=history.transactions.filter(tx=>filter==='All'||tx.transaction_type===filter);
                    if(!entries.length)list.append(element('p',t('No transactions')));
                    for(const tx of entries){const item=element('button',null,'fp-history-row');item.type='button';const info=element('div'),value=element('div');info.append(element('strong',cardHistoryLabel(tx)),element('small',cardHistoryRoute(tx)),element('small',new Date(tx.occurred_at).toLocaleString()));value.append(element('strong',cardHistoryAmount(tx)),element('small',t(tx.status==='succeeded'?'Successful':tx.status)));item.append(icon(tx.transaction_type==='card_fee'?'receipt':'card'),info,value);item.onclick=()=>{list.replaceChildren();const summary=element('div',null,'fp-history-summary');summary.append(element('small',cardHistoryLabel(tx)),element('h2',cardHistoryAmount(tx)),element('small',t(tx.status==='succeeded'?'Successful':tx.status)));list.append(summary,row('Transaction type',cardHistoryLabel(tx)),row('Payment route',cardHistoryRoute(tx)),row('Date',new Date(tx.occurred_at).toLocaleString()),row('Reference',tx.reference||tx.provider_transaction_id),row('Currency',tx.currency),button('Done',renderHistory));};list.append(item);}
                };
                async function loadTransactions(){if(!current){popup(t('An issued card is required to view transactions.'));return;}const finish=window.FaminaLoading?.request?.()||(()=>{});try{const result=await window.Famina.api('/cards/'+encodeURIComponent(current.id)+'/transactions',{background:true});if(result?.sandbox!==true||!Array.isArray(result.transactions))throw Error('Verified transaction history unavailable.');cardTransactions.set(current.id,result);history=result;renderHistory();}catch(error){popup(error.message||t('Issuer history is unavailable.'));}finally{finish();}}
                body.append(list,button('Refresh transactions',loadTransactions,true));
                loadTransactions();
            }
            window.i18n?.updatePageTranslations();
        }
        function renderCardFace(card,pref){
                const preview=element('section',null,'fp-card-preview fp-realistic-card');
                const top=element('div',null,'fp-card-preview-top');
                const mark=document.createElement('img');mark.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 64"><path fill="white" d="M10 40C12 26 16 19 28 17L51 13C49 22 46 25 39 26L27 28C18 29 13 33 10 40ZM10 52C11 39 16 31 28 30L45 28C44 35 41 38 35 38H26C18 38 13 43 10 52Z M11 52C14 44 19 40 27 40H35C32 48 27 52 20 52Z"/></svg>');mark.alt='FAMIPAY';mark.className='fp-card-brand-mark';const brand=element('div',null,'fp-landscape-brand');brand.append(mark,personalValue('strong','famipay.'));top.append(brand,element('small',translateText('Virtual'),'fp-card-type-label'));
                const chip=element('span',null,'fp-realistic-chip');chip.setAttribute('aria-hidden','true');
                const number=element('strong',card?.masked_number||'••••  ••••  ••••  ••••','fp-card-number');
                const bottom=element('div',null,'fp-card-preview-bottom');
                const name=element('div',null,'fp-realistic-holder');name.append(element('small',translateText('Cardholder')),element('strong',holder()||translateText('Cardholder')));
                const numberField=element('div',null,'fp-landscape-number');numberField.append(element('small',translateText('Card number')),number);const meta=element('div',null,'fp-landscape-meta');for(const [label,value] of [['Expiry date','•• / ••'],['CVV/CVC','•••']]){const field=element('div');field.append(element('small',translateText(label)),element('strong',value));meta.append(field);}bottom.append(name,networkLogo(network));preview.append(top,numberField,meta,bottom);
 return window.FamipayCard.applyAppearance(preview,pref);
        }
        function showDetail(id) {
            if(id==='details'){revealOnCard();return;}
            if(id==='help'){navigate('chat-support');return;}
            if(['fund','withdraw','freeze','details','transactions','apply','settings','limits','online','bell','close'].includes(id)){operationScreen(id);return;}
            if(id==='customize'){
                const targetCard=selectedCard();
                if(!targetCard){cardSystemAlert('Select an issued card before changing its appearance.');return;}
                type='virtual';shell.classList.add('fp-card-subscreen');content.replaceChildren();switcher.hidden=true;header.hidden=true;
                const restore=()=>{header.hidden=false;switcher.hidden=false;draw();};
                content.append(window.FamipayCard.editor({appearance:appearanceForCard(targetCard),holder:holder(),renderPreview:pref=>renderCardFace(targetCard,pref),onCancel:restore,onBack:restore,onSave:async draft=>{
                    profileHydrationGeneration++;
                    const accountId=window.Famina?.user?.id;
                    if(!accountId)throw new Error('Sign in to save your card appearance.');
                    const pref=window.FamipayCard.normalize(draft);
                    const next={version:1,cards:{...(cardAppearances.cards||{}),[targetCard.id]:pref}};
                    const key=cardAppearanceKey;
                    const saved=await window.Famina.api('/profile/metadata',{method:'PATCH',body:{metadata:{[key]:next}}});
                    const confirmed=saved?.user_metadata?.[key]?.cards?.[targetCard.id];
                    if(confirmed?.version!==1||confirmed.design!==pref.design||confirmed.color!==pref.color)throw new Error('Card appearance could not be confirmed. Please retry.');
                    if(window.Famina?.user?.id!==accountId)throw new Error('Your session changed. Sign in again.');
                    cardAppearances=saved.user_metadata[key];
                    profileAuthMetadata={...profileAuthMetadata,...saved.user_metadata};
                    window.Famina.user.user_metadata={...(window.Famina.user.user_metadata||{}),...saved.user_metadata};
                    restore();
                    systemPaymentFeedback('Card appearance saved.','success');
                }}));
                window.i18n?.updatePageTranslations();return;
            }
            const definitions={
                fund:['Add money','Funding requires an active card. No money will be deducted.'],
                withdraw:['Withdraw','Withdrawals require an active card and available balance.'],
                freeze:['Freeze card','Freeze controls become available after issuance.'],
                help:['Cards Help','FAMIPAY cards require an issuing partner. No card has been issued.'],
                details:['Card Details','Card information becomes available after issuance.'],
                settings:['Card Settings','Card security settings become available after issuance.'],
                dispute:['Manage Dispute','Describe the transaction issue to prepare a support request.'],
                merchants:['Online Merchants','Connected merchant controls become available after issuance.'],
                transactions:['Card Transactions','Card transactions become available after issuance.'],
                support:['Card Support','Tell us what you need help with.'],
                apply:['Card Application',type==='virtual'?'Request a virtual card for online payments.':'Physical card delivery is not available yet.']
            };
            const [title,description]=definitions[id];
            content.replaceChildren();
            shell.classList.add('fp-card-subscreen');switcher.hidden=true;header.hidden=true;
            const detail=element('section',null,'fp-card-detail');
            const back=element('button',translateText('‹  Back'),'fp-card-back');
            back.type='button';back.onclick=()=>{header.hidden=false;switcher.hidden=false;draw();};
            detail.append(back,element('h2',translateText(title)),element('p',translateText(description)));
            const fields=id==='apply'&&type==='physical'?[['Full name','text'],['Phone number','tel'],['Region / Province','text'],['City','text'],['Delivery address','text'],['Nearby landmark','text']]:id==='dispute'||id==='support'?[['Describe your issue','textarea']]:[];
            const form=element('form',null,'fp-card-form');
            fields.forEach(([label,kind])=>{
                const field=element('label',null,'fp-card-field');
                field.append(element('span',translateText(label)));
                const input=document.createElement(kind==='textarea'?'textarea':'input');
                if(kind!=='textarea')input.type=kind;
                input.placeholder=translateText(label);
                input.required=true;field.append(input);form.append(field);
            });
            if(fields.length){
                const submit=element('button',translateText(id==='apply'?'Continue':'Review request'),'fp-card-submit');
                submit.type='submit';
                const feedback=element('p',null,'fp-card-feedback');
                form.onsubmit=e=>{e.preventDefault();feedback.textContent=translateText(id==='apply'?'Card issuing is not yet available. Your details have not been submitted.':'Support submission is not connected yet. No request has been sent.');};
                form.append(submit,feedback);detail.append(form);
            }
            else {
                if(id==='apply'&&type==='virtual'){
                    detail.append(element('h3',translateText(network==='visa'?'Visa virtual card':'Mastercard virtual card')));
                    const review=element('p',translateText('Identity verification and issuer approval are required before a card can be created.'));
                    detail.append(review);
                }
                const notice=element('div',translateText(id==='apply'?'Card applications are not available yet. No application has been submitted and no funds have been deducted.':'This feature requires an issued card and a connected card provider.'),'fp-card-notice');
                detail.append(notice);
            }
            if(id==='details'||id==='transactions'||id==='help'){const links=element('div',null,'fp-card-secondary-links'); const entries=id==='transactions'?[['Manage Dispute','dispute'],['Card Support','support']]:[['Card Settings','settings'],['Card Support','support']]; entries.forEach(([label,target])=>{const button=element('button',translateText(label),'fp-card-back');button.type='button';button.onclick=()=>showDetail(target);links.append(button);});detail.append(links);}
            content.append(detail);
        }
        function revealOnCard(){
            if(clearSensitiveDetails){clearSensitiveDetails();return;}
            const current=selectedCard();
            const cardForCurrent=()=>{const index=networkCards().findIndex(c=>c.id===current?.id);return index<0?null:Array.from(content.querySelectorAll('.fp-owned-card-rail>.fp-card-preview'))[index]||null;};
            let card=cardForCurrent();
            if(!card||!current||!['active','frozen'].includes(current.status))return;
            const account=window.Famina?.user?.id,t=translateText,dialog=document.createElement('dialog');
            dialog.className='fp-pin-popup';dialog.setAttribute('aria-label',t('Confirm payment PIN'));
            const title=element('h3',t('Confirm payment PIN')),pin=document.createElement('input'),feedback=element('p',null,'fp-card-feedback'),confirm=element('button',t('Confirm'),'fp-card-submit'),cancel=element('button',t('Cancel'),'fp-card-back');
            pin.type='password';pin.inputMode='numeric';pin.maxLength=6;pin.autocomplete='off';pin.setAttribute('aria-label',t('Six-digit payment PIN'));pin.placeholder='••••••';confirm.type=cancel.type='button';feedback.setAttribute('role','status');
            dialog.append(title,pin,confirm,cancel);page.append(dialog);
            let alive=true,timer,observer,back,front=[],deadline;
            const cleanup=()=>{if(!alive)return;alive=false;clearInterval(timer);observer?.disconnect();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',cleanup);pin.value='';dialog.close();dialog.remove();back?.replaceChildren();back?.remove();card.classList.remove('fp-revealed');front.forEach(n=>{n.hidden=false;n.removeAttribute('inert');});if(clearSensitiveDetails===cleanup)clearSensitiveDetails=null;};
            const visibility=()=>{if(document.hidden)cleanup();};
            document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',cleanup);observer=new MutationObserver(()=>{if(!page.isConnected||window.Famina?.user?.id!==account||selectedCard()?.id!==current.id||(clearSensitiveDetails===cleanup&&!card.isConnected))cleanup();});observer.observe(document.body,{childList:true,subtree:true});
            cancel.onclick=cleanup;dialog.addEventListener('cancel',e=>{e.preventDefault();cleanup();});
            confirm.onclick=async()=>{if(!/^\d{6}$/.test(pin.value)){dialog.close();cleanup();cardSystemAlert(t('Enter your six-digit payment PIN.'));return;}confirm.disabled=pin.disabled=true;confirm.setAttribute('aria-busy','true');confirm.classList.add('fp-pin-busy');
                try{const pending=window.Famina.api('/cards/'+encodeURIComponent(current.id)+'/details',{method:'POST',background:true,headers:{'Idempotency-Key':crypto.randomUUID()},body:{payment_pin:pin.value}});pin.value='';const result=await pending;if(!alive||!page.isConnected||account!==window.Famina?.user?.id||selectedCard()?.id!==current.id){cleanup();return;}if(result?.sandbox!==true||!result.details?.number||!result.details?.cvc)throw Error('Issuer card details could not be confirmed.');
                card=cardForCurrent();if(!card?.isConnected){cleanup();cardSystemAlert(t('Secure card details are unavailable.'));return;}front=Array.from(card.children);clearSensitiveDetails=cleanup;
                const d=result.details;dialog.close();dialog.remove();back=element('div',null,'fp-secure-card-back');const head=element('div',null,'fp-secure-head'),hide=element('button',t('Hide'));hide.type='button';hide.onclick=cleanup;head.append(hide);back.append(head);
                for(const [label,value] of [['Card number',String(d.number)],['Expiry date',String(d.exp_month).padStart(2,'0')+'/'+String(d.exp_year)],['CVV',String(d.cvc)],['Cardholder',String(d.cardholder_name||holder())]]){const field=element('div',null,'fp-secure-field'),line=element('div',null,'fp-secure-value'),v=element('strong',value),copy=element('button');copy.type='button';copy.setAttribute('aria-label',t('Copy')+' '+t(label));copy.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3"/></svg>';copy.onclick=async()=>{if(!alive||Date.now()>=deadline){cleanup();return;}try{await navigator.clipboard.writeText(label==='Card number'?v.textContent.replace(/\s/g,''):v.textContent);if(alive)copy.setAttribute('aria-label',t('Copied'));}catch{if(alive)copy.setAttribute('aria-label',t('Copy failed'));}};line.append(v,copy);field.append(element('small',t(label)),line);back.append(field);}
                const count=element('small',null,'fp-secure-count');back.append(count);front.forEach(n=>{n.hidden=true;n.setAttribute('inert','');});card.append(back);card.classList.add('fp-revealed');deadline=Date.now()+27000;const tick=()=>{const left=Math.ceil((deadline-Date.now())/1000);if(left<=0){cleanup();return;}count.textContent=t('Auto-hide')+' · '+left+'s';};tick();timer=setInterval(tick,200);
                }catch(error){if(alive){dialog.close();cardSystemAlert(error.message||t('Secure card details are unavailable.'));if(alive)cleanup();return;}}};
            pin.addEventListener('keydown',e=>{if(e.key==='Enter'&&!confirm.disabled)confirm.click();});dialog.showModal();pin.focus();
        }
        function networkLogo(value){ const logo=element('span',null,'fp-network-logo fp-network-'+value); if(value==='mastercard'){logo.innerHTML='<svg viewBox="0 0 48 30" aria-hidden="true"><circle cx="17" cy="15" r="14" fill="#eb001b"/><circle cx="31" cy="15" r="14" fill="#f79e1b"/><path d="M24 2.88a14 14 0 0 1 0 24.24 14 14 0 0 1 0-24.24" fill="#ff5f00"/></svg>'; }else{logo.innerHTML='<svg viewBox="0 0 100 32" aria-hidden="true"><path fill="currentColor" d="M38 1 25 31H16L9 7 0 3V1h14l5 20L29 1zm12 0-7 30h-8l7-30zm22 1-2 7c-7-4-13 0-8 3 9 4 12 8 7 15-4 6-15 6-23 3l2-7c8 4 15 1 11-2-8-4-12-8-8-15 4-6 13-7 21-4zm20-1 8 30h-8l-1-5H80l-2 5h-9L82 1zm-9 19h6l-3-11z"/></svg>'; } return logo; }
        function draw(){
            shell.classList.remove('fp-card-subscreen');
            clearSensitiveDetails?.();
            clearInterval(promoTimer);
            switcher.replaceChildren();
            content.replaceChildren();
            if(type==='virtual'){
                const choices=element('div',null,'fp-card-tabs');
                [['visa','Visa'],['mastercard','Mastercard']].forEach(([value,label])=>{
                    const choice=element('button',null,'fp-card-tab'+(network===value?' active':'')); choice.append(networkLogo(value)); choice.setAttribute('aria-label',label);
                    choice.type='button';choice.setAttribute('aria-pressed',String(network===value));
                    choice.onclick=()=>{network=value;draw();};choices.append(choice);
                });
                const toolbar=element('div',null,'fp-card-toolbar');toolbar.append(choices,createCard);header.replaceChildren(toolbar);
                const rail=element('div',null,'fp-owned-card-rail');
                const cards=networkCards(), chosen=selectedCard();
                for(const card of cards.length?cards:[null]){
                rail.append(renderCardFace(card,appearanceForCard(card)));}
                content.append(rail);
                if(cards.length>1){
                    const dots=element('div',null,'fp-owned-card-dots');
                    const select=i=>{if(!cards[i])return;selectedIds[network]=cards[i].id;draw();};
                    cards.forEach((c,i)=>{const dot=element('button');dot.type='button';dot.setAttribute('aria-label','Select card '+(i+1));dot.setAttribute('aria-current',String(c.id===chosen?.id));dot.onclick=()=>select(i);dots.append(dot);});content.append(dots);
                    const initial=Math.max(0,cards.findIndex(c=>c.id===chosen?.id));
                    requestAnimationFrame(()=>{if(!rail.isConnected)return;rail.scrollLeft=rail.children[initial].offsetLeft-rail.children[0].offsetLeft;let timer;rail.addEventListener('scroll',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!rail.isConnected)return;const i=Array.from(rail.children).reduce((best,c,j)=>Math.abs(c.offsetLeft-rail.children[0].offsetLeft-rail.scrollLeft)<Math.abs(rail.children[best].offsetLeft-rail.children[0].offsetLeft-rail.scrollLeft)?j:best,0);if(cards[i].id!==selectedCard()?.id)select(i);},100);},{passive:true});});
                }

            }else{
                content.append(window.FamipayCard.render({appearance:null,holder:holder(),type}));
            }
            // A confirmed empty network is an application opportunity, not a balance.
            const existingCard=selectedCard();
            const issuanceBlocked=cardLimitReached();
            createCard.disabled=cardLoadState!=='ready'||issuanceBlocked;
            if(type==='virtual'&&cardLoadState==='ready'&&!existingCard){
                const brand=network==='visa'?'Visa':'Mastercard';
                createCard.hidden=true;
                const offer=element('div',null,'fp-clean-card-offer');
                const apply=element('button',translateText('Create '+brand),'fp-card-submit');apply.type='button';apply.disabled=issuanceBlocked;apply.onclick=()=>showDetail('apply');offer.append(apply);
                createCard.hidden=false;content.append(offer);return;
            }
            createCard.hidden=false;
            const status=element('div',null,'fp-card-status');
            const current=selectedCard();const balanceBox=element('div');const label=element('div');label.style.cssText='display:flex;align-items:center;gap:5px;font-size:12px;color:#64756e';const eye=element('button',null,'fp-balance-eye');eye.type='button';eye.setAttribute('aria-label','Toggle card balance');const amount=element('strong');const paintBalance=()=>{const balanceHidden=isBalanceHidden('cards');amount.textContent=current?(balanceHidden?'••••':current.balance_minor==null?'—':new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(Number(current.balance_minor)/100)):'—';eye.replaceChildren(svgIcon(balanceHidden?'eye-off':'eye'));};eye.onclick=()=>{toggleBalancePreference('cards');paintBalance();};label.append(element('small',translateText('Available card balance')));const amountLine=element('div',null,'fp-card-amount-line');amountLine.append(amount,eye);balanceBox.append(label,amountLine);paintBalance();eye.disabled=cardLoadState!=='ready'||!current;status.append(balanceBox);if(current||cardLoadState==='ready'){const state=element('span',translateText(current?current.status:'Not issued'));state.style.cssText='color:#008a2e;font-size:12px;text-transform:capitalize';state.textContent='● '+state.textContent;status.append(state);}createCard.disabled=cardLoadState!=='ready'||cardLimitReached();if(cardLoadState==='error'){const retry=element('button',translateText('Retry'),'fp-card-back');retry.type='button';retry.onclick=refreshCards;status.append(retry);}
            content.append(status);

            const grid=element('div',null,'fp-card-services');
            services.filter(([, ,id])=>type==='virtual'||!['fund','withdraw','freeze'].includes(id)).forEach(([label,icon,id])=>{
                const item=element('button',null,'fp-card-service');
                item.type='button';item.disabled=cardLoadState!=='ready'||!selectedCard();
                const badge=element('span',null,'fp-card-service-icon');
                const paths={
                    'plus':'<path d="M12 5v14M5 12h14"/>',
                    'download':'<path d="M12 3v12m-5-5 5 5 5-5M5 20h14"/>',
                    'snowflake':'<path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7"/>',
                    'eye':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
                    'credit-card':'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/>',
                    'shield':'<path d="M12 2 20 6v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/><path d="m9 12 2 2 4-4"/>',
                    'alert-circle':'<path d="M12 3 2.5 20h19z"/><path d="M12 9v5M12 17h.01"/>',
                    'palette':'<path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 1.7-4.3 1.7 1.7 0 0 1 1.2-2.9H18A3 3 0 0 0 21 11 9 9 0 0 0 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/>',
                    'store':'<path d="M3 10h18l-2-6H5zM5 10v11h14V10M9 21v-7h6v7"/>',
                    'receipt':'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6M9 12h6M9 16h4"/>',
                    'headphones':'<path d="M4 14v-3a8 8 0 0 1 16 0v3M4 14h4v6H6a2 2 0 0 1-2-2zM20 14h-4v6h2a2 2 0 0 0 2-2z"/>'
                };
                const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
                svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','20');svg.setAttribute('height','20');
                svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');
                svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
                svg.innerHTML=paths[icon]||paths['credit-card'];badge.append(svg);
                item.append(badge,element('span',translateText(label)));
                item.onclick=()=>{showDetail(id);};grid.append(item);
            });
            content.append(grid);
            if(type==='virtual'){
                const pages=element('div',null,'fp-action-pages');
                for(let i=0;i<2;i++){const b=element('button');b.type='button';b.setAttribute('aria-label',translateText(i?'More actions':'Main actions'));b.setAttribute('aria-current',String(i===0));b.onclick=()=>grid.scrollTo({left:(getComputedStyle(grid).direction==='rtl'?-1:1)*i*grid.clientWidth,behavior:'smooth'});pages.append(b);}
                grid.addEventListener('scroll',()=>Array.from(pages.children).forEach((b,i)=>b.setAttribute('aria-current',String(i===Math.round(Math.abs(grid.scrollLeft)/grid.clientWidth)))),{passive:true});content.append(pages);
                const recent=element('section',null,'fp-card-recent'),head=element('div',null,'fp-card-recent-head'),all=element('button');all.append(element('span',translateText('See all')),element('span',' ›'));all.type='button';all.onclick=()=>showDetail('transactions');head.append(element('strong',translateText('Transactions')),all);const list=element('div');recent.append(head,list);content.append(recent);
                if(current){
                    const history=cardTransactions.get(current.id);
                    if(history?.error)list.append(element('small',translateText('Card transactions could not be loaded.')));
                    else if(history){
                        if(!history.transactions.length)list.append(element('small',translateText('No card transactions have been recorded by the issuer.')));
                        for(const tx of history.transactions.slice(0,2)){
                            const row=element('div',null,'fp-card-recent-row'),info=element('div'),n=Number(tx.amount_minor);
                            info.append(element('strong',cardHistoryLabel(tx)),element('small',translateText(tx.status)+' \u00b7 '+new Date(tx.occurred_at).toLocaleDateString()));
                            row.append(svgIcon('cards'),info,element('strong',cardHistoryAmount(tx)));list.append(row);
                        }
                    }
                }
            }
            refreshSelectedCardHistory();
        }
        createCard.disabled=true;page.append(header,content);restoreCardSnapshot();draw();refreshCards();
    }

    // Account pages: show verified account data only; never synthesize an account tier or number.
    function cardHistoryLabel(tx){return translateText(({card_funding:'Card funding',card_withdrawal:'Card withdrawal',card_payment:'Online payment',card_refund:'Card refund',card_reversal:'Card reversal',card_fee:'Card fee',card_fee_refund:'Card fee refund',card_issuing_fee:'Card issuing fee',card_funding_reversal:'Card funding reversal'})[tx.transaction_type]||'Card transaction');}
    function cardHistoryAmount(tx){const n=tx.amount_minor;if(n===null||n===undefined||n===''||!Number.isSafeInteger(Number(n))||Number(n)===0)return translateText('Amount unavailable');return new Intl.NumberFormat(undefined,{style:'currency',currency:tx.currency||'USD',signDisplay:'always'}).format(Number(n)/100);}
    function cardHistoryRoute(tx){return translateText(({card_funding:'FAMIPAY Wallet → Card',card_withdrawal:'Card → FAMIPAY Wallet'})[tx.transaction_type]||tx.merchant_name||'Card transaction');}
        function accountMetadata() {
        return window.Famina?.client?.auth?.getUser ? window.Famina.client.auth.getUser() : Promise.resolve({data:{user:null}});
    }
    function profileAvatar(sizeClass = '') {
        const wrap = element('span', null, 'fp-me-avatar ' + sizeClass);
        const initial = element('span', firstName().charAt(0).toUpperCase() || 'F');
        const url = safePhoto(avatarUrl || window.Famina?.user?.avatar_url || '');
        if (url) {
            const img = document.createElement('img');
            img.src = url;
            img.alt = 'Profile photo';
            img.onerror = () => img.replaceWith(initial);
            wrap.append(img);
        } else wrap.append(initial);
        return wrap;
    }
    function meRow(parent, label, destination, icon, hint='') {
        const button = element('button', null, 'fp-me-row');
        button.type = 'button';
        const left = element('span', null, 'fp-me-row-left');
        if (iconPaths[icon]) left.append(svgIcon(icon));
        left.append(element('span', translateText(label)));
        button.append(left); if(hint)button.append(element('small',translateText(hint),'fp-me-hint'));
        button.onclick = () => navigate(destination);
        parent.append(button);
    }
    function renderMePage(page) {
        page.classList.add('fp-me-page');
        const user = window.Famina?.user || {};
        // Profile identity and both header actions share a single horizontal row.
        const heading = element('header', null, 'fp-me-header');
        const hero = element('button', null, 'fp-me-identity');
        hero.type = 'button';
        hero.append(profileAvatar());
        const person = element('span',null,'fp-me-identity-copy');
        person.append(personalValue('strong',user.nickname || user.name?.trim().split(/\\s+/)[0] || firstName()));
        const tier = element('small','Account','fp-me-tier');
        person.append(tier);
        hero.append(person);
        hero.onclick = () => navigate('profile-details');
        const actions = element('div',null,'fp-me-header-actions');
        const help = element('button', null, 'fp-me-top-icon');
        help.type = 'button'; help.setAttribute('aria-label', 'Help Center');
        help.append(svgIcon('help')); help.onclick = () => navigate('help-center');
        const settings = element('button', null, 'fp-me-top-icon');
        settings.type = 'button'; settings.setAttribute('aria-label', 'Settings');
        settings.append(svgIcon('gear')); settings.onclick = () => navigate('settings');
        actions.append(help,settings);
        heading.append(hero,actions);
        // Inline layout safeguards prevent legacy app styles from stacking the two actions.
        heading.style.cssText='position:relative;display:block;width:100%;min-height:102px;padding:46px 0 8px;margin:0 0 12px;background:transparent;box-sizing:border-box;';
        actions.style.cssText='position:absolute;right:0;top:0;display:flex;flex-direction:row;align-items:center;justify-content:flex-end;gap:8px;width:auto;';
        hero.style.cssText='display:flex;flex-direction:row;align-items:center;width:100%;min-height:52px;margin:0;padding:0 4px;box-sizing:border-box;background:transparent;border:0;';
        page.append(heading);
        const balance = element('section',null,'fp-me-balance');
        const balanceLine = element('div',null,'fp-me-balance-line');
        balanceLine.append(element('span',translateText('Sandbox available')));
        const hidden = element('strong','****');
        const eye = element('button',null,'fp-me-eye'); eye.type='button';
        eye.append(svgIcon('eye-off')); eye.setAttribute('aria-label','Show wallet status');
        
        let availableBalance=cachedWalletBalance();
        const paintBalance=()=>{const masked=isBalanceHidden();hidden.textContent=masked?'****':availableBalance===null?'—':(window.i18n?.formatCurrency(availableBalance,'XAF')||`${availableBalance.toLocaleString()} FCFA`);eye.replaceChildren(svgIcon(masked?'eye-off':'eye'));};
        eye.onclick=()=>{toggleBalancePreference();paintBalance();};paintBalance();
        refreshWalletSnapshot().then(wallet=>{if(hidden.isConnected){availableBalance=wallet.available;paintBalance();}}).catch(()=>{});
        balanceLine.append(eye,hidden);
        balance.append(balanceLine);
        page.append(balance);
        const shortcuts = element('section',null,'fp-me-shortcuts');
        [['Transactions','transaction-history','receipt'],['Account Limits','account-limits','gauge'],['Security Center','settings','shield']].forEach(([label,destination,icon])=>{
            const button=element('button',null,'fp-me-shortcut');button.type='button';
            const badge=element('span',null,'fp-me-shortcut-icon');
            if(iconPaths[icon])badge.append(svgIcon(icon));
            button.append(badge,element('span',translateText(label)));
            button.onclick=()=>navigate(destination);
            shortcuts.append(button);
        });
        page.append(shortcuts);
        const menu=element('section',null,'fp-me-menu');
        meRow(menu,'Bank Card / Account','my-cards','cards');
        meRow(menu,'Pay MF','merchant','store');
        meRow(menu,'Notifications','notifications','bell');
        meRow(menu,'FAMIPAY USSD','famipay-ussd','phone');
        page.append(menu);
        // Keep each section visually independent, even when older theme rules apply.
        [balance,shortcuts,menu].forEach(card=>{
            card.style.backgroundColor='#fff';
            card.style.borderRadius='20px';
            card.style.margin='0 0 14px';
            card.style.boxShadow='none';
            card.style.flexShrink='0';
        });
        const assistant=element('section',null,'fp-me-assistant-card');
        const title=element('button',translateText('FAMIPAY Support Assistant'),'fp-me-assistant');
        title.type='button';title.onclick=()=>navigate('help-center');assistant.append(title);
        const topics=element('div',null,'fp-me-support-topics');
        ['Successful but not credited','Erroneous Transfer','Internet Fraud','Account Theft'].forEach(topic=>{
            const b=element('button',translateText(topic));b.type='button';b.onclick=()=>{supportTopic=topic;navigate('support-topic');};topics.append(b);
        });assistant.append(topics);page.append(assistant);
        const invite=element('section',null,'fp-me-menu');meRow(invite,'Invitation','invitation','gift','Invite friends');page.append(invite);
        const account=element('section',null,'fp-me-menu');meRow(account,'Profile Info','profile-details','profile','Name / ID');meRow(account,'Settings','settings','gear','Security & Language');page.append(account);
        appendSignOut(page);
    }
    let supportTopic='';
    function appendSignOut(page){
        const b=element('button',translateText('Sign Out'),'fp-me-signout');b.type='button';b.onclick=()=>confirmSignOut();page.append(b);
    }
    function confirmSignOut(){
        const dialog=document.createElement('dialog');dialog.className='fp-me-logout-dialog';
        const question=element('p',translateText('Are you sure to log out of FAMIPAY?'));
        const actions=element('div',null,'fp-me-logout-actions');
        const no=element('button',translateText('No'));const yes=element('button',translateText('Yes'));
        no.type=yes.type='button';no.onclick=()=>dialog.close();
        yes.onclick=async()=>{
            no.disabled=yes.disabled=true;yes.textContent=translateText('Signing out…');
            try{
                const client=window.Famina?.client;if(!client?.auth?.signOut)throw Error('Authentication unavailable');
                const logoutEventId=crypto.randomUUID();
                try { await window.Famina.api('/auth/logout',{method:'POST',body:{event_id:logoutEventId},background:true}); }
                catch (error) { if(error?.status===401) throw error; console.warn('Server logout audit was unavailable; continuing local sign-out.'); }
                const {error}=await client.auth.signOut();if(error)throw error;
                await window.FaminaDeviceLock?.disableOnSignOut?.();
                window.FaminaSession?.clear();
                dialog.close();
                window.FaminaNotifications?.show(translateText('Logout successful. You have been signed out.'),'success');
                await new Promise(resolve=>setTimeout(resolve,900));
                location.replace(window.Capacitor?.isNativePlatform()?'android-welcome.html':'login.html');
            }catch(error){
                yes.disabled=no.disabled=false;yes.removeAttribute('aria-busy');yes.textContent=translateText('Yes');
                window.FaminaNotifications?.show(translateText('Unable to sign out. Please try again.'),'error');
            }
        };
        actions.append(no,yes);dialog.append(question,actions);dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
    }
    const settingsGroups = [
        [['My Profile','profile-details','profile'],['Identity Verification','settings-identity-verification','shield'],['Payment Settings','settings-payment-settings','shield'],['Login Settings','settings-login-settings','gear'],['Savings Settings','settings-savings-settings','wallet']],
        [['Language','settings-language','gear'],['Homepage Settings','settings-homepage-settings','home'],['Security Questions','settings-security-questions','shield'],['SMS Alert Settings','settings-sms-alert-settings','bell'],['Security Plus','settings-security-plus','shield'],['Access to Clipboard','settings-access-to-clipboard','receipt'],['Themes','settings-themes','gear']],
        [['Security Center','settings-security-center','shield'],['Feedback and Suggestions','settings-feedback-and-suggestions','receipt']],
        [['Close Account','settings-close-account','shield']],
        [['About','settings-about','help']]
    ];
    const settingsSections = {
        'Payment Settings':[['Payment PIN','Change Payment PIN','Forgot Payment PIN'],['Biometrics','Pay with Fingerprint'],['Card Payment','Manage Virtual Card PIN'],['App Security','Auto-logout Setting']],
        'Login Settings':[['Password','Change Password','Forgot Password','Auto-logout Setting'],['Pattern','Set Up Pattern'],['Biometrics','Log in with Fingerprint']],
        'Savings Settings':[['Savings','Savings Preferences','Savings History']],
        'Homepage Settings':[['Homepage','Home Shortcuts','Dashboard Layout']],
        'Security Center':[['Security','Security Questions','Login Settings','Payment Settings','Trusted Devices']],
        'Security Plus':[['Protection','Trusted Devices','Login Activity']],
        'Access to Clipboard':[['Privacy','Clipboard Access']],
        'Close Account':[['Account','Request Account Closure']]
    };
    function paymentBiometricSwitch(container){
        const page=container.closest('.fp-settings-page') || container._securityPage || container;
        const row=element('div',null,'fp-settings-row fp-bio-row');
        const toggle=element('button',null,'fp-bio-switch');
        toggle.type='button';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',translateText('Pay with Fingerprint'));toggle.setAttribute('aria-checked','false');toggle.disabled=true;
        toggle.append(element('span',null,'fp-bio-thumb'));
        row.append(element('span',translateText('Pay with Fingerprint')),toggle);container.append(row);
        const notify=(message,kind)=>window.FaminaNotifications?.show(message,kind);
        const loading=element('p',null,'fp-security-loading');loading.setAttribute('role','status');container.append(loading);
        let enabled=false, supported=false, loaded=false;
        const unsupportedMessage=()=>translateText('Fingerprint payments are unavailable on this device or browser. Use your payment PIN.');
        const paint=()=>{toggle.setAttribute('aria-checked',String(enabled));toggle.disabled=!loaded||(!enabled&&!supported);};
        const native=window.Capacitor?.isNativePlatform?.()===true;
        (async()=>{
            loading.textContent=translateText('Checking device security…');
            try {
                if(native){
                    const status=await window.FaminaNativeRuntime.getPaymentBiometricStatus();
                    supported=status?.available===true;
                }else if(window.isSecureContext&&window.PublicKeyCredential){
                    supported=await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.()===true;
                }
                loaded=true;
                loading.textContent=translateText(supported
                    ? 'Fingerprint payment authorization is not available yet. No biometric credential or payment authorization was created.'
                    : 'Fingerprint payments are unavailable on this device or browser. Use your payment PIN.');
            }catch(e){loaded=true;loading.textContent=unsupportedMessage();}
            finally{enabled=false;paint();toggle.disabled=true;}
        })();
    }
    function settingsRow(container,label,target,icon){
        if(label==='Pay with Fingerprint'){paymentBiometricSwitch(container);return;}
        const button=element('button',null,'fp-settings-row');
        button.type='button';
        if(icon && iconPaths[icon])button.append(svgIcon(icon));
        button.append(element('span',translateText(label)));
        button.onclick=()=>navigate(target||'settings-'+label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,''));
        container.append(button);
    }
    function settingsCard(page,rows){
        const card=element('section',null,'fp-settings-card');
        rows.forEach(([label,target,icon])=>settingsRow(card,label,target,icon));
        page.append(card);
    }
    function renderMeSettings(page){
        page.classList.add('fp-me-details','fp-settings-page');
        profileBackHeader(page,'Settings');
        settingsGroups.forEach(group=>settingsCard(page,group));
        const signout=element('button',translateText('Sign Out'),'fp-settings-signout');
        signout.type='button';
        signout.onclick=()=>{ const overlay=element('div',null,'fp-settings-overlay');const dialog=element('div',null,'fp-settings-dialog fp-settings-logout-dialog');const question=element('p',translateText('Are you sure you want to log out of FAMIPAY?'));const actions=element('div',null,'fp-settings-actions');const no=element('button',translateText('No'));const yes=element('button',translateText('Yes'));no.onclick=()=>overlay.remove();yes.onclick=async()=>{yes.disabled=no.disabled=true;yes.setAttribute('aria-busy','true');yes.textContent=translateText('Signing out…');const spinner=element('span');spinner.style.cssText='display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;margin-inline-end:8px;vertical-align:middle';yes.prepend(spinner);spinner.animate([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:700,iterations:Infinity});try{const client=window.Famina?.client;if(!client?.auth?.signOut)throw Error('Sign out unavailable');const result=await client.auth.signOut();if(result?.error)throw result.error;await window.FaminaDeviceLock?.disableOnSignOut?.();window.FaminaSession?.clear();overlay.remove();window.FaminaNotifications?.show(translateText('Logout successful. You have been signed out.'),'success');await new Promise(resolve=>setTimeout(resolve,900));location.replace(window.Capacitor?.isNativePlatform()?'android-welcome.html':'login.html');}catch(error){yes.disabled=no.disabled=false;yes.textContent=translateText('Yes');window.FaminaNotifications?.show(translateText('Unable to sign out. Please try again.'),'error');}};actions.append(no,yes);dialog.append(question,actions);overlay.append(dialog);page.append(overlay);};
        page.append(signout);
    }
    function renderLanguageSettings(page){
        page.classList.add('fp-me-details','fp-settings-page','fp-language-page');
        profileBackHeader(page,'Language');
        const intro=element('p',translateText('Choose your preferred language'),'fp-language-intro');
        page.append(intro);
        const card=element('section',null,'fp-settings-card fp-language-options');
        const languages=[['en','English','English'],['fr-TD','Français','French'],['ar-TD','العربية','Arabic']];
        const current=()=>window.i18n?.getCurrentLanguage?.()||window.FaminaSession?.getPreference?.('language')||localStorage.getItem('language')||'fr-TD';
        const update=()=>card.querySelectorAll('button[data-lang]').forEach(button=>{
            const active=button.dataset.lang===current();
            button.classList.toggle('selected',active);
            button.setAttribute('aria-pressed',String(active));
            const mark=button.querySelector('.fp-language-check');if(mark)mark.textContent=active?'✓':'';
        });
        languages.forEach(([code,name,english])=>{
            const button=element('button',null,'fp-settings-row fp-language-option');
            button.type='button';button.dataset.lang=code;
            const copy=element('span',null,'fp-language-option-label');
            copy.append(element('strong',name),element('small',english));
            button.append(copy,element('span','','fp-language-check'));
            button.onclick=async()=>{
                if(!window.i18n?.setLanguage){return;}
                button.disabled=true;
                const success=await window.i18n.setLanguage(code);
                button.disabled=false;
                if(!success){
                    status.textContent='Unable to change language. Please try again.';
                }
            };
            card.append(button);
        });
        page.append(card);
        const status=element('p','','fp-language-status');status.setAttribute('role','status');page.append(status);
        update();
    }
    // Browser privacy lock: server verifies the existing PIN; never store the PIN locally.
    const webLockKey=()=>{const u=window.Famina?.user;return u?.id?'famipay-web-lock:'+u.id:null;};
    const webLockRead=()=>{try{return JSON.parse(localStorage.getItem(webLockKey())||'null')||{minutes:5};}catch{return {minutes:5};}};
    const webLockWrite=v=>localStorage.setItem(webLockKey(),JSON.stringify(v));
    let webLockDialog=null,webLockTimer=null;
    function checkWebLock(){
        if(window.Capacitor?.isNativePlatform?.()||!webLockKey()||!window.Famina?.user?.onboarding_complete)return;
        const state=webLockRead();
        if(document.hidden){if(!state.away){state.away=Date.now();webLockWrite(state);}return;}
        if(!state.locked&&state.away&&Date.now()-state.away<state.minutes*60000){state.away=0;webLockWrite(state);return;}
        if(!state.locked&&!state.away)return;
        state.locked=true;webLockWrite(state);
        if(webLockDialog?.isConnected)return;
        const d=document.createElement('dialog');webLockDialog=d;d.style.cssText='position:fixed;inset:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;border:0;padding:24px;box-sizing:border-box;background:white;color:#173b30';
        d.addEventListener('cancel',e=>e.preventDefault());
        const f=document.createElement('div');f.style.cssText='max-width:340px;margin:8vh auto 0;display:grid;gap:16px;text-align:center';
        const brand=element('strong','FAMIPAY');brand.style.cssText='font-size:22px;color:#008a2e';
        const dots=element('div');dots.style.cssText='display:flex;justify-content:center;gap:16px;margin:12px 0';
        const status=element('p');status.setAttribute('role','alert');
        let value='',busy=false;
        const paint=()=>{dots.replaceChildren();for(let i=0;i<6;i++){const dot=element('span');dot.style.cssText='width:13px;height:13px;border:1px solid #008a2e;border-radius:50%;background:'+(i<value.length?'#008a2e':'white');dots.append(dot);}};
        const keys=element('div');keys.style.cssText='display:grid;grid-template-columns:repeat(3,1fr);gap:10px';
        const verify=async()=>{busy=true;status.textContent=translateText('Verifying…');try{const result=await window.Famina.api('/security/app-unlock',{method:'POST',body:{pin:value}});if(result?.ok!==true)throw Error('Verification failed');webLockWrite({minutes:webLockRead().minutes,away:0,locked:false});d.close();d.remove();}catch(error){status.textContent=translateText('Unable to unlock. Check your PIN or try again later.');}finally{value='';busy=false;paint();}};
        [1,2,3,4,5,6,7,8,9,'',0,'⌫'].forEach(n=>{if(n===''){keys.append(element('span'));return;}const key=element('button',String(n));key.type='button';key.style.cssText='height:48px;border:0;border-radius:12px;background:#f3f7f5;color:#173b30;font-size:23px';key.onclick=()=>{if(busy)return;value=n==='⌫'?value.slice(0,-1):(value+String(n)).slice(0,6);paint();if(value.length===6)verify();};keys.append(key);});
        f.append(brand,element('h2',translateText('Welcome back')),element('p',translateText('Enter your PIN to continue')),dots,status,keys);paint();
        d.append(f);document.body.append(d);d.showModal();
    }
    function initWebLock(){
        if(window.Capacitor?.isNativePlatform?.())return;
        window.Famina.ready.then(()=>{if(!webLockKey())return;const state=webLockRead();if(!state.away&&!state.locked&&!new URLSearchParams(location.search).has('login')){state.locked=true;webLockWrite(state);}checkWebLock();document.addEventListener('visibilitychange',checkWebLock);window.addEventListener('pagehide',()=>{const v=webLockRead();v.away=Date.now();webLockWrite(v);});window.addEventListener('pageshow',checkWebLock);window.addEventListener('storage',e=>{if(e.key===webLockKey())checkWebLock();});});
    }
    function renderDeviceAppLock(page) {
        page.classList.add('fp-me-details','fp-settings-page','fp-security-flow','fp-app-lock');
        profileBackHeader(page,'App Lock');
        const panel=element('section',null,'fp-settings-card fp-security-panel');
        panel.append(element('h2',translateText('Fingerprint or phone PIN')));
        panel.append(element('p',translateText('Unlock your saved FAMIPAY session with Android device security. Your phone PIN, pattern or password is separate from your payment PIN.'),'fp-settings-note'));
        const status=element('p','','fp-security-status');status.setAttribute('role','status');
        const native=window.FaminaDeviceLock;
        if(!native){
            panel.replaceChildren(element('h2',translateText('Protect your account')),element('p',translateText('Automatically lock FAMIPAY when you leave the application.')));
            let selected=webLockRead().minutes;
            const options=element('div');const draw=()=>{options.replaceChildren();[0,1,5,10,30].forEach(n=>{const row=element('button',translateText(n===0?'Immediately':'After '+n+(n===1?' minute':' minutes')));row.type='button';row.style.cssText='display:flex;justify-content:space-between;width:100%;padding:15px 4px;border:0;border-bottom:1px solid #edf2ef;background:white;color:#173b30';const mark=element('span',selected===n?'●':'○');mark.style.color='#008a2e';row.append(mark);row.onclick=()=>{selected=n;draw();};options.append(row);});};draw();
            const save=element('button',translateText('Save changes'),'fp-settings-primary');save.type='button';save.onclick=async()=>{save.disabled=true;save.textContent=translateText('Saving…');try{const v=webLockRead();v.minutes=selected;webLockWrite(v);status.textContent=translateText('App Lock settings saved successfully');}catch(error){status.textContent=translateText('Unable to save settings');}finally{save.disabled=false;save.textContent=translateText('Save changes');}};
            panel.append(options,save,status);page.append(panel);return;
        }
        const label=element('label',translateText('Lock after leaving the app'),'fp-security-field');
        const select=element('select');select.setAttribute('aria-label','Lock after leaving the app');
        [[0,'Immediately'],[5,'After 5 minutes'],[30,'After 30 minutes']].forEach(([value,text])=>{
            const option=element('option',translateText(text));option.value=String(value);select.append(option);
        });
        label.append(select);
        const save=element('button',translateText('Enable app lock'),'fp-settings-primary');save.type='button';save.disabled=true;
        const disable=element('button',translateText('Turn off app lock'),'fp-settings-row');disable.type='button';disable.hidden=true;
        const paint=state=>{
            select.value=String(state.minutes);
            save.disabled=!state.available;
            save.textContent=translateText(state.enabled?'Save app lock settings':'Enable app lock');
            disable.hidden=!state.enabled;
            status.textContent=translateText(state.enabled?'App lock is on.':'App lock is off.');
            if(!state.available)status.textContent=translateText('Set a screen-lock PIN or password in Android Settings first.');
        };
        const configure=async enabled=>{
            save.disabled=disable.disabled=true;
            try{
                const state=await native.configure({enabled,minutes:Number(select.value)});
                paint(state);
            }catch(error){status.textContent=error.message||translateText('Device authentication was not completed. No settings changed.');}
            finally{save.disabled=disable.disabled=false;}
        };
        save.onclick=()=>configure(true);disable.onclick=()=>configure(false);
        panel.append(label,save,disable,status,element('p',translateText('Reopening a closed app always requires unlocking. After sign-out or an expired session, sign in with your account again.'),'fp-settings-note'));
        page.append(panel);
        native.status().then(paint).catch(error=>{status.textContent=error.message||'Unable to read device security.';});
    }

    function renderPaymentSecurityForm(page, title) {
        const isChange = title === 'Change Payment PIN';
        const isReset = title === 'Forgot Payment PIN';
        const isBio = title === 'Pay with Fingerprint' || title === 'Log in with Fingerprint';
        if (!isChange && !isReset && !isBio) return false;
        page.classList.add('fp-me-details','fp-settings-page','fp-security-flow');
        profileBackHeader(page,title);
        const panel=element('section',null,'fp-settings-card fp-security-panel');
        const symbol=element('div',null,'fp-security-symbol');
        const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.innerHTML='<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>';symbol.append(icon);
        panel.append(symbol,element('h2',translateText(isBio?'Fingerprint Security':isReset?'Recover your payment PIN':'Update your payment PIN')));
        panel.append(element('p',translateText(isBio?'Your fingerprint remains on your device. Device authentication and server registration are required.':isReset?'Verify your account before setting a new PIN.':'Enter your current PIN and choose a new six-digit PIN.'),'fp-settings-note'));
        const status=element('p',null,'fp-security-status');status.setAttribute('role','alert');panel.prepend(status);
        const fields={};
        if(!isBio && !isReset) {
            [['current','Current PIN'],['next','New PIN'],['confirm','Confirm new PIN']].forEach(([key,label])=>{
                const wrap=element('label',null,'fp-security-field');
                wrap.append(element('span',translateText(label)));
                const input=document.createElement('input');
                input.type='password';input.inputMode='numeric';input.pattern='[0-9]{6}';input.maxLength=6;input.autocomplete='off';input.placeholder='Enter six digits';input.required=true;
                const control=element('div',null,'fp-security-input-wrap');
                const eye=element('button',null,'fp-security-eye');eye.type='button';eye.setAttribute('aria-label',translateText('Show PIN'));eye.append(svgIcon('eye'));
                eye.onclick=()=>{const show=input.type==='password';input.type=show?'text':'password';eye.replaceChildren(svgIcon(show?'eye-off':'eye'));eye.setAttribute('aria-label',translateText(show?'Hide PIN':'Show PIN'));};
                input.addEventListener('input',()=>{input.value=input.value.replace(/[^0-9]/g,'').slice(0,6);status.textContent='';});
                control.append(input,eye);wrap.append(control);panel.append(wrap);fields[key]=input;
            });
        }
        const button=element('button',translateText(isBio?'Set Up Fingerprint':isReset?'Start Verification':'Change Payment PIN'),'fp-premium-cta fp-security-submit');
        button.type='button';
        const loading=element('p',null,'fp-security-loading');loading.setAttribute('role','status');
        button.onclick=async()=>{
            status.textContent='';status.dataset.kind='error';
            if(isChange && (!Object.values(fields).every(input=>/^\\d{6}$/.test(input.value)) || fields.next.value!==fields.confirm.value || fields.next.value===fields.current.value)){
                status.textContent='Enter your current PIN and a different matching six-digit new PIN.';return;
            }
            if(isBio && !window.PublicKeyCredential){status.textContent='This device or browser does not support secure biometric credentials.';return;}
            if(isBio){status.textContent='Fingerprint payment authorization is not available yet. No biometric credential or payment authorization was created.';return;}
            if(isReset){status.textContent='Payment PIN reset is not available yet. Use the existing authenticated PIN change flow; no reset was requested.';return;}
            if(!window.Famina?.api){status.textContent='Secure account service is unavailable. No changes were made.';return;}
            button.disabled=true;loading.textContent=translateText('Submitting securely…');
            try{
                // PINs must only be handled by the authenticated server; never save them in browser storage.
                const response=await window.Famina.api('/security/payment-pin/change',{
                    method:'POST',
                    body:{current_pin:fields.current.value,new_pin:fields.next.value}
                });
                status.dataset.kind='success';status.textContent=response?.message || 'PIN updated securely.';
                if(isChange)Object.values(fields).forEach(input=>input.value='');
            }catch(e){
                status.dataset.kind='error';status.textContent='Unable to complete securely: '+(e?.message||'service not available')+'. No changes were confirmed.';
            }finally{button.disabled=false;loading.textContent='';}
        };
        panel.append(button,loading);page.append(panel);
        return true;
    }

    function renderIdentitySettings(page){
        page.classList.add('fp-me-details','fp-settings-page');
        profileBackHeader(page,'Identity Verification');
        const root=element('section',null,'fp-settings-card');page.append(root);
        if(window.FaminaIdentityUI){
            activeIdentityCleanup=window.FaminaIdentityUI.render(root)||null;
            return;
        }
        const loading=element('p',translateText('Opening identity verification…'),'fp-idv-status info');
        root.append(loading);
        const script=document.createElement('script');
        script.src='assets/js/famipay-identity.js?v=20261201-manual-review';
        script.onload=()=>{if(window.FaminaIdentityUI){root.replaceChildren();activeIdentityCleanup=window.FaminaIdentityUI.render(root)||null;}else{loading.textContent=translateText('Identity verification could not be opened.');}};
        script.onerror=()=>{loading.textContent=translateText('Identity verification could not be opened.');};
        document.body.append(script);
        return;
        const paths={id:'M3 5h18v14H3z M7 10a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M6 16q3-5 6 0 M14 9h4 M14 13h4',face:'M8 3H3v5 M16 3h5v5 M21 16v5h-5 M3 16v5h5 M9 10h.01 M15 10h.01 M9 15q3 3 6 0',camera:'M3 7h4l2-3h6l2 3h4v13H3z M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8',check:'M5 12l4 4L19 6',clock:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 7v5l3 2',alert:'M12 3L2 21h20z M12 9v5 M12 17h.01',shield:'M12 3l8 3v6q0 6-8 9q-8-3-8-9V6z M8 12l3 3 5-6'};
        function icon(name,size=28){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width',size);svg.setAttribute('height',size);svg.setAttribute('aria-hidden','true');path.setAttribute('d',paths[name]);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.7');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);return svg;}
        function popup(title,message){const d=document.createElement('dialog');d.style.cssText='border:0;border-radius:22px;padding:24px;width:min(85vw,360px);text-align:center;color:#173c30;background:white';d.append(icon('alert',42),element('h3',translateText(title)),element('p',translateText(message)));const b=button('OK',()=>d.close());d.append(b);d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();}
        function button(label,fn){const b=element('button',translateText(label));b.type='button';b.style.cssText='width:100%;padding:16px;border:0;border-radius:12px;background:#008a2e;color:white;font-weight:700;margin:10px 0';b.onclick=fn;return b;}
        function hero(name){const h=element('div');h.style.cssText='display:grid;place-items:center;background:#e0f2e8;color:#008a2e;border-radius:20px;min-height:180px;margin:12px 0 22px';h.append(icon(name,110));return h;}
        function row(name,title,desc){const r=element('div',null,'fp-settings-row');r.style.cssText='display:flex;align-items:center;gap:14px;padding:16px 0';const i=element('span');i.style.cssText='color:#008a2e;background:#e1f4e8;border-radius:12px;padding:10px;display:flex';i.append(icon(name));const t=element('div');t.append(element('strong',translateText(title)),element('p',translateText(desc)));r.append(i,t);return r;}

        function startCapture(){
            let stream=null, timer=null, generation=0, selected='CNI', captures=[], closed=false;
            const stop=()=>{generation++;clearInterval(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;};
            const dialog=document.createElement('dialog');
            dialog.style.cssText='position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:24px;box-sizing:border-box;background:#fff;color:#173c30;overflow:auto';
            document.body.append(dialog);dialog.addEventListener('close',()=>{closed=true;stop();captures=[];dialog.remove();});
            const vibrate=p=>{try{navigator.vibrate?.(p);}catch{}};
            function screen(title,desc){stop();dialog.replaceChildren();const back=button('Close',()=>dialog.close());back.style.cssText='background:transparent;color:#173c30;border:0;padding:12px';dialog.append(back,element('h2',translateText(title)),element('p',translateText(desc)));}
            function choose(){screen('Choose your document','Issuing country: Chad');for(const [id,label] of [['CNI','National identity card'],['passport','Passport']])dialog.append(button(label,()=>{selected=id;capture(0);}));}
            async function capture(side){
                screen(side?'Scan the back':selected==='passport'?'Scan passport photo page':'Scan the front','Fit the entire document inside the green frame. Avoid glare and blur.');
                const frame=element('div');frame.style.cssText='position:relative;aspect-ratio:1.58;background:#12291f;border:3px solid #008a2e;border-radius:18px;overflow:hidden;margin:24px 0';
                const video=document.createElement('video');video.autoplay=true;video.muted=true;video.playsInline=true;video.style.cssText='width:100%;height:100%;object-fit:cover';
                const line=element('div');line.style.cssText='position:absolute;left:0;right:0;height:3px;background:#4aff9f;box-shadow:0 0 14px #4aff9f;pointer-events:none';
                frame.append(video,line);const status=element('p','Opening camera…');dialog.append(frame,status);
                const manual=button('Capture document',()=>take());manual.disabled=true;dialog.append(manual);
                const auto=button('Enable automatic capture',()=>{autoEnabled=!autoEnabled;auto.textContent=autoEnabled?'Disable automatic capture':'Enable automatic capture';stable=0;});auto.disabled=true;dialog.append(auto);
                let autoEnabled=false,stable=0,last=null,done=false;const token=generation;
                const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
                function take(){if(done||!video.videoWidth||token!==generation)return;done=true;const out=document.createElement('canvas');const w=video.videoWidth,h=video.videoHeight,ratio=frame.clientWidth/frame.clientHeight;const sw=Math.min(w,h*ratio),sh=Math.min(h,w/ratio);out.width=Math.min(1600,Math.round(sw));out.height=Math.round(out.width/ratio);out.getContext('2d').drawImage(video,(w-sw)/2,(h-sh)/2,sw,sh,0,0,out.width,out.height);stop();review(out,side);}
                try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable');const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});if(closed||token!==generation){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();if(token!==generation)return;manual.disabled=false;auto.disabled=false;status.textContent='Align your document, then capture.';canvas.width=96;canvas.height=60;timer=setInterval(()=>{if(!video.videoWidth)return;line.style.top=(Date.now()%1800)/18+'%';ctx.drawImage(video,0,0,96,60);const p=ctx.getImageData(0,0,96,60).data;let light=0,motion=0,edge=0;const gray=new Uint8Array(5760);for(let i=0;i<gray.length;i++){const v=(p[i*4]+p[i*4+1]+p[i*4+2])/3;gray[i]=v;light+=v;if(last)motion+=Math.abs(v-last[i]);if(i%96)edge+=Math.abs(v-gray[i-1]);}last=gray;const good=light/5760>55&&light/5760<225&&edge/5760>7&&motion/5760<4;frame.style.borderColor=good?'#008a2e':'#e74c3c';status.textContent=good?'Hold steady — check all four corners.':'Improve lighting and hold steady.';stable=good?stable+1:0;if(autoEnabled&&stable>=8)take();},250);}catch(e){if(token!==generation)return;stop();frame.style.borderColor='#e74c3c';status.textContent='Camera unavailable. Allow camera permission and retry.';vibrate([100,70,100]);dialog.append(button('Retry camera',()=>capture(side)));}
            }
            function review(canvas,side){screen('Review document','Make sure the text is readable and all corners are visible.');canvas.style.cssText='width:100%;border-radius:14px';dialog.append(canvas,button('Retake',()=>capture(side)),button('Use this photo',()=>{captures[side]=canvas;vibrate(70);if(side===0&&selected==='CNI')capture(1);else face();}));}
            async function face(){
                screen('Live face verification','Position your face inside the oval. Follow the instructions.');
                const token=generation, frame=element('div'),video=document.createElement('video'),status=element('p','Loading face detection…');
                frame.style.cssText='width:min(80vw,320px);aspect-ratio:3/4;border:4px solid #008a2e;border-radius:50%;overflow:hidden;margin:24px auto;background:#152a20';
                video.autoplay=true;video.muted=true;video.playsInline=true;video.style.cssText='width:100%;height:100%;object-fit:cover;transform:scaleX(-1)';frame.append(video);dialog.append(frame,status);
                let detector=null,raf=0;
                const cleanup=()=>{cancelAnimationFrame(raf);detector?.close();detector=null;};
                dialog.addEventListener('close',cleanup,{once:true});
                try{
                    const vision=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/+esm');
                    const files=await vision.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm');
                    detector=await vision.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},runningMode:'VIDEO',numFaces:2,outputFaceBlendshapes:true});
                    if(token!==generation){cleanup();return;}
                    const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'user'},width:{ideal:720}}});
                    if(token!==generation){s.getTracks().forEach(t=>t.stop());cleanup();return;}
                    stream=s;video.srcObject=s;await video.play();
                    const steps=['Look straight ahead','Blink both eyes','Turn your head left','Turn your head right','Look straight ahead'];let step=0,hold=0,blink=false,lastTime=-1,lastBad=0,baseline=0;
                    status.textContent=steps[0];
                    function tick(){
                        if(token!==generation){cleanup();return;}
                        try{
                            if(video.readyState>=2&&video.currentTime!==lastTime){
                                lastTime=video.currentTime;const now=performance.now(),result=detector.detectForVideo(video,now),faces=result.faceLandmarks||[];
                                let good=false,valid=false;
                                if(faces.length===1){const f=faces[0],nose=f[1],a=f[234],b=f[454],width=Math.abs(b.x-a.x),yaw=(nose.x-(a.x+b.x)/2)/Math.max(width,.01);valid=width>.22&&width<.78&&nose.x>.22&&nose.x<.78&&nose.y>.22&&nose.y<.78;
                                    const scores=Object.fromEntries((result.faceBlendshapes?.[0]?.categories||[]).map(x=>[x.categoryName,x.score]));
                                    if(valid){if(step===0){good=Math.abs(yaw)<.13;if(good)baseline=yaw;}else if(step===1){if(scores.eyeBlinkLeft>.55&&scores.eyeBlinkRight>.55)blink=true;good=blink&&scores.eyeBlinkLeft<.25&&scores.eyeBlinkRight<.25;}else if(step===2)good=yaw-baseline>.13;else if(step===3)good=yaw-baseline<-.13;else good=Math.abs(yaw-baseline)<.08;}
                                }
                                frame.style.borderColor=valid?'#008a2e':'#e74c3c';
                                if(!valid){hold=0;status.textContent=faces.length>1?'Only one face is allowed.':'Center your face in the oval.';if(now-lastBad>2500){vibrate([100,70,100]);lastBad=now;}}
                                else{status.textContent=steps[step];hold=good?hold+1:0;if(hold>=(step===1?2:8)){vibrate(80);step++;hold=0;if(step===steps.length){cleanup();stop();screen('Face movement check complete','Your camera challenges were detected. This is not identity approval.');dialog.append(hero('check'),element('p','Secure document matching and submission are not connected. No personal images have been uploaded.'),button('Finish',()=>dialog.close()));return;}status.textContent=steps[step];}}
                            }
                            raf=requestAnimationFrame(tick);
                        }catch(e){cleanup();stop();status.textContent='Face detection failed. Please retry.';frame.style.borderColor='#e74c3c';vibrate([100,70,100]);dialog.append(button('Retry',face));}
                    }
                    raf=requestAnimationFrame(tick);
                }catch(e){cleanup();if(token!==generation)return;stop();frame.style.borderColor='#e74c3c';status.textContent='Unable to start face detection. Check camera permission and connection.';vibrate([100,70,100]);dialog.append(button('Retry',face));}
            }
            choose();dialog.showModal();
        }
        function show(status){root.replaceChildren();const approved=status==='verified',pending=status==='pending';root.append(hero(approved?'shield':pending?'clock':'id'),element('h2',translateText(approved?'Identity verified!':pending?'Verification under review':'Verify your identity')),element('p',translateText(approved?'Your identity has been approved.':pending?'Your documents are awaiting review.':'Confirm your identity with a Chadian identity document.')),row('id','Republic of Chad','National identity card (CNI) or passport'),row('camera','Document photographs','Front and back of the same card'),row('face','Live face verification','Confirm that the ID belongs to you'));if(!approved&&!pending)root.append(button('Start verification',startCapture));root.append(button('Refresh verification status',refresh));}
        async function refresh(){root.replaceChildren(element('p',translateText('Checking account…')));try{const client=window.Famina?.client;if(!client)throw Error('Unavailable');const {data,error}=await client.auth.getUser();if(error||!data?.user){location.replace('login.html');return;}const result=await window.Famina.api('/identity/status',{method:'GET'});if(!['unverified','pending','verified','rejected'].includes(result?.status))throw Error('Unavailable');show(result.status);}catch(e){root.replaceChildren(hero('alert'),element('h2',translateText('Verification unavailable')),button('Try again',refresh));popup('Connection unavailable','Unable to check your verification status. Please try again.');}}
        refresh();
    }

    function renderSettingsDetail(page,title){
        page.classList.add('fp-me-details','fp-settings-page');
        if(title==='Log in with Fingerprint'||title==='Auto-logout Setting'){renderDeviceAppLock(page);return;}
        if(title==='Identity Verification'){renderIdentitySettings(page);return;}
        if(renderPaymentSecurityForm(page,title)) return;
        profileBackHeader(page,title);
        const sections=settingsSections[title];
        if(sections){
            sections.forEach(([heading,...items])=>{
                page.append(element('h3',translateText(heading),'fp-settings-heading'));
                const card=element('section',null,'fp-settings-card');
                card._securityPage=page;
                items.forEach(item=>{
                    if(['Clipboard Access'].includes(item)){
                        const line=element('div',null,'fp-settings-row');line.append(element('span',translateText(item)));
                        line.append(element('small',translateText('Unavailable until device security is connected')));card.append(line);
                    }else settingsRow(card,item);
                });page.append(card);
            });return;
        }
        if(title==='Themes'){
            const current=localStorage.getItem('famipay-theme-preference')||'Light Mode';
            ['Light Mode','Dark Mode','System Default'].forEach(option=>{
                const button=element('button',null,'fp-settings-theme'+(current===option?' selected':''));
                button.append(element('span',translateText(option)),element('span',current===option?'✓':'○'));
                button.onclick=()=>{localStorage.setItem('famipay-theme-preference',option);render();};
                page.append(button);
            });return;
        }
        if(title==='SMS Alert Settings'){
            const card=element('section',null,'fp-settings-card fp-settings-question');
            const options=[['sms_credit','Credit Alerts'],['sms_card','Card Transaction Alerts'],['sms_transfer','Transfer & Withdrawal Alerts'],['sms_other','Other Alerts']];
            const inputs={};
            options.forEach(([key,label])=>{
                const row=element('label',null,'fp-settings-row');
                const input=document.createElement('input');input.type='checkbox';input.disabled=true;inputs[key]=input;
                row.append(element('span',translateText(label)),input);card.append(row);
            });
            const consent=element('label',null,'fp-settings-row');
            const agree=document.createElement('input');agree.type='checkbox';agree.disabled=true;
            consent.append(agree,element('span',translateText('I agree to receive the selected SMS notifications. Any provider charges will be disclosed before activation.')));
            card.append(consent);
            const status=element('p','Loading preferences…','fp-settings-note');status.setAttribute('role','status');
            const save=element('button',translateText('Save preferences'),'fp-me-save');save.type='button';save.disabled=true;
            card.append(status,save);page.append(card);
            (async()=>{
                try{
                    const client=window.Famina?.client;
                    const {data:{user},error:authError}=await client.auth.getUser();
                    if(authError||!user)throw authError||new Error('Sign in required');
                    const {data,error}=await client.from('famipay_user_settings').select('sms_credit,sms_card,sms_transfer,sms_other,sms_consent_at').eq('user_id',user.id).maybeSingle();
                    if(error)throw error;
                    options.forEach(([key])=>{inputs[key].checked=!!data?.[key];inputs[key].disabled=false;});
                    agree.checked=!!data?.sms_consent_at;agree.disabled=false;
                    save.disabled=false;status.textContent='Preferences are saved to your account. SMS delivery is not active until a provider is connected.';
                    save.onclick=async()=>{
                        const selected=options.some(([key])=>inputs[key].checked);
                        if(selected&&!agree.checked){status.textContent='Please accept SMS consent before saving selected alerts.';return;}
                        save.disabled=true;save.setAttribute('aria-busy','true');status.textContent='Saving…';
                        try{
                            const payload={user_id:user.id,sms_consent_at:selected?new Date().toISOString():null,updated_at:new Date().toISOString()};
                            options.forEach(([key])=>payload[key]=inputs[key].checked);
                            const {error:writeError}=await client.from('famipay_user_settings').upsert(payload,{onConflict:'user_id'});
                            if(writeError)throw writeError;
                            status.textContent='Preferences saved. SMS delivery is not active until a provider is connected.';
                        }catch(e){status.textContent=e?.message||'Unable to save preferences.';}
                        finally{save.disabled=false;save.setAttribute('aria-busy','false');}
                    };
                }catch(e){status.textContent=e?.message||'Unable to load preferences. Apply the Supabase migration first.';}
            })();
            return;
        }
        if(title==='Change Password'){
            const card=element('section',null,'fp-settings-card fp-settings-question');
            const password=document.createElement('input');password.type='password';password.autocomplete='new-password';password.minLength=8;password.placeholder='New password (at least 8 characters)';
            const confirm=document.createElement('input');confirm.type='password';confirm.autocomplete='new-password';confirm.placeholder='Confirm new password';
            const status=element('p','','fp-settings-note');status.setAttribute('role','alert');
            const save=element('button',translateText('Change Password'),'fp-me-save');save.type='button';
            save.onclick=async()=>{
                if(password.value.length<8){status.textContent='Use at least 8 characters.';return;}
                if(password.value!==confirm.value){status.textContent='Passwords do not match.';return;}
                save.disabled=true;save.setAttribute('aria-busy','true');status.textContent='Updating password…';
                try{
                    const client=window.Famina?.client;
                    const {error}=await client.auth.updateUser({password:password.value});
                    if(error)throw error;
                    password.value='';confirm.value='';status.textContent='Password updated successfully.';
                }catch(e){status.textContent=e?.message||'Unable to change password. Please sign in again.';}
                finally{save.disabled=false;save.setAttribute('aria-busy','false');}
            };
            card.append(password,confirm,status,save);page.append(card);return;
        }
        if(title==='Forgot Password'){
            const card=element('section',null,'fp-settings-card fp-settings-question');
            card.append(element('p','Send a password reset link to your verified email address.','fp-settings-note'));
            const status=element('p','','fp-settings-note');status.setAttribute('role','status');
            const send=element('button','Send reset email','fp-me-save');send.type='button';
            send.onclick=async()=>{
                send.disabled=true;status.textContent='Sending…';
                try{
                    const client=window.Famina?.client;
                    const {data:{user},error:authError}=await client.auth.getUser();
                    if(authError||!user?.email)throw new Error('No verified email is available for password recovery.');
                    const {error}=await client.auth.resetPasswordForEmail(user.email,{redirectTo:new URL('login.html',location.href).href});
                    if(error)throw error;status.textContent='Check your email for the reset link.';
                }catch(e){status.textContent=e?.message||'Could not send reset email.';}
                finally{send.disabled=false;}
            };
            card.append(status,send);page.append(card);return;
        }
        if(title==='Security Questions'){
            page.append(element('h2',translateText('Set up security questions')));
            page.append(element('p',translateText('Protect your account from unauthorized access'),'fp-settings-note'));
            const prompts=["What is your mother's first name?","When was your mother born?","What is the name of your primary school?"];
            prompts.forEach((question,index)=>{
                const card=element('section',null,'fp-settings-card fp-settings-question');
                card.append(element('h3','Question '+(index+1)));
                const select=document.createElement('select');
                [question,'In what city were you born?','What was the name of your first teacher?'].forEach(q=>{const option=element('option',q);select.append(option);});
                const input=document.createElement('input');input.type=index===1?'date':'password';input.placeholder='Enter answer';input.autocomplete='off';
                card.append(select,input);page.append(card);
            });
            page.append(element('p',translateText('Secure enrollment is not yet available; answers are not stored.'),'fp-settings-note'));return;
        }
        if(title==='About'){
            const brand=element('h2','FAMIPAY','fp-settings-brand');page.append(brand);
            settingsCard(page,[['Terms & Conditions','settings-terms-conditions','receipt'],['Privacy Policy','settings-privacy-policy','shield']]);
            settingsCard(page,[['Version Information','settings-version-information','help']]);return;
        }
        if(title==='Feedback and Suggestions'){
            const card=element('section',null,'fp-settings-card fp-settings-question');
            const input=document.createElement('textarea');input.placeholder='Tell us how we can improve FAMIPAY';input.rows=5;card.append(input);
            const status=element('p','','fp-settings-note');status.setAttribute('role','status');
            const send=element('button',translateText('Send feedback'),'fp-me-save');send.type='button';
            send.onclick=async()=>{
                const message=input.value.trim();
                if(message.length<10||message.length>2000){status.textContent='Please enter 10 to 2000 characters.';return;}
                send.disabled=true;send.setAttribute('aria-busy','true');status.textContent='Sending…';
                try{
                    const client=window.Famina?.client;
                    const {data:{user},error:authError}=await client.auth.getUser();
                    if(authError||!user)throw authError||new Error('Sign in required');
                    const {error}=await client.from('famipay_feedback').insert({user_id:user.id,message});
                    if(error)throw error;
                    input.value='';status.textContent='Feedback received. Thank you.';
                }catch(e){status.textContent=e?.message||'Unable to submit feedback.';}
                finally{send.disabled=false;send.setAttribute('aria-busy','false');}
            };
            card.append(status,send);page.append(card);return;
        }
        if(title==='Terms & Conditions'||title==='Privacy Policy'){
            const link=element('a',translateText('Open '+title),'fp-settings-document');
            link.href=title==='Privacy Policy'?'privacy.html':'terms.html';page.append(link);return;
        }
        const panel=element('section',null,'fp-settings-card fp-settings-question');
        panel.append(element('h3',translateText(title)));
        panel.append(element('p',translateText('This feature requires a secure connected service before changes can be saved.'),'fp-settings-note'));
        page.append(panel);
    }

    function profileBackHeader(page,title) {
        const header=element('div',null,'fp-me-subheader');
        const back=element('button','‹','fp-me-back');
        back.type='button';back.setAttribute('aria-label','Back');
        back.onclick=()=>navigateBack();
        header.append(back,element('span',translateText(title)));
        page.append(header);
    }
    function renderProfileDetails(page) {
        page.classList.add('fp-me-details');
        profileBackHeader(page,'My Profile');
        const user=window.Famina?.user || {};
        const card=element('section',null,'fp-me-details-card');
        const portrait=element('button',null,'fp-me-portrait');
        portrait.type='button';portrait.setAttribute('aria-label','Change profile photo');
        portrait.append(profileAvatar('fp-me-avatar-large'));
        const camera=element('span',null,'fp-me-camera');camera.append(svgIcon('profile'));
        portrait.append(camera);portrait.onclick=()=>navigate('profile-photo');
        card.append(portrait,personalValue('strong',profileMetadata().nickname || firstName()));
        const account=element('div',null,'fp-me-account-info');
        const phone=user.phone || '';
        // The local Chad number is a wallet alias only after Supabase confirms ownership.
        // Never treat an unverified phone or an arbitrary metadata flag as a wallet account.
        const localChadPhone = value => {
            const digits=String(value || '').replace(/[^0-9]/g,'');
            if (/^235[0-9]{8}$/.test(digits)) return digits.slice(3);
            if (/^[0-9]{8}$/.test(digits)) return digits;
            return '';
        };
        const accountRow=element('div',null,'fp-me-field');
        const accountValue=element('button',translateText('Verify phone to activate'),'fp-me-verify-phone');
        accountValue.type='button';
        accountValue.onclick=()=>{
            const client=window.Famina?.client;
            const overlay=element('div',null,'fp-phone-overlay');
            const panel=element('section',null,'fp-phone-panel');
            panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Verify phone number');
            const heading=element('h2','Verify your phone');
            const info=element('p','Enter your Chad mobile number to receive a verification code by SMS. SMS delivery must be enabled in Supabase.');
            const number=document.createElement('input');number.type='tel';number.inputMode='tel';number.autocomplete='tel';number.placeholder='8-digit phone number';number.value=localChadPhone(phone);
            number.setAttribute('aria-label','Chad mobile number');
            const code=document.createElement('input');code.type='text';code.inputMode='numeric';code.autocomplete='one-time-code';code.placeholder='SMS verification code';code.setAttribute('aria-label','SMS verification code');code.hidden=true;
            const status=element('p',null,'fp-phone-status');status.setAttribute('role','status');
            const send=element('button','Send verification code','fp-phone-submit');
            const confirm=element('button','Verify code','fp-phone-submit');confirm.hidden=true;
            const cancel=element('button','Cancel','fp-phone-cancel');
            const close=()=>overlay.remove();cancel.onclick=close;
            overlay.onclick=e=>{if(e.target===overlay)close();};
            const busy=(button,on)=>{button.disabled=on;button.replaceChildren();if(on){const spinner=element('span',null,'fp-button-spinner');button.append(spinner);}else button.textContent=button===send?'Send verification code':'Verify code';};
            send.onclick=async()=>{
                const local=localChadPhone(number.value);
                if(!local){status.textContent='Enter a valid 8-digit Chad mobile number.';return;}
                if(!client?.auth?.updateUser){status.textContent='Phone verification is not available. Please try again later.';return;}
                busy(send,true);status.textContent='';
                try{
                    const {error}=await client.auth.updateUser({phone:'+235'+local});
                    if(error)throw error;
                    number.disabled=true;send.hidden=true;code.hidden=false;confirm.hidden=false;
                    status.textContent='Code requested. Enter the SMS code to verify your number.';
                }catch(e){status.textContent=e?.message||'Unable to send verification SMS.';}
                finally{busy(send,false);}
            };
            confirm.onclick=async()=>{
                if(!code.value.trim()){status.textContent='Enter the code from your SMS.';return;}
                busy(confirm,true);status.textContent='';
                try{
                    const {error}=await client.auth.verifyOtp({phone:'+235'+localChadPhone(number.value),token:code.value.trim(),type:'phone_change'});
                    if(error)throw error;
                    close();navigate('profile-details');
                }catch(e){status.textContent=e?.message||'Phone verification failed.';}
                finally{busy(confirm,false);}
            };
            panel.append(heading,info,number,code,status,send,confirm,cancel);overlay.append(panel);document.body.append(overlay);number.focus();
        };
        const accountActions=element('span',null,'fp-me-account-actions');
        accountActions.append(accountValue);
        accountRow.append(element('span',translateText('FAMIPAY Account')),accountActions);
        account.append(accountRow);
        const authClient=window.Famina?.client;
        if (authClient?.auth?.getUser) {
            authClient.auth.getUser().then(({data,error})=>{
                if(error || !page.isConnected) return;
                const verified=data?.user;
                const local=localChadPhone(verified?.phone);
                if(!verified?.phone_confirmed_at || !local) return;
                accountValue.textContent=local;
                const copy=document.createElement('button');
                copy.type='button';
                copy.className='fp-me-copy-icon';
                copy.setAttribute('aria-label','Copy FAMIPAY account number');
                copy.title='Copy account number';
                copy.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
                copy.onclick=async()=>{
                    try {
                        if(navigator.clipboard?.writeText) await navigator.clipboard.writeText(local);
                        else {
                            const field=document.createElement('textarea');field.value=local;field.style.position='fixed';field.style.opacity='0';document.body.append(field);field.select();
                            const ok=document.execCommand('copy');field.remove();if(!ok) throw new Error('Copy unavailable');
                        }
                        copy.setAttribute('aria-label','Account number copied');
                        copy.title='Copied';
                    } catch (_) { copy.title='Unable to copy. Please select the number.'; }
                };
                accountActions.append(copy);
            }).catch(()=>{});
        }
        const level=element('div',null,'fp-me-field');
        const tierButton=element('button',translateText('View Account Limits'),'fp-me-tier-link');tierButton.type='button';tierButton.onclick=()=>navigate('account-limits');level.append(element('span',translateText('Account Level')),tierButton);
        account.append(level);card.append(account);page.append(card);
        const fields=element('section',null,'fp-me-fields');
        const metadata = profileMetadata();
        const values=[
            ['Full Name',user.name || metadata.full_name || '',null],
            ['Mobile Number',localChadPhone(phone) || phone,null],
            ['Nickname',metadata.nickname || user.nickname || '', 'nickname'],
            ['Gender',metadata.gender || '', 'gender'],
            ['Date of Birth',metadata.date_of_birth || '', 'date_of_birth'],
            ['Email',user.email || '', 'email'],
            ['Address',metadata.address || '', 'address']
        ];
        values.forEach(([label,value,key])=>{
            const row=element(key?'button':'div',null,'fp-me-field'+(key?' fp-me-field-editable':''));
            if(key)row.type='button';
            row.append(element('span',translateText(label)),value ? (key==='gender'?element('span',value):personalValue('bdi',value)) : element('span',translateText('Not set')));
            if(key){row.onclick=()=>{profileEditField=key;navigate(key==='address'?'profile-address':'profile-edit');};}
            fields.append(row);
        });
        page.append(fields);
    }
    let profileEditField = 'nickname';
    function renderProfileEditor(page,key,label,oldValue) {
        page.classList.add('fp-me-photo-page','fp-me-edit-screen');
        profileBackHeader(page,'Edit '+label);
        const panel=element('section',null,'fp-me-editor');
        const header=element('div',null,'fp-me-editor-heading');
        header.append(element('h2',translateText('Edit')+' '+translateText(label)));
        const close=element('button','×');close.type='button';close.setAttribute('aria-label','Close editor');
        close.onclick=()=>navigateBack();header.append(close);panel.append(header);
        let input;
        if(key==='gender'){
            input=document.createElement('select');
            [['','Select gender'],['Male','Male'],['Female','Female'],['Prefer not to say','Prefer not to say']].forEach(([v,t])=>{const option=document.createElement('option');option.value=v;option.textContent=translateText(t);input.append(option);});
        } else {
            input=document.createElement('input');
            input.type=key==='date_of_birth'?'date':key==='email'?'email':'text';
            if(key==='date_of_birth')input.max=new Date().toISOString().slice(0,10);
            if(key==='nickname')input.maxLength=50;
            if(key==='address')input.maxLength=250;
        }
        input.value=oldValue || '';input.setAttribute('aria-label',label);panel.append(input);
        const feedback=element('div',null,'fp-me-form-feedback');
        feedback.setAttribute('role','alert');
        feedback.setAttribute('aria-live','polite');
        const showFeedback=(message,type='error')=>{
            feedback.textContent='';
            feedback.hidden=true;
            if(!message)return;
            if(window.FaminaNotifications?.show) {
                window.FaminaNotifications.show(translateText(message),type);
                return;
            }
            feedback.textContent=translateText(message);
            feedback.dataset.state=type;
            feedback.hidden=false;
        };
        feedback.hidden=true;
        const save=element('button',translateText('Save changes'),'fp-me-save');
        save.type='button';
        const buttonLabel=element('span',translateText('Save changes'),'fp-me-save-label');
        const spinner=element('span',null,'fp-me-button-spinner');
        spinner.setAttribute('aria-hidden','true');
        save.replaceChildren(buttonLabel,spinner);
        const setBusy=busy=>{
            save.disabled=busy;
            save.setAttribute('aria-busy',String(busy));
            save.classList.toggle('fp-me-saving',busy);
            buttonLabel.textContent=busy?translateText('Saving…'):translateText('Save changes');
        };
        input.addEventListener('input',()=>showFeedback(''));
        save.onclick=async()=>{
            const value=input.value.trim();
            if(!value){showFeedback('Please enter a value.');input.focus();return;}
            if(key==='email'&&!input.checkValidity()){showFeedback('Enter a valid email address.');input.focus();return;}
            const client=window.Famina?.client;
            if(!client?.auth?.updateUser){showFeedback('Account updates are unavailable.');return;}
            showFeedback('');
            setBusy(true);
            try{
                if(key==='email'){
                    const {error}=await client.auth.updateUser({email:value});
                    if(error)throw error;
                    showFeedback('Check your email to confirm the address change.','success');
                    return;
                }
                const result=await window.Famina.api('/profile/metadata',{method:'PATCH',body:{metadata:{[key]:value}}});
                const saved=result?.user_metadata?.[key];
                if(saved!==value)throw new Error('The server did not confirm this profile change. Please try again.');
                profileAuthMetadata={...profileAuthMetadata,...(result.user_metadata||{}),[key]:value};
                if(window.Famina?.user){
                    window.Famina.user.user_metadata={...(window.Famina.user.user_metadata||{}),[key]:value};
                    if(key==='nickname')window.Famina.user.nickname=value;
                }
                window.dispatchEvent(new Event('famina-auth-updated'));
                showFeedback('Changes saved to your FAMIPAY account.','success');
                setTimeout(()=>navigate('profile-details'),650);
            }catch(error){showFeedback(error?.message||'Could not save changes.');}
            finally{setBusy(false);}
        };
        panel.prepend(feedback);
        panel.append(save);page.append(panel);
    }
    const chadProvinces = ["Batha","Borkou","Chari-Baguirmi","Ennedi-Est","Ennedi-Ouest","Guéra","Hadjer-Lamis","Kanem","Lac","Logone Occidental","Logone Oriental","Mandoul","Mayo-Kebbi Est","Mayo-Kebbi Ouest","Moyen-Chari","N'Djamena","Ouaddaï","Salamat","Sila","Tandjilé","Tibesti","Wadi Fira","Barh El Gazel"];
    function renderAddressPage(page) {
        page.classList.add('fp-me-photo-page','fp-me-address-page');
        profileBackHeader(page,'Edit Address');
        const form=element('form',null,'fp-me-address-form');
        form.append(element('h2',translateText('Please fill in your current address')));
        const metadata=profileMetadata();
        const fields={};
        function field(label,key,kind='text',options=[]) {
            const group=element('label',null,'fp-me-address-group');
            group.append(element('span',translateText(label)));
            const input=document.createElement(kind==='select'?'select':'input');
            input.name=key;input.required=key!=='landmark';
            if(kind==='select'){
                const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent=translateText('Select province');input.append(placeholder);
                options.forEach(name=>{const option=document.createElement('option');option.value=name;option.textContent=name;input.append(option);});
            } else {input.type='text';input.maxLength=200;input.placeholder=translateText('Enter '+label.toLowerCase());}
            input.value=metadata['address_'+key]||'';
            fields[key]=input;group.append(input);form.append(group);
        }
        field('Province','province','select',chadProvinces);
        field('Department / Commune','department');
        field('Area / District','area');
        field('Landmark','landmark');
        field('Address','address');
        const feedback=element('p',null,'fp-me-editor-feedback');
        const save=element('button',translateText('Save'),'fp-me-save fp-me-address-save');save.type='submit';
        form.append(feedback,save);
        form.onsubmit=async event=>{
            event.preventDefault();
            if(!form.reportValidity())return;
            const client=window.Famina?.client;
            if(!client?.auth?.updateUser){feedback.textContent=translateText('Account updates are unavailable.');return;}
            const data={};Object.entries(fields).forEach(([key,input])=>data['address_'+key]=input.value.trim());
            data.address=[data.address_address,data.address_area,data.address_department,data.address_province].filter(Boolean).join(', ');
            save.disabled=true;feedback.textContent=translateText('Saving…');
            try{
                const {data:updated,error}=await client.auth.updateUser({data});if(error)throw error;
                profileAuthMetadata={...profileAuthMetadata,...(updated?.user?.user_metadata||{}),...data};
                if(window.Famina?.user)window.Famina.user.user_metadata={...(window.Famina.user.user_metadata||{}),...data};
                privateToast('Changes saved to your FAMIPAY account.');
                navigate('profile-details');
            }catch(error){privateToast(error?.message||'Could not save changes.',true);}
            finally{save.disabled=false;}
        };
        page.append(form);
    }
    function renderAccountLimits(page) {
        page.classList.add('fp-me-details','fp-me-limits-page');
        profileBackHeader(page,'Account Limits');
        const user=window.Famina?.user||{};
        const metadata=user.user_metadata||{};
        const tier=metadata.account_tier ?? metadata.kyc_tier ?? null;
        const verified=tier!==null&&tier!==undefined&&String(tier).trim()!=='';
        const info=element('section',null,'fp-me-limit-info');
        info.append(element('span',translateText('Account Info')));
        info.append(element('strong',user.phone||translateText('Account number unavailable')));
        info.append(personalValue('span',user.name||metadata.full_name||firstName()));
        if(verified)info.append(element('span',translateText('Tier')+' '+String(tier),'fp-me-limit-tier'));
        page.append(info);
        const id=element('section',null,'fp-me-limit-section');
        id.append(element('strong',translateText('Linked ID')),element('p',translateText('Identity verification details are provided by your verified account provider.')));
        page.append(id);
        const limits=element('section',null,'fp-me-limit-section');
        limits.append(element('strong',translateText('Daily Transaction Limit')));
        const amount=metadata.daily_transaction_limit;
        limits.append(element('p',amount!=null?String(amount)+' XAF':translateText('Not available until account limits are verified.')));
        page.append(limits);
        const benefits=element('section',null,'fp-me-limit-section');
        benefits.append(element('strong',translateText('Level Benefits')));
        const table=document.createElement('table');table.className='fp-me-limits-table';
        const head=document.createElement('tr');
        ['Tier','Daily transaction limit','Maximum account balance'].forEach(label=>{const th=document.createElement('th');th.textContent=translateText(label);head.append(th);});table.append(head);
        [0,1,2,3].forEach(level=>{
            const tr=document.createElement('tr');
            const cell=document.createElement('td');cell.textContent='Tier '+level+(verified&&Number(tier)===level?' · Current':'');tr.append(cell);
            ['daily_limit','balance_limit'].forEach(type=>{
                const td=document.createElement('td');const value=metadata['tier_'+level+'_'+type];
                td.textContent=value!=null?String(value)+' XAF':'—';tr.append(td);
            });table.append(tr);
        });
        benefits.append(table);
        benefits.append(element('p',translateText('Limits are displayed only when supplied by your verified account provider.')));
        page.append(benefits);
    }
    function privateToast(message, isError = false) {
        if (window.FaminaNotifications?.show) {
            window.FaminaNotifications.show(translateText(message), isError ? 'error' : 'success');
            return;
        }
        let toast = document.querySelector('.fp-private-toast');
        if (!toast) {
            toast = element('div', null, 'fp-private-toast');
            toast.setAttribute('role', isError ? 'alert' : 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.append(toast);
        }
        toast.textContent = translateText(message);
        toast.classList.toggle('fp-private-toast-error', isError);
        toast.classList.add('fp-private-toast-visible');
        clearTimeout(privateToast.timer);
        privateToast.timer = setTimeout(() => toast.classList.remove('fp-private-toast-visible'), 4200);
    }
    function systemPaymentFeedback(message, type = 'info') {
        if (window.FaminaNotifications?.show) {
            window.FaminaNotifications.show(translateText(message), type);
            return;
        }
        privateToast(message, type === 'error');
    }

    function renderProfilePhoto(page) {
        page.classList.add('fp-me-photo-page');
        profileBackHeader(page, 'Photo');
        const center = element('div', null, 'fp-me-photo-center');
        const avatar = profileAvatar('fp-me-photo-preview');
        center.append(avatar);
        page.append(center);
        const controls = element('div', null, 'fp-me-photo-controls');
        const picker = element('div', null, 'fp-photo-picker');
        picker.hidden = true;
        const crop = element('div', null, 'fp-photo-crop');
        const photo = document.createElement('img');
        photo.alt = 'Move and zoom your selected profile picture';
        photo.draggable = false;
        crop.append(photo);
        ['tl','tr','bl','br'].forEach(corner => {
            const control=element('button',corner==='tl'||corner==='bl'?'−':'+','fp-photo-corner fp-photo-corner-' + corner);
            control.type='button';
            control.setAttribute('aria-label',corner==='tl'||corner==='bl'?'Zoom out':'Zoom in');
            control.addEventListener('click',()=>{
                scale=Math.max(1,Math.min(4,scale+((corner==='tl'||corner==='bl')?-0.25:0.25)));
                apply();
            });
            crop.append(control);
        });
        const instructions = element('p', 'Drag to position · Tap the left corners to zoom out and right corners to zoom in', 'fp-photo-instructions');
        const actions = element('div', null, 'fp-photo-actions');
        const cancel = element('button', 'Cancel', 'fp-me-photo-button');
        const done = element('button', 'Done', 'fp-me-photo-button fp-photo-done');
        cancel.type = done.type = 'button';
        actions.append(cancel, done);
        picker.append(crop, instructions, actions);
        page.append(picker);
        let source = null, sourceUrl = '', scale = 1, offsetX = 0, offsetY = 0, active = new Map(), lastPinch = 0;
        const apply = () => {
            const width = crop.clientWidth || 300;
            const height = crop.clientHeight || width;
            if (!photo.naturalWidth) return;
            const fit = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
            const drawnW = photo.naturalWidth * fit * scale;
            const drawnH = photo.naturalHeight * fit * scale;
            offsetX = Math.max((width - drawnW)/2, Math.min((drawnW-width)/2, offsetX));
            offsetY = Math.max((height - drawnH)/2, Math.min((drawnH-height)/2, offsetY));
            photo.style.width = drawnW + 'px';
            photo.style.height = drawnH + 'px';
            photo.style.left = (width - drawnW)/2 + offsetX + 'px';
            photo.style.top = (height - drawnH)/2 + offsetY + 'px';
        };
        
        crop.addEventListener('pointerdown', event => { crop.setPointerCapture(event.pointerId); active.set(event.pointerId, {x:event.clientX,y:event.clientY}); lastPinch=0; });
        crop.addEventListener('pointermove', event => {
            if (!active.has(event.pointerId)) return;
            const old = active.get(event.pointerId);
            active.set(event.pointerId, {x:event.clientX,y:event.clientY});
            if (active.size === 1) { offsetX += event.clientX-old.x; offsetY += event.clientY-old.y; }
            else if (active.size === 2) {
                const [p,q] = [...active.values()];
                const distance = Math.hypot(p.x-q.x,p.y-q.y);
                if (lastPinch) scale = Math.max(1,Math.min(4,scale * distance / lastPinch));
                lastPinch=distance;
            }
            apply();
        });
        const release = event => { active.delete(event.pointerId); lastPinch=0; };
        crop.addEventListener('pointerup',release);crop.addEventListener('pointercancel',release);
        const closePicker = () => { picker.hidden=true; controls.hidden=false; if(sourceUrl)URL.revokeObjectURL(sourceUrl);sourceUrl='';source=null;active.clear(); };
        cancel.onclick = closePicker;
        const upload = async () => {
            if (!source || done.disabled) return;
            done.disabled = true;
            done.classList.add('fp-button-busy');
            const label = done.textContent; done.textContent = '';
            const spinner = element('span',null,'fp-button-spinner');done.append(spinner);
            try {
                await window.Famina?.ready;
                refreshAvatarCacheKey();
                const client=window.Famina?.client;
                if(!client?.auth||!client?.storage)throw new Error('Photo uploads are unavailable. Please try again after your account finishes loading.');
                const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
                const context=canvas.getContext('2d');
                const side=crop.clientWidth;
                const ratio=512/side;
                context.drawImage(photo,(parseFloat(photo.style.left)||0)*ratio,(parseFloat(photo.style.top)||0)*ratio,parseFloat(photo.style.width)*ratio,parseFloat(photo.style.height)*ratio);
                const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));
                if(!blob)throw new Error('Could not prepare your photo.');
                const {data,error}=await client.auth.getSession();if(error)throw error;
                const id=window.Famina?.user?.id||data?.session?.user?.id;
                if(!id)throw new Error('Please sign in again.');
                if(data?.session?.user?.id&&data.session.user.id!==id)throw new Error('Your account changed. Please reopen Profile Photo and try again.');
                const key=id+'/profile.jpg';
                const {error:uploadError}=await client.storage.from('avatars').upload(key,blob,{upsert:true,cacheControl:'3600',contentType:'image/jpeg'});
                if(uploadError)throw new Error('Photo upload failed: '+(uploadError.message||'Storage rejected the image.'));
                const {data:publicData}=client.storage.from('avatars').getPublicUrl(key);
                const url=safePhoto(publicData?.publicUrl);
                if(!url)throw new Error('The photo uploaded, but FAMIPAY could not create its public image URL.');
                const saved=await window.Famina.api('/profile/metadata',{method:'PATCH',background:true,body:{metadata:{avatar_url:url}}});
                if(saved?.user_metadata?.avatar_url!==url)throw new Error('The photo uploaded, but FAMIPAY could not save it to your profile. Please try again.');
                profileAuthMetadata={...profileAuthMetadata,...(saved.user_metadata||{}),avatar_url:url};
                if(window.Famina?.user)window.Famina.user.user_metadata={...(window.Famina.user.user_metadata||{}),avatar_url:url};
                try{if(avatarCacheKey!=='famipay-avatar:unknown')localStorage.setItem(avatarCacheKey,url);}catch(_){}
                window.dispatchEvent(new Event('famina-auth-updated'));
                avatarUrl=url+'?v='+Date.now();
                if(window.Famina?.user)window.Famina.user.avatar_url=avatarUrl;
                avatar.replaceChildren();
                const image=document.createElement('img');image.src=avatarUrl;image.alt='Profile photo';avatar.append(image);
                closePicker();
                privateToast('Profile photo updated.');
            } catch(error) { privateToast(error?.message||'Upload failed.',true); }
            finally { done.disabled=false;done.classList.remove('fp-button-busy');done.textContent=label; }
        };
        done.onclick=upload;
        [['Select from album',false],['Take a Photo',true]].forEach(([label,camera])=>{
            const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';
            if(camera)input.setAttribute('capture','user');
            input.hidden=true;
            input.onchange=()=>{
                const file=input.files?.[0];input.value='';
                if(!file)return;
                const extension=file.name?.split('.').pop()?.toLowerCase()||'';
                const extensionTypes={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
                const imageType=['image/jpeg','image/png','image/webp'].includes(file.type)?file.type:extensionTypes[extension];
                if(!imageType||file.size>50*1024*1024) {
                    privateToast('Choose a JPG, PNG or WebP image under 50 MB.',true);return;
                }
                if(sourceUrl)URL.revokeObjectURL(sourceUrl);
                source=file;sourceUrl=URL.createObjectURL(file);
                photo.onload=()=>{scale=1;offsetX=0;offsetY=0;apply();};
                photo.onerror=()=>{privateToast('This image could not be opened. Choose a JPG, PNG or WebP photo.',true);closePicker();};
                photo.src=sourceUrl;
                controls.hidden=true;picker.hidden=false;
            };
            const button=element('button',translateText(label),'fp-me-photo-button');button.type='button';
            button.onclick=()=>input.click();controls.append(input,button);
        });
        page.append(controls);
    }

    function premiumCustomerPage(screenId) {
        const page = element('div', null, 'fp-premium-page');
        if (screenId === 'my-cards') {
            renderCardsPage(page);
        } else if (screenId === 'wallet') {
            premiumTitle(page, 'My Wallet', 'Your money, in one place');
            const hero = element('section', null, 'fp-premium-wallet-hero');
            hero.append(element('p', translateText('Available Balance')));
            const amount = element('strong', '******', 'fp-premium-wallet-amount');
            const toggle = element('button', null, 'fp-premium-visibility');
            toggle.type = 'button';
            const update = () => {
                const balanceHidden=isBalanceHidden();
                amount.textContent = balanceHidden ? '******' : translateText('Wallet not connected');
                toggle.replaceChildren(svgIcon(balanceHidden ? 'eye-off' : 'eye'));
                toggle.setAttribute('aria-label', translateText(balanceHidden ? 'Show balance' : 'Hide balance'));
            };
            toggle.onclick = () => { toggleBalancePreference(); update(); };
            update();
            const balanceRow = element('div', null, 'fp-premium-balance-row');
            balanceRow.append(amount, toggle);
            hero.append(balanceRow, element('span', translateText('FCFA · FAMIPAY Wallet'), 'fp-premium-wallet-caption'));
            const actions = element('div', null, 'fp-premium-wallet-buttons');
            [['Add Money','add-money'], ['Transfer','send-money'], ['Withdraw','withdraw']].forEach(([label,id]) => {
                const button = element('button', translateText(label));
                button.type = 'button';
                button.onclick = () => navigate(id);
                actions.append(button);
            });
            hero.append(actions);
            page.append(hero);
            page.append(element('h2', translateText('Recent Activity'), 'fp-premium-section-title'));
            const empty = element('div', null, 'fp-premium-empty');
            empty.append(element('strong', translateText('No transactions yet')), element('p', translateText('Your wallet activity will appear here when a provider is connected.')));
            page.append(empty);
            const links = element('section', null, 'fp-premium-list');
            premiumAction(links, 'Transaction History', 'transaction-history', 'wallet', 'View your wallet activity');
            premiumAction(links, 'Bank Transfer', 'bank-transfer', 'send-money', 'Transfer to a bank account');
            page.append(links);
        } else if (screenId === 'express-home' || screenId === 'service-search') {
            const searching = screenId === 'service-search';
            page.classList.add('fp-all-services');
            if (searching) page.classList.add('fp-service-search-page');
            const header = element('header', null, 'fp-all-services-header');
            const back = element('button', null, 'fp-all-services-action');
            back.type = 'button';
            back.setAttribute('aria-label', translateText('Back'));
            back.append(backIcon());
            back.onclick = () => searching ? navigateBack() : navigate('home');
            header.append(back);
            if (!searching) header.append(element('h1', translateText('All Services')));
            if (!searching) {
                const action = element('button', null, 'fp-all-services-action');
                action.type = 'button';
                action.setAttribute('aria-label', translateText('Search services'));
                const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                icon.setAttribute('viewBox','0 0 24 24');
                icon.setAttribute('aria-hidden','true');
                icon.innerHTML = '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>';
                action.append(icon);
                action.onclick = () => navigate('service-search');
                header.append(action);
            }
            page.append(header);
            const sections = [
                ['Money & Transfers', [['send-money','Send'],['receive-money','Receive'],['mobile-money','Mobile Money'],['bank-transfer','Bank Transfer'],['withdraw','Withdraw'],['qr-payment','QR Payment']]],
                ['Bills & Payments', [['airtime','Airtime'],['mobile-data','Data'],['pay-bills','Pay Bills']]],
                ['Shopping & Lifestyle', [['restaurants','Food Delivery'],['online-shop','Online Shop'],['agriculture','Agriculture']]],
            ];

            const catalog = element('div', null, 'fp-premium-catalog');
            const search = document.createElement('input');
            search.type = 'search';
            search.className = 'fp-premium-search';
            search.placeholder = translateText('Search services');
            search.setAttribute('aria-label', translateText('Search services'));
            if (searching) {
                header.append(search);
                const close = element('button', null, 'fp-all-services-action');
                close.type = 'button';
                close.setAttribute('aria-label', translateText('Back'));
                close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
                close.onclick = () => navigateBack();
                header.append(close);
            }
            page.append(catalog);
            const updateCatalog = () => {
                catalog.replaceChildren();
                const query = search.value.trim().toLowerCase();
                
                sections.forEach(([title,items]) => {
                    const filtered = items.filter(([id,label]) => byId[id] && [label,translateText(label),byId[id].title].join(' ').toLowerCase().includes(query));
                    if (!filtered.length) return;
                    catalog.append(element('h2', translateText(title), 'fp-premium-section-title'));
                    const grid = element('div', null, 'fp-premium-service-grid');
                    filtered.forEach(([id,label]) => premiumService(grid,id,label));
                    catalog.append(grid);
                });
                if (!catalog.childElementCount) catalog.append(element('p', translateText('No matching services.'), 'fp-premium-empty'));
            };
            search.addEventListener('input', updateCatalog);
            updateCatalog();
            if (searching) requestAnimationFrame(() => search.focus());
        } else if (screenId === 'my-orders') {
            renderOrders(page);
        } else if (screenId === 'my-profile') {
            renderMePage(page);
        } else if (screenId === 'profile-details') {
            renderProfileDetails(page);
        } else if (screenId === 'profile-photo') {
            renderProfilePhoto(page);
        } else if (screenId === 'profile-edit') {
            const key=profileEditField;const labels={nickname:'Nickname',gender:'Gender',date_of_birth:'Date of Birth',email:'Email'};
            const user=window.Famina?.user||{};renderProfileEditor(page,key,labels[key]||key,key==='email'?(user.email||''):(profileMetadata()[key]||''));
        } else if (screenId === 'profile-address') {
            renderAddressPage(page);
        } else if (screenId === 'account-limits') {
            renderAccountLimits(page);
        } else if(screenId==='settings'){renderMeSettings(page);
        } else if(screenId==='settings-language'){renderLanguageSettings(page);
        } else if(screenId.startsWith('settings-')){renderSettingsDetail(page,byId[screenId]?.title||'Settings');
        } else if(screenId==='invitation'){profileBackHeader(page,'Invitation');const b=element('button',translateText('Share FAMIPAY'),'fp-me-signout');b.onclick=async()=>{const url=new URL('index.html',location.href).href;try{if(navigator.share)await navigator.share({title:'FAMIPAY',url});else {await navigator.clipboard.writeText(url);b.textContent=translateText('Link copied');}}catch(e){b.textContent=translateText('Unable to share. Try again.');}};page.append(b);
        } else if(screenId==='support-topic'){profileBackHeader(page,supportTopic||'Support');const card=element('section',null,'fp-me-menu');card.append(element('p',translateText('Contact support for assistance with this issue.')));meRow(card,'Help Center','help-center','help');page.append(card);
        }
        main.append(page);
    }



    // Account QR uses an explicit FAMIPAY payload; it never initiates or confirms a transfer.
    let qrCameraStream=null;
    function stopQrCamera(){if(qrCameraStream){qrCameraStream.getTracks().forEach(t=>t.stop());qrCameraStream=null;}}
    window.addEventListener('hashchange',()=>{if(location.hash!=='#qr-payment')stopQrCamera();});
    function renderQrPayment(container){
        const root=element('section',null,'fp-qr-screen');
        const top=element('header',null,'fp-qr-top');
        const back=element('button','‹','fp-qr-back');back.type='button';back.setAttribute('aria-label','Back');back.onclick=()=>{stopQrCamera();navigateBack();};
        const tabs=element('div',null,'fp-qr-tabs');
        const scanTab=element('button','Scan','fp-qr-tab');const payTab=element('button','Pay Me','fp-qr-tab');
        scanTab.type=payTab.type='button';tabs.append(scanTab,payTab);
        top.append(back,tabs);root.append(top);
        const content=element('div',null,'fp-qr-content');root.append(content);container.append(root);
        let amount=0,verifiedPhone='',accountName='',qrCanvas=null;
        const show=(message)=>{const el=element('p',message,'fp-qr-notice');content.append(el);};
        const activate=tab=>{scanTab.classList.toggle('active',tab==='scan');payTab.classList.toggle('active',tab==='pay');root.classList.toggle('fp-qr-scan-mode',tab==='scan');root.classList.toggle('fp-qr-pay-mode',tab==='pay');content.replaceChildren();stopQrCamera();};
        const loadQrLibrary=()=>new Promise((resolve,reject)=>{
            if(window.QRCode){resolve();return;}
            const existing=document.querySelector('script[data-fp-qrcode]');
            if(existing){existing.addEventListener('load',resolve,{once:true});existing.addEventListener('error',reject,{once:true});return;}
            const s=document.createElement('script');s.dataset.fpQrcode='1';
            s.src='https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
            s.onload=resolve;s.onerror=()=>reject(new Error('QR generator unavailable. Check your internet connection.'));
            document.head.append(s);
        });
        const renderPay=async()=>{
            activate('pay');
            const card=element('section',null,'fp-qr-pay-card');
            const name=element('strong','FAMIPAY','fp-qr-pay-name');
            const number=element('h1','Loading account…','fp-qr-pay-number');
            const qrBox=element('div',null,'fp-qr-code-box');
            const logo=element('span','F','fp-qr-logo');
            const footer=element('div',null,'fp-qr-pay-actions');
            const setAmount=element('button','Set Amount');const save=element('button','Save QR');
            setAmount.type=save.type='button';footer.append(setAmount,save);
            card.append(name,number,qrBox,footer);content.append(card);
            const scanShortcut=element('button',null,'fp-qr-scan-shortcut');
            scanShortcut.type='button';scanShortcut.setAttribute('aria-label','Scan QR code');
            const scanSymbol=document.createElementNS('http://www.w3.org/2000/svg','svg');
            scanSymbol.setAttribute('viewBox','0 0 24 24');scanSymbol.setAttribute('fill','none');scanSymbol.setAttribute('stroke','currentColor');scanSymbol.setAttribute('stroke-width','1.8');scanSymbol.setAttribute('stroke-linecap','round');scanSymbol.setAttribute('stroke-linejoin','round');scanSymbol.setAttribute('aria-hidden','true');
            ['M8 3H5a2 2 0 0 0-2 2v3','M16 3h3a2 2 0 0 1 2 2v3','M21 16v3a2 2 0 0 1-2 2h-3','M8 21H5a2 2 0 0 1-2-2v-3','M8 8h3v3H8z','M15 8h2v2h-2z','M8 15h3v3H8z','M15 15h3v3h-3z'].forEach(d=>{const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);scanSymbol.append(path);});
            scanShortcut.append(scanSymbol,element('span','Scan'));scanShortcut.onclick=()=>renderScan();content.append(scanShortcut);
            const client=window.Famina?.client;
            try{
                if(!client?.auth?.getUser)throw new Error('Sign in to create your personal QR.');
                const {data,error}=await client.auth.getUser();if(error)throw error;
                const user=data?.user;
                const digits=String(user?.phone||'').replace(/\D/g,'');
                if(!user?.phone_confirmed_at || !/^235[0-9]{8}$/.test(digits))throw new Error('Verify your Chad phone number in Profile Info to activate your personal QR.');
                verifiedPhone=digits.slice(3);accountName=String(window.Famina?.user?.full_name||user?.user_metadata?.full_name||'FAMIPAY Account').trim();
                name.textContent=accountName;number.textContent=verifiedPhone;
            }catch(e){number.textContent='Account not verified';show(e?.message||'Unable to load account.');setAmount.disabled=save.disabled=true;return;}
            const draw=async()=>{
                qrBox.replaceChildren();qrCanvas=null;
                try{
                    await loadQrLibrary();
                    const payload=JSON.stringify({scheme:'famipay',version:1,type:'receive',phone:'+235'+verifiedPhone,currency:'XAF',...(amount>0?{amount}: {})});
                    const target=element('div',null,'fp-qr-generated');qrBox.append(target);
                    new window.QRCode(target,{text:payload,width:256,height:256,colorDark:'#101010',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.H});
                    const original=target.querySelector('canvas');
                    if(!original)throw new Error('QR image could not be created.');
                    qrCanvas=document.createElement('canvas');qrCanvas.width=qrCanvas.height=600;
                    const ctx=qrCanvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,600,600);
                    ctx.drawImage(original,30,30,540,540);
                    // Small central mark remains within the QR high-error-correction area.
                    const brand=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src='assets/branding/famipay-mark.svg';});
                    ctx.fillStyle='#fff';ctx.beginPath();ctx.roundRect(262,262,76,76,16);ctx.fill();
                    ctx.drawImage(brand,269,269,62,62);
                    const image=document.createElement('img');image.src=qrCanvas.toDataURL('image/png');image.alt='Your FAMIPAY receive QR code';
                    qrBox.replaceChildren(image);
                }catch(e){qrBox.textContent=e?.message||'QR unavailable.';}
            };
            const makeDownload=async()=>{
                if(!qrCanvas)throw new Error('QR is not ready to save.');
                const canvas=document.createElement('canvas');canvas.width=900;canvas.height=1380;
                const ctx=canvas.getContext('2d');
                ctx.fillStyle='#1bc79f';ctx.fillRect(0,0,900,1380);
                ctx.fillStyle='#fff';ctx.font='bold 67px system-ui';ctx.textAlign='center';ctx.fillText('Pay with FAMIPAY',450,145);
                const rounded=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();};
                ctx.fillStyle='#fff';rounded(125,235,650,850,38);
                ctx.drawImage(qrCanvas,193,330,514,514);
                ctx.fillStyle='#172722';ctx.font='32px system-ui';ctx.fillText(accountName,450,925);
                ctx.font='bold 42px system-ui';ctx.fillText(verifiedPhone,450,991);
                if(amount>0){ctx.font='bold 28px system-ui';ctx.fillText(window.i18n?.formatCurrency(amount,'XAF')||amount.toLocaleString('en')+' FCFA',450,1040);}
                ctx.fillStyle='#fff';ctx.font='bold 64px system-ui';ctx.fillText('FAMIPAY',450,1265);
                return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Unable to export QR.')),'image/png'));
            };
            setAmount.onclick=()=>{
                const shade=element('div',null,'fp-qr-sheet-backdrop');
                const sheet=element('section',null,'fp-qr-amount-sheet');
                const heading=element('h2','Set Amount for QR Code');
                const close=element('button','×','fp-qr-sheet-close');close.onclick=()=>shade.remove();heading.append(close);
                const input=document.createElement('input');input.type='number';input.min='0';input.step='1';input.inputMode='numeric';input.placeholder='₣ 0';input.value=amount||'';
                const presets=element('div',null,'fp-qr-presets');
                [500,1000,2000,5000,10000,20000].forEach(n=>{const b=element('button',window.i18n?.formatCurrency(n,'XAF')||n.toLocaleString('en')+' FCFA');b.onclick=()=>{input.value=String(n);};presets.append(b);});
                const confirm=element('button','Confirm','fp-qr-confirm');
                confirm.onclick=()=>{const n=Number(input.value||0);if(!Number.isSafeInteger(n)||n<0||n>100000000){input.setCustomValidity('Enter a valid amount.');input.reportValidity();return;}amount=n;shade.remove();draw();};
                sheet.append(heading,input,presets,confirm);shade.append(sheet);shade.onclick=e=>{if(e.target===shade)shade.remove();};document.body.append(shade);input.focus();
            };
            save.onclick=async()=>{
                if(!qrCanvas){show('QR is not ready to save.');return;}
                save.disabled=true;save.replaceChildren(element('span',null,'fp-button-spinner'));
                try{
                    const blob=await makeDownload();
                    if(!blob)throw new Error('Unable to export QR.');
                    const file=new File([blob],'famipay-qr.png',{type:'image/png'});
                    if(navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file],title:'FAMIPAY QR'});}
                    else{const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='famipay-qr.png';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
                }catch(e){if(e?.name!=='AbortError')show(e?.message||'Could not save QR.');}
                finally{save.disabled=false;save.textContent='Save QR';}
            };
            await draw();
        };
        const renderScan=()=>{
            activate('scan');
            const frame=element('div',null,'fp-qr-camera');
            const video=document.createElement('video');video.autoplay=true;video.playsInline=true;video.muted=true;
            const guide=element('div',null,'fp-qr-guide');guide.append(element('span',null,'fp-qr-scan-line'));
            const cornerA=element('span',null,'fp-qr-corner fp-qr-corner-tl'),cornerB=element('span',null,'fp-qr-corner fp-qr-corner-tr'),cornerC=element('span',null,'fp-qr-corner fp-qr-corner-bl'),cornerD=element('span',null,'fp-qr-corner fp-qr-corner-br');guide.append(cornerA,cornerB,cornerC,cornerD);
            frame.append(video,guide);content.append(frame);
            const status=element('p','','fp-qr-scan-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');content.append(status);
            const actions=element('div',null,'fp-qr-camera-actions');
            const torchWrap=element('div',null,'fp-qr-torch-wrap');
            const torch=element('button',null,'fp-qr-torch-button');torch.type='button';torch.setAttribute('aria-label','Toggle flashlight');
            // Use actual vector icons, not text glyphs (which vary by Android font).
            const scannerIcon=(paths,viewBox='0 0 24 24')=>{
                const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
                svg.setAttribute('viewBox',viewBox);svg.setAttribute('aria-hidden','true');
                svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
                svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
                paths.forEach(d=>{const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);svg.append(path);});
                return svg;
            };
            const torchSymbol=element('span',null,'fp-qr-torch-icon');
            torchSymbol.append(scannerIcon(['M9 2h6v4l-1.5 2.5V12l-1.5 2-1.5-2V8.5L9 6V2Z','M8 2h8','M10 14v8h4v-8','M11 17h2']));
            torch.append(torchSymbol,element('span','Tap to turn light on','fp-qr-torch-label'));
            torchWrap.append(torch);content.append(torchWrap);
            const album=element('button',null,'fp-qr-album-button');const myQr=element('button',null,'fp-qr-myqr-button');
            album.type=myQr.type='button';
            const albumSymbol=element('span',null,'fp-qr-action-symbol');
            albumSymbol.append(scannerIcon(['M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z','M7 16l4-4 3 3 2-2 5 5','M8 9h.01']));
            album.append(albumSymbol,element('span','Album'));
            const qrSymbol=element('span',null,'fp-qr-action-symbol');
            qrSymbol.append(scannerIcon(['M3 9V4a1 1 0 0 1 1-1h5','M15 3h5a1 1 0 0 1 1 1v5','M21 15v5a1 1 0 0 1-1 1h-5','M9 21H4a1 1 0 0 1-1-1v-5','M7 7h4v4H7z','M15 7h2v2h-2z','M7 15h4v4H7z','M15 15h2v2h-2z','M19 15v4h-4']));
            myQr.append(qrSymbol,element('span','My QR'));
            actions.append(myQr,album);content.append(actions);
            myQr.onclick=()=>renderPay();
            const input=document.createElement('input');input.type='file';input.accept='image/*';input.hidden=true;content.append(input);album.onclick=()=>{status.textContent='Select a QR image from your album.';input.click();};
            const process=raw=>{
                try{
                    const payload=JSON.parse(raw);
                    if(payload.scheme!=='famipay'||payload.version!==1||payload.type!=='receive'||!/^\+235[0-9]{8}$/.test(payload.phone))throw new Error();
                    stopQrCamera();
                    status.textContent='FAMIPAY recipient: '+payload.phone.slice(4)+(payload.amount?' • '+payload.amount+' FCFA':'')+'. Payment processing is not connected yet.';
                }catch(_){status.textContent='This is not a supported FAMIPAY receive QR code.';}
            };
            const detector=typeof BarcodeDetector!=='undefined'?new BarcodeDetector({formats:['qr_code']}):null;
            input.onchange=async()=>{
                if(!input.files?.[0])return;
                if(!detector){status.textContent='QR scanning is not supported by this browser.';input.value='';return;}
                status.textContent='Scanning selected image…';album.disabled=true;
                try{const bitmap=await createImageBitmap(input.files[0]);try{const codes=await detector.detect(bitmap);if(codes.length)process(codes[0].rawValue);else status.textContent='No QR code found in this image.';}finally{bitmap.close();}}catch(_){status.textContent='Unable to read this image.';}finally{album.disabled=false;input.value='';}
            };
            torch.onclick=async()=>{const track=qrCameraStream?.getVideoTracks()[0];if(!track?.getCapabilities?.().torch){status.textContent='Flashlight unavailable on this device.';return;}try{const enabled=torch.dataset.on!=='1';await track.applyConstraints({advanced:[{torch:enabled}]});torch.dataset.on=enabled?'1':'0';torch.querySelector('.fp-qr-torch-label').textContent=enabled?'Tap to turn light off':'Tap to turn light on';}catch(_){status.textContent='Unable to control flashlight.';}};
            if(!navigator.mediaDevices?.getUserMedia){status.textContent='Camera unavailable. Use a supported secure browser.';return;}
            navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false}).then(stream=>{
                if(!frame.isConnected){stream.getTracks().forEach(t=>t.stop());return;}
                qrCameraStream=stream;video.srcObject=stream;
                if(!detector){status.textContent='Camera ready, but QR detection is not supported in this browser.';return;}
                let busy=false;const scan=async()=>{
                    if(!frame.isConnected||!qrCameraStream)return;
                    if(!busy&&video.readyState>=2){busy=true;try{const codes=await detector.detect(video);if(codes.length){process(codes[0].rawValue);return;}}catch(_){}finally{busy=false;}}
                    setTimeout(scan,350);
                };scan();
            }).catch(e=>{status.textContent='Camera access unavailable: '+(e?.message||'permission denied');});
        };
        scanTab.onclick=renderScan;payTab.onclick=renderPay;renderScan();
    }


    function renderUssdPage(container){
        const page=element('div',null,'fp-ussd-page');
        const intro=element('section',null,'fp-ussd-intro');
        intro.append(element('h2','FAMIPAY USSD'));
        intro.append(element('p','Quick payments and account services from your phone.'));
        const code=element('strong','USSD code coming soon','fp-ussd-code');
        intro.append(code);
        intro.append(element('small','FAMIPAY does not yet have an assigned operator USSD code. Do not dial OPay codes for FAMIPAY.'));
        page.append(intro);
        const control=element('section',null,'fp-ussd-card');
        const switchRow=element('label',null,'fp-ussd-switch-row');
        const text=element('span',null);text.append(element('strong','Allow USSD transactions'),element('small','Enable this preference when the service launches'));
        const toggle=document.createElement('input');toggle.type='checkbox';toggle.setAttribute('aria-label','Allow USSD transactions');
        toggle.checked=localStorage.getItem('fp-ussd-enabled')==='true';
        toggle.onchange=()=>{localStorage.setItem('fp-ussd-enabled',String(toggle.checked));};
        switchRow.append(text,toggle);control.append(switchRow);
        const services=[
            ['Transfer to Bank Account','Requires operator and bank integration','bank'],
            ['Transfer to FAMIPAY Account','Requires wallet and operator integration','wallet'],
            ['Airtime for Self','Requires telecom airtime integration','phone'],
            ['Airtime for Others','Requires telecom airtime integration','phone'],
            ['Mobile Data','Requires data bundle integration','phone'],
            ['Electricity','Requires biller integration','bolt'],
            ['SMS Alerts','Requires operator SMS integration','bell'],
            ['Get Verification Code','Use verified authentication channels','shield'],
            ['Restrict Account','Contact FAMIPAY support','shield'],
            ['Card Services','Requires card issuer integration','cards']
        ];
        services.forEach(([name,description,icon])=>{
            const row=element('div',null,'fp-ussd-row');
            const symbol=element('span',null,'fp-ussd-icon');if(iconPaths[icon])symbol.append(svgIcon(icon));else symbol.textContent='•';
            const copy=element('span',null,'fp-ussd-copy');copy.append(element('strong',name),element('small',description));
            const state=element('span','Soon','fp-ussd-pending');
            row.append(symbol,copy,state);control.append(row);
        });
        page.append(control);
        const note=element('p','No live dial code is published until an authorized provider confirms it. Turning on the preference does not activate a mobile-network service.','fp-ussd-note');
        page.append(note);container.append(page);
    }


    // Mobile Data: compact live-catalog UI. Offers are never seeded in the client.
    function renderMobileMoneyHome(container) {
        const page = element('section', null, 'fp-mobile-money-page');
        const header = element('header', null, 'fp-mobile-money-header');
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'fp-mobile-money-back';
        back.setAttribute('aria-label', translateText('Back'));
        back.append(backIcon());
        back.onclick = () => navigateBack();
        const title = element('h1', translateText('Mobile Money'));
        const history = document.createElement('button');
        history.type = 'button';
        history.className = 'fp-mobile-money-history';
        history.textContent = translateText('History');
        history.onclick = () => navigate('mobile-money-history');
        header.append(back, title, history);
        page.append(header);

        const content = element('div', null, 'fp-mobile-money-content');
        const illustration = document.createElement('div');
        illustration.className = 'fp-mobile-money-illustration';
        illustration.setAttribute('role', 'img');
        illustration.setAttribute('aria-label', translateText('Mobile money transfers illustration'));
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 340 220');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = '<path d="M35 163c-18-39 9-111 55-128 39-15 71 15 111 8 48-8 91 10 103 53 14 48-19 99-69 111-60 15-177 7-200-44Z" fill="#E8F6EF"/><circle cx="263" cy="55" r="27" fill="#C9EBDD"/><circle cx="68" cy="65" r="12" fill="#B4E4D0"/><rect x="111" y="25" width="101" height="171" rx="19" fill="#008a2e"/><rect x="119" y="35" width="85" height="146" rx="12" fill="#F9FFFC"/><rect x="145" y="187" width="34" height="4" rx="2" fill="#A9E2CC"/><rect x="132" y="57" width="59" height="12" rx="6" fill="#D8F0E5"/><rect x="132" y="79" width="59" height="46" rx="9" fill="#E8F6EF"/><path d="M145 111V101a16 16 0 0 1 32 0v10" fill="none" stroke="#008a2e" stroke-width="5" stroke-linecap="round"/><rect x="140" y="103" width="42" height="30" rx="7" fill="#008a2e"/><circle cx="161" cy="117" r="4" fill="#fff"/><circle cx="244" cy="145" r="42" fill="#008a2e"/><circle cx="244" cy="145" r="31" fill="#008a2e"/><path d="M244 121v48m-16-32 16-16 16 16" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M76 157h27m-10-10 10 10-10 10" fill="none" stroke="#008a2e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="278" cy="92" r="7" fill="#008a2e"/>';
        illustration.append(svg);
        content.append(illustration);

        const intro = element('div', null, 'fp-mobile-money-intro');
        intro.append(element('h2', translateText('Move money with Moov Money')), element('p', translateText('Add money to your FAMIPAY wallet or withdraw securely through Moov Money.')));
        content.append(intro);

        const actions = element('div', null, 'fp-mobile-money-actions');
        const makeAction = (id, heading, description, iconName) => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'fp-mobile-money-action';
            card.setAttribute('aria-label', translateText(heading));
            const icon = element('span', null, 'fp-mobile-money-action-icon');
            icon.append(svgIcon(iconName));
            const copy = element('span', null, 'fp-mobile-money-action-copy');
            copy.append(element('strong', translateText(heading)), element('small', translateText(description)));
            const arrow = element('span', null, 'fp-mobile-money-action-arrow');
            arrow.append(svgIcon('chevron-right'));
            card.append(icon, copy, arrow);
            card.onclick = () => navigate(id);
            return card;
        };
        actions.append(
            makeAction('add-money', 'Add Money', 'Add money to your FAMIPAY wallet.', 'wallet'),
            makeAction('withdraw', 'Withdraw', 'Withdraw securely to your Moov Money number.', 'arrow-up-right')
        );
        content.append(actions);

        const provider = element('section', null, 'fp-mobile-money-provider');
        const providerBrand = element('div', null, 'fp-mobile-money-provider-brand');
        const logoWrap = element('span', null, 'fp-mobile-money-logo-wrap');
        const logo = document.createElement('img');
        logo.src = 'https://commons.wikimedia.org/wiki/Special:FilePath/Moov_Africa_Togo.jpg';
        logo.alt = 'Moov Africa official logo';
        logo.loading = 'eager';
        logo.referrerPolicy = 'no-referrer';
        const logoFallback = element('strong', 'moov', 'fp-mobile-money-logo-fallback');
        logo.onerror = () => { logo.hidden = true; logoFallback.hidden = false; };
        logoFallback.hidden = true;
        logoWrap.append(logo, logoFallback);
        const brandCopy = element('span', null, 'fp-mobile-money-provider-copy');
        brandCopy.append(element('strong', translateText('Moov Money')), element('small', translateText('Chad · XAF / FCFA')));
        providerBrand.append(logoWrap, brandCopy);
        const availability = element('span', translateText('Checking availability…'), 'fp-mobile-money-availability');
        availability.setAttribute('role', 'status');
        availability.setAttribute('aria-live', 'polite');
        provider.append(providerBrand, availability);
        content.append(provider);

        const note = element('p', translateText('Sandbox transactions only. Real-money payments remain disabled.'), 'fp-mobile-money-sandbox-note');
        content.append(note);
        page.append(content);
        container.append(page);

        if (window.Famina?.api) {
            window.Famina.api('/config', {method:'GET', background:true}).then(config => {
                if (!page.isConnected) return;
                const moov = config?.payments?.find(item => item.id === 'moov_money');
                availability.textContent = moov?.enabled && moov?.sandbox
                    ? translateText('Moov Money sandbox available')
                    : translateText('Moov Money sandbox unavailable');
                availability.classList.toggle('is-available', Boolean(moov?.enabled && moov?.sandbox));
            }).catch(() => {
                if (page.isConnected) availability.textContent = translateText('Provider availability unavailable');
            });
        } else {
            availability.textContent = translateText('Provider availability unavailable');
        }
    }

    function renderMobileData(container) {
        const page=element('section',null,'fp-mobile-data-page');
        const state={provider:'airtel',phone:'',category:'Popular',view:'grid',bundles:[],loading:false};
        const networks=[
            {id:'airtel',name:'Airtel Chad',logo:'https://commons.wikimedia.org/wiki/Special:FilePath/Airtel%20Africa%20logo.svg'},
            {id:'moov',name:'Moov Africa',logo:'https://commons.wikimedia.org/wiki/Special:FilePath/Moov_Africa_Togo.jpg'}
        ];
        const recipient=element('section',null,'fp-mobile-data-recipient');
        const shell=element('div',null,'fp-mobile-data-number-shell');
        const row=element('div',null,'fp-mobile-data-number-row');
        const networkButton=document.createElement('button');networkButton.type='button';networkButton.className='fp-mobile-data-network';networkButton.setAttribute('aria-label',translateText('Choose mobile network'));networkButton.setAttribute('aria-expanded','false');
        const logo=document.createElement('img');logo.className='fp-mobile-data-logo';logo.alt='Airtel Chad';logo.src=networks[0].logo;
        const networkChevron=element('span','⌄','fp-mobile-data-chevron');networkButton.append(logo,networkChevron);
        const prefix=element('span','+235','fp-mobile-data-prefix');
        const phone=document.createElement('input');phone.type='tel';phone.inputMode='numeric';phone.autocomplete='tel-national';phone.maxLength=13;phone.placeholder='XX XX XX XX';phone.setAttribute('aria-label',translateText('Chad mobile number'));
        const savedButton=document.createElement('button');savedButton.type='button';savedButton.className='fp-mobile-data-saved';savedButton.setAttribute('aria-label',translateText('Registered and recent numbers'));savedButton.setAttribute('aria-expanded','false');savedButton.append(element('span','⌄','fp-mobile-data-chevron'));
        const contactButton=document.createElement('button');contactButton.type='button';contactButton.className='fp-mobile-data-contact';contactButton.setAttribute('aria-label',translateText('Choose from contacts'));contactButton.append(svgIcon('profile'));
        row.append(networkButton,prefix,phone,savedButton,contactButton);
        const networkMenu=element('div',null,'fp-mobile-data-popover');networkMenu.hidden=true;
        const savedMenu=element('div',null,'fp-mobile-data-popover fp-mobile-data-saved-menu');savedMenu.hidden=true;
        shell.append(row,networkMenu,savedMenu);recipient.append(shell);
        const phoneError=element('p','','fp-mobile-data-error');phoneError.setAttribute('role','alert');
        const contactStatus=element('p','','fp-mobile-data-contact-status');contactStatus.setAttribute('role','status');
        recipient.append(phoneError,contactStatus);page.append(recipient);
        const plans=element('section',null,'fp-mobile-data-plans');
        const plansHead=element('div',null,'fp-mobile-data-plans-head');plansHead.append(element('h2',translateText('Data Plans')));
        const viewTools=element('div',null,'fp-mobile-data-view-tools');
        const gridButton=element('button',null,'fp-mobile-data-view is-active');gridButton.type='button';gridButton.setAttribute('aria-label',translateText('Grid view'));
        const listButton=element('button',null,'fp-mobile-data-view');listButton.type='button';listButton.setAttribute('aria-label',translateText('List view'));
        const viewIcon=(list)=>{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');for(let y=0;y<3;y++){for(let x=0;x<(list?1:3);x++){const rect=document.createElementNS(svg.namespaceURI,'rect');rect.setAttribute('x',String(3+x*7));rect.setAttribute('y',String(3+y*7));rect.setAttribute('width',list?'18':'5');rect.setAttribute('height','5');rect.setAttribute('rx','1');rect.setAttribute('fill','currentColor');svg.append(rect);}}return svg;};gridButton.append(viewIcon(false));listButton.append(viewIcon(true));viewTools.append(gridButton,listButton);plansHead.append(viewTools);plans.append(plansHead);
        const categories=element('div',null,'fp-mobile-data-categories');
        const categoryNames=['Popular','Daily','Weekly','Monthly','Night'];
        const categoryButtons=new Map();
        categoryNames.forEach(name=>{const button=element('button',translateText(name),'fp-mobile-data-category'+(name===state.category?' is-active':''));button.type='button';button.onclick=()=>{bundleGrid.replaceChildren();state.category=name;categoryButtons.forEach((b,k)=>b.classList.toggle('is-active',k===name));loadBundles();};categoryButtons.set(name,button);categories.append(button);});
        plans.append(categories);
        const status=element('div',translateText('Loading available data bundles…'),'fp-mobile-data-status');status.setAttribute('role','status');
        const bundleGrid=element('div',null,'fp-mobile-data-grid');plans.append(status,bundleGrid);page.append(plans);container.append(page);
        const digits=value=>String(value||'').replace(/\D/g,'');
        const normalise=value=>{let n=digits(value);if(n.startsWith('00235')&&n.length===13)n=n.slice(5);else if(n.startsWith('235')&&n.length===11)n=n.slice(3);return /^\d{8}$/.test(n)?n:'';};
        const format=value=>String(value||'').replace(/\D/g,'').slice(0,8).replace(/(\d{2})(?=\d)/g,'$1 ').trim();
        const setPhone=value=>{state.phone=normalise(value);phone.value=format(state.phone);phoneError.textContent=state.phone?'':translateText('Enter a valid 8-digit Chad phone number (+235).');};
        const closeMenus=()=>{networkMenu.hidden=true;savedMenu.hidden=true;networkButton.setAttribute('aria-expanded','false');savedButton.setAttribute('aria-expanded','false');};
        const toggle=(menu,button)=>{const opening=menu.hidden;closeMenus();if(opening){menu.hidden=false;button.setAttribute('aria-expanded','true');}};
        const renderNetworkMenu=()=>{networkMenu.replaceChildren();networks.forEach(item=>{const option=document.createElement('button');option.type='button';option.className='fp-mobile-data-option'+(state.provider===item.id?' is-selected':'');const img=document.createElement('img');img.src=item.logo;img.alt='';option.append(img,element('strong',translateText(item.name)));if(state.provider===item.id)option.append(element('span','✓'));option.onclick=()=>{bundleGrid.replaceChildren();state.provider=item.id;logo.src=item.logo;logo.alt=item.name;closeMenus();renderNetworkMenu();loadBundles();};networkMenu.append(option);});};
        const recent=()=>{try{return JSON.parse(sessionStorage.getItem('famipay-airtime-recent-numbers')||'[]').filter(n=>/^\d{8}$/.test(n));}catch{return[];}};
        const renderSaved=()=>{savedMenu.replaceChildren();const user=window.Famina?.user||{};const registered=normalise(user.phone||user.phone_number||'');const items=[];if(registered)items.push({number:registered,label:translateText('Me')});recent().filter(n=>n!==registered).slice(0,5).forEach(number=>items.push({number,label:translateText('Recent')}));if(!items.length)savedMenu.append(element('p',translateText('No registered or recent numbers available.')));items.forEach(item=>{const b=document.createElement('button');b.type='button';b.className='fp-mobile-data-option';b.append(element('small',item.label),element('strong','+235 '+format(item.number)));b.onclick=()=>{setPhone(item.number);closeMenus();};savedMenu.append(b);});};
        renderNetworkMenu();networkButton.onclick=()=>toggle(networkMenu,networkButton);savedButton.onclick=()=>{renderSaved();toggle(savedMenu,savedButton);};
        phone.oninput=()=>{let n=digits(phone.value);if(n.startsWith('00235')&&n.length===13)n=n.slice(5);else if(n.startsWith('235')&&n.length===11)n=n.slice(3);state.phone=n.slice(0,8);const shown=format(state.phone);if(phone.value!==shown)phone.value=shown;phoneError.textContent='';};
        phone.addEventListener('blur',()=>{if(state.phone.length===8){try{sessionStorage.setItem('famipay-airtime-recent-numbers',JSON.stringify([state.phone,...recent().filter(n=>n!==state.phone)].slice(0,6)));}catch{}}});
        page.addEventListener('click',event=>{if(!shell.contains(event.target))closeMenus();});
        const fillContact=contact=>{const raw=Array.isArray(contact?.tel)?contact.tel[0]:contact?.tel||contact?.phoneNumber||'';const number=normalise(raw);if(!number){contactStatus.textContent=translateText('Select a valid 8-digit Chad phone number.');return;}setPhone(number);contactStatus.textContent=contact?.name||translateText('Contact number selected.');};
        contactButton.onclick=async()=>{contactStatus.textContent='';try{if(window.FaminaNativeContacts?.pickPhoneNumber){const selected=await window.FaminaNativeContacts.pickPhoneNumber();if(selected?.phoneNumber)fillContact({tel:selected.phoneNumber,name:selected.name});return;}if(navigator.contacts?.select){const selected=await navigator.contacts.select(['name','tel'],{multiple:false});if(selected?.length)fillContact(selected[0]);return;}contactStatus.textContent=translateText('Contact picker unavailable here. Enter the number manually in the field.');phone.focus();}catch{contactStatus.textContent=translateText('Contact selection cancelled. You can enter the number manually.');}};
        const valueOf=(item,...keys)=>{for(const key of keys)if(item?.[key]!==undefined&&item[key]!==null)return item[key];return null;};
        const renderBundles=items=>{bundleGrid.replaceChildren();const filtered=items.filter(item=>{const cat=String(item.category||item.period_type||'Popular').toLowerCase();return state.category==='Popular'||cat===state.category.toLowerCase()||cat===state.category.toLowerCase().replace(/ly$/,'');});if(!filtered.length){status.textContent=translateText('No data bundles are currently available for this network and category.');return;}status.textContent='';filtered.forEach(item=>{const allowance=valueOf(item,'allowance','data_amount','volume');const unit=String(valueOf(item,'unit','data_unit')||'MB').toUpperCase();const validity=valueOf(item,'validity','validity_label','duration');const price=Number(valueOf(item,'price','amount','price_xaf'));if(!Number.isFinite(Number(allowance))||Number(allowance)<=0||!['MB','GB'].includes(unit)||!validity||!Number.isSafeInteger(price)||price<=0||!item.id)return;const card=document.createElement('button');card.type='button';card.className='fp-mobile-data-card';const size=element('span',null,'fp-mobile-data-allowance');size.append(element('strong',Number(allowance).toLocaleString()),element('small',unit));card.append(size,element('span',String(validity),'fp-mobile-data-validity'),element('strong',price.toLocaleString()+' FCFA','fp-mobile-data-price'));card.onclick=()=>{if(!state.phone||state.phone.length!==8){phoneError.textContent=translateText('Enter a valid 8-digit Chad phone number (+235).');phone.focus();return;}try{sessionStorage.setItem('famipay-mobile-data-draft',JSON.stringify({provider:state.provider,phone:state.phone,bundle:{id:String(item.id),name:String(item.name||item.title||allowance+' '+unit),allowance:Number(allowance),unit,validity:String(validity),price}}));}catch{}navigate('mobile-data-review');};bundleGrid.append(card);});if(!bundleGrid.childElementCount)status.textContent=translateText('The provider returned no usable bundle offers.');};
        let catalogRequest=0;const loadBundles=async()=>{const request=++catalogRequest;state.loading=true;status.textContent='';try{if(!window.Famina?.api)throw new Error('api_unavailable');const result=await window.Famina.api('/mobile-data/catalog?operator='+encodeURIComponent(state.provider)+'&category='+encodeURIComponent(state.category),{background:true});if(!page.isConnected||request!==catalogRequest)return;const items=Array.isArray(result)?result:(Array.isArray(result?.bundles)?result.bundles:[]);state.bundles=items;renderBundles(items);}catch(error){if(!page.isConnected||request!==catalogRequest)return;bundleGrid.replaceChildren();status.textContent=translateText('Data bundles are currently unavailable for this network.');const retry=document.createElement('button');retry.type='button';retry.className='fp-mobile-data-retry';retry.textContent=translateText('Retry');retry.onclick=loadBundles;bundleGrid.append(retry);}finally{if(request===catalogRequest)state.loading=false;}};
        gridButton.onclick=()=>{state.view='grid';bundleGrid.classList.remove('is-list');gridButton.classList.add('is-active');listButton.classList.remove('is-active');};
        listButton.onclick=()=>{state.view='list';bundleGrid.classList.add('is-list');listButton.classList.add('is-active');gridButton.classList.remove('is-active');};
        loadBundles();
    }

    function renderMobileDataReview(container) {
        const page=element('section',null,'fp-mobile-data-page fp-mobile-data-review');
        const draft=(()=>{try{return JSON.parse(sessionStorage.getItem('famipay-mobile-data-draft')||'null');}catch{return null;}})();
        const header=element('header',null,'fp-mobile-data-header');const back=element('button','‹','fp-mobile-data-back');back.type='button';back.onclick=()=>navigate('mobile-data');header.append(back,element('h1',translateText('Review data purchase')));page.append(header);
        if(!draft?.bundle){page.append(element('p',translateText('No data bundle is ready for review.')));container.append(page);return;}
        const card=element('section',null,'fp-mobile-data-review-card');
        const rows=[['Network',draft.provider==='airtel'?'Airtel Chad':'Moov Africa'],['Recipient','+235 '+formatMobileDataPhone(draft.phone)],['Data allowance',draft.bundle.allowance+' '+draft.bundle.unit],['Validity',draft.bundle.validity],['Bundle price',Number(draft.bundle.price).toLocaleString()+' FCFA'],['Fees',translateText('Unavailable until an approved provider fee schedule is connected.')],['Total',translateText('Not available')]];
        rows.forEach(([label,value])=>{const row=element('div',null,'fp-mobile-data-review-row');row.append(element('span',translateText(label)),element('strong',String(value)));card.append(row);});
        card.append(element('p',translateText('Payment is disabled. FAMIPAY has no approved data-vend provider or server fee schedule configured. No wallet debit will occur.')));
        page.append(card);
        const disabled=element('button',translateText('Continue to payment'),'fp-mobile-data-disabled');disabled.type='button';disabled.disabled=true;disabled.setAttribute('aria-disabled','true');page.append(disabled);
        container.append(page);
    }
    function formatMobileDataPhone(value){return String(value||'').replace(/\D/g,'').replace(/(\d{2})(?=\d)/g,'$1 ').trim();}

    // Purpose-built service screens. Preserve the existing visual language and route shell.

    function renderChadBills(container, serviceHeader) {
        const root = element('section', null, 'fp-chad-bills');
        const style = element('style');
        style.textContent = `
        .fp-chad-bills{display:grid;gap:14px;padding:12px;color:#173b2d;width:100%;max-width:none;margin:0;box-sizing:border-box}
        .fp-chad-bills *{box-sizing:border-box}
        .fp-chad-bills [hidden]{display:none!important}
        .fp-chad-bills .bill-hero{background:linear-gradient(135deg,#078b3c,#006d32);color:#fff;border-radius:18px;padding:18px;display:grid;gap:6px;box-shadow:0 8px 24px #087d351c}
        .fp-chad-bills .bill-hero h2,.fp-chad-bills .bill-hero p{color:#fff;margin:0}
        .fp-chad-bills .bill-hero h2{font-size:25px;line-height:1.15}
        .fp-chad-bills .bill-hero small{color:#e2f5e9;font-size:12px}
        .fp-chad-bills h3{font-size:15px;margin:2px 0 0}
        .fp-chad-bills .bill-section{display:grid;gap:9px}
        .fp-chad-bills .bill-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
        .fp-chad-bills button.bill-provider{min-width:0;min-height:98px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:6px;text-align:start;background:#fff;border:1px solid #e0e9e3;border-radius:15px;padding:11px;color:#173b2d;font:inherit;cursor:pointer;box-shadow:0 2px 8px #173b2d08;transition:border-color .16s,transform .16s,box-shadow .16s}
        .fp-chad-bills button.bill-provider:active{transform:scale(.985)}
        .fp-chad-bills button.bill-provider:hover{border-color:#91c6a6;box-shadow:0 7px 18px #173b2d10}
        .fp-chad-bills .bill-logo{height:34px;min-width:74px;max-width:100%;display:flex;align-items:center;justify-content:flex-start;font-weight:850;font-size:16px;letter-spacing:-.5px}
        .fp-chad-bills .bill-logo img{display:block;max-width:100px;max-height:32px;object-fit:contain}
        .fp-chad-bills .bill-provider strong{font-size:13px;line-height:1.2}
        .fp-chad-bills .bill-provider small{font-size:11px;color:#65756c;line-height:1.2}
        .fp-chad-bills .bill-provider .bill-soon{font-size:10px;font-weight:700;color:#8a6415;background:#fff6df;border-radius:20px;padding:3px 7px}
        .fp-chad-bills .bill-provider .bill-ready{font-size:10px;font-weight:700;color:#087b39;background:#e9f7ee;border-radius:20px;padding:3px 7px}
        .fp-chad-bills .bill-step{display:grid;gap:14px}
        .fp-chad-bills .bill-step-top{display:flex;align-items:center;gap:10px}
        .fp-chad-bills .bill-back{width:38px;height:38px;border:1px solid #dce8e0;border-radius:12px;background:#fff;color:#173b2d;font-size:20px}
        .fp-chad-bills .bill-progress{display:flex;gap:5px;margin:2px 0}
        .fp-chad-bills .bill-progress span{height:4px;flex:1;border-radius:8px;background:#e4ebe6}
        .fp-chad-bills .bill-progress span.active{background:#078b3c}
        .fp-chad-bills .bill-provider-panel,.fp-chad-bills .bill-info-panel{border:1px solid #e1eae4;border-radius:16px;background:#fff;padding:16px;display:grid;gap:10px}
        .fp-chad-bills .bill-provider-heading{display:flex;align-items:center;gap:12px}
        .fp-chad-bills .bill-provider-emblem{width:52px;height:52px;flex:0 0 52px;border-radius:14px;background:#f0f7f2;display:grid;place-items:center;font-size:19px;font-weight:850;color:#087b39}
        .fp-chad-bills .bill-provider-heading h2{margin:0;font-size:19px}
        .fp-chad-bills .bill-provider-heading p{margin:2px 0 0;color:#65756c;font-size:12px}
        .fp-chad-bills label{display:grid;gap:6px;font-size:12px;font-weight:700}
        .fp-chad-bills input{width:100%;min-width:0;height:46px;border:1px solid #dce5df;border-radius:11px;padding:10px 12px;background:#fff;color:#173b2d;font:inherit;font-size:15px}
        .fp-chad-bills .bill-note{font-size:12px;color:#64766c;margin:0;line-height:1.55}
        .fp-chad-bills .bill-alert{background:#fff8e8;border:1px solid #f1dfb5;color:#75551a;border-radius:12px;padding:12px;font-size:12px;line-height:1.5}
        .fp-chad-bills .bill-submit{background:#078b3c;color:#fff;border:0;border-radius:12px;min-height:48px;padding:12px 16px;font-weight:750;font-size:14px}
        .fp-chad-bills .bill-submit:disabled{opacity:.45}
        .fp-chad-bills .bill-secondary{background:#fff;color:#078b3c;border:1px solid #b9d9c4;border-radius:12px;min-height:46px;padding:10px 14px;font-weight:700}
        .fp-chad-bills button:focus-visible,.fp-chad-bills input:focus-visible{outline:2px solid #078b3c;outline-offset:2px}
        @media(min-width:560px){.fp-chad-bills{max-width:720px;margin:0 auto}.fp-chad-bills .bill-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
        `;
        root.append(style);
        const language = String(window.i18n?.getCurrentLanguage?.() || document.documentElement.lang || 'en').toLowerCase().split('-')[0];
        const t = (en,fr,ar) => language === 'fr' ? fr : language === 'ar' ? ar : en;
        if(language==='ar') root.dir='rtl';
        const headerBack=serviceHeader?.querySelector('.fp-service-back');
        const headerTitle=serviceHeader?.querySelector('.fp-service-header-title');
        const headerHistory=serviceHeader?.querySelector('.fp-service-history');
        const originalBack=headerBack?.onclick;
        const originalTitle=headerTitle?.textContent;
        const hero=element('div',null,'bill-hero');
        hero.append(element('small','🇹🇩 '+t('Chad · XAF','Tchad · XAF','تشاد · XAF')),
            element('h2',t('Pay your bills','Payez vos factures','ادفع فواتيرك')),
            element('p',t('Manage your essential bills with FAMIPAY.','Gérez vos factures essentielles avec FAMIPAY.','أدر فواتير خدماتك الأساسية مع FAMIPAY.')));
        const utilitySection=element('section',null,'bill-section');
        utilitySection.append(element('h3',t('Electricity & water','Électricité et eau','الكهرباء والمياه')));
        const utilityGrid=element('div',null,'bill-grid');
        const internetSection=element('section',null,'bill-section');
        internetSection.append(element('div',null,'bill-section-heading'));
        internetSection.firstChild.append(element('h3',t('Internet providers','Fournisseurs Internet','مزودو الإنترنت')),
            element('p',t('Choose your home or business connection provider.','Choisissez votre fournisseur Internet résidentiel ou professionnel.','اختر مزود الإنترنت المنزلي أو التجاري.')));
        const internetGrid=element('div',null,'bill-grid');
        const stepScreen=element('section',null,'bill-step');stepScreen.hidden=true;
        const providers=[
            {name:'Starlink',desc:t('Satellite internet','Internet par satellite','إنترنت عبر الأقمار الصناعية'),short:'STARLINK',logo:'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/Starlink_logo_-_white_background.svg/512px-Starlink_logo_-_white_background.svg.png',type:'internet',status:'coming',ref:t('Starlink service or account ID','Identifiant de service ou de compte Starlink','معرّف خدمة أو حساب ستارلينك')},
            {name:'ILNET Telecom',desc:t('4G, fibre & Starlink services','Services 4G, fibre et Starlink','خدمات 4G والألياف وStarlink'),short:'ILNET',logo:'https://www.ilnet-telecoms.td/assets/LOGO-ILNET-D3Hmn1EZ.png',type:'internet',status:'coming',ref:t('ILNET customer or subscription ID','Identifiant client ou abonnement ILNET','رقم عميل أو اشتراك ILNET')},
            {name:'Albidey Net',desc:t('Internet services','Services Internet','خدمات الإنترنت'),short:'ALBIDEY',logo:'https://albideynet.net/favicon.ico',type:'internet',status:'coming',ref:t('Albidey customer or subscription ID','Identifiant client ou abonnement Albidey','رقم عميل أو اشتراك Albidey')},
            {name:'Fifty Connect',desc:t('Wi-Fi & internet services','Services Wi-Fi et Internet','خدمات Wi-Fi والإنترنت'),short:'FIFTY',logo:'https://connect.fiftybusiness.com/favicon.ico',type:'internet',status:'coming',ref:t('Fifty Connect customer ID','Identifiant client Fifty Connect','رقم عميل Fifty Connect')}
        ];
        const utilities=[
            {name:'SNE',desc:t('Electricity','Électricité','الكهرباء'),short:'SNE',ref:t('Meter or customer number','Numéro de compteur ou de client','رقم العداد أو العميل')},
            {name:'STE',desc:t('Water supply','Eau','المياه'),short:'STE',ref:t('Customer reference number','Référence client','الرقم المرجعي للعميل')}
        ];
        const makeCard=(provider,grid)=>{
            const b=element('button',null,'bill-provider');b.type='button';
            const logo=element('span',null,'bill-logo');logo.setAttribute('aria-hidden','true');
            if(provider.logo){const image=document.createElement('img');image.src=provider.logo;image.alt='';image.loading='lazy';image.onerror=()=>{logo.replaceChildren(document.createTextNode(provider.short));};logo.append(image);}else logo.textContent=provider.short;
            if(provider.name==='Starlink'){logo.style.color='#111827';logo.style.letterSpacing='1.5px';}
            if(provider.name==='ILNET Telecom'){logo.style.color='#087b39';}
            if(provider.name==='Albidey Net'){logo.style.color='#2366a5';}
            if(provider.name==='Fifty Connect'){logo.style.color='#6b4ca5';}
            if(provider.name==='SNE'){logo.style.color='#d69a00';}
            if(provider.name==='STE'){logo.style.color='#258ac4';}
            b.append(logo,element('strong',provider.name),element('small',provider.desc));
            if(provider.status==='coming')b.append(element('span',t('Coming soon','Bientôt disponible','قريبًا'),'bill-soon'));
            else if(provider.type!=='internet')b.append(element('span',t('Bill service','Service de facture','خدمة الفواتير'),'bill-ready'));
            b.onclick=()=>openProvider(provider);grid.append(b);
        };
        utilities.forEach(p=>makeCard(p,utilityGrid));
        providers.forEach(p=>makeCard(p,internetGrid));
        utilitySection.append(utilityGrid);
        internetSection.append(internetGrid);
        const accountStep=element('section',null,'bill-info-panel');
        const stepHead=element('div',null,'bill-provider-heading');
        const emblem=element('div',null,'bill-provider-emblem');
        const providerTitle=element('h2','');
        const providerDescription=element('p','');
        const titleStack=element('div');titleStack.append(providerTitle,providerDescription);stepHead.append(emblem,titleStack);
        const progress=element('div',null,'bill-progress');
        for(let i=0;i<3;i++){const p=element('span');if(i===0)p.classList.add('active');progress.append(p);}
        const refLabel=element('label',t('Subscription or customer reference','Référence d’abonnement ou client','مرجع الاشتراك أو العميل'));
        const reference=element('input');reference.type='text';reference.autocomplete='off';reference.maxLength=100;reference.placeholder=t('Enter your provider reference','Saisissez votre référence fournisseur','أدخل مرجع المزود');
        refLabel.append(reference);
        const accountNotice=element('p',t('Your account details and exact renewal price will be requested from the provider.','Les informations du compte et le prix exact du renouvellement seront demandés au fournisseur.','سيتم طلب تفاصيل حسابك وسعر التجديد الدقيق من المزود.'),'bill-note');
        const verifyButton=element('button',t('Continue','Continuer','متابعة'),'bill-submit');verifyButton.type='button';verifyButton.disabled=true;
        const providerUnavailable=element('div',t('This provider is not connected to FAMIPAY yet. Account verification and payments are unavailable. No amount will be estimated and no money can be debited.','Ce fournisseur n’est pas encore connecté à FAMIPAY. La vérification du compte et les paiements sont indisponibles. Aucun montant ne sera estimé et aucun argent ne sera débité.','هذا المزود غير متصل بـ FAMIPAY بعد. التحقق من الحساب والدفع غير متاحين. لن يتم تقدير أي مبلغ ولن يتم خصم أي أموال.'),'bill-alert');
        const backButton=element('button',t('Back to providers','Retour aux fournisseurs','العودة إلى المزودين'),'bill-secondary');backButton.type='button';
        accountStep.append(stepHead,progress,refLabel,accountNotice,providerUnavailable,verifyButton,backButton);
        const stepMessage=element('div',null,'bill-provider-panel');
        const stepMessageTitle=element('h2',t('Subscription verification','Vérification de l’abonnement','التحقق من الاشتراك'));
        const stepMessageBody=element('p',t('A live provider connection is required to confirm the customer account and exact subscription price.','Une connexion active au fournisseur est nécessaire pour confirmer le compte client et le prix exact de l’abonnement.','يلزم اتصال مباشر بالمزود لتأكيد حساب العميل والسعر الدقيق للاشتراك.'),'bill-note');
        const stepMessageAlert=element('div',t('Coming soon — this provider cannot accept payments through FAMIPAY yet.','Bientôt disponible — ce fournisseur ne peut pas encore accepter les paiements via FAMIPAY.','قريبًا — لا يمكن لهذا المزود قبول المدفوعات عبر FAMIPAY بعد.'),'bill-alert');
        const messageBack=element('button',t('Choose another provider','Choisir un autre fournisseur','اختر مزودًا آخر'),'bill-secondary');messageBack.type='button';
        stepMessage.append(stepMessageTitle,stepMessageBody,stepMessageAlert,messageBack);
        stepScreen.append(accountStep,stepMessage);
        const backToList=()=>{stepScreen.hidden=true;hero.hidden=false;utilitySection.hidden=false;internetSection.hidden=false;if(headerBack)headerBack.onclick=originalBack;if(headerTitle)headerTitle.textContent=originalTitle;if(headerHistory)headerHistory.hidden=false;};
        let selectedProvider=null;
        function openProvider(provider){
            selectedProvider=provider;
            if(provider.type==='internet'){
                hero.hidden=true;utilitySection.hidden=true;internetSection.hidden=true;stepScreen.hidden=false;
                accountStep.hidden=false;stepMessage.hidden=true;
                providerTitle.textContent=provider.name;providerDescription.textContent=provider.desc;emblem.textContent=provider.short.slice(0,2);
                refLabel.firstChild.textContent=provider.ref;reference.value='';reference.placeholder=provider.ref;verifyButton.disabled=true;
                providerUnavailable.hidden=false;accountNotice.hidden=false;
                if(headerBack)headerBack.onclick=backToList;if(headerTitle)headerTitle.textContent=provider.name;if(headerHistory)headerHistory.hidden=true;
                scrollTop();
            }else{
                selectedProvider=provider;
                hero.hidden=true;utilitySection.hidden=true;internetSection.hidden=true;stepScreen.hidden=false;
                accountStep.hidden=false;stepMessage.hidden=true;
                providerTitle.textContent=provider.name;providerDescription.textContent=provider.desc;emblem.textContent=provider.short;
                refLabel.firstChild.textContent=provider.ref;reference.value='';reference.placeholder=provider.ref;verifyButton.disabled=true;
                providerUnavailable.textContent=t('Bill payment integration is not active. This screen is for the provider selection design only.','L’intégration du paiement de facture n’est pas active. Cet écran présente uniquement le choix du fournisseur.','تكامل دفع الفواتير غير نشط. هذه الشاشة لعرض اختيار المزود فقط.');
                accountNotice.textContent=t('A verified provider connection is required before FAMIPAY can display a bill or accept payment.','Une connexion fournisseur vérifiée est nécessaire avant que FAMIPAY puisse afficher une facture ou accepter un paiement.','يلزم اتصال موثق بالمزود قبل أن تعرض FAMIPAY فاتورة أو تقبل الدفع.');
                providerUnavailable.hidden=false;accountNotice.hidden=false;
                if(headerBack)headerBack.onclick=backToList;if(headerTitle)headerTitle.textContent=provider.name;if(headerHistory)headerHistory.hidden=true;
                scrollTop();
            }
        }
        reference.oninput=()=>{verifyButton.disabled=!reference.value.trim();};
        verifyButton.onclick=()=>{
            if(!selectedProvider||!reference.value.trim())return;
            accountStep.hidden=true;stepMessage.hidden=false;
            stepMessageTitle.textContent=t('Provider connection required','Connexion fournisseur requise','يلزم الاتصال بالمزود');
            stepMessageBody.textContent=t('FAMIPAY must verify this reference with '+selectedProvider.name+' and retrieve the subscription from its authorised system before showing a renewal amount.','FAMIPAY doit vérifier cette référence auprès de '+selectedProvider.name+' et récupérer l’abonnement depuis son système autorisé avant d’afficher un montant de renouvellement.','يجب على FAMIPAY التحقق من هذا المرجع لدى '+selectedProvider.name+' واسترداد الاشتراك من نظامه المعتمد قبل عرض مبلغ التجديد.');
            stepMessageAlert.textContent=t('No provider API is connected yet. No subscription price, payment PIN, wallet debit or success receipt will be fabricated.','Aucune API fournisseur n’est encore connectée. Aucun prix d’abonnement, code PIN, débit de portefeuille ou reçu de réussite ne sera simulé.','لا توجد واجهة API للمزود متصلة بعد. لن يتم اختلاق سعر اشتراك أو رمز PIN أو خصم المحفظة أو إيصال نجاح.');
            progress.querySelectorAll('span').forEach((p,i)=>p.classList.toggle('active',i<2));
            if(headerTitle)headerTitle.textContent=t('Verify subscription','Vérifier l’abonnement','التحقق من الاشتراك');
            scrollTop();
        };
        backButton.onclick=backToList;messageBack.onclick=backToList;
        function scrollTop(){container.scrollTop=0;root.scrollIntoView({block:'start'});}
        const homeNodes=[hero,utilitySection,internetSection];
        const restore=()=>{homeNodes.forEach(n=>n.hidden=false);backToList();};
        if(headerBack)headerBack.onclick=restore;
        if(headerTitle)headerTitle.textContent=t('Pay Bills','Payer des factures','دفع الفواتير');
        if(headerHistory)headerHistory.hidden=false;
        root.append(hero,utilitySection,internetSection,stepScreen);
        container.append(root);
    }
    function renderServiceContent(screen, container, serviceHeader = null) {
        const id = screen.id;
        if(id==='pay-bills'){renderChadBills(container,serviceHeader);return;}
        if(id==='mobile-money-history'){profileBackHeader(container,'Mobile Money history');renderRealTransactions(container,'mobile_money');return;}
        if(id==='mobile-data'){renderMobileData(container);return;}
        if(id==='mobile-data-review'){renderMobileDataReview(container);return;}
        if(id==='mobile-data-history'){profileBackHeader(container,'Mobile Data history');renderRealTransactions(container);return;}
        if(id==='qr-payment'){renderQrPayment(container);return;}
        if(id==='famipay-ussd'){renderUssdPage(container);return;}
        const section = (title, description) => {
            const card = element('section', null, 'fp-native-card');
            card.append(element('h2', translateText(title)));
            if (description) card.append(element('p', translateText(description)));
            container.append(card);
            return card;
        };
        const action = (card, label, destination) => {
            if (!byId[destination]) return;
            const button = element('button', translateText(label), 'fp-native-primary');
            button.type = 'button';
            button.onclick = () => navigate(destination);
            card.append(button);
        };
        const info = (title, description, links = []) => {
            const card = section(title, description);
            links.forEach(([label, destination]) => action(card, label, destination));
        };
        if (id === 'airtime') {
            const page = element('section', null, 'fp-airtime-page');
            const state = {provider:'airtel', phone:'', amount:'1000'};
            const phoneBlock=element('section',null,'fp-airtime-section fp-airtime-recipient-section');
            const rowShell=element('div',null,'fp-airtime-number-shell');
            const phoneWrap=element('div',null,'fp-airtime-number-row');
            const networkTrigger=document.createElement('button');networkTrigger.type='button';networkTrigger.className='fp-airtime-network-trigger';networkTrigger.setAttribute('aria-label','Choose mobile network');networkTrigger.setAttribute('aria-expanded','false');
            const networkLogo=document.createElement('img');networkLogo.className='fp-airtime-network-logo';networkLogo.alt='Airtel Chad';networkLogo.src='https://commons.wikimedia.org/wiki/Special:FilePath/Airtel%20Africa%20logo.svg';
            const networkChevron=element('span','⌄','fp-airtime-chevron');networkTrigger.append(networkLogo,networkChevron);
            const country=element('span','+235','fp-airtime-country-code');
            const phone=document.createElement('input');phone.type='tel';phone.inputMode='numeric';phone.autocomplete='tel-national';phone.maxLength=13;phone.placeholder='XX XX XX XX';phone.setAttribute('aria-label','Chad mobile number');phone.value='';
            const savedTrigger=document.createElement('button');savedTrigger.type='button';savedTrigger.className='fp-airtime-saved-trigger';savedTrigger.setAttribute('aria-label','Registered and recent numbers');savedTrigger.setAttribute('aria-expanded','false');savedTrigger.append(element('span','⌄','fp-airtime-chevron'));
            const contactTrigger=document.createElement('button');contactTrigger.type='button';contactTrigger.className='fp-airtime-contact-avatar';contactTrigger.setAttribute('aria-label','Choose from contacts');contactTrigger.append(svgIcon('profile'));
            phoneWrap.append(networkTrigger,country,phone,savedTrigger,contactTrigger);
            const networkMenu=element('div',null,'fp-airtime-popover fp-airtime-network-menu');networkMenu.hidden=true;
            const savedMenu=element('div',null,'fp-airtime-popover fp-airtime-saved-menu');savedMenu.hidden=true;
            const phoneError=element('p','','fp-airtime-phone-error');phoneError.setAttribute('role','alert');
            const contactNote=element('p','','fp-airtime-contact-note');contactNote.setAttribute('role','status');
            rowShell.append(phoneWrap,networkMenu,savedMenu);
            phoneBlock.append(rowShell,phoneError,contactNote);page.append(phoneBlock);
            const networks=[
                {id:'airtel',name:'Airtel Chad',logo:'https://commons.wikimedia.org/wiki/Special:FilePath/Airtel%20Africa%20logo.svg'},
                {id:'moov',name:'Moov Africa',logo:'https://commons.wikimedia.org/wiki/Special:FilePath/Moov_Africa_Togo.jpg'}
            ];
            const formatChadNumber=value=>String(value||'').replace(/\D/g,'').slice(0,8).replace(/(\d{2})(?=\d)/g,'$1 ').trim();
            const normaliseChadNumber=value=>{let digits=String(value||'').replace(/\D/g,'');if(digits.startsWith('00235')&&digits.length===13)digits=digits.slice(5);else if(digits.startsWith('235')&&digits.length===11)digits=digits.slice(3);return /^\d{8}$/.test(digits)?digits:'';};
            const setPhone=value=>{const valid=normaliseChadNumber(value);state.phone=valid;phone.value=formatChadNumber(valid);phoneError.textContent=valid?'':translateText('Enter a valid 8-digit Chad phone number (+235).');};
            const closeMenus=()=>{networkMenu.hidden=true;savedMenu.hidden=true;networkTrigger.setAttribute('aria-expanded','false');savedTrigger.setAttribute('aria-expanded','false');};
            const toggleMenu=(which)=>{const open=which==='network'?networkMenu:savedMenu;const trigger=which==='network'?networkTrigger:savedTrigger;const wasOpen=!open.hidden;closeMenus();if(!wasOpen){open.hidden=false;trigger.setAttribute('aria-expanded','true');}};
            const renderNetworkMenu=()=>{networkMenu.replaceChildren();networks.forEach(item=>{const option=document.createElement('button');option.type='button';option.className='fp-airtime-menu-option'+(state.provider===item.id?' is-selected':'');const logo=document.createElement('img');logo.src=item.logo;logo.alt='';logo.loading='eager';option.append(logo,element('strong',item.name));if(state.provider===item.id)option.append(element('span','✓','fp-airtime-selected-check'));option.onclick=()=>{state.provider=item.id;networkLogo.src=item.logo;networkLogo.alt=item.name;closeMenus();renderNetworkMenu();};networkMenu.append(option);});};
            networkTrigger.onclick=()=>toggleMenu('network');
            savedTrigger.onclick=()=>{renderSavedNumbers();toggleMenu('saved');};
            const getRecentNumbers=()=>{try{return JSON.parse(sessionStorage.getItem('famipay-airtime-recent-numbers')||'[]').filter(x=>/^\d{8}$/.test(x));}catch{return[];}};
            const renderSavedNumbers=()=>{
                savedMenu.replaceChildren();
                const user=window.Famina?.user||{};const registered=normaliseChadNumber(user.phone||user.phone_number||'');
                const entries=[];
                if(registered)entries.push({phone:registered,label:translateText('Me'),description:translateText('Registered number')});
                getRecentNumbers().filter(n=>n!==registered).slice(0,5).forEach(n=>entries.push({phone:n,label:translateText('Recent'),description:translateText('Recently used')}));
                if(!entries.length)savedMenu.append(element('p',translateText('No registered or recent numbers available.'),'fp-airtime-menu-empty'));
                entries.forEach(item=>{const option=document.createElement('button');option.type='button';option.className='fp-airtime-menu-option fp-airtime-number-option';option.append(element('span',item.label,'fp-airtime-number-tag'),element('strong','+235 '+formatChadNumber(item.phone)),element('small',item.description));option.onclick=()=>{setPhone(item.phone);closeMenus();};savedMenu.append(option);});
            };
            renderNetworkMenu();
            phone.oninput=()=>{let digits=phone.value.replace(/\D/g,'');if(digits.startsWith('00235')&&digits.length===13)digits=digits.slice(5);else if(digits.startsWith('235')&&digits.length===11)digits=digits.slice(3);state.phone=digits.slice(0,8);const formatted=formatChadNumber(state.phone);if(phone.value!==formatted)phone.value=formatted;phoneError.textContent='';};
            phone.addEventListener('blur',()=>{if(state.phone.length===8){try{const recent=getRecentNumbers().filter(n=>n!==state.phone);sessionStorage.setItem('famipay-airtime-recent-numbers',JSON.stringify([state.phone,...recent].slice(0,6)));}catch{}}});
            page.addEventListener('click',event=>{if(!rowShell.contains(event.target))closeMenus();});
            const fillFromContact=contact=>{const raw=Array.isArray(contact?.tel)?contact.tel[0]:contact?.tel||contact?.phoneNumber||'';const digits=String(raw).replace(/\D/g,'');const number=normaliseChadNumber(digits);if(!number){contactNote.textContent=translateText('Select a valid 8-digit Chad phone number.');return;}setPhone(number);contactNote.textContent=contact?.name?String(contact.name):translateText('Contact number selected.');};
            contactTrigger.onclick=async()=>{
                contactNote.textContent='';
                try{
                    if(window.FaminaNativeContacts?.pickPhoneNumber){const picked=await window.FaminaNativeContacts.pickPhoneNumber();if(picked?.phoneNumber)fillFromContact({tel:picked.phoneNumber,name:picked.name});return;}
                    if(navigator.contacts?.select){const found=await navigator.contacts.select(['name','tel'],{multiple:false});if(found?.length)fillFromContact(found[0]);return;}
                    contactNote.textContent=translateText('Contact picker unavailable here. Enter the number manually in the field.');
                    phone.focus();
                }catch(error){if(error?.message)contactNote.textContent=translateText('Contact selection cancelled. You can enter the number manually.');}
            };
            const amountBlock=element('section',null,'fp-airtime-section');amountBlock.append(element('h3','Recharge amount'));
            const amountWrap=element('div',null,'fp-airtime-amount');
            const amount=document.createElement('input');amount.type='number';amount.inputMode='numeric';amount.min='100';amount.max='500000';amount.step='1';amount.value=state.amount;amount.setAttribute('aria-label','Recharge amount in FCFA');amount.oninput=()=>{state.amount=amount.value;quick.querySelectorAll('button').forEach(b=>b.classList.toggle('is-selected',b.dataset.amount===state.amount));};
            amountWrap.append(amount,element('span','FCFA'));amountBlock.append(amountWrap);
            const quick=element('div',null,'fp-airtime-quick');
            [100,200,500,1000,2000,5000].forEach(value=>{const button=element('button',value.toLocaleString('en-US'),'fp-airtime-quick-button'+(String(value)===state.amount?' is-selected':''));button.type='button';button.dataset.amount=String(value);button.append(element('small','FCFA'));button.onclick=()=>{state.amount=String(value);amount.value=state.amount;quick.querySelectorAll('button').forEach(b=>b.classList.toggle('is-selected',b===button));};quick.append(button);});
            amountBlock.append(quick);page.append(amountBlock);
            const wallet=element('div',null,'fp-airtime-wallet');const walletLogo=document.createElement('img');walletLogo.src='assets/branding/famipay-mark.svg';walletLogo.alt='FAMIPAY';walletLogo.className='fp-airtime-wallet-icon';wallet.append(walletLogo,element('span','FAMIPAY Wallet','fp-airtime-wallet-name'),element('span','Selected','fp-airtime-wallet-state'));page.append(wallet);
            const notice=element('p','Live airtime provider integration is not enabled. You can review the details, but no payment or recharge can be submitted yet.','fp-airtime-notice');page.append(notice);
            const footer=element('div',null,'fp-airtime-footer');const next=element('button','Continue','fp-airtime-continue');next.type='button';next.onclick=()=>{if(!/^\d{8}$/.test(state.phone)){phoneError.textContent=translateText('Enter a valid 8-digit Chad phone number (+235).');phone.focus();return;}if(!/^\d+$/.test(state.amount)||Number(state.amount)<100){notice.textContent=translateText('Enter a valid 8-digit Chad number and an amount of at least 100 FCFA.');return;}try{sessionStorage.setItem('famipay-airtime-draft',JSON.stringify({provider:state.provider,phone:state.phone,amount:Number(state.amount)}));}catch{}navigate('airtime-review');};footer.append(next);page.append(footer);container.append(page);return;
        }
        if (id === 'airtime-review') {
            const draft=(()=>{try{return JSON.parse(sessionStorage.getItem('famipay-airtime-draft')||'null')}catch{return null}})();
            const card=section('Review recharge','Confirm the operator, phone number and amount before proceeding.');
            if(!draft){card.append(element('p','No airtime recharge is ready for review.'));action(card,'Back to Airtime','airtime');return;}
            [['Network',draft.provider==='airtel'?'Airtel Chad':'Moov Africa'],['Phone number','+235 '+draft.phone],['Recharge amount',Number(draft.amount).toLocaleString('en-US')+' FCFA'],['Payment method','FAMIPAY Wallet'],['Fees','Calculated by the server when provider integration is enabled']].forEach(([k,v])=>{const row=element('div',null,'fp-airtime-review-row');row.append(element('span',k),element('strong',v));card.append(row);});
            card.append(element('p','Provider checkout is currently unavailable. No fee estimate or payment authorization is being fabricated.','fp-airtime-notice'));
            action(card,'Edit details','airtime');return;
        }
        if (id === 'airtime-pin' || id === 'airtime-processing') {
            const card=section(id==='airtime-pin'?'Payment PIN':'Processing recharge','This step is unavailable until an approved airtime provider adapter and server-side wallet settlement are deployed.');
            card.append(element('p','No PIN is requested and no transaction is started from this preview.','fp-airtime-notice'));
            action(card,'Back to Airtime','airtime');return;
        }
        if (id === 'airtime-success' || id === 'airtime-receipt') {
            const card=section(id==='airtime-success'?'Recharge status':'Airtime receipt','A successful recharge is shown only after a verified provider confirmation is stored by the server.');
            const ref=new URLSearchParams(location.search).get('transaction');
            if(ref&&window.Famina?.api){window.Famina.api('/payments/'+encodeURIComponent(ref),{background:true}).then(tx=>{if(!card.isConnected)return;if(tx?.status==='succeeded'&&tx?.service==='airtime_data'){card.append(element('p','Verified provider confirmation received.'));[['Reference',tx.client_reference],['Amount',String(tx.amount)+' '+tx.currency],['Recipient',tx.recipient]].forEach(([k,v])=>{const row=element('div',null,'fp-airtime-review-row');row.append(element('span',k),element('strong',String(v||'—')));card.append(row);});}else card.append(element('p','This transaction is not confirmed as successful.'));}).catch(()=>card.append(element('p','Transaction status could not be verified.')));}else card.append(element('p','No verified airtime transaction is attached to this page.'));
            action(card,'Airtime history','airtime-history');return;
        }
        if (id === 'airtime-failure') {
            const card=section('Recharge not completed','The provider did not confirm a successful recharge. Check transaction status before trying again.');
            card.append(element('p','No successful payment is recorded by this screen.','fp-airtime-notice'));action(card,'Try Airtime again','airtime');return;
        }
        if (id === 'airtime-history') { renderRealTransactions(container); return; }
        if (id === 'withdraw') {
            renderSandboxPayment(container);
            return;
        }
        if (id === 'mobile-money') { renderMobileMoneyHome(container); return; }
        if (id === 'online-shop') {
            const shop=element('section',null,'fp-shop-v2');container.append(shop);
            container.style.cssText+=';padding:0!important;margin:0!important;background:#f4f7f5;flex:1;min-height:0;';
            const host=serviceHeader;
            const paths={history:'<path d="M3 12a9 9 0 1 0 3-7M3 4v6h6M12 7v5l4 2"/>',cart:'<path d="M2 3h3l3 12h11l3-9H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',bag:'<rect x="4" y="8" width="16" height="13" rx="3"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',all:'<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/>',phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',shirt:'<path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4a4 4 0 0 1-8 0Z"/>',basket:'<path d="M3 10h18l-3 10H6ZM7 10l5-7 5 7M9 13v4m6-4v4"/>',truck:'<path d="M2 4h13v13H2Zm13 5h4l3 4v4h-7"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>'};
            const glyph=n=>{const x=element('span',null,'fp-shop-glyph');x.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[n]+'</svg>';return x;};
            const btn=(label,fn,cls)=>{const b=element('button',translateText(label),cls);b.type='button';b.onclick=fn;return b;};
            const style=element('style');style.textContent='.fp-shop-v2{padding:8px 12px 20px;background:#f4f7f5;color:#173b2d;min-height:100%;box-sizing:border-box}.fp-shop-v2 *{box-sizing:border-box}.fp-shop-v2 button,.fp-shop-head-actions button{font:inherit;cursor:pointer;background:none;border:0;color:inherit}.fp-shop-glyph{display:inline-flex;align-items:center;justify-content:center}.fp-shop-glyph svg{width:23px;height:23px}.fp-shop-header{display:flex!important;align-items:center!important;gap:8px!important;background:#fff!important}.fp-shop-header .fp-service-header-title{flex:1;min-width:0;text-align:start!important}.fp-shop-head-actions{display:flex;align-items:center;gap:2px;color:#008a2e;flex-shrink:0;margin-inline-start:auto}.fp-shop-header .fp-shop-head-actions button{display:grid;place-items:center;border:0!important;background:transparent!important;box-shadow:none!important;color:#008a2e!important;width:40px;height:44px;padding:6px}.fp-shop-head-actions button{position:relative;padding:8px;min-width:40px;min-height:44px}.fp-shop-count{position:absolute;top:0;right:0;background:#d63838;color:white;border-radius:20px;min-width:17px;height:17px;font-size:10px;line-height:17px;text-align:center;padding:0 3px}.fp-shop-v2 .shop-search{display:flex;align-items:center;gap:9px;background:white;border-radius:12px;padding:12px;margin:0 0 14px;color:#65766e}.fp-shop-v2 .shop-search input{border:0!important;background:transparent!important;box-shadow:none!important;padding:0!important;min-height:24px;width:100%;font-size:15px}.fp-shop-v2 .shop-rail{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;gap:10px}.fp-shop-v2 .shop-slide{flex:0 0 100%;height:138px;border-radius:14px;scroll-snap-align:start;display:flex;align-items:center;gap:10px;padding:17px;color:white}.fp-shop-v2 .shop-slide strong{display:block;font-size:23px;margin-bottom:8px}.fp-shop-v2 .shop-slide p{font-size:13px;line-height:1.5;margin:0;color:white}.fp-shop-v2 .shop-slide svg{width:64px;height:64px}.fp-shop-v2 .shop-dots{display:flex;justify-content:center;gap:5px;margin:9px 0 16px}.fp-shop-v2 .shop-dots button{width:7px;height:7px;border-radius:9px;background:#c9dcd3;padding:0}.fp-shop-v2 .shop-dots .active{width:19px;background:#008a2e}.fp-shop-v2 h2{font-size:17px;margin:12px 0}.fp-shop-v2 .shop-cats{display:flex;gap:4px;overflow-x:auto}.fp-shop-v2 .shop-cat{flex:1;min-width:65px;display:flex;flex-direction:column;align-items:center;gap:7px;font-size:11px;padding:0}.fp-shop-v2 .shop-cat .fp-shop-glyph{width:48px;height:48px;border-radius:13px;background:#e1f1e9;color:#008a2e}.fp-shop-v2 .shop-cat.active .fp-shop-glyph{background:#008a2e;color:white}.fp-shop-v2 .shop-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.fp-shop-v2 .shop-tile{background:white;border-radius:12px;padding:9px;min-width:0;display:flex;flex-direction:column;gap:9px}.fp-shop-v2 .shop-photo{height:108px;width:100%;object-fit:contain;background:#edf3f0;border-radius:9px;display:grid;place-items:center}.fp-shop-v2 .shop-photo svg{width:43px;height:43px}.fp-shop-v2 .shop-name{font-size:13px}.fp-shop-v2 .shop-price{color:#008a2e;font-size:16px}.fp-shop-v2 .shop-add{border:1px solid #dce5df;border-radius:20px;padding:7px;font-size:12px;margin-top:auto}.fp-shop-v2 .shop-status{font-size:13px;color:#65766e;padding:12px 0}.fp-shop-v2 .shop-retry{background:#e1f1e9;color:#008a2e;border-radius:10px;padding:10px 16px}.fp-shop-v2 .shop-heading{display:flex;align-items:center;justify-content:space-between}';shop.append(style);
            let items=[],cart=[],category='All',query='',view='catalog',state='loading',timer,cartState='ready';
            const content=element('div');shop.append(content);
            const actions=element('div',null,'fp-shop-head-actions'),history=btn('',()=>navigate('my-orders')),cartButton=btn('',()=>{view=view==='cart'?'catalog':'cart';if(view==='cart')loadCart();else draw();}),count=element('span',null,'fp-shop-count');history.setAttribute('aria-label','Order history');cartButton.setAttribute('aria-label','Shopping cart');history.append(glyph('history'));cartButton.append(glyph('cart'),count);actions.append(history,cartButton);
            if(host?.classList.contains('fp-service-header')){host.querySelector('.fp-service-history')?.remove();host.append(actions);host.classList.add('fp-shop-header');}else shop.prepend(actions);
            const update=()=>{const quantity=cart.reduce((total,item)=>total+Number(item.quantity||1),0);count.textContent=quantity>99?'99+':String(quantity);count.hidden=!quantity;count.style.display=quantity?'block':'none';cartButton.setAttribute('aria-label','Shopping cart, '+quantity+' items');};update();
            async function loadCart(){cartState='loading';try{if(!window.Famina?.Cart?.get)throw Error('Cart service unavailable.');const rows=await window.Famina.Cart.get();cart=Array.isArray(rows)?rows.filter(row=>row?.id):[];cartState='ready';}catch{cart=[];cartState='error';}if(shop.isConnected)draw();}
            const price=p=>Number(p.price).toLocaleString()+' FCFA';
            const photo=p=>{const fallback=element('div',null,'shop-photo');fallback.append(glyph(({electronics:'phone',fashion:'shirt',groceries:'basket'})[String(p.category).toLowerCase()]||'bag'));try{const u=new URL(p.image_url||p.photo_url||p.image);if(u.protocol==='https:'){const img=element('img',null,'shop-photo');img.src=u.href;img.alt=String(p.name||p.title);img.loading='lazy';img.onerror=()=>img.replaceWith(fallback);return img;}}catch{}return fallback;};
            function draw(){clearInterval(timer);content.replaceChildren();update();
                if(view==='cart'){content.append(element('h2','Shopping cart'),btn('Continue shopping',()=>{view='catalog';draw();},'shop-retry'));if(cartState==='loading')content.append(element('p','Loading your cart…'));else if(cartState==='error')content.append(element('p','Your cart could not load. Please try again.'),btn('Try again',loadCart,'shop-retry'));else if(!cart.length)content.append(element('p','Your cart is empty.'));cart.forEach((p,i)=>{const row=element('article',null,'shop-tile');row.append(element('strong',String(p.name||p.title)),element('span',price(p)),element('span','Quantity: '+Number(p.quantity||1)),btn('Remove',async()=>{try{await window.Famina.Cart.set(p.id,0);await loadCart();}catch{cartState='error';draw();}},'shop-add'));content.append(row);});if(cart.length)content.append(element('h2','Subtotal: '+price({price:cart.reduce((n,p)=>n+Number(p.price||0)*Number(p.quantity||1),0)})),element('p','Checkout is not available yet.'));return;}
                const search=element('div',null,'shop-search'),input=element('input');input.type='search';input.placeholder='Search products';input.value=query;search.append(glyph('search'),input);
                const rail=element('div',null,'shop-rail'),dots=element('div',null,'shop-dots');const banners=[['Shop with FAMIPAY','Discover products from local sellers.','#008a2e','bag'],['Explore electronics','Phones, accessories and everyday technology.','#145b64','phone'],['Find your style','Explore fashion and accessories.','#79566e','shirt'],['Everyday essentials','Shop groceries and household products.','#94703d','basket'],['Support local sellers','Discover more from local businesses.','#008a2e','truck']];
                let index=0,hold=0;const go=i=>{index=(i+5)%5;rail.scrollTo({left:rail.children[index].offsetLeft-rail.children[0].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};rail.style.direction='ltr';
                banners.forEach((b,i)=>{const slide=element('div',null,'shop-slide'),copy=element('div');slide.style.background=b[2];copy.style.flex='1';copy.append(element('strong',b[0]),element('p',b[1]));slide.append(copy,glyph(b[3]));rail.append(slide);const dot=btn('',()=>{hold=Date.now()+8000;go(i);},i===0?'active':'');dot.setAttribute('aria-label','Banner '+(i+1));dots.append(dot);});
                rail.onscroll=()=>{index=Math.max(0,Math.min(4,Math.round(rail.scrollLeft/(rail.clientWidth+10))));Array.from(dots.children).forEach((d,i)=>d.classList.toggle('active',i===index));};rail.onpointerdown=()=>{hold=Date.now()+8000;};timer=setInterval(()=>{if(!shop.isConnected){clearInterval(timer);return;}if(Date.now()>hold&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)go(index+1);},4500);
                const cats=element('div',null,'shop-cats'),grid=element('div',null,'shop-grid'),status=element('div',null,'shop-status');
                function filter(){grid.replaceChildren();const rows=items.filter(p=>(category==='All'||String(p.category).toLowerCase()===category.toLowerCase())&&String(p.name||p.title).toLowerCase().includes(query.toLowerCase()));rows.forEach(p=>{const tile=element('article',null,'shop-tile');const add=btn('+ Add to cart',async()=>{if(!window.Famina?.Cart?.add){cartState='error';draw();return;}add.disabled=true;try{await window.Famina.Cart.add(p.id,1);await loadCart();add.textContent='✓ Added';setTimeout(()=>{if(add.isConnected){add.disabled=false;add.textContent='+ Add to cart';}},900);}catch{add.disabled=false;add.textContent='Unable to add';}},'shop-add');tile.append(photo(p),element('strong',String(p.name||p.title),'shop-name'),element('strong',price(p),'shop-price'),add);grid.append(tile);});status.replaceChildren();if(state==='error')status.append(element('p','Product catalog is unavailable.'),btn('Try again',load,'shop-retry'));else if(state==='ready'&&!rows.length)status.append(element('p','No published items available.'));else if(state==='loading')status.append(element('p','Checking catalog…'));}
                const names=['All','Electronics','Fashion','Groceries',...new Set(items.map(p=>p.category).filter(x=>typeof x==='string'&&!['all','electronics','fashion','groceries'].includes(x.toLowerCase())))];names.forEach((name,i)=>{const b=btn('',()=>{category=name;Array.from(cats.children).forEach(x=>x.classList.toggle('active',x===b));filter();},'shop-cat'+(name===category?' active':''));b.append(glyph(['all','phone','shirt','basket'][i]||'bag'),element('span',name));cats.append(b);});input.oninput=()=>{query=input.value;filter();};content.append(search,rail,dots,element('h2','Categories'),cats,element('h2','Popular products'),grid,status);filter();
            }
            async function load(){state='loading';draw();try{await window.Famina.ready;const result=await window.Famina.api('/menu',{background:true});const rows=Array.isArray(result)?result:result?.items||result?.products;if(!Array.isArray(rows))throw Error('Invalid catalog');items=rows.filter(p=>p.id&&(p.name||p.title)&&p.price!=null&&Number.isFinite(Number(p.price))&&Number(p.price)>=0);state='ready';}catch{state='error';}if(shop.isConnected&&view==='catalog')draw();}
            loadCart();load();return;
        }
        if(id==='agriculture'){
            const page=element('section');page.style.cssText='background:white;min-height:calc(100dvh - 80px);padding:16px;box-sizing:border-box;display:grid;align-content:start;gap:16px;width:100%';container.style.background='white';container.style.padding='0';
            const search=element('input');search.type='search';search.className='fp-farm-search';search.placeholder=translateText('Search products');search.setAttribute('aria-label',search.placeholder);search.hidden=true;search.style.cssText='display:none;width:100%;box-sizing:border-box;border:1px solid #008a2e;border-radius:10px;padding:10px;background:white;font:inherit';
            const hero=element('div');hero.style.cssText='background:#edf6ed;border-radius:14px;padding:16px;display:flex;align-items:center;gap:12px;color:#008a2e';const copy=element('div');copy.style.flex='1';copy.append(element('strong',translateText('Agricultural market')),element('p',translateText('Discover local farm products.')));const art=element('span');art.innerHTML='<svg width="80" height="80" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="#dcebd7"/><path d="M12 76Q50 48 88 76V88H12Z" fill="#91b47a"/><path d="M50 79V26" stroke="#008a2e" stroke-width="4"/><path d="M50 52Q17 53 18 23Q49 22 50 52M50 65Q82 65 84 36Q53 34 50 65" fill="#42945a"/></svg>';hero.append(copy,art);
            const cats=element('div');cats.style.cssText='display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px';let category='',items=[],state='loading';const list=element('div');const status=element('div');status.style.cssText='text-align:center;padding:36px 8px;color:#65766e';
            const names=['Grains','Vegetables','Fruits','Farm supplies'];const paths=['M12 22V3M12 8Q3 8 4 2Q12 2 12 8M12 15Q21 15 20 8Q12 8 12 15','M5 20 15 4 20 9 5 20ZM15 4 14 1M20 9 23 8','M12 7C2 0 0 15 7 21Q12 24 17 21C24 15 22 0 12 7M12 7V2','M12 22V10M12 14Q2 14 2 4Q12 4 12 14M12 10Q22 10 22 1Q12 1 12 10'];
            names.forEach((n,i)=>{const b=element('button');b.type='button';b.style.cssText='border:1px solid #b6d4c2;border-radius:12px;background:white;color:#008a2e;padding:12px 2px;display:grid;justify-items:center;gap:8px;font-size:11px;min-width:0';b.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>';b.append(element('span',translateText(n)));b.onclick=()=>{category=category===n?'':n;[...cats.children].forEach((x,j)=>{x.style.background=category===names[j]?'#eaf5ee':'white';x.setAttribute('aria-pressed',String(category===names[j]));});draw();};cats.append(b);});
            function draw(){list.replaceChildren();status.replaceChildren();const q=search.value.trim().toLowerCase();const rows=items.filter(p=>{const hay=[p.name,p.title,p.description,p.category,p.subcategory].join(' ').toLowerCase();return (!q||hay.includes(q))&&(!category||hay.includes(category.toLowerCase()));});if(state==='loading'){status.textContent=translateText('Loading available items…');return;}if(state==='error'){status.append(element('p',translateText('Could not load available items. Please try again.')));const retry=element('button',translateText('Try again'),'fp-native-secondary');retry.onclick=load;status.append(retry);return;}if(!rows.length){const icon=element('div');icon.innerHTML='<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#008a2e" stroke-width="1.5"><path d="M3 9h18l-2 12H5L3 9ZM7 9l5-7 5 7M9 13v4M15 13v4"/></svg>';status.append(icon,element('strong',translateText(q||category?'No matching products':'No products available')),element('p',translateText('Products will appear here when available.')));return;}rows.slice(0,60).forEach(p=>{const row=element('article',null,'fp-list-row');const name=String(p.name||p.title||'Item');row.append(element('strong',name));if(p.price!=null)row.append(element('span',String(p.price)+' FCFA'));if(p.id){const b=element('button',translateText('View details'),'fp-native-primary');b.onclick=()=>{sessionStorage.setItem('famipay-selected-item',JSON.stringify({id:p.id,name,price:p.price??null}));navigate('farm-product');};row.append(b);}list.append(row);});}
            async function load(){state='loading';draw();try{await window.Famina.ready;const result=await window.Famina.api('/products?category=agriculture',{background:true});const rows=Array.isArray(result)?result:result?.items||result?.products;if(!Array.isArray(rows))throw Error('Invalid catalog');items=rows;state='ready';}catch{state='error';}if(page.isConnected)draw();}
            search.oninput=draw;page.append(search,hero,element('h3',translateText('Categories')),cats,element('h3',translateText('Available products')),list,status);container.append(page);load();return;
        }
        const listings = {
            restaurants: ['/restaurants', 'Restaurants', 'restaurant-menu'],
            'restaurant-menu': ['/restaurants', 'Restaurant menu', 'food-cart'],
            agriculture: ['/products?category=agriculture', 'Agricultural products', 'farm-product'],
            'farm-product': ['/products?category=agriculture', 'Product details', 'shop-checkout'],
            'online-shop': ['/products', 'Shop products', 'product-details'],
            'product-details': ['/products', 'Product details', 'shop-checkout'],
            'catalog-management': ['/products', 'Catalog', 'product-details'],
        };
        if (listings[id]) {
            const [endpoint, title, next] = listings[id];
            const card = section(title, 'Available items are loaded from the connected service.');
            const status = element('p', translateText('Loading available items…'), 'fp-inline-status');
            card.append(status);
            if (!window.Famina?.api) {
                status.textContent = translateText('Service connection unavailable.');
                return;
            }
            window.Famina.api(endpoint, {background: true}).then(result => {
                if (!card.isConnected) return;
                const items = Array.isArray(result) ? result :
                    (Array.isArray(result?.items) ? result.items :
                    (Array.isArray(result?.products) ? result.products :
                    (Array.isArray(result?.restaurants) ? result.restaurants : [])));
                status.textContent = items.length ? '' : translateText('No published items available.');
                items.slice(0, 60).forEach(item => {
                    const row = element('article', null, 'fp-list-row');
                    const name = String(item.name || item.title || item.restaurant_name || 'Item');
                    row.append(element('strong', name));
                    if (item.price != null) row.append(element('span', String(item.price) + ' FCFA'));
                    if (item.description) row.append(element('p', String(item.description).slice(0, 180)));
                    // Detail routes require an item identifier; do not open an unrelated item.
                    if (item.id && byId[next]) {
                        const button = element('button', translateText('View details'), 'fp-native-primary');
                        button.type = 'button';
                        button.onclick = () => {
                            sessionStorage.setItem('famipay-selected-item', JSON.stringify({id:item.id,name,price:item.price ?? null}));
                            navigate(next);
                        };
                        row.append(button);
                    }
                    card.append(row);
                });
            }).catch(() => {
                if (card.isConnected) status.textContent = translateText('Could not load available items. Please try again.');
            });
            return;
        }
        if (['food-cart','food-checkout','track-food-order','shop-checkout','delivery-details','delivery-proof'].includes(id)) {
            const selected = (() => { try { return JSON.parse(sessionStorage.getItem('famipay-selected-item') || 'null'); } catch { return null; } })();
            if (id === 'track-food-order' || id === 'delivery-details') {
                info('Delivery tracking', 'Your verified order status and delivery information appear in My Orders.', [['View My Orders','my-orders']]);
            } else if (id === 'delivery-proof') {
                info('Delivery confirmation', 'Delivery proof is available only for an assigned, verified delivery.');
            } else if (id === 'food-cart') {
                info('Your food cart', 'Your selected restaurant items appear here. No items have been added.', [['Browse restaurants','restaurants']]);
            } else if (id === 'food-checkout' || id === 'shop-checkout') {
                info('Checkout', selected ? 'Selected: ' + selected.name + '. Checkout requires a verified cart, delivery address and payment integration.' :
                    'Select an available product before checkout.', [[id === 'food-checkout' ? 'Browse restaurants' : 'Browse shop',id === 'food-checkout' ? 'restaurants' : 'online-shop']]);
            }
            return;
        }
        if (['transaction-history','transaction-receipt'].includes(id)) {
            renderRealTransactions(container);return;
        }
        if (['transaction-history','transaction-receipt','review-payment','bill-details'].includes(id)) {
            info(screen.title, 'Verified payment details will appear here after a successful transaction. No payment has been recorded.');
            return;
        }
        if (id === 'receive-money') {
            info('Receive money', 'Your verified receiving account and QR code will appear when your wallet provider is connected.', [['QR Payment','qr-payment']]);
            return;
        }
        if (id === 'help-center' || id === 'chat-support') {
            renderHelpCenter(container,id === 'chat-support');
            return;
        }
        if (id === 'my-profile') {
            const user = window.Famina?.user || {};
            const card = section('Account information', 'Your verified account details.');
            [['Name',user.name],['Email',user.email],['Phone',user.phone],['Role',user.role]].forEach(([label,value]) => {
                if (value) {
                    const row=element('p');
                    row.append(element('span',translateText(label)+': '),personalValue('bdi',String(value)));
                    card.append(row);
                }
            });
            action(card, 'Settings', 'settings');
            return;
        }
        if (['merchant-dashboard','agent-dashboard','rider-dashboard','admin-dashboard'].includes(id)) {
            const destinations = {
                'merchant-dashboard': [['Orders','merchant-orders'],['Catalog','catalog-management'],['Merchant QR','merchant-qr'],['Refunds','refunds']],
                'agent-dashboard': [['Agent Float','agent-float'],['Find Agent','find-agent']],
                'rider-dashboard': [['Delivery Details','delivery-details'],['Delivery Proof','delivery-proof']],
                'admin-dashboard': [['User Management','user-management'],['KYC Review','kyc-review'],['Payment Exceptions','payment-exceptions'],['Disputes and Fraud','disputes-and-fraud'],['Service Configuration','service-configuration'],['Seasonal Icons','seasonal-icons'],['Audit Log','audit-log']],
            };
            info(screen.title, 'Manage your assigned operations.', destinations[id]);
            return;
        }
        if (id === 'seasonal-icons') {
            const root = element('section', null, 'fp-seasonal-icons');
            const style = element('style');
            style.textContent = '.fp-seasonal-icons{padding:14px;background:#f4f7f5;color:#173b2d;min-height:100%;box-sizing:border-box}.fp-seasonal-icons *{box-sizing:border-box}.fp-seasonal-hero{background:linear-gradient(135deg,#008a2e,#0d5f59);color:#fff;border-radius:18px;padding:18px;margin-bottom:14px}.fp-seasonal-hero h2{margin:0 0 6px;font-size:20px}.fp-seasonal-hero p{margin:0;line-height:1.5;font-size:13px;opacity:.92}.fp-seasonal-time{display:inline-block;margin-top:10px;padding:6px 9px;border-radius:999px;background:rgba(255,255,255,.16);font-size:11px}.fp-seasonal-current{margin:12px 0;font-weight:700}.fp-seasonal-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.fp-seasonal-card{background:#fff;border:1px solid #dfe9e3;border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:10px;box-shadow:0 4px 14px rgba(19,59,45,.05)}.fp-seasonal-preview{height:112px;border-radius:13px;background:linear-gradient(135deg,#e1f1e9,#f7ead1);display:grid;place-items:center;overflow:hidden;color:#008a2e;font-size:34px;font-weight:800}.fp-seasonal-preview img{width:100%;height:100%;min-height:0;object-fit:contain;grid-area:1/1}.fp-seasonal-preview span{grid-area:1/1}.fp-seasonal-card h3{font-size:16px;margin:0}.fp-seasonal-status{font-size:12px;color:#65766e;min-height:18px}.fp-seasonal-badge{display:inline-flex;align-self:flex-start;padding:5px 8px;border-radius:999px;background:#e1f1e9;color:#008a2e;font-size:11px;font-weight:700}.fp-seasonal-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px}.fp-seasonal-actions button,.fp-seasonal-schedule button{border:0;border-radius:10px;padding:10px 8px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;background:#008a2e;color:#fff}.fp-seasonal-actions button.secondary,.fp-seasonal-schedule button.secondary{background:#e8f3ed;color:#008a2e}.fp-seasonal-schedule{border-top:1px solid #e6eee9;padding-top:9px;display:grid;gap:7px}.fp-seasonal-schedule label{font-size:11px;color:#65766e;display:grid;gap:4px}.fp-seasonal-schedule input{width:100%;border:1px solid #d7e4dc;border-radius:8px;padding:8px;font:inherit;font-size:12px;background:#fff}.fp-seasonal-message{padding:10px 12px;border-radius:10px;background:#fff4d9;color:#765b1d;font-size:13px}.fp-seasonal-message[role=alert]{background:#fde7e7;color:#9e2929}';
            const hero = element('header', null, 'fp-seasonal-hero');
            hero.append(element('h2', translateText('Seasonal Icons')), element('p', translateText('Preview and control the FAMIPAY launcher icon without releasing a new app build.')), element('span', translateText('Scheduling timezone: Africa/Ndjamena'), 'fp-seasonal-time'));
            const current = element('div', null, 'fp-seasonal-current');
            const message = element('div', null, 'fp-seasonal-message');
            message.setAttribute('role', 'status'); message.setAttribute('aria-live', 'polite');
            const grid = element('div', null, 'fp-seasonal-grid'); root.append(style, hero, current, message, grid); container.append(root);
            const names = {original:'Original', christmas:'Christmas', new_year:'New Year', ramadan:'Ramadan', eid:'Eid', chad_independence:'Chad Independence'};
            const initials = {original:'F', christmas:'C', new_year:'N', ramadan:'R', eid:'E', chad_independence:'T'};
            const assetFiles = {original:'original.png', christmas:'christmas.png', new_year:'new_year.png', ramadan:'ramadan.png', eid:'eid.png', chad_independence:'chad_independence.png'};
            const state = {icons:[], current:null};
            const setMessage = (text, error = false) => { message.textContent = translateText(text); message.setAttribute('role', error ? 'alert' : 'status'); };
            const showErrorPopup = text => { const dialog = document.createElement('dialog'); dialog.style.cssText = 'border:0;border-radius:18px;padding:22px;width:min(88vw,360px);color:#173b2d;box-shadow:0 18px 60px rgba(0,0,0,.24)'; const heading = element('h3', translateText('Seasonal icon error')); heading.style.margin='0 0 10px'; const detail = element('p', translateText(text || 'The request could not be completed.')); detail.style.cssText='line-height:1.5;margin:0 0 18px'; const close = element('button', translateText('OK')); close.type='button'; close.style.cssText='width:100%;border:0;border-radius:10px;padding:12px;background:#008a2e;color:#fff;font-weight:700'; close.onclick=()=>dialog.close(); dialog.append(heading,detail,close); dialog.addEventListener('close',()=>dialog.remove()); document.body.append(dialog); dialog.showModal(); };
            const api = (path, options = {}) => window.Famina.api(path, {background:true, ...options});
            const formatDate = value => value ? new Date(value).toLocaleString(document.documentElement.lang || 'en', {dateStyle:'medium', timeStyle:'short'}) : '';
            const actionButton = (label, handler, secondary = false) => { const b = element('button', translateText(label), secondary ? 'secondary' : ''); b.type = 'button'; b.onclick = handler; return b; };
            const paint = () => {
                current.textContent = state.current ? `${translateText('Active icon')}: ${translateText(names[state.current.icon_key] || 'Original')}` : translateText('Current icon is unavailable.');
                grid.replaceChildren();
                state.icons.forEach(icon => {
                    const card = element('article', null, 'fp-seasonal-card'); const preview = element('div', null, 'fp-seasonal-preview');
                    const fallback = element('span', initials[icon.icon_key] || 'F'); fallback.setAttribute('aria-hidden','true'); preview.append(fallback);
                    const image = element('img'); image.alt = translateText(names[icon.icon_key] || 'Seasonal icon');
                    const fallbackAsset = assetFiles[icon.icon_key] ? `assets/seasonal-icons/${assetFiles[icon.icon_key]}` : '';
                    image.onload = () => { fallback.hidden = true; fallback.style.display = 'none'; }; image.onerror = () => { fallback.hidden = false; fallback.style.display = ''; if (fallbackAsset && image.dataset.fallback !== 'used') { image.dataset.fallback = 'used'; image.src = new URL(fallbackAsset, document.baseURI).href; } else image.remove(); };
                    image.src = new URL(icon.asset_url || icon.asset_path || fallbackAsset, document.baseURI).href; preview.append(image);
                    const status = element('div', null, 'fp-seasonal-status'); const isCurrent = state.current?.icon_key === icon.icon_key;
                    if (isCurrent) card.append(element('span', translateText('Currently active'), 'fp-seasonal-badge'));
                    status.textContent = icon.starts_at && icon.ends_at ? `${translateText('Scheduled')}: ${formatDate(icon.starts_at)} – ${formatDate(icon.ends_at)}` : icon.active ? translateText('Active immediately; reset to restore the original.') : translateText('Ready to activate or schedule.');
                    const actions = element('div', null, 'fp-seasonal-actions');
                    actions.append(actionButton('Activate now', async () => { try { await api(`/admin/seasonal-icons/${icon.icon_key}/activate`, {method:'POST'}); setMessage('Seasonal icon activated.'); await load(); } catch (error) { const detail = error?.message || 'Seasonal icon could not be activated.'; setMessage(detail, true); showErrorPopup(detail); } }), actionButton('Reset', async () => { try { await api(`/admin/seasonal-icons/${icon.icon_key}/reset`, {method:'POST'}); setMessage('Seasonal icon reset.'); await load(); } catch (error) { const detail = error?.message || 'Seasonal icon could not be reset.'; setMessage(detail, true); showErrorPopup(detail); } }, true));
                    card.append(preview, element('h3', translateText(names[icon.icon_key] || icon.icon_key)), status, actions);
                    if (icon.icon_key !== 'original') {
                        const schedule = element('div', null, 'fp-seasonal-schedule');
                        const startLabel = element('label', translateText('Start date (Chad time)')); const start = document.createElement('input'); start.type = 'datetime-local'; start.value = icon.starts_at ? new Date(icon.starts_at).toLocaleString('sv-SE', {timeZone:'Africa/Ndjamena'}).slice(0,16).replace(' ','T') : ''; startLabel.append(start);
                        const endLabel = element('label', translateText('End date (Chad time)')); const end = document.createElement('input'); end.type = 'datetime-local'; end.value = icon.ends_at ? new Date(icon.ends_at).toLocaleString('sv-SE', {timeZone:'Africa/Ndjamena'}).slice(0,16).replace(' ','T') : ''; endLabel.append(end);
                        schedule.append(startLabel, endLabel, actionButton('Save schedule', async () => { const starts = start.value.trim(), ends = end.value.trim(); if (!starts || !ends) { const detail = 'Choose both a start date and an end date.'; setMessage(detail, true); showErrorPopup(detail); return; } const startMs = Date.parse(`${starts}:00+01:00`), endMs = Date.parse(`${ends}:00+01:00`); if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs) { const detail = 'The start date must be earlier than the end date.'; setMessage(detail, true); showErrorPopup(detail); return; } if (endMs <= Date.now()) { const detail = 'The end date must be in the future.'; setMessage(detail, true); showErrorPopup(detail); return; } try { await api(`/admin/seasonal-icons/${icon.icon_key}/schedule`, {method:'POST', body:{starts_at:starts, ends_at:ends}}); setMessage('Seasonal icon schedule saved.'); await load(); } catch (error) { const detail = error?.message || 'Unable to save this schedule. Check whether it overlaps another season.'; setMessage(detail, true); showErrorPopup(detail); } })); card.append(schedule);
                    }
                    grid.append(card);
                });
            };
            async function load() { setMessage('Loading seasonal icons…'); try { const result = await api('/admin/seasonal-icons'); if (!Array.isArray(result?.icons)) throw new Error('The seasonal icon service returned an invalid response.'); state.icons = result.icons; state.current = result.current; setMessage('Seasonal icon controls are ready.'); paint(); } catch (error) { state.icons = []; grid.replaceChildren(); const detail = error?.message || 'Seasonal icons could not be loaded. Check administrator access and database availability.'; setMessage(detail, true); showErrorPopup(detail); } }
            load(); return;
        }
        if (id === 'kyc-review') {
            activeIdentityCleanup = window.FaminaIdentityUI?.renderReview(container) || null;
            return;
        }
        if (['merchant-orders','refunds','agent-float','user-management','payment-exceptions','disputes-and-fraud','audit-log'].includes(id)) {
            info(screen.title, 'Records will appear when they are available from your authorized account service.');
            return;
        }
        if(id==='identity-verification'){
            activeIdentityCleanup = window.FaminaIdentityUI?.render(container) || null;
            return;
        }
        if (['language-selection','onboarding','create-account','verify-phone','login-and-pin'].includes(id)) {
            info(screen.title, 'Account registration and verification are managed by the secure sign-in and onboarding flow.');
            return;
        }
        container.append(nativeServiceForm(screen));
    }

    function renderAddMoneyFlow(screenId) {
        if (['moov-money-deposit','airtel-money-deposit'].includes(screenId)) {
            const operator=screenId==='airtel-money-deposit'?'airtel_money':'moov_money';
            if(addMoneyFlow.operator!==operator){Object.assign(addMoneyFlow,{operator, intent:null,quote:null,payment:null,idempotencyKey:null,providerEnabled:false,quoteEnabled:false});}
        }
        const providerName=addMoneyFlow.operator==='airtel_money'?'Airtel Money':'Moov Money';
        if (addMoneyFlow.pollTimer) clearTimeout(addMoneyFlow.pollTimer);
        addMoneyFlow.pollTimer = null;
        document.body.classList.add('fp-add-money-open');
        const page = element('div', null, 'fp-add-money-flow');
        page.dataset.screen = screenId;
        app.replaceChildren(page);

        const user = window.Famina?.user || {};
        const rawPhone = user.phone || user.phone_number || '';
        const phoneDigits = String(rawPhone).replace(/\D/g, '');
        const registeredPhone = phoneDigits.length === 13 && phoneDigits.startsWith('00235')
            ? phoneDigits.slice(2)
            : phoneDigits.length === 11 && phoneDigits.startsWith('235')
            ? phoneDigits
            : phoneDigits.length === 8 ? `235${phoneDigits}` : '';
        const registeredPhoneVerified = Boolean(registeredPhone && user.phone_verified === true);
        if (!registeredPhoneVerified && addMoneyFlow.phoneMode === 'registered')
            addMoneyFlow.phoneMode = 'other';
        // Wallet account identifiers use Chad's eight local digits; provider phones remain international.
        const accountNumber = registeredPhone ? registeredPhone.slice(3) : '';
        const accountHolder = profileDisplayName();
        const titleByScreen = {
            'add-money': 'Add Money',
            'funding-account-details': 'Account Details',
            'moov-money-deposit': 'Moov Money',
            'airtel-money-deposit': 'Airtel Money',
            'review-deposit': 'Review payment',
            'authorize-deposit': 'Authorize payment',
            'process-deposit': 'Payment processing',
            'deposit-receipt': 'Payment receipt',
        };
        const heading = element('header', null, 'fp-add-money-header');
        const back = element('button', null, 'fp-add-money-back');
        back.type = 'button';
        back.setAttribute('aria-label', translateText('Back'));
        back.append(addMoneyIcon('back'));
        back.onclick = () => navigateBack();
        heading.append(back);
        heading.append(element('h1', translateText(titleByScreen[screenId] || 'Add money')));
        heading.append(element('span', null, 'fp-add-money-header-spacer'));
        page.append(heading);

        const content = element('main', null, 'fp-add-money-content');
        page.append(content);
        const t = translateText;
        const money = value => Number.isSafeInteger(Number(value))
            ? (window.i18n?.formatCurrency(Number(value), 'XAF') || `${Number(value).toLocaleString()} FCFA`)
            : t('Unavailable');
        const displayAccount = accountNumber
            ? accountNumber.replace(/(\d{2})(?=\d)/g, '$1 ')
            : t('Account number unavailable');
        const normalizedPhone = value => {
            const digits = String(value || '').replace(/\D/g, '');
            if (digits.length === 11 && digits.startsWith('235')) return digits;
            if (digits.length === 8) return `235${digits}`;
            if (digits.length === 13 && digits.startsWith('00235')) return digits.slice(2);
            return '';
        };
        const notice = (message, kind = 'info') => {
            const node = element('p', t(message), `fp-add-money-notice ${kind}`);
            node.setAttribute(kind === 'error' ? 'role' : 'aria-live', kind === 'error' ? 'alert' : 'polite');
            return node;
        };
        const actionButton = (label, handler, secondary = false) => {
            const button = element('button', t(label), secondary ? 'fp-add-money-secondary' : 'fp-add-money-primary');
            button.type = 'button';
            button.onclick = handler;
            return button;
        };
        const copyText = async value => {
            try {
                if (navigator.clipboard?.writeText) {
                    try {
                        await navigator.clipboard.writeText(value);
                        return true;
                    } catch {}
                }
                {
                    const input = document.createElement('textarea');
                    input.value = value;
                    input.setAttribute('readonly', '');
                    input.style.position = 'fixed';
                    input.style.opacity = '0';
                    page.append(input);
                    input.select();
                    const copied = document.execCommand('copy');
                    input.remove();
                    if (!copied) throw new Error('copy_failed');
                }
                return true;
            } catch {
                return false;
            }
        };
        const accountCard = (details = false) => {
            const card = element('section', null, 'fp-add-money-account-card');
            const top = element('div', null, 'fp-add-money-account-top');
            if (details) top.append(addMoneyIcon('wallet'));
            top.append(element('span', t(details ? 'FAMIPAY account number' : 'Your FAMIPAY account')));
            card.append(top);
            const number = element('strong', displayAccount, 'fp-add-money-account-number');
            number.setAttribute('translate', 'no');
            card.append(number);
            if (details) {
                card.append(element('span', accountHolder, 'fp-add-money-account-holder'));
                card.append(element('span', t('Chad · XAF'), 'fp-add-money-account-meta'));
            } else {
                const row = element('div', null, 'fp-add-money-account-row');
                row.append(element('span', t('Personal account · Chad')));
                const copy = element('button', t('Copy'), 'fp-add-money-copy-small');
                copy.type = 'button';
                copy.disabled = !accountNumber;
                copy.onclick = async () => {
                    const copied = await copyText(accountNumber);
                    systemPaymentFeedback(copied ? 'Account number copied.' : 'Unable to copy the account number.', copied ? 'success' : 'error');
                };
                row.append(copy);
                card.append(row);
            }
            return card;
        };
        const messageArea = element('div', null, 'fp-add-money-message');

        const compactStyle=element('style');
        compactStyle.textContent='.fp-add-money-flow .fp-add-money-header{display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:12px!important;height:56px!important;min-height:56px!important;padding:0 16px!important;margin:0!important;background:#fff!important;box-sizing:border-box}.fp-add-money-flow .fp-add-money-header h1{margin:0!important;text-align:start!important;font-size:20px!important;line-height:24px!important;flex:1}.fp-add-money-flow .fp-add-money-back{border:0!important;background:transparent!important;box-shadow:none!important;width:32px!important;height:44px!important;min-width:32px!important;padding:0!important;display:grid!important;place-items:center}.fp-add-money-back svg{width:20px!important;height:20px!important}.fp-add-money-header-spacer{display:none!important}.fp-add-money-flow[data-screen="add-money"],.fp-add-money-flow[data-screen="funding-account-details"]{background:#f5f7f6!important}.fp-add-money-flow[data-screen="add-money"] .fp-add-money-content,.fp-add-money-flow[data-screen="funding-account-details"] .fp-add-money-content{padding:16px!important;gap:12px!important;background:#f5f7f6!important}.fp-funding-card{background:#fff;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:14px;color:#173b2d}.fp-funding-row{display:flex;align-items:center;gap:12px;text-align:start;width:100%;border:0;background:transparent;color:#173b2d;padding:0;font:inherit}.fp-funding-row:disabled{opacity:1}.fp-funding-copy{flex:1;display:flex;flex-direction:column;gap:4px;min-width:0}.fp-funding-copy strong{font-size:15px}.fp-funding-copy small,.fp-funding-label{font-size:13px;color:#65766e}.fp-funding-icon{width:42px;height:42px;flex:0 0 42px;display:grid;place-items:center;background:#e8f5ee;border-radius:10px;color:#008a2e}.fp-funding-icon svg{width:24px;height:24px}.fp-funding-icon img{width:34px;height:34px;object-fit:contain}.fp-funding-rule{border:0;border-top:1px solid #e1e8e4;width:100%;margin:0}.fp-funding-number{font-size:28px;letter-spacing:1px;line-height:1.2}.fp-funding-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}.fp-funding-actions button,.fp-funding-share{border:0;border-radius:24px;min-height:44px;padding:8px 12px;font:inherit;font-size:14px;font-weight:600;background:#008a2e;color:white}.fp-funding-actions button:first-child{background:#e0f3e9;color:#008a2e}.fp-funding-card p{margin:0;font-size:14px;line-height:1.5}.fp-funding-row>svg{width:18px;height:18px;flex-shrink:0}.fp-funding-card .fp-add-money-coming{font-size:11px;color:#65766e}';
        // Keep the landing header edge-to-edge; apply gutters only to its content.
        compactStyle.textContent += '.fp-add-money-flow[data-screen="add-money"]{width:100%!important;max-width:none!important;box-sizing:border-box!important;padding-inline:0!important;border-inline:0!important;margin:0!important;overflow:visible!important}.fp-add-money-flow[data-screen="add-money"]>.fp-add-money-header{position:sticky!important;top:0!important;z-index:20!important;width:100%!important;margin:0!important;padding-inline:16px!important;gap:12px!important;border-bottom:1px solid #dfe5e1!important;border-radius:0!important}.fp-add-money-flow[data-screen="add-money"]>.fp-add-money-header h1{font-size:18px!important;font-weight:700!important}.fp-add-money-flow[data-screen="add-money"]>.fp-add-money-content{width:100%!important;box-sizing:border-box!important;padding:12px!important;margin:0!important}';
        page.append(compactStyle);
        const fundingIcon=(name,logo)=>{const wrap=element('span',null,'fp-funding-icon');const fallback=addMoneyIcon(name);wrap.append(fallback);if(logo){const img=element('img');img.alt='';img.src=logo;img.onload=()=>wrap.replaceChildren(img);img.onerror=()=>{};}return wrap;};
        const fundingRow=(title,description,icon,handler,logo)=>{const row=element('button',null,'fp-funding-row');row.type='button';row.append(fundingIcon(icon,logo));const copy=element('span',null,'fp-funding-copy');copy.append(element('strong',t(title)),element('small',t(description)));if(!handler)copy.append(element('small',t('Coming soon'),'fp-add-money-coming'));row.append(copy,addMoneyIcon('chevron'));row.disabled=!handler;if(handler)row.onclick=handler;return row;};
        const detailsText=()=> 'FAMIPAY · '+accountNumber+' · '+accountHolder+' · Chad · XAF';
        const copyFunding=async(value,button)=>{if(await copyText(value)){button.textContent=t('Copied');systemPaymentFeedback('Account number copied.','success');}else systemPaymentFeedback('Unable to copy the account number.','error');};
        if (screenId === 'add-money') {
            const card=element('section',null,'fp-funding-card');
            card.append(fundingRow('Receive from FAMIPAY','Receive money from another FAMIPAY customer.','wallet',()=>navigate('funding-account-details')),element('hr',null,'fp-funding-rule'),element('span',t('FAMIPAY Account Number'),'fp-funding-label'),element('strong',displayAccount,'fp-funding-number'));
            const actions=element('div',null,'fp-funding-actions');
            const copy=actionButton('Copy Number',()=>copyFunding(accountNumber,copy));copy.disabled=!accountNumber;
            const share=actionButton('Share Details',async()=>{if(!accountNumber)return;if(navigator.share){try{await navigator.share({title:'FAMIPAY',text:detailsText()});return;}catch(e){if(e.name==='AbortError')return;}}navigate('funding-account-details');});share.disabled=!accountNumber;
            actions.append(copy,share);card.append(actions,element('hr',null,'fp-funding-rule'),element('span',t('Personal account · Chad · XAF'),'fp-funding-label'));content.append(card);
            [['Moov Money','Add money from your mobile wallet.','phone',()=>navigate('moov-money-deposit'),'https://commons.wikimedia.org/wiki/Special:FilePath/Moov_Africa_Togo.jpg'],['Airtel Money','Fund your FAMIPAY wallet.','phone',()=>navigate('airtel-money-deposit'),'https://commons.wikimedia.org/wiki/Special:FilePath/Airtel%20Africa%20logo.svg'],['Bank Transfer','Add money from your bank account.','bank-muted'],['Cash Deposit','Fund your wallet through nearby agents.','wallet'],['Debit or Credit Card','Top up directly from your bank card.','card-muted']].forEach(args=>{const c=element('section',null,'fp-funding-card');c.append(fundingRow(...args));content.append(c);});
            content.append(messageArea);
        } else if (screenId === 'funding-account-details') {
            const card=element('section',null,'fp-funding-card');
            [[ 'FAMIPAY Account Number',displayAccount,'wallet'],['Wallet provider','FAMIPAY','wallet'],['Account holder',accountHolder,'wallet']].forEach(([label,value,icon],i)=>{if(i)card.append(element('hr',null,'fp-funding-rule'));const row=element('div',null,'fp-funding-row'),copy=element('div',null,'fp-funding-copy');copy.append(element('small',t(label)),element('strong',value,i===0?'fp-funding-number':''));row.append(fundingIcon(icon),copy);card.append(row);});
            const copy=actionButton('Copy Account Details',()=>copyFunding(detailsText(),copy));copy.classList.add('fp-funding-share');copy.disabled=!accountNumber;card.append(element('hr',null,'fp-funding-rule'),copy);content.append(card);
            const steps=element('section',null,'fp-funding-card');steps.append(element('strong',t('Receive money in three steps')));['Copy your FAMIPAY account number.','Ask the sender to open FAMIPAY and select Send Money.','The sender verifies your details and authorizes the transfer.'].forEach((step,i)=>steps.append(element('p',(i+1)+'. '+t(step))));content.append(steps,notice('For internal FAMIPAY transfers only. Not an external bank account.'),actionButton('Back to Add Money',()=>navigate('add-money'),true),messageArea);
        } else if (['moov-money-deposit','airtel-money-deposit'].includes(screenId)) {
            const test=element('small',t('Sandbox testing — no real funds used.'));test.style.cssText='color:#66736e;font-size:11px;display:block;text-align:end;margin-bottom:8px';content.append(test);content.style.background='#f5f5f7';
            const form = element('form', null, 'fp-add-money-form');
            form.noValidate = true;form.style.cssText='display:flex;flex-direction:column;gap:8px';const compactCard=()=>{const c=element('section');c.style.cssText='background:#fff;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px';return c;};const phoneCard=compactCard(),amountCard=compactCard();form.append(phoneCard,amountCard);
            const phoneTitle = element('h2', t('Funding phone number'), 'fp-add-money-section-title');
            phoneCard.append(phoneTitle);
            const registeredOption = element('label', null, 'fp-add-money-radio');
            const registeredRadio = document.createElement('input');
            registeredRadio.type = 'radio';
            registeredRadio.name = 'funding-phone';
            registeredRadio.value = 'registered';
            registeredRadio.checked = addMoneyFlow.phoneMode === 'registered' && registeredPhoneVerified;
            registeredRadio.disabled = !registeredPhoneVerified;
            registeredOption.append(registeredRadio, element('span', t('Use my registered phone number')));
            phoneCard.append(registeredOption);
            const otherOption = element('label', null, 'fp-add-money-radio');
            const otherRadio = document.createElement('input');
            otherRadio.type = 'radio';
            otherRadio.name = 'funding-phone';
            otherRadio.value = 'other';
            otherRadio.checked = !registeredRadio.checked;
            otherOption.append(otherRadio, element('span', t('Use another '+providerName+' number')));
            phoneCard.append(otherOption);
            if (!registeredPhoneVerified) {addMoneyFlow.phoneMode='other';const hint=element('small',t('A verified phone number is not available on your account.'));hint.style.cssText='font-size:11px;color:#777';phoneCard.append(hint);}
            const phoneControl = element('div', null, 'fp-add-money-phone-control');
            const country = element('span', null, 'fp-add-money-country');
            country.append(element('span', '🇹🇩', 'fp-add-money-flag'), element('strong', 'TD'));
            const phoneInput = document.createElement('input');
            phoneInput.type = 'tel';
            phoneInput.inputMode = 'tel';
            phoneInput.autocomplete = 'tel';
            phoneInput.maxLength = 24;
            phoneInput.placeholder = '+235 00 00 00 00';
            phoneInput.setAttribute('aria-label', t('Chad mobile number in local or international format'));
            const currentPhone = addMoneyFlow.phoneMode === 'registered'
                ? (registeredPhoneVerified ? '+' + registeredPhone : '')
                : addMoneyFlow.alternatePhone;
            phoneInput.value = currentPhone;
            phoneInput.disabled = addMoneyFlow.phoneMode === 'registered' && registeredPhoneVerified;
            phoneControl.style.cssText='display:flex;align-items:center;min-height:42px;height:auto;border:0;background:#f5f6f7;border-radius:8px;overflow:hidden';country.style.cssText='padding:6px 8px;display:flex;gap:5px;font-size:12px';phoneInput.style.cssText='flex:1;min-width:0;width:100%;height:42px;min-height:0;border:0;background:transparent;padding:6px;font-size:14px';phoneControl.append(country, phoneInput);for(const label of [registeredOption,otherOption])label.style.cssText='display:flex;align-items:center;gap:8px;font-size:13px;min-height:28px;margin:0;padding:0';phoneTitle.style.cssText='font-size:15px;margin:0';
            phoneCard.append(phoneControl);

            const amountTitle = element('h2', t('Amount to deposit'), 'fp-add-money-section-title');
            amountCard.append(amountTitle);
            const amountControl = element('div', null, 'fp-add-money-amount-control');
            const amountInput = document.createElement('input');
            amountInput.type = 'text';
            amountInput.inputMode = 'numeric';
            amountInput.autocomplete = 'off';
            amountInput.placeholder = '50 - 1,000,000 FCFA';
            amountInput.setAttribute('aria-label', t('Amount to deposit'));
            amountInput.value = addMoneyFlow.amount ? String(addMoneyFlow.amount) : '';
            amountTitle.style.cssText='font-size:15px;margin:0';amountControl.style.cssText='display:block;border:0;border-bottom:1px solid #ddd;border-radius:0;min-height:0;height:auto;padding:0';amountInput.style.cssText='width:100%;border:0;background:transparent;font-size:clamp(18px,5.5vw,28px);font-weight:600;padding:12px 0;min-height:0;height:auto;box-sizing:border-box';amountControl.append(amountInput);
            amountCard.append(amountControl);
            const quickAmounts = element('div', null, 'fp-add-money-quick-amounts');
            const amountButtons = [];
            [1000, 5000, 10000, 20000, 50000].forEach(value => {
                const button = element('button', value.toLocaleString(window.i18n?.getCurrentLanguage() || 'en'), 'fp-add-money-quick-amount');
                button.type = 'button';button.style.cssText='border:0;border-radius:8px;background:#f5f6f7;padding:6px 1px;font-size:clamp(10px,3vw,12px);min-height:30px;height:auto;font-weight:500;min-width:0';
                button.setAttribute('aria-pressed', String(addMoneyFlow.amount === value));
                button.classList.toggle('selected', addMoneyFlow.amount === value);
                button.onclick = () => {
                    addMoneyFlow.amount = value;
                    amountInput.value = String(value);
                    amountButtons.forEach(([amount, item]) => {
                        item.classList.toggle('selected', amount === value);
                        item.setAttribute('aria-pressed', String(amount === value));
                    });
                    addMoneyFlow.idempotencyKey = null;
                };
                amountButtons.push([value, button]);
                quickAmounts.append(button);
            });
            amountInput.addEventListener('input', () => {
                const digits = amountInput.value.replace(/\D/g, '');
                addMoneyFlow.amount = digits ? Number(digits) : 0;
                addMoneyFlow.idempotencyKey = null;
                amountButtons.forEach(([amount, item]) => {
                    item.classList.toggle('selected', addMoneyFlow.amount === amount);
                    item.setAttribute('aria-pressed', String(addMoneyFlow.amount === amount));
                });
            });
            quickAmounts.classList.add('fp-add-money-quick-grid');quickAmounts.style.cssText='display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin:0';
            amountCard.append(quickAmounts);
            const note=element('small',t('Funds will be credited to your FAMIPAY account after provider confirmation.'));note.style.cssText='font-size:12px;color:#66736e;padding:4px';form.append(note);
            const providerNotice = element('div', null, 'fp-add-money-message');
            form.append(providerNotice);
            let providerCheck = false;
            window.Famina?.api?.('/config', {method:'GET', background:true}).then(config => {
                if (!form.isConnected) return;
                providerCheck = true;
                addMoneyFlow.providerEnabled = Boolean(config?.payments?.some(item =>
                    item.id === addMoneyFlow.operator && item.enabled && item.sandbox));
                addMoneyFlow.quoteEnabled = config?.paymentQuotesEnabled === true;
                if (!addMoneyFlow.providerEnabled) {
                    const warning = addMoneyFlow.quoteEnabled
                        ? providerName+' sandbox authorization is currently unavailable. You can still review the server-calculated fee; no deposit can be authorized.'
                        : providerName+' sandbox is unavailable and the server fee schedule is not configured. No deposit can be submitted.';
                    providerNotice.replaceChildren(notice(
                        warning, 'warning',
                    ));
                    systemPaymentFeedback(warning, 'warning');
                }
            }).catch(() => {
                providerCheck = true;
                addMoneyFlow.providerEnabled = false;
                addMoneyFlow.quoteEnabled = false;
                if (form.isConnected) {
                    providerNotice.replaceChildren(notice('Payment provider status could not be loaded. You may review your details, but no deposit will be submitted.', 'warning'));
                    systemPaymentFeedback('Payment provider status could not be loaded. You may review your details, but no deposit will be submitted.', 'warning');
                }
            });
            registeredRadio.addEventListener('change', () => {
                if (!registeredRadio.checked) return;
                addMoneyFlow.phoneMode = 'registered';
                phoneInput.value = registeredPhoneVerified ? '+' + registeredPhone : '';
                phoneInput.disabled = registeredPhoneVerified;
            });
            otherRadio.addEventListener('change', () => {
                if (!otherRadio.checked) return;
                addMoneyFlow.phoneMode = 'other';
                addMoneyFlow.alternatePhone = '';
                phoneInput.value = '';
                phoneInput.disabled = false;
                phoneInput.focus();
            });
            phoneInput.addEventListener('input', () => {
                if (addMoneyFlow.phoneMode === 'other') {
                    addMoneyFlow.alternatePhone = phoneInput.value.replace(/[^0-9+\s().-]/g, '').slice(0, 24);
                    phoneInput.value = addMoneyFlow.alternatePhone;
                }
            });
            form.append(actionButton('Continue', async () => {}));
            const continueButton = form.querySelector('.fp-add-money-primary');
            continueButton.type = 'submit';continueButton.style.cssText='min-height:42px;height:auto;padding:10px;border-radius:24px;font-size:14px';
            form.addEventListener('submit', async event => {
                event.preventDefault();
                if (continueButton.disabled) return;
                const phone = addMoneyFlow.phoneMode === 'registered'
                    ? (registeredPhoneVerified ? registeredPhone : '')
                    : normalizedPhone(phoneInput.value);
                const amount = Number(String(amountInput.value).replace(/\D/g, ''));
                if (!phone) {
                    systemPaymentFeedback('Enter a valid eight-digit Chad mobile number.', 'error');
                    phoneInput.focus();
                    return;
                }
                if (!Number.isSafeInteger(amount) || amount < 50) {
                    systemPaymentFeedback('Minimum deposit is 50 FCFA.', 'error');
                    amountInput.focus();
                    return;
                }
                if (!window.Famina?.api) {
                    systemPaymentFeedback('Payment service is unavailable. No deposit was submitted.', 'error');
                    return;
                }
                if (!addMoneyFlow.idempotencyKey) addMoneyFlow.idempotencyKey = makePaymentIdempotencyKey();
                continueButton.disabled = true;
                continueButton.textContent = t('Getting secure payment quote…');
                providerNotice.replaceChildren();
                try {
                    const response = await window.Famina.api('/payments/'+addMoneyFlow.operator, {
                        method: 'POST',
                        headers: {'Idempotency-Key': addMoneyFlow.idempotencyKey},
                        body: {direction: 'deposit', phone, amount},
                    });
                    if (!response?.payment || response.sandbox !== true ||
                        !Number.isSafeInteger(Number(response.quote?.amount)) ||
                        !Number.isSafeInteger(Number(response.quote?.fee)) ||
                        !Number.isSafeInteger(Number(response.quote?.wallet_credit))) {
                        throw new Error('The server did not return a valid payment quote. No payment was submitted.');
                    }
                    addMoneyFlow.intent = response.payment;
                    addMoneyFlow.quote = response.quote;
                    addMoneyFlow.payment = response.payment;
                    addMoneyFlow.providerEnabled = response.provider_enabled === true;
                    navigate('review-deposit');
                } catch (error) {
                    systemPaymentFeedback(error?.message || 'Payment quote is unavailable. No deposit was submitted.', 'error');
                } finally {
                    continueButton.disabled = false;
                    continueButton.textContent = t('Continue');
                    if (providerCheck && !addMoneyFlow.providerEnabled && !addMoneyFlow.quoteEnabled && !providerNotice.childNodes.length) {
                        providerNotice.replaceChildren(notice('Provider and fee configuration are unavailable. No deposit was submitted.', 'warning'));
                    }
                }
            });
            content.append(form);
        } else if (screenId === 'review-deposit') {
            const quote = addMoneyFlow.quote;
            const intent = addMoneyFlow.intent;
            if (!quote || !intent) {
                content.append(notice('Payment quote is unavailable. No deposit was submitted.', 'error'));
                content.append(actionButton('Back', () => navigate(addMoneyFlow.operator==='airtel_money'?'airtel-money-deposit':'moov-money-deposit'), true));
            } else {
                const icon = element('div', null, 'fp-add-money-feature-icon');
                icon.append(addMoneyIcon('wallet'));
                content.append(icon);
                content.append(element('p', t('Amount to deposit'), 'fp-add-money-label-centered'));
                content.append(element('strong', money(quote.amount), 'fp-add-money-review-amount'));
                const summary = element('section', null, 'fp-add-money-summary');
                const rows = [
                    ['Payment method', providerName],
                    ['Funding number', intent.recipient || ''],
                    ['Receiving account', displayAccount],
                    ['FAMIPAY fee', money(quote.famipay_fee ?? quote.fee)],
                    [quote.provider_fee != null ? 'Provider fee' : 'Provider fee (estimated)', quote.provider_fee != null ? money(quote.provider_fee) : quote.provider_fee_estimate != null ? money(quote.provider_fee_estimate) : t('Confirmed by provider after payment')],
                    ['You receive', money(quote.wallet_credit)],
                ];
                rows.forEach(([label, value]) => {
                    const row = element('div', null, 'fp-add-money-summary-row');
                    row.append(element('span', t(label)));
                    const output = element('strong', String(value));
                    if (label === 'Funding number' || label === 'Receiving account') output.setAttribute('translate', 'no');
                    row.append(output);
                    summary.append(row);
                });
                content.append(summary);
                content.append(notice('Check your details before authorizing the deposit.', 'info'));
                if (!addMoneyFlow.providerEnabled) content.append(notice(providerName+' sandbox authorization is currently unavailable. You can still review the server-calculated fee; no deposit can be authorized.', 'warning'));
                content.append(actionButton('Confirm deposit', () => navigate('authorize-deposit')));
            }
        } else if (screenId === 'authorize-deposit') {
            if (!addMoneyFlow.providerEnabled || !addMoneyFlow.intent) {
                const icon = element('div', null, 'fp-add-money-feature-icon');
                icon.append(addMoneyIcon('lock'));
                content.append(icon);
                content.append(element('p', t('Payment authorization is unavailable'), 'fp-add-money-label-centered'));
                content.append(element('strong', addMoneyFlow.quote ? money(addMoneyFlow.quote.amount) : '—', 'fp-add-money-review-amount'));
                content.append(notice(providerName+' sandbox authorization is not enabled. No payment PIN was requested and no payment was submitted.', 'warning'));
                content.append(actionButton('Back to review', () => navigate('review-deposit'), true));
            } else {
                const icon = element('div', null, 'fp-add-money-feature-icon');
                icon.append(addMoneyIcon('lock'));
                content.append(icon);
                content.append(element('p', t('Enter payment PIN'), 'fp-add-money-label-centered'));
                const pinBoxRow = element('div', null, 'fp-add-money-pin-boxes');
                const boxes = Array.from({length: 6}, (_, index) => {
                    const box = element('span', ' ', 'fp-add-money-pin-box');
                    box.setAttribute('aria-label', `${t('PIN digit')} ${index + 1}`);
                    pinBoxRow.append(box);
                    return box;
                });
                content.append(pinBoxRow);
                let enteredPin = '';
                const showPinFeedback=(message,kind='info')=>systemPaymentFeedback(message,kind);
                const keypad = element('div', null, 'fp-add-money-keypad'); keypad.dir='ltr'; keypad.style.direction='ltr';
                const updatePin = () => {
                    boxes.forEach((box, index) => {
                        box.textContent = enteredPin[index] ? '●' : '';
                        box.classList.toggle('filled', Boolean(enteredPin[index]));
                    });
                    authorize.disabled = enteredPin.length !== 6 || busy;
                };
                const digit = value => {
                    if (enteredPin.length < 6) enteredPin += value;
                    updatePin();
                };
                const keyNames = ['1','2','3','4','5','6','7','8','9','', '0','delete'];
                keyNames.forEach(value => {
                    if (!value) {
                        keypad.append(element('span', null, 'fp-add-money-keypad-empty'));
                        return;
                    }
                    const key = element('button', value === 'delete' ? t('Delete') : value, 'fp-add-money-key');
                    key.type = 'button';
                    key.setAttribute('aria-label', value === 'delete' ? t('Delete last digit') : `${t('Digit')} ${value}`);
                    if (value === 'delete') key.classList.add('delete');
                    key.onclick = () => {
                        enteredPin = value === 'delete' ? enteredPin.slice(0, -1) : enteredPin + value;
                        if (enteredPin.length > 6) enteredPin = enteredPin.slice(0, 6);
                        updatePin();
                    };
                    keypad.append(key);
                });
                content.append(keypad);
                let busy = false;
                const authorize = actionButton('Authorize payment', async () => {
                    if (busy || enteredPin.length !== 6) return;
                    busy = true;
                    const paymentPin = enteredPin;
                    enteredPin = '';
                    updatePin();
                    showPinFeedback('Authorizing payment…');
                    const closeProcessing=openPaymentProcessing(money(addMoneyFlow.quote?.amount ?? addMoneyFlow.amount));
                    try {
                        const result = await window.Famina.api(`/payments/${encodeURIComponent(addMoneyFlow.intent.id)}/authorize`, {
                            method: 'POST',
                            body: {payment_pin: paymentPin},
                        });
                        if (!result?.payment || result.sandbox !== true) throw new Error('Payment status is unavailable.');
                        addMoneyFlow.payment = result.payment;
                        if (result.payment.status === 'successful' || ['failed','expired','cancelled'].includes(result.payment.status)) {
                            if (result.payment.status === 'failed') systemPaymentFeedback(result.message || paymentStatusLabel(result.payment.status), 'error');
                            else systemPaymentFeedback(paymentStatusLabel(result.payment.status), result.payment.status === 'successful' ? 'success' : 'warning');
                            refreshSettledPaymentData();
                            navigate('deposit-receipt');
                        } else {
                            systemPaymentFeedback(paymentStatusLabel(result.payment.status), 'info');
                            navigate('process-deposit');
                        }
                    } catch (error) {
                        try {
                            const recovered=await window.Famina.api('/payments/'+encodeURIComponent(addMoneyFlow.intent.id),{method:'GET',background:true});
                            if(!recovered?.payment) throw Error('Missing payment status');
                            if(recovered.payment.status==='initiated') showPinFeedback(error?.message||'Authorization was not completed.','error');
                            else {addMoneyFlow.payment=recovered.payment;navigate('process-deposit');}
                        } catch {
                            addMoneyFlow.payment={...addMoneyFlow.intent,status:'reconciliation_required'};
                            navigate('process-deposit');
                        }
                    } finally {
                        closeProcessing();
                        busy = false;
                        updatePin();
                    }
                });
                authorize.disabled = true;
                content.append(authorize);
                updatePin();
            }
         } else if (screenId === 'process-deposit' || screenId === 'deposit-receipt') {
            let current = addMoneyFlow.payment || addMoneyFlow.intent;
            page.style.background = '#fff';
            content.style.background = '#fff';
            const terminal = v => ['successful','failed','expired','cancelled','reversed'].includes(v);
            let busy = false, checks = 0;
            const draw = () => {
                content.replaceChildren();
                if (!current?.id) {
                    content.append(notice('Payment details unavailable. Open transaction history to recover your payment.', 'warning'), actionButton('View transaction history', () => navigate('transaction-history')));
                    return;
                }
                const success = current.status === 'successful', final = terminal(current.status);
                const unsuccessful = final && !success;
                const method = current.operator === 'AIRTEL' ? 'Airtel Money' : 'Moov Money';
                const withdrawal = current.direction === 'withdrawal';
                const card = () => { const node=element('section'); Object.assign(node.style,{background:'#fff',border:'1px solid #edf0ee',borderRadius:'18px',padding:'16px',marginBottom:'12px'});return node; };
                const summary=card(); summary.style.textAlign='center';
                const icon=element('div',null,'fp-add-money-feature-icon '+(success?'':'pending'));icon.append(addMoneyIcon(success?'check':final?'close':'phone'));summary.append(icon);
                summary.append(element('p',t(withdrawal?'Withdrawal to':'Deposit from')+' '+method),element('strong',money(current.amount),'fp-add-money-review-amount'));
                const label=element('p',t(paymentStatusLabel(current.status)));label.style.color=success?'#008a2e':final?'#b42318':'#a77a17';summary.append(label);
                if(current.created_at)summary.append(element('p',new Date(current.created_at).toLocaleString(document.documentElement.lang||'en'),'fp-add-money-live-status'));
                const timeline=element('div');Object.assign(timeline.style,{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:'6px',margin:'20px 0'});
                const timelineLabels=[withdrawal?'Withdrawal initiated':'Payment initiated',current.status==='failed'?'Provider rejected':current.status==='expired'?'Provider expired':'Provider processed',withdrawal?(unsuccessful?'Recipient not paid':'Recipient credited'):(unsuccessful?'Wallet credit not completed':'Wallet credited')];
                timelineLabels.forEach((label,i)=>{
                    const complete=i===0||success, state=complete?'complete':unsuccessful?'failed':'pending';
                    const step=element('div');step.style.textAlign='center';const dot=element('span',null,'fp-add-money-progress-icon '+state);dot.append(addMoneyIcon(complete?'check':unsuccessful?'close':'clock'));dot.style.margin='0 auto 8px';step.append(dot,element('div',t(label)));step.style.fontSize='12px';timeline.append(step);
                });summary.append(timeline,notice(success?'Your transaction has been completed successfully.':current.status==='failed'&&current.direction==='deposit'?'Your FAMIPAY balance has not changed.':final?'This transaction has reached a final status.':'We are checking your payment with the provider. Do not repeat this transaction.',success?'success':final?'error':'warning'));content.append(summary);
                const details=card();details.append(element('h3',t('Transaction Details')));
                const ref=current.provider_reference||current.provider_operation_id;
                const famipayFee=current.famipay_fee??current.fee;
                const rows=[['Balance Before',current.balance_before==null?t('Awaiting settlement'):money(current.balance_before)],['Balance After',current.balance_after==null?t('Awaiting settlement'):money(current.balance_after)],['Amount',money(current.amount)],['FAMIPAY fee',famipayFee==null?'—':money(famipayFee)],['Provider fee',current.provider_fee==null?(final?t('Not reported by provider'):t('Awaiting provider confirmation')):money(current.provider_fee)],[withdrawal?'Total Debit':success?'Wallet credit':'Expected wallet credit',famipayFee==null?'—':money(Number(current.amount)+(withdrawal?1:-1)*Number(famipayFee))],['Payment Method',method],['Transaction No.',current.client_reference||current.id],['Provider Reference',ref||t('Not yet assigned')],['Transaction Date',current.created_at?new Date(current.created_at).toLocaleString(document.documentElement.lang||'en'):'—']];
                rows.forEach(([name,value])=>{const row=element('div',null,'fp-add-money-summary-row');row.append(element('span',t(name)),element('strong',String(value)));details.append(row);});content.append(details);
                const actions=element('div');Object.assign(actions.style,{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px'});
                actions.append(actionButton('Report Issue',()=>navigate('help-center'),true),actionButton(final?'Share Receipt':'Check status',async()=>{if(!final)return poll(true);const receipt=['FAMIPAY',...rows.map(([k,v])=>t(k)+': '+v),t('Status')+': '+t(paymentStatusLabel(current.status))].join('\n');if(navigator.share){try{await navigator.share({text:receipt});return;}catch{}}if(await copyText(receipt))systemPaymentFeedback('Receipt copied.','success');else systemPaymentFeedback('Unable to copy the receipt.','error');}));
                content.append(actions,actionButton('View transaction history',()=>navigate('transaction-history'),true),actionButton('Back to Home',()=>navigate('home')));
            };
            const poll=async manual=>{
                if(busy||!page.isConnected||!current?.id||terminal(current.status))return;
                if(addMoneyFlow.pollTimer)clearTimeout(addMoneyFlow.pollTimer);
                if(manual)checks=0;busy=true;
                const previousStatus=current.status;
                try{const result=await window.Famina.api('/payments/'+encodeURIComponent(current.id),{method:'GET',background:true});if(!result?.payment||result.sandbox!==true)throw Error('Invalid status');current=result.payment;addMoneyFlow.payment=current;if(page.isConnected){draw();if(terminal(current.status))refreshSettledPaymentData();if(manual&&current.status!==previousStatus)systemPaymentFeedback(paymentStatusLabel(current.status),current.status==='successful'?'success':terminal(current.status)?'error':'info');}}
                catch{if(manual&&page.isConnected)systemPaymentFeedback('Payment status could not be refreshed yet. Do not start another deposit.','warning');}
                finally{busy=false;if(page.isConnected&&!terminal(current.status)){checks++;addMoneyFlow.pollTimer=setTimeout(()=>poll(false),Math.min(30000,5000*2**Math.min(checks,3)));}}
            };
            draw();if(current?.id&&!terminal(current.status))addMoneyFlow.pollTimer=setTimeout(()=>poll(false),2500);
        }

        document.title = `${t(titleByScreen[screenId] || 'Add money')} · FAMIPAY`;
        window.i18n?.updatePageTranslations();
        window.scrollTo({top: 0, behavior: 'instant'});
    }

    function addMoneyIcon(name) {
        const paths = {
            back: 'M15 18l-6-6 6-6M20 12H9',
            chevron: 'M9 18l6-6-6-6',
            phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM10 18h4',
            'phone-muted': 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM10 18h4',
            'receive-money': 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
            'bank-muted': 'M3 9l9-6 9 6H3Zm2 2v8m7-8v8m7-8v8M3 21h18',
            'card-muted': 'M3 6h18v12H3zM3 10h18m-14 4h5',
            wallet: 'M4 6h16v15H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14v3m2 4h-6a2 2 0 0 0 0 4h6v-4Zm-6 2h.01',
            lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
            clock: 'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
            check: 'm5 12 4 4L19 6',
            close: 'm6 6 12 12M18 6 6 18',
        };
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        svg.classList.add('fp-add-money-icon');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', paths[name] || '');
        svg.append(path);
        return svg;
    }

    function makePaymentIdempotencyKey() {
        if (window.crypto?.randomUUID) return window.crypto.randomUUID();
        const bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
    }

    function paymentStatusLabel(status) {
        return ({
            initiated: 'Awaiting authorization',
            authorized: 'Awaiting authorization',
            pending: 'Payment pending',
            processing: 'Payment processing',
            requires_otp: 'Complete authorization on your phone',
            successful: 'Successful',
            failed: 'Failed',
            expired: 'Expired',
            cancelled: 'Cancelled',
            reversed: 'Reversed',
            reconciliation_required: 'Payment status is being reconciled',
        })[status] || 'Status unavailable';
    }

    function refreshSettledPaymentData() {
        window.dispatchEvent(new Event('famipay-wallet-updated'));
        window.Famina?.api?.('/wallet', {method:'GET', background:true}).catch(() => {});
        window.Famina?.api?.('/transactions', {method:'GET', background:true}).catch(() => {});
    }


    let tourTimer, tourOverlay;
    function stopTour(){clearTimeout(tourTimer);tourOverlay?.remove();tourOverlay=null;}
    function scheduleTour(route){
        stopTour();
        if(role!=='customer'||route!=='home')return;
        tourTimer=setTimeout(async()=>{
            await window.Famina.ready;
            const owner=window.Famina?.user?.id;
            if(!owner || (location.hash.slice(1)||'home')!==route || document.querySelector('dialog[open]'))return;
            const key='famipay-tour-once:'+owner;
            try{if(localStorage.getItem(key)||localStorage.getItem('famipay-tour-v1:'+owner+':home'))return;}catch{}
            const lang=(document.documentElement.lang||'en').slice(0,2);
            const tr=(en,fr,ar)=>lang==='fr'?fr:lang==='ar'?ar:en;
            const copy={"profile":["Profile","Profil","الملف الشخصي","View and manage your personal information.","Consultez et gérez vos informations personnelles.","عرض وإدارة معلوماتك الشخصية."],"help":["Help Center","Centre d’aide","مركز المساعدة","Find support for your account and services.","Obtenez de l’aide pour votre compte et vos services.","احصل على المساعدة بشأن حسابك وخدماتك."],"notifications":["Notifications","Notifications","الإشعارات","Read account alerts and transaction updates.","Consultez les alertes et les mises à jour des transactions.","اطلع على تنبيهات الحساب وتحديثات المعاملات."],"visibility":["Balance visibility","Visibilité du solde","إظهار الرصيد","Hide or reveal your wallet balance.","Masquez ou affichez votre solde.","أخفِ رصيد محفظتك أو أظهره."],"balance":["Wallet balance","Solde du portefeuille","رصيد المحفظة","View your available wallet balance.","Consultez le solde disponible de votre portefeuille.","اطلع على الرصيد المتاح في محفظتك."],"add":["Add Money","Ajouter de l’argent","إضافة الأموال","Deposit money using supported payment methods.","Alimentez votre portefeuille avec les moyens de paiement disponibles.","أضف الأموال باستخدام طرق الدفع المدعومة."],"kyc":["Identity verification","Vérification d’identité","التحقق من الهوية","Check your identity verification status or update your information.","Consultez votre statut de vérification ou actualisez vos informations.","تحقق من حالة هويتك أو حدّث معلوماتك."],"edit":["Edit services","Modifier les services","تعديل الخدمات","Choose which shortcuts appear on your home screen.","Choisissez les raccourcis affichés à l’accueil.","اختر اختصارات الخدمات على الشاشة الرئيسية."],"send-money":["Send","Envoyer","إرسال","Transfer money to supported recipients.","Envoyez de l’argent aux destinataires pris en charge.","حوّل الأموال إلى المستلمين المدعومين."],"receive-money":["Receive","Recevoir","استلام","Find options for receiving money into your wallet.","Découvrez les options de réception d’argent.","تعرّف على خيارات استلام الأموال في محفظتك."],"mobile-money":["Mobile Money","Mobile Money","الأموال عبر الهاتف","Access supported Airtel Money and Moov Money services.","Accédez aux services Airtel Money et Moov Money disponibles.","استخدم خدمات Airtel Money وMoov Money المدعومة."],"airtime":["Airtime","Crédit téléphonique","رصيد الهاتف","Recharge a phone when the service is available.","Rechargez un téléphone lorsque le service est disponible.","اشحن رصيد الهاتف عند توفر الخدمة."],"mobile-data":["Data","Internet mobile","الإنترنت المحمول","Explore available mobile internet bundles.","Consultez les forfaits internet mobile disponibles.","استعرض باقات الإنترنت المتاحة."],"pay-bills":["Pay Bills","Payer les factures","دفع الفواتير","Find supported bill payment services.","Consultez les services de paiement de factures disponibles.","استعرض خدمات دفع الفواتير المدعومة."],"online-shop":["Shop","Boutique","المتجر","Browse products and shopping services.","Découvrez les produits et services de la boutique.","تصفح المنتجات وخدمات التسوق."],"more":["More","Plus","المزيد","Explore additional FAMIPAY services.","Découvrez les autres services FAMIPAY.","استكشف خدمات FAMIPAY الإضافية."],"cashback":["Cashback","Cashback","استرداد نقدي","View your cashback rewards.","Consultez vos récompenses cashback.","اطلع على مكافآت الاسترداد النقدي."],"referrals":["Referrals","Parrainage","الإحالات","View your referral rewards.","Consultez vos récompenses de parrainage.","اطلع على مكافآت الإحالات."],"history":["Transaction history","Historique des transactions","سجل المعاملات","Review your previous transactions and their status.","Consultez vos transactions précédentes et leur statut.","راجع معاملاتك السابقة وحالتها."],"home":["Home","Accueil","الرئيسية","Return to your wallet and service shortcuts.","Revenez au portefeuille et aux raccourcis.","عد إلى المحفظة واختصارات الخدمات."],"my-cards":["Cards","Cartes","البطاقات","Access your virtual card services.","Accédez aux services de cartes virtuelles.","ادخل إلى خدمات البطاقات الافتراضية."],"qr-payment":["QR Pay","Paiement QR","الدفع برمز QR","Access supported QR payment options.","Accédez aux options de paiement QR disponibles.","استخدم خيارات الدفع برمز QR المدعومة."],"my-orders":["Orders","Commandes","الطلبات","Track your orders and their status.","Suivez vos commandes et leur statut.","تابع طلباتك وحالتها."],"my-profile":["Me","Moi","حسابي","Manage your account and settings.","Gérez votre compte et vos paramètres.","أدر حسابك وإعداداتك."],"bank-transfer":["Bank transfer","Virement bancaire","تحويل بنكي","Explore supported bank transfer options.","Consultez les options de virement disponibles.","استعرض خيارات التحويل البنكي المدعومة."],"withdraw":["Withdraw","Retrait","سحب","Explore supported wallet withdrawal options.","Consultez les options de retrait disponibles.","استعرض خيارات السحب المدعومة."],"restaurants":["Restaurants","Restaurants","المطاعم","Browse restaurant services.","Découvrez les services de restauration.","تصفح خدمات المطاعم."],"agriculture":["Agriculture","Agriculture","الزراعة","Explore agricultural services.","Découvrez les services agricoles.","استكشف الخدمات الزراعية."]};
            const selectors={profile:'.fp-classic-header-avatar',help:'.fp-classic-actions a:first-child',notifications:'.fp-notification-action',visibility:'.fp-balance-visibility',balance:'.fp-classic-balance-value',add:'.fp-classic-add-money',kyc:'.fp-kyc-compact',edit:'.fp-shortcut-area .fp-shortcut-heading button',cashback:'.fp-shortcut-rewards > div:first-child',referrals:'.fp-shortcut-rewards > div:nth-child(2)'};
            const targets=Array.from(shell.querySelectorAll('.fp-classic-header-avatar,.fp-classic-actions a,.fp-classic-balance-value,.fp-balance-visibility,.fp-classic-add-money,.fp-kyc-compact,.fp-shortcut-heading button,.fp-premium-service,.fp-shortcut-rewards > div,.bottom a')).map(e=>{const k=e.dataset.tourFeature||Object.keys(selectors).find(k=>e.matches(selectors[k]))||(e.closest('.bottom')?e.getAttribute('href')?.split('#').pop():null)||(e.matches('.fp-shortcut-heading button')?'history':null);return {e,copy:copy[k]};}).filter(x=>x.copy&&!x.e.disabled&&x.e.getClientRects().length&&getComputedStyle(x.e).visibility==='visible');
            if(!targets.length)return;
            let index=0;
            const overlay=document.createElement('div');tourOverlay=overlay;
            overlay.style.cssText='position:fixed;inset:0;z-index:9999;overflow:hidden';
            const shade=document.createElement('div');shade.style.cssText='position:absolute;border:2px solid white;border-radius:10px;box-shadow:0 0 0 200vmax rgba(0,20,12,.74);pointer-events:none';
            const tip=document.createElement('div');tip.setAttribute('role','dialog');tip.style.cssText='position:absolute;background:white;color:#17382a;border-radius:12px;padding:12px;width:min(270px,calc(100vw - 24px));box-sizing:border-box;box-shadow:0 4px 18px #0003';
            const arrow=document.createElement('div');arrow.style.cssText='position:absolute;width:12px;height:12px;background:white;transform:rotate(45deg)';
            const count=element('small'),title=element('strong'),desc=element('p'),controls=element('div');controls.style.cssText='display:flex;gap:8px;align-items:center;justify-content:space-between';title.style.display='block';desc.style.fontSize='13px';
            function finish(){try{localStorage.setItem(key,'1');}catch{}stopTour();}
            function control(label,fn){const b=element('button',label);b.type='button';b.style.cssText='border:0;background:#eaf5ed;color:#008a2e;border-radius:7px;padding:9px';b.onclick=fn;return b;}
            const skip=control(tr('Skip','Passer','تخطي'),finish),back=control(tr('Back','Retour','رجوع'),()=>{index--;paint();}),next=control('',()=>{if(index===targets.length-1)finish();else{index++;paint();}});next.style.background='#008a2e';next.style.color='white';
            controls.append(skip,back,next);tip.append(arrow,count,title,desc,controls);overlay.append(shade,tip);document.body.append(overlay);
            function paint(){
                if(!overlay.isConnected)return;
                const target=targets[index]?.e;if(!target?.isConnected){finish();return;}
                target.scrollIntoView({block:'center',behavior:'instant'});
                const r=target.getBoundingClientRect();
                shade.style.cssText+=';left:'+Math.max(0,r.left-3)+'px;top:'+Math.max(0,r.top-3)+'px;width:'+r.width+'px;height:'+r.height+'px';
                count.textContent=(index+1)+' / '+targets.length;
                const c=targets[index].copy; title.textContent=tr(c[0],c[1],c[2]); desc.textContent=tr(c[3],c[4],c[5]);
                back.disabled=index===0;next.textContent=index===targets.length-1?tr('Finish','Terminer','إنهاء'):tr('Next','Suivant','التالي');
                const left=Math.max(12,Math.min(innerWidth-tip.offsetWidth-12,r.left+r.width/2-tip.offsetWidth/2));
                const above=r.bottom+tip.offsetHeight+16>innerHeight;
                tip.style.left=left+'px';tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-8,above?r.top-tip.offsetHeight-12:r.bottom+12))+'px';
                arrow.style.left=Math.max(8,Math.min(tip.offsetWidth-20,r.left+r.width/2-left-6))+'px';arrow.style.top=above?'auto':'-6px';arrow.style.bottom=above?'-6px':'auto';
            }
            paint();
        },900);
    }

    function render() {
        stopTour();
        activeIdentityCleanup?.();
        activeIdentityCleanup = null;
        const id = decodeURIComponent(location.hash.slice(1) || 'home');
        const screenId = byId[id] ? id : (id === 'home' ? 'home' : 'home');
        if (role === 'customer' && addMoneyFlowRoutes.has(screenId)) {
            renderAddMoneyFlow(screenId);
            scheduleTour(screenId);
            return;
        }
        document.body.classList.remove('fp-add-money-open');
        if (shell.parentNode !== app) app.replaceChildren(shell);
        const isPrimary = role === 'customer' ? ['home','my-cards','my-orders','my-profile'].includes(screenId) : screenId === 'home' || tabRoutes.includes(screenId);
        shell.dataset.privateRoute = screenId;
        shell.classList.toggle('fp-service-focused', !isPrimary);
        shell.classList.toggle('fp-dashboard-home', screenId === 'home' && role === 'customer');
        bottom.hidden = !isPrimary;
        shell.classList.remove('fp-card-subscreen');
        main.replaceChildren();

        if (screenId === 'my-cards') {
            premiumCustomerPage(screenId);
        } else if (screenId === 'mobile-money') {
            renderMobileMoneyHome(main);
        } else if (screenId === 'qr-payment') {
            renderQrPayment(main);
        } else if (screenId === 'home' && role === 'customer') {
            const dashboard = element('section', null, 'fp-classic-dashboard');
            const masthead = element('div', null, 'fp-classic-masthead');
            const heading = element('div', null, 'fp-classic-identity');
            const profileButton = element('button', null, 'fp-classic-header-avatar');
            profileButton.type='button';profileButton.setAttribute('aria-label','Open my profile');
            profileButton.onclick=()=>navigate('my-profile');
            // Never flash the application logo in the personal avatar slot.
            // Show an initial immediately; replace it only after a real photo loads.
            const initial=element('span',firstName().slice(0,1).toUpperCase()||'U','fp-classic-avatar-initial');
            profileButton.append(initial);
            const showAvatar=(url)=>{
                const safe=safePhoto(url||'');if(!safe||!profileButton.isConnected)return;
                const photo=new Image();photo.alt='Profile photo';photo.referrerPolicy='no-referrer';
                photo.onload=()=>{if(profileButton.isConnected)profileButton.replaceChildren(photo);try { if(avatarCacheKey !== 'famipay-avatar:unknown') localStorage.setItem(avatarCacheKey,safe); } catch (_) {}};
                photo.onerror=()=>{if(profileButton.isConnected)profileButton.replaceChildren(initial);};
                photo.src=safe;
            };
            showAvatar(avatarUrl||window.Famina?.user?.user_metadata?.avatar_url||window.Famina?.user?.user_metadata?.picture);
            window.Famina?.client?.auth?.getUser?.().then(({data})=>{
                if(!profileButton.isConnected)return;
                const meta=data?.user?.user_metadata||{};
                showAvatar(meta.avatar_url||meta.picture);
            }).catch(()=>{});
            const welcome = element('strong', null, 'fp-classic-header-hi');
            welcome.append(element('span', 'Hi, '), personalValue('bdi', firstName()));
            heading.append(profileButton,welcome);
            const notifications = linkButton(notificationsPath, 'Notifications', 'bell');
            notifications.classList.add('fp-notification-action');
            const badge = element('span', '', 'fp-notification-badge');
            badge.hidden = true;
            notifications.append(badge);
            const actions = element('div', null, 'fp-classic-actions');
            actions.append(linkButton(helpPath, 'Help Center', 'help'), notifications);
            masthead.append(heading, actions);
            const balance = element('section', null, 'fp-classic-balance');
            const balanceTop = element('div', null, 'fp-classic-balance-top');
            const balanceLabel = element('span', translateText('Sandbox available'));
            const balanceStatus = element('span', translateText('Sandbox wallet'));
            balanceTop.append(
                balanceLabel,
                balanceStatus,
            );
            const balanceBottom = element('div', null, 'fp-classic-balance-bottom');
            const balanceValue = element('strong', null, 'fp-classic-balance-value');
            const visibility = element('button', null, 'fp-balance-visibility');
            visibility.type = 'button';
            let availableBalance = cachedWalletBalance();
            const updateBalance = () => {
                const balanceHidden=isBalanceHidden();
                balanceValue.textContent = balanceHidden ? '******' :
                    availableBalance === null ? '—' :
                    (window.i18n?.formatCurrency(availableBalance, 'XAF') || `${availableBalance.toLocaleString()} FCFA`);
                visibility.setAttribute('aria-label', balanceHidden ? 'Show balance' : 'Hide balance');
                visibility.setAttribute('aria-pressed', String(!balanceHidden));
                visibility.replaceChildren(svgIcon(balanceHidden ? 'eye-off' : 'eye'));
            };
            visibility.onclick = () => { toggleBalancePreference(); updateBalance(); };
            updateBalance();
            balanceTop.firstChild.append(visibility);
            balanceBottom.append(balanceValue);
            const addMoney = element('button', translateText('Add Money'), 'fp-classic-add-money');
            addMoney.type = 'button';
            addMoney.onclick = () => navigate('add-money');
            balanceBottom.append(addMoney);
            balance.append(balanceTop, balanceBottom);
            dashboard.append(balance);
            const kyc=element('button',null,'fp-kyc-compact');kyc.type='button';kyc.hidden=true;
            kyc.style.cssText='width:100%;border:0;border-radius:9px;background:#eaf5ed;color:#008a2e;padding:9px 12px;text-align:start;font-weight:600;margin-top:8px';
            kyc.onclick=()=>navigate('settings-identity-verification');dashboard.append(kyc);
            window.Famina.api('/identity/status',{method:'GET',background:true}).then(result=>{
                if(!kyc.isConnected)return;
                const status=result?.status;
                if(['verified','approved'].includes(status))return;
                kyc.textContent=status==='pending'?'Verification under review':status==='rejected'?'Update identity information':'Verify your identity';
                kyc.hidden=false;window.i18n?.updatePageTranslations();
            }).catch(()=>{});
            const refreshBanner = element('section', null, 'fp-dashboard-refresh-error');
            refreshBanner.setAttribute('role', 'status');
            refreshBanner.setAttribute('aria-live', 'polite');
            const refreshMessage = element('span', translateText('Unable to load account data. Please try again.'));
            const retryRefresh = element('button', translateText('Retry'));
            retryRefresh.type = 'button';
            refreshBanner.append(refreshMessage, retryRefresh);
            const refreshSpinner = element('div', null, 'fp-dashboard-refresh-spinner');
            refreshSpinner.setAttribute('role', 'status');
            refreshSpinner.setAttribute('aria-label', translateText('Refreshing account data'));
            refreshSpinner.append(element('span', null, 'fp-dashboard-refresh-spinner-ring'));
            const recentHeading = element('div', null, 'fp-shortcut-heading');
            const recentAll = element('button', translateText('View All'));
            recentAll.onclick = () => navigate('transaction-history');
            recentHeading.append(element('span', translateText('Recent transactions')), recentAll);
            const recentList = element('div', null, 'fp-shortcut-reward');
            const renderRecentTransactions = rows => {
                recentList.replaceChildren();
                if (!rows.length) recentList.append(element('p', translateText('No transactions yet.')));
                rows.slice(0, 5).forEach(t => {
                    const row = element('div', null, 'fp-shortcut-heading');
                    const incoming = ['received', 'deposit'].includes(t.direction);
                    const label = element('span', String(t.counterparty_name || t.recipient || t.service || ''));
                    const value = element('strong', (incoming ? '+' : '−') + Number(t.amount).toLocaleString() + ' FCFA');
                    value.style.color = incoming ? '#008a2e' : '#18342f';
                    row.append(label, value);
                    recentList.append(row);
                });
            };
            let refreshInFlight = null;
            const refreshDashboardData = ({showSpinner = false} = {}) => {
                if (refreshInFlight) return refreshInFlight;
                if (showSpinner) {
                    refreshSpinner.classList.add('is-visible');
                    refreshBanner.classList.remove('is-visible');
                }
                refreshInFlight = Promise.resolve().then(() => Promise.all([
                    refreshWalletSnapshot().then(wallet=>{if(balance.isConnected){availableBalance=wallet.available;updateBalance();}return wallet;}),
                    window.Famina.api('/transactions', {method:'GET', background:true}),
                ])).then(([wallet, rows]) => {
                    if (!balance.isConnected) return;
                    if (wallet?.sandbox !== true || !Number.isSafeInteger(Number(wallet.available)) || !Array.isArray(rows))
                        throw new Error('Invalid account data response.');
                    refreshBanner.classList.remove('is-visible');
                    availableBalance = Number(wallet.available);
                    balanceStatus.textContent = translateText('Sandbox wallet');
                    updateBalance();
                    renderRecentTransactions(rows);
                }).catch(() => {
                    if (!balance.isConnected) return;
                    balanceStatus.textContent = translateText(availableBalance===null?'Sandbox balance is unavailable. Try again.':'Last confirmed balance');
                    refreshBanner.classList.add('is-visible');
                }).finally(() => {
                    refreshSpinner.classList.remove('is-visible');
                    refreshInFlight = null;
                });
                return refreshInFlight;
            };
            retryRefresh.onclick = () => refreshDashboardData({showSpinner:true});
            refreshDashboardBalance = () => refreshDashboardData();
            main.append(refreshSpinner, refreshBanner, masthead, dashboard);
            const available = ["send-money","receive-money","mobile-money","bank-transfer","withdraw","qr-payment","airtime","mobile-data","pay-bills","restaurants","online-shop","agriculture"].filter(id=>byId[id]);
            const labels = {'send-money':'Send','receive-money':'Receive','mobile-data':'Data','qr-payment':'QR Pay','online-shop':'Shop'};
            const defaults = ['send-money','receive-money','mobile-money','airtime','mobile-data','pay-bills','online-shop'];
            const account = window.Famina?.user?.id;
            const key = account ? 'famipay-shortcuts:'+account : null;
            let selected = defaults.filter(id=>available.includes(id));
            try { const saved=key && JSON.parse(localStorage.getItem(key)); if(Array.isArray(saved)) selected=[...new Set(saved.map(id=>id==='qr-payment'?'online-shop':id))].filter(id=>available.includes(id)).slice(0,7); } catch {}
            const area=element('section',null,'fp-shortcut-area');
            main.append(area);
            const tile=(grid,id,action,mark)=>{ const btn=element('button',null,'fp-premium-service');btn.type='button';btn.dataset.tourFeature=id;btn.append(dashboardServiceIcon(id),element('span',translateText(labels[id]||byId[id]?.title||'More')));if(mark)btn.append(element('b',mark,'fp-shortcut-mark'));applySolidServiceCard(btn);btn.onclick=action;grid.append(btn); };
            const draw=()=>{area.replaceChildren();const head=element('div',null,'fp-shortcut-heading');const edit=element('button',translateText('Edit'));edit.onclick=manage;head.append(element('span',translateText('Services')),edit);area.append(head);const grid=element('div',null,'fp-premium-service-grid');selected.forEach(id=>tile(grid,id,()=>navigate(id)));tile(grid,'more',()=>navigate('express-home'));area.append(grid);
            const rewards=element('div',null,'fp-shortcut-heading');rewards.append(element('span',translateText('Rewards')));area.append(rewards);const rewardGrid=element('div',null,'fp-shortcut-rewards');['Cashback','Referrals'].forEach(label=>{const box=element('div',null,'fp-shortcut-reward');box.append(element('span',translateText(label)),element('strong','0 FCFA'));applySolidServiceCard(box);rewardGrid.append(box);});area.append(rewardGrid);
            area.append(recentHeading, recentList);};
            function manage(){let draft=[...selected];const paint=()=>{area.replaceChildren();area.append(element('h2',translateText('Manage shortcuts')));const grid=element('div',null,'fp-premium-service-grid');draft.forEach(id=>tile(grid,id,()=>{draft=draft.filter(x=>x!==id);paint();},'−'));area.append(grid,element('p',translateText(draft.length>=7?'Remove some items to add new ones to shortcuts':'Available services')));const other=element('div',null,'fp-premium-service-grid');available.filter(id=>!draft.includes(id)).forEach(id=>tile(other,id,()=>{if(draft.length<7){draft.push(id);paint();}},'+'));area.append(other);const actions=element('div',null,'fp-shortcut-heading');const cancel=element('button',translateText('Cancel'));cancel.onclick=draw;const save=element('button',translateText('Save'));save.onclick=()=>{selected=draft;try{if(key)localStorage.setItem(key,JSON.stringify(selected));}catch{}draw();};actions.append(cancel,save);area.append(actions);};paint();}
            draw();
            let pullStartY = null;
            main.addEventListener('touchstart', event => {
                if (screenId !== 'home' || !window.Capacitor?.isNativePlatform?.() || window.scrollY > 0 || event.touches.length !== 1) return;
                pullStartY = event.touches[0].clientY;
            }, {passive:true});
            main.addEventListener('touchend', event => {
                if (pullStartY === null || !event.changedTouches.length) return;
                const distance = event.changedTouches[0].clientY - pullStartY;
                pullStartY = null;
                if (distance >= 64 && window.scrollY <= 2) refreshDashboardData({showSpinner:true});
            }, {passive:true});
            refreshDashboardData();
        } else if (screenId === 'home') {
            main.append(buildHeader());
            const walletHeader = element('section', null, 'fp-wallet-overview');
            walletHeader.append(element('div', translateText('Available balance'), 'fp-balance-label'));
            const hero = element('div', null, 'hero');
            hero.append(element('h2', '— FCFA'), element('p', translateText('Wallet not connected')));
            walletHeader.append(hero);
            main.append(walletHeader);
            for (const group of groups.filter(item => !['Getting started', 'Account'].includes(item))) {
                main.append(element('h2', translateText(group), 'fp-section-title'));
                const grid = cards(visible.filter(item => item.group === group));
                grid.classList.add('fp-service-grid');
                main.append(grid);
            }
            if (byId['identity-verification'])
                main.append(element('h2', translateText('Account services'), 'fp-section-title'),
                    cards([byId['identity-verification']]));
            main.append(element('div', translateText('Financial actions require an authorized provider or existing backend service.'), 'warning'));
        } else if (role === 'customer' && (['my-cards','express-home','service-search','my-orders','my-profile','profile-details','profile-photo','profile-edit','profile-address','account-limits','settings','invitation','support-topic'].includes(screenId) || screenId.startsWith('settings-'))) {
            premiumCustomerPage(screenId);
        } else if (isPrimary) {
            main.append(buildHeader());
            const screen = byId[screenId];
            main.append(element('h1', translateText(screen?.title || 'Service')));
            if (screenId === 'notifications') {
                renderNotifications(main);
            } else if (screenId === 'my-orders' || screenId === 'merchant-orders') {
                renderOrders(main);
            } else if (screenId === 'transaction-history') {
                renderRealTransactions(main);
            } else if (screenId === 'wallet') {
                renderWalletStatus(main);
            } else if (screenId === 'settings') {
                const preferences = element('section', null, 'panel');
                preferences.append(element('h2', translateText('Language preferences')));
                const languageSettings = element('div');
                languageSettings.dataset.fpLanguageSettings = '';
                preferences.append(languageSettings);
                main.append(preferences);
            } else {
                renderServiceContent(screen || byId['wallet'], main);
            }
        } else {
            const screen = byId[screenId];
            const serviceHeader = buildServiceHeader(screen);
            if (['send-money','bank-transfer','notifications'].includes(screenId)) serviceHeader.classList.add('fp-service-header-compact');
            main.append(serviceHeader);
            const scroll = element('div', null, 'fp-service-scroll' + (['send-money','bank-transfer','notifications','online-shop'].includes(screenId) ? ' fp-service-bleed' : ''));
            if (screenId === 'notifications') {
                renderNotifications(scroll, serviceHeader);
            } else if (screenId === 'my-orders' || screenId === 'merchant-orders') {
                renderOrders(scroll);
            } else if (screenId === 'transaction-history') {
                renderRealTransactions(scroll);
            } else if (screenId === 'wallet') {
                renderWalletStatus(scroll);
            } else if (screenId === 'identity-verification') {
                activeIdentityCleanup = window.FaminaIdentityUI?.render(scroll) || null;
            } else if (screenId === 'kyc-review') {
                activeIdentityCleanup = window.FaminaIdentityUI?.renderReview(scroll) || null;
            } else if (screenId === 'settings') {
                const preferences = element('section', null, 'fp-native-card');
                preferences.append(element('h2', translateText('Language preferences')));
                const languageSettings = element('div');
                languageSettings.dataset.fpLanguageSettings = '';
                preferences.append(languageSettings);
                scroll.append(preferences);
            } else {
                renderServiceContent(screen, scroll, serviceHeader);
            }
            main.append(scroll);
        }
        side.querySelectorAll('a').forEach(link => link.classList.toggle('active', link.hash === `#${screenId}`));
        bottom.querySelectorAll('a').forEach(link => {
            link.setAttribute('aria-current', Number(link.dataset.fpTab) === getActiveTab(screenId) ? 'page' : 'false');
        });
        updateNotificationBadge();
        document.title = (byId[screenId]?.title || 'Home') + ' · FAMIPAY';
        window.i18n?.updatePageTranslations();
        window.scrollTo({top: 0, behavior: 'instant'});
        scheduleTour(screenId);
    }

    // Preload only authenticated, confirmed outgoing recipients; never persist financial history to disk.
    let recentPreload=null;
    async function preloadRecentRecipients(){
        await window.Famina.ready;
        const owner=window.Famina?.user?.id;if(!owner)return;
        const cache=window.FamipayRecentRecipientCache||(window.FamipayRecentRecipientCache=new Map());
        for(const key of cache.keys())if(key!==owner)cache.delete(key);
        if(recentPreload?.owner===owner)return recentPreload.promise;
        const promise=(async()=>{
            const rows=await window.Famina.api('/transactions',{method:'GET',background:true});
            if(!Array.isArray(rows))throw Error('Invalid history');
            const sent=rows.filter(t=>t.service==='internal_transfer'&&t.direction==='sent'&&['successful','succeeded'].includes(t.status)).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
            const seen=new Map();let failures=0;
            for(let i=0;i<sent.length;i+=5){
                if(window.Famina?.user?.id!==owner)return;
                const batch=await Promise.allSettled(sent.slice(i,i+5).map(async t=>{
                    const result=await window.Famina.api('/transfers/'+encodeURIComponent(t.id),{method:'GET',background:true});
                    const p=result?.receipt?.recipient,n=String(p?.account_number||'').replace(/[^0-9]/g,'').replace(/^(?:00235|235)(?=\d{8}$)/,'');
                    return /^\d{8}$/.test(n)&&String(p?.name||'').trim()?{account_number:n,account_holder_name:p.name}:null;
                }));
                for(const item of batch){if(item.status==='rejected'){failures++;continue;}const p=item.value;if(p&&!seen.has(p.account_number))seen.set(p.account_number,p);}
                if(window.Famina?.user?.id!==owner)return;
                if(seen.size)cache.set(owner,Array.from(seen.values()));
            }
            if(window.Famina?.user?.id===owner&&!failures)cache.set(owner,Array.from(seen.values()));
            if(failures&&!seen.size)throw Error('Recipient history unavailable');
        })();
        recentPreload={owner,promise};
        try{await promise;}finally{if(recentPreload?.promise===promise)recentPreload=null;}
    }
    addSideNavigation();
    addBottomNavigation();
    shell.append(side, main, bottom);
    app.replaceChildren(shell);
    window.addEventListener('hashchange', () => {
        const next=decodeURIComponent(location.hash.slice(1)||'home');
        if(next!==observedRoute){if(next==='home'){privateRouteStack.length=0;}else if(next!==backTarget){privateRouteStack.push(observedRoute);if(privateRouteStack.length>30)privateRouteStack.shift();}observedRoute=next;}
        backTarget=null;
        window.FaminaLoading?.transition?.();
        render();
    });
    document.addEventListener('languagechange', render);
    render();
    loadProfilePhoto();
    hydrateProfile();
    loadUnreadNotifications();
    initWebLock();
    preloadRecentRecipients().catch(()=>{});
})();
