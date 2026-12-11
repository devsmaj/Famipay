(() => {
    'use strict';

    const bucket = 'famipay-identity-documents';
    const challengeSlots = ['face.jpg', 'blink.jpg', 'turn-left.jpg', 'turn-right.jpg'];
    const labels = {
        face: 'Look straight at the camera',
        blink: 'Blink naturally',
        'turn-left': 'Turn your head to the left',
        'turn-right': 'Turn your head to the right',
    };

    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== null) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    const identityTranslations = {"Personal information":["Informations personnelles","المعلومات الشخصية"],"Enter all details exactly as shown on your identity document.":["Saisissez toutes les informations exactement comme elles figurent sur votre pièce d’identité.","أدخل جميع المعلومات كما تظهر في وثيقة هويتك."],"Surname":["Nom de famille","اسم العائلة"],"Given names":["Prénoms","الأسماء الشخصية"],"National ID number":["Numéro national d’identité","رقم الهوية الوطنية"],"Passport number":["Numéro de passeport","رقم جواز السفر"],"Nationality (2-letter country code)":["Nationalité (code pays à 2 lettres)","الجنسية (رمز البلد من حرفين)"],"Date of birth":["Date de naissance","تاريخ الميلاد"],"Sex":["Sexe","الجنس"],"Date of expiry":["Date d’expiration","تاريخ انتهاء الصلاحية"],"Country of residence (2-letter code)":["Pays de résidence (code à 2 lettres)","بلد الإقامة (رمز من حرفين)"],"Place of birth":["Lieu de naissance","مكان الميلاد"],"Document issuing country (2-letter code)":["Pays de délivrance du document (code à 2 lettres)","بلد إصدار الوثيقة (رمز من حرفين)"],"Residential address":["Adresse résidentielle","عنوان السكن"],"City":["Ville","المدينة"],"Region / province":["Région / province","المنطقة / الإقليم"],"Postal code (optional)":["Code postal (facultatif)","الرمز البريدي (اختياري)"],"Email address":["Adresse e-mail","البريد الإلكتروني"],"Phone number (international format)":["Numéro de téléphone (format international)","رقم الهاتف (بالصيغة الدولية)"],"Enter surname":["Saisissez votre nom de famille","أدخل اسم العائلة"],"Enter given names":["Saisissez vos prénoms","أدخل أسماءك الشخصية"],"Enter national id number":["Saisissez votre numéro national d’identité","أدخل رقم الهوية الوطنية"],"Enter passport number":["Saisissez votre numéro de passeport","أدخل رقم جواز السفر"],"Enter residential address":["Saisissez votre adresse résidentielle","أدخل عنوان السكن"],"Enter email address":["Saisissez votre adresse e-mail","أدخل بريدك الإلكتروني"],"Enter phone number (international format)":["Saisissez votre numéro de téléphone","أدخل رقم هاتفك"],"Select":["Sélectionner","اختر"],"Select sex":["Sélectionnez votre sexe","اختر الجنس"],"Select region":["Sélectionnez votre région","اختر المنطقة"],"Select city":["Sélectionnez votre ville","اختر المدينة"],"Select region first":["Sélectionnez d’abord votre région","اختر المنطقة أولاً"],"Select place of birth":["Sélectionnez votre lieu de naissance","اختر مكان الميلاد"],"male":["Masculin","ذكر"],"female":["Féminin","أنثى"],"unspecified":["Non précisé","غير محدد"],"Not applicable":["Non applicable","لا ينطبق"],"Chad (TD)":["Tchad (TD)","تشاد (TD)"],"Republic of Chad":["République du Tchad","جمهورية تشاد"],"Confirm & continue":["Confirmer et continuer","تأكيد ومتابعة"],"Complete all required details and enter valid, unexpired dates.":["Renseignez tous les champs obligatoires et saisissez des dates valides et non expirées.","أكمل جميع الحقول المطلوبة وأدخل تواريخ صالحة وغير منتهية."],"Use a two-letter country code, for example TD for Chad.":["Utilisez un code pays à deux lettres, par exemple TD pour le Tchad.","استخدم رمز بلد من حرفين، مثل TD لتشاد."]};
    function translate(value) {
        const lang=(document.documentElement.lang||'en').toLowerCase().split('-')[0];
        const exact=Object.prototype.hasOwnProperty.call(identityTranslations,value)?identityTranslations[value]:null;
        if(exact && lang==='fr')return exact[0];
        if(exact && lang==='ar')return exact[1];
        return window.i18n?.translateText(value) || value;
    }

    function button(label, className, action) {
        const result = element('button', translate(label), className);
        result.type = 'button';
        result.addEventListener('click', async event => {
            if(result.dataset.pending) return;
            const pending = action(event);
            if(!pending || typeof pending.then !== 'function') return;
            result.dataset.pending = 'true';
            result.setAttribute('aria-busy','true');
            result.disabled = true;
            const spinner = element('span',null,'fp-idv-spinner');
            spinner.setAttribute('aria-hidden','true');
            result.prepend(spinner);
            try { await pending; } finally {
                spinner.remove(); delete result.dataset.pending;
                result.removeAttribute('aria-busy'); result.disabled = false;
            }
        });
        return result;
    }

    function notify(message, type = 'error') {
        window.Famina?.notify?.(translate(message), type);
        if (type === 'error') window.navigator?.vibrate?.(80);
    }

    function statusBox(parent, message, state = 'info') {
        const status = element('p', translate(message), `fp-idv-status ${state}`);
        status.setAttribute('role', state === 'error' ? 'alert' : 'status');
        status.setAttribute('aria-live', 'polite');
        parent.append(status);
        return status;
    }

    function render(container) {
        const panel=element('section',null,'fp-identity fp-manual-idv fp-kyc-premium');container.append(panel);
        const style=element('style',null);style.textContent=`
        .fp-kyc-premium .kyc-shutter[aria-busy=true]>svg{display:none!important}.fp-kyc-premium .kyc-shutter .fp-idv-spinner{margin:0!important;width:24px;height:24px;grid-area:1/1}.fp-kyc-premium .kyc-shutter{place-items:center!important;justify-content:center!important;align-items:center!important}@keyframes fpIdvSpin{to{transform:rotate(360deg)}}.fp-idv-spinner{display:inline-block;width:16px;height:16px;border:2px solid currentColor;border-inline-end-color:transparent;border-radius:50%;vertical-align:middle;margin-inline-end:8px;animation:fpIdvSpin .7s linear infinite}.fp-kyc-premium button[aria-busy=true]{opacity:1!important;cursor:wait}

        .fp-kyc-premium{box-sizing:border-box;width:100%;max-width:100%;min-height:calc(100dvh - 100px);padding:12px 16px 20px!important;margin:0!important;background:#fff;display:flex;flex-direction:column;gap:12px;color:#172c23;overflow-wrap:anywhere}
        .fp-kyc-premium *{box-sizing:border-box}.fp-kyc-premium h2{font-size:23px!important;line-height:1.25;margin:4px 0!important}.fp-kyc-premium p{font-size:14px!important;line-height:1.45;margin:0!important}.fp-kyc-premium button,.fp-kyc-premium select{min-height:44px!important;padding:10px 12px!important;font-size:14px!important;border-radius:12px!important;margin:0!important;width:100%;font-weight:600}.fp-kyc-premium .fp-idv-primary{background:#008a2e!important;color:white!important;border:1px solid #008a2e!important}.fp-kyc-premium button:disabled{opacity:.5}.fp-kyc-premium select{border:1px solid #008a2e;background:white;color:#172c23}.fp-kyc-premium .kyc-progress{display:flex;gap:4px}.fp-kyc-premium .kyc-progress span{flex:1;height:4px;border-radius:8px;background:#e4ebe6}.fp-kyc-premium .kyc-progress .done{background:#008a2e}.fp-kyc-premium .kyc-meta{display:flex;justify-content:space-between;font-size:11px;color:#008a2e;font-weight:600}.fp-kyc-premium .kyc-card{border:1px solid #dce5df;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px}.fp-kyc-premium .kyc-hero{text-align:center;background:#f0f8f3;border-radius:14px;padding:18px;color:#008a2e;font-size:42px}.fp-kyc-premium .kyc-row{display:flex;align-items:center;gap:10px}.fp-kyc-premium .kyc-row button{width:auto!important}.fp-kyc-premium .kyc-row img{width:60px;height:54px;object-fit:cover;border-radius:8px}.fp-kyc-premium .kyc-row span{flex:1;font-size:14px}.fp-kyc-premium .kyc-camera{position:relative;background:#13241e;border-radius:14px;overflow:hidden;aspect-ratio:4/3}.fp-kyc-premium .kyc-camera video{width:100%;height:100%;object-fit:contain}.fp-kyc-premium .kyc-guide{position:absolute;inset:15%;border:2px dashed #48df9b;border-radius:12px;pointer-events:none}.fp-kyc-premium .kyc-guide.face{inset:8% 25%;border-radius:50%}.fp-kyc-premium .kyc-footer{text-align:center;color:#65786e;font-size:11px;margin-top:auto;padding-top:12px}.fp-kyc-premium .kyc-consent{display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:1.5}.fp-kyc-premium .kyc-consent input{width:18px;height:18px;flex:none;accent-color:#008a2e}.fp-kyc-premium .kyc-preview{width:100%;max-height:240px;object-fit:contain;border-radius:12px;background:#f0f8f3}
        
.fp-kyc-premium{position:fixed!important;inset:0!important;z-index:10000!important;width:100%!important;max-width:none!important;height:100dvh!important;min-height:0!important;overflow:auto!important;padding:12px 16px max(12px,env(safe-area-inset-bottom))!important;gap:10px!important;background:white!important}
.fp-kyc-premium h2{font-size:24px!important}.fp-kyc-premium .kyc-hero{background:transparent!important;padding:8px!important;display:flex;justify-content:center;align-items:center}.fp-kyc-premium .kyc-hero svg{width:240px;max-width:100%;height:155px}.fp-kyc-premium .kyc-meta{align-items:center;gap:8px;color:#172c23;font-size:13px}.fp-kyc-premium .kyc-meta button{width:36px!important;min-height:36px!important;padding:5px!important;border:0!important;background:transparent!important}.fp-kyc-premium .kyc-camera{flex:1 0 260px;min-height:260px;max-height:65dvh;aspect-ratio:auto!important;margin-inline:-16px;border-radius:0!important}.fp-kyc-premium .kyc-camera video{display:block!important;position:absolute;inset:0;width:100%!important;height:100%!important;object-fit:cover!important}.fp-kyc-premium .kyc-guide{border-color:white;inset:28% 7%;border-radius:10px}.fp-kyc-premium .kyc-guide.face{inset:10% 18%;border-radius:50%}.fp-kyc-premium .kyc-tabs button{flex:1;width:0!important}.fp-kyc-premium .kyc-shutter{align-self:center;width:64px!important;height:64px!important;border:4px double white!important;border-radius:50%!important;display:grid;place-items:center;padding:0!important}.fp-kyc-premium .kyc-upload{min-height:210px;border:1px dashed #91bba3!important;background:#f7fbf8!important;color:#008a2e!important;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px}.fp-kyc-premium .kyc-upload svg{width:42px;height:42px}.fp-kyc-premium .kyc-preview{max-height:55dvh!important;background:white!important}.fp-kyc-premium .kyc-list{display:flex;align-items:center;gap:10px;font-size:14px}.fp-kyc-premium .kyc-list svg,.fp-kyc-premium .kyc-footer svg{width:22px;height:22px;flex:none;color:#008a2e}.fp-kyc-premium .kyc-footer{display:flex;align-items:center;justify-content:center;gap:6px}.fp-kyc-premium .kyc-footer svg{width:14px;height:14px}

.fp-kyc-premium.kyc-live{padding:0!important;background:#101c19!important;color:white!important;overflow:hidden!important}
.kyc-live .kyc-camera{position:absolute!important;inset:0!important;margin:0!important;max-height:none!important;height:100%!important;width:100%!important}
.kyc-live .kyc-camera video{object-fit:cover!important}
.kyc-live .kyc-guide{inset:auto!important;top:50%!important;left:4%!important;width:92%!important;aspect-ratio:1.58;border:2px solid white!important;transform:translateY(-50%);box-shadow:0 0 0 100vmax #0005}
.kyc-live .kyc-guide.face{left:16%!important;width:68%!important;aspect-ratio:.73;border-radius:50%!important}
.kyc-live .kyc-guide svg{width:100%;height:100%;opacity:.65}
.kyc-live .kyc-overlay{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;padding:20px;pointer-events:none;color:white}
.kyc-live .kyc-overlay h2{text-align:center;margin-top:12vh!important;color:white!important;font-size:20px!important}
.kyc-live .kyc-overlay p{text-align:center;color:white!important}
.kyc-live .kyc-overlay button{pointer-events:auto;width:auto!important;color:white!important;background:#10251dcc!important;border:1px solid #ffffff88!important}
.kyc-live .kyc-overlay .kyc-bottom{margin-top:auto;display:flex;gap:12px;align-items:center;width:100%;justify-content:center}
.kyc-live .kyc-overlay .kyc-close{align-self:flex-end;font-size:24px!important}
.kyc-live .kyc-overlay .kyc-hint{margin-top:auto}
.fp-kyc-premium .kyc-fields{display:grid;gap:10px}.fp-kyc-premium .kyc-fields label{display:grid;gap:4px;font-size:12px;color:#65786e}.fp-kyc-premium .kyc-fields input{width:100%;min-height:44px;border:1px solid #dce5df;border-radius:10px;padding:10px;font-size:16px;background:white;color:#172c23}

.kyc-live .kyc-overlay button.kyc-round{width:46px!important;height:46px!important;min-height:46px!important;flex:0 0 46px!important;border-radius:50%!important;padding:0!important;display:grid;place-items:center}
.kyc-live .kyc-overlay button.kyc-shutter{width:66px!important;height:66px!important;min-height:66px!important;flex:0 0 66px!important;border-radius:50%!important;background:#008a2e!important;border:4px double white!important;padding:0!important}
.kyc-live .kyc-overlay button[hidden]{display:none!important}
.kyc-live .kyc-overlay .kyc-hint{margin-top:8px!important}
.kyc-live .kyc-overlay .kyc-bottom{padding-bottom:env(safe-area-inset-bottom)}
.kyc-live .kyc-guide svg{opacity:1}
.kyc-live .kyc-overlay h2{margin-top:10vh!important}
`;container.append(style);
        let disposed=false,stream=null,epoch=0,step=0,type='td_national_id',draft=null,consent=false,busy=false,mode='camera';
        const photos=new Map(),urls=new Set();

        const speak=(message)=>{if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;try{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(translate(message));u.lang=document.documentElement.lang||'en';u.rate=.9;voiceActive=true;window.speechSynthesis.speak(u);}catch(e){}};
        const getDetector=()=>{if(!detectorPromise)detectorPromise=(async()=>{const m=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/+esm');const files=await m.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm');detector=await m.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:2,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true});return detector;})().catch(e=>{detectorPromise=null;throw e;});return detectorPromise;};
        async function guideCapture(video,frame,name,current,hint,title,capture,guide,cancelled){
          const active=()=>!disposed&&epoch===current&&video.isConnected&&!cancelled();
          const face=name==='face.jpg';
          const prompt=t=>{hint.textContent=translate(t);speak(t);};
          const delay=ms=>new Promise(r=>setTimeout(r,ms));
          if(face){
            const challenges=['Look straight at the camera','Turn your head to the left','Turn your head to the right','Look up','Look down','Blink your eyes','Smile','Look straight at the camera'];
            let model;try{prompt('Loading face guidance');model=await getDetector();}catch(e){if(active()){prompt('Automatic face guidance unavailable. Take a clear selfie for manual review.');capture.disabled=false;}return;}
            if(!active())return;
            let index=0,held=0,neutral=null,blinkClosed=false,last=-1;prompt(challenges[0]);
            while(active()&&index<challenges.length){
              await delay(100);if(!active())return;if(video.readyState<2||video.currentTime===last)continue;last=video.currentTime;
              let result;try{result=model.detectForVideo(video,performance.now());}catch(e){prompt('Face guidance unavailable. Take a clear selfie for manual review.');capture.disabled=false;return;}
              if(result.faceLandmarks?.length!==1){held=0;guide.style.borderColor='white';continue;}
              const l=result.faceLandmarks[0], scores=Object.fromEntries((result.faceBlendshapes?.[0]?.categories||[]).map(x=>[x.categoryName,x.score]));
              const left=l[234],right=l[454],nose=l[1],top=l[10],chin=l[152];
              const w=Math.abs(right.x-left.x),h=Math.abs(chin.y-top.y);if(w<.18||h<.22||nose.x<.25||nose.x>.75||nose.y<.2||nose.y>.8){held=0;continue;}
              const yaw=(nose.x-(left.x+right.x)/2)/w,pitch=(nose.y-top.y)/h;
              const blink=(scores.eyeBlinkLeft||0)>.55&&(scores.eyeBlinkRight||0)>.55;
              let ok=false;if(index===0){ok=Math.abs(yaw)<.12&&!blink;if(ok)neutral={yaw,pitch};}
              else if(index===1)ok=yaw-neutral.yaw<-.10;
              else if(index===2)ok=yaw-neutral.yaw>.10;
              else if(index===3)ok=pitch-neutral.pitch<-.065;
              else if(index===4)ok=pitch-neutral.pitch>.065;
              else if(index===5){if(blink)blinkClosed=true;ok=blinkClosed&&(scores.eyeBlinkLeft||0)<.25&&(scores.eyeBlinkRight||0)<.25;}
              else if(index===6)ok=(scores.mouthSmileLeft||0)>.45&&(scores.mouthSmileRight||0)>.45;
              else ok=Math.abs(yaw-neutral.yaw)<.09&&Math.abs(pitch-neutral.pitch)<.07&&!blink;
              held=ok?held+1:0;guide.style.setProperty('border-color',ok?'#48df9b':'white','important');
              if(held>=(index===5?1:4)){index++;held=0;if(index<challenges.length)prompt(challenges[index]);}
            }
            if(active()){prompt('Selfie captured');capture.disabled=false;capture.click();}
          }else{
            prompt('Place your document inside the frame');
            hint.textContent=translate('Place your document inside the frame');
            let stable=0,lastText='';
            while(active()){await delay(900);if(!active()||capture.disabled||!video.videoWidth)continue;
              try{
                const cv=document.createElement('canvas');cv.width=Math.min(1280,video.videoWidth);cv.height=Math.round(cv.width*video.videoHeight/video.videoWidth);cv.getContext('2d').drawImage(video,0,0,cv.width,cv.height);
                let raw='';
                if(type==='td_passport'||typeof window.TextDetector!=='function')raw=await readText(cv);
                else {try{raw=(await new window.TextDetector().detect(cv)).map(x=>x.rawValue).join('\n');}catch(e){raw=await readText(cv);}}
                if(!active())return;
                const passport=type==='td_passport'?parsePassport(raw):null;
                const normalized=raw.toUpperCase().replace(/\s+/g,' ').trim();
                const plausible=type==='td_passport'?!!passport:normalized.length>=35&&(/TCHAD|CHAD|IDENTIT/i.test(normalized)||(name==='back.jpg'&&raw.split(/\n/).filter(x=>x.trim()).length>=4));
                const signature=passport?JSON.stringify(passport):normalized;
                stable=plausible?(signature===lastText?stable+1:1):0;lastText=signature;
                guide.style.setProperty('border-color',plausible?'#48df9b':'white','important');
                if(stable>=2&&!capture.disabled){capture.click();return;}
              }catch(e){if(active())hint.textContent=translate('Automatic guidance unavailable. Capture manually.');return;}
            }
          }
        } let extracted={};
        let detector=null, detectorPromise=null, voiceActive=false; const stop=()=>{epoch++;if(voiceActive){window.speechSynthesis?.cancel();voiceActive=false;}stream?.getTracks().forEach(t=>t.stop());stream=null;};
        const cleanup=()=>{disposed=true;stop();urls.forEach(u=>URL.revokeObjectURL(u));photos.clear();style.remove();};
        const slots=()=>type==='td_passport'?['front.jpg','face.jpg']:['front.jpg','back.jpg','face.jpg'];
        const label=n=>n==='face.jpg'?'Selfie':n==='back.jpg'?'Back side':type==='td_passport'?'Passport information page':'Front side';
        const api=(path,body)=>window.Famina.api(path,body?{method:body.method||'POST',background:true,body:body.body===undefined?body:body.body}:{background:true});
        const action=(name,fn,secondary=false)=>button(name,secondary?'fp-idv-secondary':'fp-idv-primary',fn);
        const glyph=(name)=>{const paths={back:'M19 12H5m7-7-7 7 7 7',check:'m5 12 4 4L19 6',camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',upload:'M7 17H5a4 4 0 0 1 0-8 7 7 0 0 1 13-1 5 5 0 0 1 1 9h-2 M12 20V10m-4 4 4-4 4 4',id:'M3 5h18v14H3z M7 10h4m-4 4h4m3-4h4m-4 4h4',face:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5 M9 10h.1m6 0h.1M9 15q3 3 6 0',shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6z m-4 10 3 3 5-6',lock:'M6 10h12v11H6z M8 10V6a4 4 0 0 1 8 0v4'};const n=element('span',null);n.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';return n.firstChild;};
        const art=(passport=false)=>{const n=element('div',null,'kyc-hero');n.innerHTML=passport?'<svg viewBox="0 0 320 205" xmlns="http://www.w3.org/2000/svg"><rect x="88" y="8" width="145" height="190" rx="8" fill="#dce5df"/><rect x="84" y="4" width="145" height="190" rx="8" fill="#008a2e"/><rect x="92" y="12" width="129" height="174" rx="3" fill="none" stroke="#d0b878"/><g fill="#e5d19a" text-anchor="middle"><text x="156" y="34" font-size="9">RÉPUBLIQUE DU TCHAD</text><text x="156" y="145" font-size="14">PASSEPORT</text><text x="156" y="160" font-size="9">PASSPORT</text><text x="156" y="180" font-size="7">SPECIMEN</text></g><g fill="none" stroke="#e5d19a"><circle cx="156" cy="91" r="25"/><ellipse cx="156" cy="91" rx="11" ry="25"/><path d="M131 91h50m-46-12h42m-42 24h42"/></g></svg>':'<svg viewBox="0 0 320 205" xmlns="http://www.w3.org/2000/svg"><rect x="13" y="20" width="294" height="174" rx="12" fill="#dbe5df"/><rect x="10" y="14" width="294" height="174" rx="12" fill="#e2eee3" stroke="#a1b9aa"/><path d="M23 27h9v20h-9" fill="#174ba0"/><path d="M32 27h9v20h-9" fill="#efc64c"/><path d="M41 27h9v20h-9" fill="#ce3546"/><g fill="#173c32" text-anchor="middle"><text x="170" y="35" font-size="12" font-weight="bold">RÉPUBLIQUE DU TCHAD</text><text x="170" y="49" font-size="8">CARTE NATIONALE D’IDENTITÉ</text><text x="157" y="177" font-size="9" letter-spacing="3">SPECIMEN</text></g><rect x="24" y="64" width="78" height="97" rx="4" fill="#d3dfd9"/><circle cx="63" cy="96" r="20" fill="#8b9d94"/><path d="M32 154V142Q32 119 63 119Q94 119 94 142V154Z" fill="#8b9d94"/><g fill="#59776b" font-size="7"><text x="115" y="70">NOM / SURNAME</text><text x="115" y="95">PRÉNOMS / GIVEN NAMES</text><text x="115" y="120">DATE DE NAISSANCE</text><text x="115" y="145">N° DU DOCUMENT</text></g><path d="M115 78h108m-108 25h145m-145 25h108m-108 25h108" stroke="#789a8c" stroke-width="5"/></svg>';return n;};
        const successArt=()=>{const n=element('div',null,'kyc-hero');n.append(glyph('check'));return n;};
        let statusView=false; const heading=(title,desc)=>{panel.classList.remove('kyc-live');stop();urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();panel.replaceChildren();const meta=element('div',null,'kyc-meta');const back=action('Back',()=>{if(statusView){window.location.hash='home';return;}if(step>0)go(step===6?3:step===4&&type==='td_national_id'?6:step-1);else {const parent=container.parentElement;const b=parent?.querySelector('button');if(b&&!panel.contains(b))b.click();else {cleanup();panel.remove();}}},true);back.replaceChildren(glyph('back'));back.setAttribute('aria-label',translate('Back'));meta.append(back,element('span',translate('Identity verification')),element('span',statusView?'':Math.min(6,step===6?4:step+1)+'/6'));const bar=element('div',null,'kyc-progress');for(let i=0;i<6;i++)bar.append(element('span',null,i<=(step===6?3:step)?'done':''));panel.append(meta);if(!statusView)panel.append(bar);if(title)panel.append(element('h2',translate(title)));if(desc)panel.append(element('p',translate(desc)));};
        const footer=()=>{const f=element('div',null,'kyc-footer');f.append(glyph('lock'),element('span',translate('Secured by FAMIPAY')));panel.append(f);};
        const error=e=>notify(e?.message||'Please try again.','error');
        const photo=(name)=>{const img=document.createElement('img');img.src=URL.createObjectURL(photos.get(name));urls.add(img.src);img.alt=translate(label(name));return img;};
        const go=n=>{if(busy||disposed)return;step=n;mode='camera';draw();panel.scrollTop=0;};
        async function load(){statusView=true;heading('',null);const loading=element('div');loading.style.cssText='min-height:300px;display:grid;align-content:center;justify-items:center;gap:16px';const spin=element('span',null,'fp-idv-spinner');spin.style.cssText='width:40px;height:40px;color:#008a2e;margin:0';spin.setAttribute('aria-hidden','true');loading.setAttribute('role','status');loading.append(spin,element('p',translate('Checking your verification status…')));panel.append(loading);footer();try{const rows=await api('/identity-verifications');if(disposed)return;const latest=rows?.[0];if(['approved','submitted','rejected','changes_requested'].includes(latest?.status)){step=5;heading('',null);const approved=latest.status==='approved',rejected=latest.status==='rejected',requested=latest.status==='changes_requested';const card=element('div');card.style.cssText='border:1px solid #e0e7e3;border-radius:18px;padding:24px 18px;display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center;margin:16px 0';const mark=element('div');mark.style.cssText='width:76px;height:76px;border-radius:50%;display:grid;place-items:center;background:'+(rejected?'#b93b35':requested?'#a66b12':'#008a2e')+';color:white';mark.innerHTML='<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="'+(rejected?'M6 6l12 12M18 6L6 18':requested?'M12 8v4m0 4h.01':'M5 12l4 4L19 6')+'"/></svg>';const title=element('h2',translate(approved?'Identity verified':requested?'Update your identity information':rejected?'Verification unsuccessful':'Verification submitted'));title.style.cssText='margin:0;font-size:24px;text-align:center';const desc=element('p',translate(approved?'Your identity has been successfully verified. You can edit your information at any time.':requested?'Our team needs corrections before your identity can be verified again.':rejected?'Your documents could not be approved. Review the reason and update your information.':'Our team aims to review your documents within 24 hours.'));desc.style.cssText='margin:0;text-align:center';const badge=element('span',translate(approved?'Verified':requested?'Update required':rejected?'Rejected':'Pending review'));badge.style.cssText='padding:6px 12px;border-radius:20px;font-size:13px;background:'+(approved?'#e4f5ea':rejected?'#fff0ef':requested?'#fff3df':'#fff3df')+';color:'+(approved?'#008a2e':rejected?'#b93b35':'#936016');card.append(mark,title,desc,badge);if((rejected||requested)&&latest.review_note)card.append(element('p',latest.review_note));if(requested&&Array.isArray(latest.requested_fields)&&latest.requested_fields.length)card.append(element('p',translate('Please correct: ')+latest.requested_fields.map(x=>translate(x.replaceAll('_',' '))).join(', ')));const home=()=>{window.location.hash='home';};const canRetry=rejected||requested;const primary=action(canRetry?'Try again':'Back to home',canRetry?()=>{statusView=false;step=0;draw();}:home);primary.style.width='100%';card.append(primary);if(approved||requested||rejected){const edit=action('Edit KYC Information',async()=>{try{type=latest.document_type||type;const saved=await api('/identity-verifications/cardholder-profile');const p=saved?.profile||{};extracted={surname:p.surname||'',given:p.given_names||'',number:p.document_number||'',nationality:p.nationality||'TD',birth:p.date_of_birth||'',sex:p.sex||'',expiry:p.document_expiry_date||'',residence_country:p.country_of_residence||'TD',place_birth:p.place_of_birth||'',issuer_country:p.document_issuing_country||'TD',address:p.residential_address||'',city:p.city||'',region:p.region||'',postal:p.postal_code||'',email:p.email||window.Famina?.user?.email||'',phone:p.phone||window.Famina?.user?.phone||''};statusView=false;step=0;draw();}catch(e){error(e);}});edit.style.width='100%';card.append(edit);}panel.append(card,action('Refresh status',load,true));footer();return;}statusView=false;step=0;draw();}catch(e){if(!disposed){loading.remove();error(e);panel.append(action('Retry',load));}}}
        function cropUpload(source,name,current){
          const layer=document.createElement('div');layer.style.cssText='position:fixed;inset:0;z-index:2147483000;background:#101513;color:white;display:flex;flex-direction:column;padding:16px;gap:16px;overflow:auto';
          const header=document.createElement('div');header.style.cssText='display:flex;align-items:center;justify-content:space-between';
          const close=action('×',()=>{layer.remove();draw();},true),done=action('✓',()=>confirm());const title=element('strong',translate('Crop document'));header.style.cssText='display:grid;grid-template-columns:40px minmax(0,1fr) 40px;align-items:center;gap:8px';title.style.cssText='text-align:center;font-size:16px;white-space:nowrap;color:white';for(const b of [close,done])b.style.cssText='width:40px!important;min-width:40px!important;height:40px!important;min-height:40px!important;padding:0!important;margin:0!important;border-radius:10px;font-size:22px;display:grid;place-items:center';header.append(close,title,done);
          const hint=element('p',translate('Adjust the four corners of your document.'));hint.style.textAlign='center';
          const cv=document.createElement('canvas');cv.width=source.width;cv.height=source.height;cv.style.cssText='width:100%;max-height:60dvh;object-fit:contain;touch-action:none;align-self:center';
          const w=cv.width,h=cv.height,p=[[0,0],[w,0],[w,h],[0,h]].map(([x,y])=>[x*.94+w*.03,y*.94+h*.03]);const ctx=cv.getContext('2d');let active=-1;
          function paint(){ctx.drawImage(source,0,0);ctx.beginPath();ctx.rect(0,0,w,h);p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle='#0009';ctx.fill('evenodd');ctx.beginPath();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.strokeStyle='#40e49b';ctx.lineWidth=w/220;ctx.stroke();for(const [x,y] of p){ctx.beginPath();ctx.arc(x,y,w/55,0,Math.PI*2);ctx.fillStyle='white';ctx.fill();ctx.stroke();}}
          function point(e){const r=cv.getBoundingClientRect(),scale=Math.min(r.width/w,r.height/h);return [(e.clientX-r.left-(r.width-w*scale)/2)/scale,(e.clientY-r.top-(r.height-h*scale)/2)/scale];}
          cv.onpointerdown=e=>{const q=point(e);active=p.map(v=>Math.hypot(v[0]-q[0],v[1]-q[1])).reduce((best,d,i,arr)=>d<arr[best]?i:best,0);cv.setPointerCapture(e.pointerId);};cv.onpointermove=e=>{if(active<0)return;const [x,y]=point(e);p[active]=[Math.max(0,Math.min(w,x)),Math.max(0,Math.min(h,y))];paint();};cv.onpointerup=cv.onpointercancel=()=>active=-1;
          const button=action('Confirm crop',()=>confirm());button.style.cssText='background:#008a2e;color:white;border:0;border-radius:12px;padding:15px;margin-top:auto;font-weight:bold';
          async function confirm(){if(button.disabled)return;const cross=p.map((a,i)=>{const b=p[(i+1)%4],c=p[(i+2)%4];return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);});if(cross.some(v=>v<=0)){hint.textContent=translate('Adjust the four corners of your document.');return;}button.disabled=done.disabled=close.disabled=true;button.textContent=translate('Processing document…');try{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);const out=document.createElement('canvas');out.width=Math.round(Math.max(dist(p[0],p[1]),dist(p[2],p[3])));out.height=Math.round(Math.max(dist(p[0],p[3]),dist(p[1],p[2])));const [a,b,c,d]=p;const dx=b[0]-c[0],dy=b[1]-c[1],ex=d[0]-c[0],ey=d[1]-c[1],fx=a[0]-b[0]+c[0]-d[0],fy=a[1]-b[1]+c[1]-d[1],det=dx*ey-ex*dy;if(Math.abs(det)<1)throw Error('Invalid crop');const g=(fx*ey-ex*fy)/det,k=(dx*fy-fx*dy)/det;const src=source.getContext('2d').getImageData(0,0,w,h).data,oc=out.getContext('2d'),im=oc.createImageData(out.width,out.height);for(let y=0;y<out.height;y++)for(let x=0;x<out.width;x++){const u=x/Math.max(1,out.width-1),v=y/Math.max(1,out.height-1),z=1+g*u+k*v;const sx=Math.max(0,Math.min(w-1,Math.round((a[0]+(b[0]*(1+g)-a[0])*u+(d[0]*(1+k)-a[0])*v)/z))),sy=Math.max(0,Math.min(h-1,Math.round((a[1]+(b[1]*(1+g)-a[1])*u+(d[1]*(1+k)-a[1])*v)/z)));const i=(y*out.width+x)*4,j=(sy*w+sx)*4;im.data.set(src.subarray(j,j+4),i);}oc.putImageData(im,0,0);await accept(out,name,current);layer.remove();}catch(e){layer.remove();if(current===epoch){draw();error(e);}}}
          layer.append(header,hint,cv,button);panel.append(layer);paint();
        }
        async function accept(canvas,name,current){if(disposed||current!==epoch)return;const ctx=canvas.getContext('2d');if(name!=='face.jpg'&&(Math.max(canvas.width,canvas.height)<600||Math.min(canvas.width,canvas.height)<400))throw Error('Document photo must be at least 600 × 400 pixels. Retake using a higher-resolution camera or original photo.');if(Math.min(canvas.width,canvas.height)<240)throw Error('Photo resolution is too low.');const small=document.createElement('canvas');small.width=160;small.height=120;const sc=small.getContext('2d');sc.drawImage(canvas,0,0,160,120);const data=sc.getImageData(0,0,160,120).data;let sum=0,edges=0;for(let i=0;i<data.length;i+=4){const v=(data[i]+data[i+1]+data[i+2])/3;sum+=v;if(i>=4)edges+=Math.abs(v-(data[i-4]+data[i-3]+data[i-2])/3);}const mean=sum/19200;if(mean<30||mean>245||edges/19200<2)throw Error('Photo is too dark, bright or unclear. Please retake.');if(name==='face.jpg'&&typeof window.FaceDetector==='function'){const faces=await new window.FaceDetector({maxDetectedFaces:2}).detect(canvas);if(faces.length!==1)throw Error('Position one clear face inside the frame.');}const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));if(!blob)throw Error('Capture failed.');if(name!=='face.jpg'&&blob.size>4*1024*1024)throw Error('Document photo exceeds 4 MB. Retake or select a smaller original photo.');if(disposed||current!==epoch)return;photos.set(name,blob);if(current===epoch&&!disposed)draw();}
        function draw(){if(disposed)return;
          if(step===0){heading('Verify your identity','Secure your account in a few steps.');panel.append(art());for(const [i,t] of [['id','Identity document'],['face','Selfie'],['shield','Secure review']]){const row=element('div',null,'kyc-list');row.append(glyph(i),element('span',translate(t)));panel.append(row);}const l=element('label',null,'kyc-consent'),check=document.createElement('input');check.type='checkbox';check.checked=consent;l.append(check,element('span',translate('I consent to identity verification and secure document processing.')));const b=action('Get started',()=>go(1));b.disabled=!consent;check.onchange=()=>{consent=check.checked;b.disabled=!consent;};panel.append(l,b);footer();return;}
          if(step===1){heading('Choose your document','');panel.append(element('p',translate('Issuing country')),element('div','🇹🇩 '+translate('Republic of Chad'),'kyc-card'),element('p',translate('Document type')));const select=document.createElement('select');select.setAttribute('aria-label',translate('Document type'));for(const [v,t] of [['td_national_id','National identity card'],['td_passport','Passport']]){const o=element('option',translate(t));o.value=v;select.append(o);}select.value=type;select.onchange=()=>{type=select.value;photos.clear();extracted={};draw();};const card=element('div',null,'kyc-card');card.append(art(type==='td_passport'),element('p',translate(type==='td_passport'?'Personal information page required':'Front and back required')));panel.append(select,card,element('p',translate('Use a valid, unexpired document.')));const next=action('Continue',async()=>{next.disabled=true;select.disabled=true;try{draft=await api('/identity-verifications/drafts',{documentType:type});if(!draft?.id)throw Error('Draft could not be saved.');go(2);}catch(e){next.disabled=false;select.disabled=false;error(e);}});panel.append(next);footer();return;}
          if((step===3&&type==='td_passport')||(step===6&&type==='td_national_id')){
const passport=type==='td_passport';heading('Personal information','Enter all details exactly as shown on your identity document.');
const fields=element('div',null,'kyc-fields');
const fieldInputs={};
const specs=[['surname','Surname','text'],['given','Given names','text'],['number',passport?'Passport number':'National ID number','text'],['nationality','Nationality (2-letter country code)','text'],['birth','Date of birth','date'],['sex','Sex','select'],['expiry','Date of expiry','date'],['residence_country','Country of residence (2-letter code)','text'],['place_birth','Place of birth','text'],['issuer_country','Document issuing country (2-letter code)','text'],['address','Residential address','text'],['region','Region / province','text'],['city','City','text'],['postal','Postal code (optional)','text'],['email','Email address','email'],['phone','Phone number (international format)','tel']];
const localities={"N'Djamena":["N'Djamena"],"Batha":["Ati","Oum Hadjer","Yao"],"Bahr el Gazel":["Moussoro","Chadra"],"Borkou":["Faya-Largeau","Kirdimi"],"Chari-Baguirmi":["Massenya","Bousso","Dourbali","Ba-Illi"],"Ennedi-Est":["Amdjarass","Bao"],"Ennedi-Ouest":["Fada"],"Guéra":["Mongo","Bitkine","Melfi","Mangalmé"],"Hadjer-Lamis":["Massakory","Massaguet","Bokoro"],"Kanem":["Mao","Nokou","Mondo"],"Lac":["Bol","Bagasola","Ngouri"],"Logone Occidental":["Moundou","Benoye","Beinamar"],"Logone Oriental":["Doba","Goré","Bébédjia","Baïbokoum"],"Mandoul":["Koumra","Moïssala","Bédjondo"],"Mayo-Kebbi Est":["Bongor","Fianga","Gounou Gaya"],"Mayo-Kebbi Ouest":["Pala","Léré","Mayo-Dallah"],"Moyen-Chari":["Sarh","Kyabé","Maro"],"Ouaddaï":["Abéché","Adré","Abdi"],"Salamat":["Am Timan","Haraze","Aboudeïa"],"Sila":["Goz Beïda","Koukou Angarana"],"Tandjilé":["Laï","Kélo","Béré"],"Tibesti":["Bardaï","Zouar"],"Wadi Fira":["Biltine","Guéréda","Iriba"]};
const locked=['nationality','residence_country','issuer_country'];
const choices=(input,values,selected,prompt='Select')=>{input.replaceChildren();for(const v of ['',...new Set(values)]){const o=element('option',v||translate(prompt));o.value=v;input.append(o);}input.value=values.includes(selected)?selected:'';};
for(const [key,title,inputType] of specs){const l=element('label',translate(title));let input;
if(locked.includes(key)||key==='postal'){input=document.createElement('input');input.readOnly=true;input.value=key==='postal'?translate('Not applicable'):'🇹🇩 '+translate('Chad (TD)');input.style.background='#f0f3f1';}
else if(['sex','region','city','place_birth'].includes(key)){input=document.createElement('select');const values=key==='sex'?['male','female','unspecified']:key==='region'?Object.keys(localities).sort():key==='city'?(localities[extracted.region]||[]):Object.values(localities).flat().sort();choices(input,key==='city'?values:[...values,...(extracted[key]?[extracted[key]]:[])],extracted[key],key==='region'?'Select region':key==='city'?(extracted.region?'Select city':'Select region first'):key==='place_birth'?'Select place of birth':'Select sex');if(key==='city')input.disabled=!localities[extracted.region];if(key==='sex')for(const o of input.options)o.textContent=translate(o.value||'Select sex');}
else{input=document.createElement('input');input.type=inputType;input.autocomplete='off';input.placeholder=translate('Enter '+title.toLowerCase());input.value=extracted[key]||(key==='email'?window.Famina?.user?.email:key==='phone'?window.Famina?.user?.phone:'')||'';}
input.setAttribute('aria-label',translate(title));if(!input.readOnly){input.oninput=()=>{extracted[key]=input.value.trim();};input.onchange=()=>{extracted[key]=input.value.trim();if(key==='region'){extracted.city='';choices(fieldInputs.city,localities[input.value]||[],'',input.value?'Select city':'Select region first');fieldInputs.city.disabled=!localities[input.value];}};}fieldInputs[key]=input;l.append(input);fields.append(l);}
panel.append(fields,action('Confirm & continue',()=>{
// Read the live controls at submit time: mobile browser autofill and date/select
// widgets do not always dispatch input/change events, leaving extracted stale.
for(const [key,input] of Object.entries(fieldInputs))extracted[key]=locked.includes(key)?'TD':key==='postal'?'':input.value.trim();
const required=['surname','given','number','nationality','birth','sex','expiry','residence_country','place_birth','issuer_country','address','city','region','email','phone'];
const validDate=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;};
const today=new Date().toISOString().slice(0,10);
if(required.some(k=>!String(extracted[k]||'').trim())||!validDate(extracted.birth)||extracted.birth>=today||!validDate(extracted.expiry)||extracted.expiry<=today){error(Error('Complete all required details and enter valid, unexpired dates.'));return;}
for(const k of ['nationality','residence_country','issuer_country']){extracted[k]=String(extracted[k]).trim().toUpperCase();if(!/^[A-Z]{2}$/.test(extracted[k])){error(Error('Use a two-letter country code, for example TD for Chad.'));return;}}
// Normalize national-format phone input to E.164 before validation and secure save.
let phone=String(extracted.phone||'').replace(/[\s().-]/g,'');
if(!phone.startsWith('+')){
  if(/^235\d{8}$/.test(phone)) phone='+'+phone;
  else if(extracted.residence_country==='TD'&&/^\d{8}$/.test(phone)) phone='+235'+phone;
  else if(extracted.residence_country==='NG'&&/^0\d{10}$/.test(phone)) phone='+234'+phone.slice(1);
  else if(extracted.residence_country==='NG'&&/^\d{10}$/.test(phone)) phone='+234'+phone;
}
extracted.phone=phone;
extracted.email=String(extracted.email||'').trim().toLowerCase();
if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(extracted.email)||! /^\+[1-9]\d{7,14}$/.test(phone)){error(Error('Enter a valid email and international phone number.'));return;}
go(4);
}));footer();return;}
if(step<5){const name=['front.jpg','back.jpg','face.jpg'][step-2];heading(name==='face.jpg'?'Take a selfie':label(name),name==='face.jpg'?'Center your face in the oval.':'Fit your document inside the frame.');if(photos.has(name)){const img=photo(name);img.className='kyc-preview';panel.append(img,action('Use photo',()=>go(step===3&&type==='td_national_id'?6:step+1)),action('Retake',()=>{photos.delete(name);draw();},true));}else{if(name!=='face.jpg'){const tabs=element('div',null,'kyc-row kyc-tabs');tabs.append(action('Camera',()=>{mode='camera';draw();},mode!=='camera'),action('Upload',()=>{mode='upload';draw();},mode!=='upload'));panel.append(tabs);}if(mode==='upload'&&name!=='face.jpg'){const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png';input.hidden=true;input.onchange=async()=>{const f=input.files[0];if(!f)return;const current=epoch;try{if(f.size>50*1024*1024||!['image/jpeg','image/png'].includes(f.type))throw Error('Choose a JPG or PNG up to 50 MB.');upload.disabled=true;upload.textContent=translate('Processing document…');const img=await createImageBitmap(f);const canvas=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();cropUpload(canvas,name,current);}catch(e){if(current===epoch){draw();error(e);}}};const upload=action('Browse files',()=>input.click(),true);upload.classList.add('kyc-upload');upload.replaceChildren(glyph('upload'),element('strong',translate('Upload document')),element('span','JPG, PNG · Max 50 MB'),element('span',translate('Browse files')));panel.append(input,upload);}else{let stopGuidance=false;const frame=element('div',null,'kyc-camera'),video=document.createElement('video');video.autoplay=true;video.muted=true;video.playsInline=true;frame.append(video,element('div',null,'kyc-guide'+(name==='face.jpg'?' face':'')));const capture=action('Capture photo',async()=>{if(!video.videoWidth)return;capture.disabled=true;const current=epoch;try{const canvas=document.createElement('canvas');const ratio=frame.clientWidth/frame.clientHeight;let sw=Math.min(video.videoWidth,video.videoHeight*ratio),sh=sw/ratio;if(name!=='face.jpg'&&(Math.max(sw,sh)<600||Math.min(sw,sh)<400)){sw=video.videoWidth;sh=video.videoHeight;}const scale=Math.min(1,1600/Math.max(sw,sh));canvas.width=Math.round(sw*scale);canvas.height=Math.round(sh*scale);canvas.getContext('2d').drawImage(video,(video.videoWidth-sw)/2,(video.videoHeight-sh)/2,sw,sh,0,0,canvas.width,canvas.height);await accept(canvas,name,current);}catch(e){if(current===epoch){capture.disabled=false;error(e);}}});capture.disabled=true;const open=async()=>{stopGuidance=false;stop();const current=epoch;try{let s;try{s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:name==='face.jpg'?'user':'environment'},width:{ideal:1920},height:{ideal:1080}}});}catch(e){if(!['NotFoundError','OverconstrainedError','NotReadableError','AbortError'].includes(e.name))throw e;await new Promise(r=>setTimeout(r,350));s=await navigator.mediaDevices.getUserMedia({audio:false,video:true});}if(disposed||current!==epoch){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();if(current===epoch){capture.disabled=name==='face.jpg';retry.hidden=true;guideCapture(video,frame,name,current,hint,title,capture,guide,()=>stopGuidance).catch(()=>{if(current===epoch){capture.disabled=false;hint.textContent=translate('Automatic guidance unavailable. Capture manually.');}});}}catch(e){if(current===epoch){retry.hidden=false;hint.textContent=translate('Camera unavailable. Allow camera access and retry.');}}};capture.classList.add('kyc-shutter');capture.replaceChildren(glyph('camera'));capture.setAttribute('aria-label',translate('Capture photo'));const retry=action('Retry camera',open,true);retry.hidden=true;panel.classList.add('kyc-live');const overlay=element('div',null,'kyc-overlay');const close=action('×',()=>go(step-1),true);close.classList.add('kyc-close','kyc-round');close.setAttribute('aria-label',translate('Close camera'));const face=name==='face.jpg';const title=element('h2',translate(face?'Center your face in the oval.':type==='td_passport'?'Place your passport information page inside the frame.':name==='back.jpg'?'Place the back of your ID inside the frame.':'Place the front of your ID inside the frame.'));const guide=frame.querySelector('.kyc-guide');if(!face&&type==='td_passport'){guide.innerHTML='<svg viewBox="0 0 340 220" fill="none" stroke="white" stroke-width="2"><path d="M79 0V117 M261 0V117"/><rect x="66" y="88" width="208" height="112" rx="12" stroke-width="3.5"/><path d="M66 110H274 M66 141H274"/>'+[157,176].map(y=>Array.from({length:22},(_,i)=>'<path d="M'+(77+i*8.7)+' '+(y-3)+'l-4 3 4 3"/>').join('')).join('')+'</svg>';}else if(!face){guide.innerHTML='<svg viewBox="0 0 320 200" fill="none" stroke="white" stroke-width="2"><rect x="15" y="15" width="290" height="170" rx="10"/><path d="M35 135H285 M35 150H285 M35 165H285"/>'+ (name==='back.jpg'?'':'<rect x="35" y="35" width="65" height="80" rx="4"/><path d="M120 45H280 M120 65H250 M120 85H280 M120 105H220"/>')+'</svg>';}const hint=element('p',translate('Opening camera…'),'kyc-hint');const bottom=element('div',null,'kyc-bottom');bottom.append(capture,retry);if(face)bottom.append(action('Manual selfie',()=>{stopGuidance=true;capture.disabled=false;hint.textContent=translate('Manual review only');},true));if(!face){const upload=action('Upload',()=>{mode='upload';draw();},true);upload.classList.add('kyc-round');upload.replaceChildren(glyph('upload'));upload.setAttribute('aria-label',translate('Upload document'));bottom.prepend(upload);}overlay.append(close,title,hint,bottom);panel.replaceChildren(frame,overlay);open();}}if(!panel.classList.contains('kyc-live'))footer();return;}
          heading('Review documents','Check your photos before submitting.');const names=slots(),card=element('div',null,'kyc-card');card.append(element('p','🇹🇩 Chad · '+translate(type==='td_passport'?'Passport':'National ID')));for(const name of names){const n=['front.jpg','back.jpg','face.jpg'].indexOf(name)+2;if(!photos.has(name)){go(n);return;}const row=element('div',null,'kyc-row'),img=photo(name);img.tabIndex=0;img.setAttribute('role','button');const expand=()=>{const old=panel.querySelector('.kyc-expanded');if(old)old.remove();const large=photo(name);large.className='kyc-preview kyc-expanded';card.after(large);large.onclick=()=>large.remove();};img.onclick=expand;img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();expand();}};row.append(img,element('span',translate(label(name))+' · '+translate('Captured')),action('Retake',()=>{photos.delete(name);go(n);},true));card.append(row);}panel.append(card);const submit=action('Submit for review',async()=>{if(busy)return;busy=true;panel.querySelectorAll('button').forEach(b=>b.disabled=true);let stage='profile';try{const profile={surname:extracted.surname,given_names:extracted.given,date_of_birth:extracted.birth,sex:String(extracted.sex||'').toLowerCase(),nationality:extracted.nationality,country_of_residence:extracted.residence_country,place_of_birth:extracted.place_birth,document_type:type,document_number:extracted.number,document_issuing_country:extracted.issuer_country,document_expiry_date:extracted.expiry,residential_address:extracted.address,city:extracted.city,region:extracted.region,postal_code:extracted.postal||'',email:extracted.email,phone:String(extracted.phone||'').replace(/[\\s().-]/g,'')};await api('/identity-verifications/cardholder-profile',{method:'PUT',body:{verification_id:draft.id,document_type:type,profile}});stage='upload';const user=window.Famina.user.id;for(const name of names){const {error:e}=await window.Famina.client.storage.from(bucket).upload(user+'/'+draft.id+'/'+name,photos.get(name),{contentType:'image/jpeg',upsert:true,cacheControl:'0'});if(e)throw e;}stage='submit';const result=await api('/identity-verifications/'+encodeURIComponent(draft.id)+'/submit',{documentType:type});if(result?.status!=='submitted')throw Error('Submission was not confirmed.');photos.clear();stage='refresh';if(!disposed)await load();}catch(e){if(!disposed){error(Error(stage==='profile'?'Secure personal information could not be saved. '+(e.message||'Check your connection and retry.'):stage==='upload'?'Document upload failed. '+(e.message||'Check your connection and retry.'):stage==='submit'?'Verification submission failed. '+(e.message||'Check your connection and retry.'):'Verification status could not be refreshed.'));panel.querySelectorAll('button').forEach(b=>b.disabled=false);}}finally{busy=false;}});panel.append(submit);footer();
        }
        load();return cleanup;
    }

    function renderReview(container) {
        const panel=element('section',null,'fp-identity-review fp-review-dashboard');
        const style=element('style');style.textContent='.fp-review-dashboard{background:white;color:#18332b;width:100%;box-sizing:border-box;padding:16px;min-height:65vh}.fp-review-dashboard .review-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:18px 0}.fp-review-dashboard .review-stat{border:1px solid #e2e9e5;border-radius:10px;padding:12px;background:white;display:grid;gap:8px}.fp-review-dashboard .review-stat strong{font-size:24px}.fp-review-dashboard .review-toolbar{display:flex;gap:8px;margin:14px 0}.fp-review-dashboard input{flex:1;min-width:0;border:1px solid #dce5e0;border-radius:8px;padding:10px;background:white}.fp-review-dashboard .review-row{display:flex;align-items:center;gap:12px;border-bottom:1px solid #edf0ee;padding:14px 0}.fp-review-dashboard .review-row button{margin-inline-start:auto}.fp-review-dashboard .review-icon{width:38px;height:38px;border-radius:50%;background:#eaf3ed;color:#008a2e;display:grid;place-items:center;flex-shrink:0}.fp-review-dashboard svg{width:22px;height:22px}.fp-review-dashboard .review-pill{font-size:12px;color:#936016;background:#fff3df;padding:5px 8px;border-radius:20px}.fp-review-dashboard .review-meta{min-width:0;overflow-wrap:anywhere;flex:1}.fp-review-dashboard small{color:#74817b;display:block}.fp-review-dashboard .review-row button,.fp-review-dashboard .review-toolbar button{border:1px solid #dce5e0;background:white;color:#008a2e;border-radius:8px;padding:8px 12px;min-height:36px}.fp-review-dashboard .review-stat small{font-size:12px}@media(max-width:650px){.fp-review-dashboard{padding:12px}.fp-review-dashboard .review-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.fp-review-dashboard .review-row{gap:7px;flex-wrap:wrap}}';
        style.textContent += `@keyframes fpReviewSpin{to{transform:rotate(360deg)}}.fp-review-dashboard .fp-idv-spinner{display:inline-block;width:18px;height:18px;border:2px solid currentColor;border-inline-end-color:transparent;border-radius:50%;animation:fpReviewSpin .7s linear infinite;vertical-align:middle;margin-inline-end:8px}.fp-review-dashboard button[aria-busy=true]{cursor:wait;opacity:.75}`;
        container.append(style,panel);
        let disposed=false,items=[],query='',selected=null,filter='submitted';
        const icon=(path)=>{const span=element('span',null,'review-icon');span.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';return span;};
        function draw(){
            if(disposed)return;panel.replaceChildren();
            panel.append(element('h2',translate('Identity verification')),element('small',translate('Admin dashboard')));
            const stats=element('div',null,'review-stats');
            [['Pending review',items.filter(x=>x.status==='submitted').length,'M12 8v4l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0'],['Over 24 hours',items.filter(x=>x.status==='submitted'&&Date.now()-Date.parse(x.submitted_at)>86400000).length,'M12 3 2 21h20L12 3ZM12 9v4m0 4h.01'],['Approved',items.filter(x=>x.status==='approved').length,'M5 3h14v18H5zM8 8h8m-8 4h8'],['Rejected',items.filter(x=>x.status==='rejected').length,'M3 5h18v14H3zM6 15h5m3-5h4m-4 4h4'],['Updates requested',items.filter(x=>x.status==='changes_requested').length,'M12 8v4m0 4h.01M4 5h16v14H4z']].forEach(([label,n,path])=>{const stat=element('div',null,'review-stat');stat.append(icon(path),element('small',translate(label)),element('strong',String(n)));stats.append(stat);});panel.append(stats);
            if(selected){const back=button('Back to applications','fp-idv-secondary',()=>{selected=null;draw();});panel.append(back);renderReviewItem(panel,selected,()=>{selected=null;load();});return;}
            const toolbar=element('div',null,'review-toolbar'),search=document.createElement('input');search.type='search';search.placeholder=translate('Search applications');search.value=query;search.setAttribute('aria-label',search.placeholder);const reload=button('Refresh','fp-idv-secondary',load);const tabs=element('div',null,'review-toolbar');for(const [value,label] of [['submitted','Pending'],['changes_requested','Updates requested'],['approved','Approved'],['rejected','Rejected'],['all','All applications']]){const tab=button(label,'fp-idv-secondary',()=>{filter=value;draw();});tab.setAttribute('aria-pressed',String(filter===value));if(filter===value)tab.style.cssText='background:#008a2e;color:white';tabs.append(tab);}tabs.style.flexWrap='wrap';panel.append(tabs);toolbar.append(search,reload);panel.append(element('h3',translate('Applications')),element('small',translate('Review within 24 hours')),toolbar);
            const list=element('div');panel.append(list);
            function rows(){list.replaceChildren();const matches=items.filter(x=>(filter==='all'||x.status===filter)&&[x.id,x.user_id,x.document_type,translate(x.document_type==='td_passport'?'Chad passport':'Chad national identity card')].join(' ').toLowerCase().includes(query.toLowerCase()));if(!matches.length){statusBox(list,items.length?'No matching applications':'There are no submissions awaiting review.');return;}for(const item of matches){const row=element('article',null,'review-row'),meta=element('div',null,'review-meta');meta.append(element('strong',translate(item.document_type==='td_passport'?'Chad passport':'Chad national identity card')),element('small',String(item.user_id||'')),element('small',item.submitted_at?new Date(item.submitted_at).toLocaleString():''));row.append(icon('M3 5h18v14H3zM6 15h5m3-5h4m-4 4h4'),meta,element('span',translate(item.status==='approved'?'Approved':item.status==='rejected'?'Rejected':item.status==='changes_requested'?'Update required':'Pending'),'review-pill'),button('Review','fp-idv-secondary',()=>{selected=item;draw();}));list.append(row);}}
            search.oninput=()=>{query=search.value;rows();};rows();
        }
        async function load(){if(disposed)return;panel.replaceChildren();statusBox(panel,'Loading verification queue…');try{const result=await window.Famina.api('/admin/identity-verifications',{background:true});if(disposed)return;if(!Array.isArray(result))throw Error('Invalid review queue');items=result;draw();}catch(e){if(disposed)return;panel.replaceChildren();statusBox(panel,e.message||'Review queue could not be loaded.','error');panel.append(button('Try again','fp-idv-secondary',load));notify(e.message||'Review queue could not be loaded.');}}
        load();return ()=>{disposed=true;style.remove();panel.remove();};
    }

    function renderReviewItem(parent, item, refresh) {
        const card = element('article', null, 'fp-idv-review-card');
        card.append(
            element('h3', translate(item.document_type === 'td_passport' ? 'Chad passport' : 'Chad national identity card')),
            element('p', `${translate('User ID')}: ${item.user_id || translate('Unknown')}`),
            element('p', `${translate('Submitted')}: ${item.submitted_at ? window.i18n?.formatDateTime(item.submitted_at) || new Date(item.submitted_at).toLocaleString('en') : translate('Unknown')}`),
            element('p', `${translate('Provider checks')}: ${translate(item.provider_status || 'not checked')}`),
        );
        if (item.manual_review) card.append(element('p', translate('Decision method: manual administrator approval. Provider result remains: ') + translate(item.provider_status || 'not checked')));
        // An administrator must never review or approve their own identity submission.
        // Explain this explicitly instead of showing controls that will be rejected by the database.
        if (item.user_id && window.Famina?.user?.id && item.user_id === window.Famina.user.id) {
            const ownNotice = statusBox(card, 'This is your own identity application. For security, another active administrator must review and approve it. You can still review other customers’ applications.');
            ownNotice.className = 'fp-idv-status error';
            return;
        }

        const images = element('div', null, 'fp-idv-review-images');
        const personal = element('section', null, 'fp-idv-personal-details'); personal.append(element('h4', translate('Customer information')));
        const history = element('section', null, 'fp-idv-history'); history.append(element('h4', translate('Verification history')));
        const controls = element('div', null, 'fp-idv-review-controls');
        const status = statusBox(card, 'Documents are only shown to authorized reviewers.');
        let evidenceReady = false;
        const manualReview = item.provider_status !== 'passed' || item.document_check_passed !== true || item.liveness_check_passed !== true || item.face_match_passed !== true;
        const manualEvidence = {document_verified:false,liveness_verified:false,face_match_verified:false};
        const manualFieldset = element('fieldset', null, 'fp-idv-correction-fields');
        const manualLegend = element('legend', translate('Manual administrator review'));
        manualFieldset.append(manualLegend);
        const manualChecks = [
            ['document_verified','I independently verified the identity document'],
            ['liveness_verified','I independently reviewed the liveness evidence'],
            ['face_match_verified','I independently confirmed the face matches the document'],
        ];
        for (const [key,labelText] of manualChecks) {
            const label=element('label',translate(labelText));
            const check=document.createElement('input');check.type='checkbox';check.checked=false;
            check.addEventListener('change',()=>{manualEvidence[key]=check.checked;updateApproval();});
            label.prepend(check);manualFieldset.append(label);
        }
        manualFieldset.hidden=!manualReview;
        const approvalBlockers = () => [
            !evidenceReady && 'Open protected documents first',
            item.status !== 'submitted' && 'Application is not pending review',
            ...(manualReview ? manualChecks.filter(([key])=>!manualEvidence[key]).map(([,label])=>label) : []),
        ].filter(Boolean);
        const approvalStatus = element('p', approvalBlockers().map(translate).join(' · ')); approvalStatus.setAttribute('role','status');
        function updateApproval(){ const blockers=approvalBlockers(); approve.disabled=blockers.length>0; approvalStatus.textContent=blockers.map(translate).join(' · '); approvalStatus.hidden=!blockers.length; }
        const view = button('View protected documents', 'fp-idv-secondary', async () => {
            view.disabled = true;
            evidenceReady = false; approve.disabled = true; reject.disabled = true; requestUpdate.disabled = true;
            const pendingImages = [];
            try {
                const docs = await window.Famina.api(`/admin/identity-verifications/${encodeURIComponent(item.id)}/documents`, {background: true});
                images.replaceChildren();
                [['Document front', docs.front], ['Document back', docs.back],
                    ['Face', docs.liveness?.face], ['Blink', docs.liveness?.blink],
                    ['Turn left', docs.liveness?.turn_left], ['Turn right', docs.liveness?.turn_right]]
                    .filter(([,src])=>Boolean(src)).forEach(([label, src]) => {
                        const figure = element('figure', null, 'fp-idv-preview');
                        const image = document.createElement('img');
                        pendingImages.push(new Promise(resolve => {
                            const timer = setTimeout(()=>resolve(false), 20000);
                            image.onload=()=>{clearTimeout(timer);resolve(true);};
                            image.onerror=()=>{clearTimeout(timer);resolve(false);};
                        }));
                        image.src = src;
                        image.alt = translate(label);
                        image.referrerPolicy = 'no-referrer';
                        const open=document.createElement('button');open.type='button';open.style.cssText='border:0;background:transparent;padding:0;width:100%;cursor:zoom-in';open.setAttribute('aria-label',translate(label));open.append(image);open.onclick=()=>{const dialog=document.createElement('dialog');dialog.style.cssText='position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:16px;background:#111;color:white;box-sizing:border-box';const close=document.createElement('button');close.type='button';close.setAttribute('aria-label',translate('Close'));close.style.cssText='position:absolute;top:16px;inset-inline-end:16px;width:40px;height:40px;border:0;border-radius:50%;background:#333;color:white;z-index:1';close.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 6 12 12M18 6 6 18"/></svg>';const full=document.createElement('img');full.src=src;full.alt=translate(label);full.referrerPolicy='no-referrer';full.style.cssText='width:100%;height:100%;object-fit:contain';dialog.append(full,close);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});close.onclick=()=>dialog.close();dialog.showModal();};figure.append(open, element('figcaption', translate(label)));
                        images.append(figure);
                    });
                const loaded = await Promise.all(pendingImages);
                evidenceReady = Boolean(docs.front && docs.liveness?.face && (item.document_type !== 'td_national_id' || docs.back) && loaded.length && loaded.every(Boolean));
                if (!evidenceReady) { images.replaceChildren(); throw Error('Documents could not be opened.'); }
                status.remove();
                reject.disabled = false;
                approve.disabled = false;
                updateApproval();
                requestUpdate.disabled = false;
                notify('Documents loaded successfully.', 'success');
            } catch (error) {
                view.disabled = false;
                if (!status.isConnected) card.insertBefore(status, view);
                status.className = 'fp-idv-status error';
                status.textContent = translate(error.message || 'Documents could not be opened.');
                notify(error.message || 'Documents could not be opened.');
            } finally { if (!evidenceReady) reject.disabled = true; updateApproval(); }
        });
        const rejectReason = document.createElement('textarea');
        rejectReason.maxLength = 1000;
        rejectReason.placeholder = translate(manualReview ? 'Manual review notes and evidence summary (required for manual approval)' : 'Reason for rejection or correction instructions (not required for approval)');
        rejectReason.setAttribute('aria-label', translate('Reason for rejection or correction'));
        const reject = button('Reject', 'fp-idv-danger', async () => decide('rejected'));
        const approve = button('Approve', 'fp-idv-primary', async () => decide('approved'));
        reject.disabled = true;
        approve.disabled = true;
        controls.append(approvalStatus);
        if (manualReview) controls.append(manualFieldset);
        controls.append(rejectReason, reject, approve);
        const requestedFields = ['surname','given_names','date_of_birth','sex','nationality','country_of_residence','place_of_birth','document_type','document_number','document_issuing_country','document_expiry_date','residential_address','city','region','postal_code','email','phone'];
        const fieldPicker = element('fieldset', null, 'fp-idv-correction-fields'); fieldPicker.append(element('legend', translate('Select exactly which information needs correction')));
        const selectedFields = new Set(Array.isArray(item.requested_fields) ? item.requested_fields : []);
        for (const name of requestedFields) { const label=element('label',translate(name.replaceAll('_',' '))); const check=document.createElement('input'); check.type='checkbox'; check.value=name; check.checked=selectedFields.has(name); label.prepend(check); fieldPicker.append(label); }
        const requestUpdate = button('Request Update', 'fp-idv-secondary', async () => decide('changes_requested')); requestUpdate.disabled=true;
        controls.append(fieldPicker,requestUpdate);
        card.append(view, images, personal, history, controls); parent.append(card);
        window.Famina.api('/admin/identity-verifications/'+encodeURIComponent(item.id)+'/details',{background:true}).then(details=>{
            if(!card.isConnected)return; const p=details.personal_information||{};
            for(const key of requestedFields){if(p[key]!==undefined&&p[key]!==null&&String(p[key])!=='')personal.append(element('p',translate(key.replaceAll('_',' '))+': '+String(p[key])));}
            if(!personal.querySelector('p'))personal.append(element('p',translate('No saved personal profile is linked to this verification.')));
            (details.history||[]).forEach(event=>history.append(element('p',new Date(event.created_at).toLocaleString()+' · '+translate(event.event.replaceAll('_',' '))+(event.detail?.review_method?' · '+translate(event.detail.review_method==='manual'?'Manual administrator review':'Automated provider checks'):'')+(event.detail?.note?' — '+event.detail.note:''))));
            if(!(details.history||[]).length)history.append(element('p',translate('No review history available.')));
        }).catch(error=>{if(card.isConnected)status.textContent=translate(error.message||'Customer details could not be loaded.');});

        async function decide(decision) {
            if (decision === 'approved' && approvalBlockers().length) { updateApproval(); notify('Open the documents and complete each manual verification before approval.'); return; }
            const note = rejectReason.value.trim();
            if (decision === 'approved' && manualReview && !note) { notify('Add a short manual review note before approval.'); rejectReason.focus(); return; }
            const fields=[...fieldPicker.querySelectorAll('input:checked')].map(input=>input.value);
            if (['rejected','changes_requested'].includes(decision) && !note) { notify(decision==='changes_requested'?'Write clear correction instructions before requesting an update.':'Add a reason before rejecting this submission.'); rejectReason.focus(); return; }
            if (decision==='changes_requested' && !fields.length) { notify('Select at least one field that needs correction.'); fieldPicker.focus(); return; }
            reject.disabled = true;
            approve.disabled = true;
            view.disabled = true;
            requestUpdate.disabled = true;
            try {
                await window.Famina.api(`/admin/identity-verifications/${encodeURIComponent(item.id)}/review`, {
                    method: 'POST',
                    background: true,
                    body: {decision, note, requested_fields: decision==='changes_requested'?fields:[], manual_evidence: manualReview ? manualEvidence : undefined},
                });
                notify(decision === 'approved' ? (manualReview ? 'Identity verification manually approved.' : 'Identity verification approved.') : decision === 'rejected' ? 'Identity verification rejected.' : 'Correction request sent.', 'success');
                refresh();
            } catch (error) {
                reject.disabled = false;
                updateApproval();
                requestUpdate.disabled = !evidenceReady;
                view.disabled = false;
                if (/current account state|no longer awaiting review|not available for review/i.test(error.message || '')) {
                    notify('This application has already changed. The review queue is being refreshed.');
                    refresh();
                } else {
                    notify(error.message || 'Review decision could not be saved.');
                }
            }
        }
    }

    window.FaminaIdentityUI = {render, renderReview};
})();
