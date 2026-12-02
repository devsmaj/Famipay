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

    function translate(value) {
        return window.i18n?.translateText(value) || value;
    }

    function button(label, className, action) {
        const result = element('button', translate(label), className);
        result.type = 'button';
        result.addEventListener('click', action);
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
        .fp-kyc-premium{box-sizing:border-box;width:100%;max-width:100%;min-height:calc(100dvh - 100px);padding:12px 16px 20px!important;margin:0!important;background:#fff;display:flex;flex-direction:column;gap:12px;color:#172c23;overflow-wrap:anywhere}
        .fp-kyc-premium *{box-sizing:border-box}.fp-kyc-premium h2{font-size:23px!important;line-height:1.25;margin:4px 0!important}.fp-kyc-premium p{font-size:14px!important;line-height:1.45;margin:0!important}.fp-kyc-premium button,.fp-kyc-premium select{min-height:44px!important;padding:10px 12px!important;font-size:14px!important;border-radius:12px!important;margin:0!important;width:100%;font-weight:600}.fp-kyc-premium .fp-idv-primary{background:#087d48!important;color:white!important;border:1px solid #087d48!important}.fp-kyc-premium button:disabled{opacity:.5}.fp-kyc-premium select{border:1px solid #087d48;background:white;color:#172c23}.fp-kyc-premium .kyc-progress{display:flex;gap:4px}.fp-kyc-premium .kyc-progress span{flex:1;height:4px;border-radius:8px;background:#e4ebe6}.fp-kyc-premium .kyc-progress .done{background:#087d48}.fp-kyc-premium .kyc-meta{display:flex;justify-content:space-between;font-size:11px;color:#087d48;font-weight:600}.fp-kyc-premium .kyc-card{border:1px solid #dce5df;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px}.fp-kyc-premium .kyc-hero{text-align:center;background:#f0f8f3;border-radius:14px;padding:18px;color:#087d48;font-size:42px}.fp-kyc-premium .kyc-row{display:flex;align-items:center;gap:10px}.fp-kyc-premium .kyc-row button{width:auto!important}.fp-kyc-premium .kyc-row img{width:60px;height:54px;object-fit:cover;border-radius:8px}.fp-kyc-premium .kyc-row span{flex:1;font-size:14px}.fp-kyc-premium .kyc-camera{position:relative;background:#13241e;border-radius:14px;overflow:hidden;aspect-ratio:4/3}.fp-kyc-premium .kyc-camera video{width:100%;height:100%;object-fit:contain}.fp-kyc-premium .kyc-guide{position:absolute;inset:15%;border:2px dashed #48df9b;border-radius:12px;pointer-events:none}.fp-kyc-premium .kyc-guide.face{inset:8% 25%;border-radius:50%}.fp-kyc-premium .kyc-footer{text-align:center;color:#65786e;font-size:11px;margin-top:auto;padding-top:12px}.fp-kyc-premium .kyc-consent{display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:1.5}.fp-kyc-premium .kyc-consent input{width:18px;height:18px;flex:none;accent-color:#087d48}.fp-kyc-premium .kyc-preview{width:100%;max-height:240px;object-fit:contain;border-radius:12px;background:#f0f8f3}
        `;container.append(style);
        let disposed=false,stream=null,epoch=0,step=0,type='td_national_id',draft=null,consent=false,busy=false,mode='camera';
        const photos=new Map(),urls=new Set();
        const stop=()=>{epoch++;stream?.getTracks().forEach(t=>t.stop());stream=null;};
        const cleanup=()=>{disposed=true;stop();urls.forEach(u=>URL.revokeObjectURL(u));photos.clear();style.remove();};
        const slots=()=>type==='td_passport'?['front.jpg','face.jpg']:['front.jpg','back.jpg','face.jpg'];
        const label=n=>n==='face.jpg'?'Selfie':n==='back.jpg'?'Back side':type==='td_passport'?'Passport information page':'Front side';
        const api=(path,body)=>window.Famina.api(path,body?{method:'POST',background:true,body}:{background:true});
        const action=(name,fn,secondary=false)=>button(name,secondary?'fp-idv-secondary':'fp-idv-primary',fn);
        const heading=(title,desc)=>{stop();urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();panel.replaceChildren();const meta=element('div',null,'kyc-meta');meta.append(element('span','IDENTITY VERIFICATION'),element('span','Step '+Math.min(6,step+1)+' of 6'));const bar=element('div',null,'kyc-progress');for(let i=0;i<6;i++)bar.append(element('span',null,i<=step?'done':''));panel.append(meta,bar,element('h2',translate(title)),element('p',translate(desc)));};
        const footer=()=>panel.append(element('div','🔒 FAMIPAY · '+translate('Protected identity verification'),'kyc-footer'));
        const error=e=>statusBox(panel,e?.message||'Please try again.','error');
        const photo=(name)=>{const img=document.createElement('img');img.src=URL.createObjectURL(photos.get(name));urls.add(img.src);img.alt=translate(label(name));return img;};
        const go=n=>{if(busy||disposed)return;step=n;mode='camera';draw();panel.scrollIntoView({block:'start'});};
        async function load(){heading('Identity verification','Checking your verification status…');try{const rows=await api('/identity-verifications');if(disposed)return;const latest=rows?.[0];if(latest?.status==='approved'||latest?.status==='submitted'){step=5;heading(latest.status==='approved'?'Account verified':'Submission received',latest.status==='approved'?'Your identity has been approved.':'Your documents are awaiting manual review.');panel.append(element('div','✓','kyc-hero'),action('Refresh status',load,true));footer();return;}step=0;draw();if(latest?.status==='rejected')statusBox(panel,latest.review_note||'Please resubmit your documents.','warning');}catch(e){if(!disposed){error(e);panel.append(action('Retry',load));}}}
        async function accept(canvas,name,current){if(disposed||current!==epoch)return;const ctx=canvas.getContext('2d');if(Math.min(canvas.width,canvas.height)<240)throw Error('Photo resolution is too low.');const small=document.createElement('canvas');small.width=160;small.height=120;const sc=small.getContext('2d');sc.drawImage(canvas,0,0,160,120);const data=sc.getImageData(0,0,160,120).data;let sum=0,edges=0;for(let i=0;i<data.length;i+=4){const v=(data[i]+data[i+1]+data[i+2])/3;sum+=v;if(i>=4)edges+=Math.abs(v-(data[i-4]+data[i-3]+data[i-2])/3);}const mean=sum/19200;if(mean<30||mean>245||edges/19200<2)throw Error('Photo is too dark, bright or unclear. Please retake.');if(name==='face.jpg'&&typeof window.FaceDetector==='function'){const faces=await new window.FaceDetector({maxDetectedFaces:2}).detect(canvas);if(faces.length!==1)throw Error('Position one clear face inside the frame.');}const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));if(!blob)throw Error('Capture failed.');if(disposed||current!==epoch)return;photos.set(name,blob);draw();}
        function draw(){if(disposed)return;
          if(step===0){heading('Verify your identity','Keep your FAMIPAY account safe and unlock eligible services.');panel.append(element('div','🪪','kyc-hero'));const card=element('div',null,'kyc-card');for(const t of ['Valid identity document · National ID or passport','Clear selfie · Front camera','Manual review · FAMIPAY verification team'])card.append(element('p',translate(t)));panel.append(card);const l=element('label',null,'kyc-consent'),check=document.createElement('input');check.type='checkbox';check.checked=consent;l.append(check,element('span',translate('I consent to secure processing of my documents and selfie for manual identity verification.')));const b=action('Start verification',()=>go(1));b.disabled=!consent;check.onchange=()=>{consent=check.checked;b.disabled=!consent;};panel.append(l,b);footer();return;}
          if(step===1){heading('Choose your document','Select the identity document you want to submit.');panel.append(element('p',translate('Issuing country')),element('div','🇹🇩 Republic of Chad','kyc-card'),element('p',translate('Document type')));const select=document.createElement('select');select.setAttribute('aria-label',translate('Document type'));for(const [v,t] of [['td_national_id','National identity card'],['td_passport','Passport']]){const o=element('option',translate(t));o.value=v;select.append(o);}select.value=type;select.onchange=()=>{type=select.value;photos.clear();draw();};const card=element('div',null,'kyc-card');card.append(element('div',type==='td_passport'?'📕':'🪪','kyc-hero'),element('p',translate(type==='td_passport'?'Personal information page required':'Front and back required')));panel.append(select,card,element('p',translate('Use an original, valid and unexpired document.')));const next=action('Continue',async()=>{next.disabled=true;select.disabled=true;try{draft=await api('/identity-verifications/drafts',{documentType:type});if(!draft?.id)throw Error('Draft could not be saved.');go(2);}catch(e){next.disabled=false;select.disabled=false;error(e);}});panel.append(next,action('Back',()=>go(0),true));footer();return;}
          if(step===3&&type==='td_passport'){heading('Passport page captured','No back-side photo is required.');panel.append(element('div','✓','kyc-hero'),action('Continue to selfie',()=>go(4)),action('Back',()=>go(2),true));footer();return;}
          if(step<5){const name=['front.jpg','back.jpg','face.jpg'][step-2];heading(name==='face.jpg'?'Take a selfie':label(name),name==='face.jpg'?'Position your face inside the oval.':'Keep all four corners inside the frame.');if(photos.has(name)){const img=photo(name);img.className='kyc-preview';panel.append(img,action('Use this photo',()=>go(step+1)),action('Retake photo',()=>{photos.delete(name);draw();},true));}else{if(name!=='face.jpg'){const tabs=element('div',null,'kyc-row');tabs.append(action('Take photo',()=>{mode='camera';draw();},mode!=='camera'),action('Upload file',()=>{mode='upload';draw();},mode!=='upload'));panel.append(tabs);}if(mode==='upload'&&name!=='face.jpg'){const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png';input.hidden=true;input.onchange=async()=>{const f=input.files[0];if(!f)return;const current=epoch;try{if(f.size>10485760||!['image/jpeg','image/png'].includes(f.type))throw Error('Choose a JPG or PNG up to 10 MB.');const img=await createImageBitmap(f);const canvas=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();await accept(canvas,name,current);}catch(e){if(current===epoch)error(e);}};panel.append(input,action('Choose document photo',()=>input.click(),true),element('p','JPG or PNG · Up to 10 MB'));}else{const frame=element('div',null,'kyc-camera'),video=document.createElement('video');video.autoplay=true;video.muted=true;video.playsInline=true;frame.append(video,element('div',null,'kyc-guide'+(name==='face.jpg'?' face':'')));const capture=action('Capture photo',async()=>{if(!video.videoWidth)return;capture.disabled=true;const current=epoch;try{const canvas=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);await accept(canvas,name,current);}catch(e){if(current===epoch){capture.disabled=false;error(e);}}});capture.disabled=true;const open=async()=>{stop();const current=epoch;try{const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:name==='face.jpg'?'user':'environment'}}});if(disposed||current!==epoch){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();if(current===epoch)capture.disabled=false;}catch(e){if(current===epoch)error(e);}};panel.append(frame,capture,action('Retry camera',open,true));open();}}panel.append(action('Back',()=>go(step-1),true));footer();return;}
          heading('Review and submit','Confirm your documents before sending them for manual review.');const names=slots(),card=element('div',null,'kyc-card');card.append(element('p','🇹🇩 Chad · '+translate(type==='td_passport'?'Passport':'National ID')));for(const name of names){const n=['front.jpg','back.jpg','face.jpg'].indexOf(name)+2;if(!photos.has(name)){go(n);return;}const row=element('div',null,'kyc-row'),img=photo(name);img.tabIndex=0;img.setAttribute('role','button');const expand=()=>{const old=panel.querySelector('.kyc-expanded');if(old)old.remove();const large=photo(name);large.className='kyc-preview kyc-expanded';card.after(large);large.onclick=()=>large.remove();};img.onclick=expand;img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();expand();}};row.append(img,element('span',translate(label(name))+' · ✓'),action('Retake',()=>{photos.delete(name);go(n);},true));card.append(row);}panel.append(card);const submit=action('Submit for verification',async()=>{if(busy)return;busy=true;panel.querySelectorAll('button').forEach(b=>b.disabled=true);try{const user=window.Famina.user.id;for(const name of names){const {error:e}=await window.Famina.client.storage.from(bucket).upload(user+'/'+draft.id+'/'+name,photos.get(name),{contentType:'image/jpeg',upsert:true,cacheControl:'0'});if(e)throw e;}const result=await api('/identity-verifications/'+encodeURIComponent(draft.id)+'/submit',{documentType:type});if(result?.status!=='submitted')throw Error('Submission was not confirmed.');photos.clear();if(!disposed)await load();}catch(e){if(!disposed){error(e);panel.querySelectorAll('button').forEach(b=>b.disabled=false);}}finally{busy=false;}});panel.append(submit,action('Back',()=>go(4),true));footer();
        }
        load();return cleanup;
    }

    function renderReview(container) {
        const panel = element('section', null, 'fp-identity-review');
        panel.append(
            element('h2', translate('Identity verification review')),
            element('p', translate('Inspect private documents and selfie before making a manual decision.')),
        );
        container.append(panel);
        let disposed = false;
        const cleanup = () => { disposed = true; };

        async function load() {
            const loading = statusBox(panel, 'Loading verification queue…');
            try {
                const items = await window.Famina.api('/admin/identity-verifications', {background: true});
                if (disposed) return;
                loading.remove();
                if (!Array.isArray(items) || !items.length) {
                    statusBox(panel, 'There are no submissions awaiting review.');
                    return;
                }
                for (const item of items) renderReviewItem(panel, item, () => {
                    if (disposed) return;
                    panel.replaceChildren(element('h2', translate('Identity verification review')));
                    load();
                });
            } catch (error) {
                loading.className = 'fp-idv-status error';
                loading.textContent = translate(error.message || 'Review queue could not be loaded.');
                notify(error.message || 'Review queue could not be loaded.');
            }
        }
        load();
        return cleanup;
    }

    function renderReviewItem(parent, item, refresh) {
        const card = element('article', null, 'fp-idv-review-card');
        card.append(
            element('h3', translate(item.document_type === 'td_passport' ? 'Chad passport' : 'Chad national identity card')),
            element('p', `${translate('User ID')}: ${item.user_id || translate('Unknown')}`),
            element('p', `${translate('Submitted')}: ${item.submitted_at ? window.i18n?.formatDateTime(item.submitted_at) || new Date(item.submitted_at).toLocaleString('en') : translate('Unknown')}`),
            element('p', `${translate('Provider checks')}: ${translate(item.provider_status || 'not checked')}`),
        );

        const images = element('div', null, 'fp-idv-review-images');
        const controls = element('div', null, 'fp-idv-review-controls');
        const status = statusBox(card, 'Documents are only shown to authorized reviewers.');
        const view = button('View protected documents', 'fp-idv-secondary', async () => {
            view.disabled = true;
            try {
                const docs = await window.Famina.api(`/admin/identity-verifications/${encodeURIComponent(item.id)}/documents`, {background: true});
                images.replaceChildren();
                [['Document front', docs.front], ['Document back', docs.back],
                    ['Face', docs.liveness?.face], ['Blink', docs.liveness?.blink],
                    ['Turn left', docs.liveness?.turn_left], ['Turn right', docs.liveness?.turn_right]]
                    .filter(([,src])=>Boolean(src)).forEach(([label, src]) => {
                        const figure = element('figure', null, 'fp-idv-preview');
                        const image = document.createElement('img');
                        image.src = src;
                        image.alt = translate(label);
                        image.referrerPolicy = 'no-referrer';
                        figure.append(image, element('figcaption', translate(label)));
                        images.append(figure);
                    });
                status.remove();
                approve.disabled = !images.children.length;
            } catch (error) {
                view.disabled = false;
                status.className = 'fp-idv-status error';
                status.textContent = translate(error.message || 'Documents could not be opened.');
                notify(error.message || 'Documents could not be opened.');
            }
        });
        const rejectReason = document.createElement('textarea');
        rejectReason.maxLength = 1000;
        rejectReason.placeholder = translate('Reason for rejection');
        rejectReason.setAttribute('aria-label', translate('Reason for rejection'));
        const reject = button('Reject', 'fp-idv-danger', async () => decide('rejected'));
        const approve = button('Approve', 'fp-idv-primary', async () => decide('approved'));
        approve.disabled = !images.children.length;
        controls.append(rejectReason, reject, approve);
        card.append(view, images, controls);
        parent.append(card);

        async function decide(decision) {
            const note = rejectReason.value.trim();
            if (decision === 'rejected' && !note) {
                notify('Add a reason before rejecting this submission.');
                rejectReason.focus();
                return;
            }
            reject.disabled = true;
            approve.disabled = true;
            try {
                await window.Famina.api(`/admin/identity-verifications/${encodeURIComponent(item.id)}/review`, {
                    method: 'POST',
                    background: true,
                    body: {decision, note},
                });
                notify(decision === 'approved' ? 'Identity verification approved.' : 'Identity verification rejected.', 'success');
                refresh();
            } catch (error) {
                reject.disabled = false;
                approve.disabled = !images.children.length;
                notify(error.message || 'Review decision could not be saved.');
            }
        }
    }

    window.FaminaIdentityUI = {render, renderReview};
})();
