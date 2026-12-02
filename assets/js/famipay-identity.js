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
        const panel=element('section',null,'fp-identity fp-manual-idv');container.append(panel);
        let disposed=false,stream=null,epoch=0,step=0,type='td_national_id',draft=null,consent=false,busy=false;
        const photos=new Map(),urls=new Set();
        const stop=()=>{epoch++;stream?.getTracks().forEach(t=>t.stop());stream=null;};
        const cleanup=()=>{disposed=true;stop();urls.forEach(u=>URL.revokeObjectURL(u));photos.clear();};
        const slots=()=>type==='td_passport'?['front.jpg','face.jpg']:['front.jpg','back.jpg','face.jpg'];
        const label=n=>n==='face.jpg'?'Selfie':n==='back.jpg'?'Back side':type==='td_passport'?'Passport information page':'Front side';
        const api=(path,body)=>window.Famina.api(path,body?{method:'POST',background:true,body}:{background:true});
        const action=(name,fn,secondary=false)=>button(name,secondary?'fp-idv-secondary':'fp-idv-primary',fn);
        const heading=(title,desc)=>{stop();panel.replaceChildren();panel.append(element('h2',translate(title)),element('p',translate(desc)));panel.scrollIntoView({block:'start'});};
        const error=(e)=>statusBox(panel,e?.message||'Please try again.','error');
        const photo=(name)=>{const img=document.createElement('img');img.src=URL.createObjectURL(photos.get(name));urls.add(img.src);img.alt=translate(label(name));img.style.cssText='width:100%;max-height:300px;object-fit:contain;border-radius:12px';return img;};
        async function load(){heading('Identity verification','Checking your verification status…');try{const rows=await api('/identity-verifications');if(disposed)return;const latest=rows?.[0];if(latest?.status==='approved'||latest?.status==='submitted'){heading(latest.status==='approved'?'Account verified':'Under review',latest.status==='approved'?'Your identity has been approved.':'Your documents are awaiting manual review.');panel.append(action('Refresh status',load,true));return;}step=0;draw();if(latest?.status==='rejected')statusBox(panel,latest.review_note||'Please resubmit your documents.','warning');}catch(e){if(!disposed){error(e);panel.append(action('Retry',load));}}}
        function draw(){if(disposed)return;const names=slots(),review=2+names.length;
          if(step===0){heading('Verify your identity','Choose your document, take photos and submit for manual review.');const l=element('label',null,'fp-idv-consent'),check=document.createElement('input');check.type='checkbox';check.checked=consent;l.append(check,element('span',translate('I consent to secure processing of my documents and selfie for manual identity verification.')));const b=action('Start verification',()=>{step=1;draw();});b.disabled=!consent;check.onchange=()=>{consent=check.checked;b.disabled=!consent;};panel.append(l,b);return;}
          if(step===1){heading('Select your document','Choose a valid Chad identity document.');for(const [v,t] of [['td_national_id','Chad national identity card'],['td_passport','Chad passport']]){const b=action(t,()=>{if(type!==v)photos.clear();type=v;draw();},true);b.setAttribute('aria-pressed',String(type===v));if(type===v)b.style.borderColor='#087d48';panel.append(b);}const next=action('Continue',async()=>{next.disabled=true;try{draft=await api('/identity-verifications/drafts',{documentType:type});if(!draft?.id)throw Error('Draft could not be saved.');step=2;draw();}catch(e){next.disabled=false;error(e);}});panel.append(next,action('Back',()=>{step=0;draw();},true));return;}
          if(step<review){const name=names[step-2];heading(label(name),name==='face.jpg'?'Look directly at the camera in good lighting.':'Keep the entire document readable inside the frame.');if(photos.has(name)){panel.append(photo(name),action('Use this photo',()=>{step++;draw();}),action('Retake photo',()=>{photos.delete(name);draw();},true));}else{const frame=element('div',null,'fp-idv-camera-frame'),video=document.createElement('video');video.autoplay=true;video.muted=true;video.playsInline=true;frame.append(video);const capture=action('Capture photo',()=>{if(!video.videoWidth)return;capture.disabled=true;const canvas=document.createElement('canvas');const scale=Math.min(1,1600/video.videoWidth);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);const current=epoch;canvas.toBlob(blob=>{if(disposed||current!==epoch)return;if(!blob){capture.disabled=false;error(Error('Capture failed.'));return;}photos.set(name,blob);draw();},'image/jpeg',.88);});capture.disabled=true;const open=async()=>{stop();const current=epoch;try{const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:name==='face.jpg'?'user':'environment'}}});if(disposed||current!==epoch){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();if(current===epoch)capture.disabled=false;}catch(e){if(current===epoch)error(e);}};panel.append(frame,capture,action('Retry camera',open,true));open();}panel.append(action('Back',()=>{step--;draw();},true));return;}
          heading('Review your submission','Check each photo before submitting.');for(const name of names){if(!photos.has(name)){step=2+names.indexOf(name);draw();return;}panel.append(element('h3',translate(label(name))),photo(name),action('Retake',()=>{photos.delete(name);step=2+names.indexOf(name);draw();},true));}
          const submit=action('Submit for review',async()=>{if(busy)return;busy=true;submit.disabled=true;try{const user=window.Famina.user.id;for(const name of names){const {error:e}=await window.Famina.client.storage.from(bucket).upload(user+'/'+draft.id+'/'+name,photos.get(name),{contentType:'image/jpeg',upsert:true,cacheControl:'0'});if(e)throw e;}const result=await api('/identity-verifications/'+encodeURIComponent(draft.id)+'/submit',{documentType:type});if(result?.status!=='submitted')throw Error('Submission was not confirmed.');photos.clear();await load();}catch(e){if(!disposed){error(e);submit.disabled=false;}}finally{busy=false;}});panel.append(submit);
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
