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
        const panel = element('section', null, 'fp-identity');
        panel.append(
            element('h2', translate('Identity verification')),
            element('p', translate('Verify your identity using a Chad national identity card or passport.')),
        );
        container.append(panel);

        let disposed = false;
        const objectUrls = new Set();
        const cleanup = () => {
            disposed = true;
            if (cleanup.timer !== null) window.clearTimeout(cleanup.timer);
            cleanup.stream?.getTracks().forEach(track => track.stop());
            cleanup.stream = null;
            objectUrls.forEach(url => URL.revokeObjectURL(url));
            objectUrls.clear();
        };
        async function load() {
            const info = element('p', null, 'fp-idv-status info');
            info.hidden = true;
            info.setAttribute('role', 'status');
            panel.append(info);
            try {
                const [config, records] = await Promise.all([
                    window.Famina.api('/identity-verifications/config', {background: true}),
                    window.Famina.api('/identity-verifications', {background: true}),
                ]);
                if (disposed) return;
                info.remove();
                const latest = Array.isArray(records) ? records[0] : null;
                if (latest) renderExisting(panel, latest);
                if (latest?.status === 'approved' || latest?.status === 'submitted') {
                    if (latest.status === 'submitted' && latest.provider_status !== 'passed' && config.providerConfigured) {
                        const retry = button('Retry verification checks', 'fp-idv-secondary', async () => {
                            retry.disabled = true;
                            try {
                                const result = await window.Famina.api(`/identity-verifications/${encodeURIComponent(latest.id)}/retry`, {
                                    method: 'POST',
                                    background: true,
                                    body: {},
                                });
                                notify(
                                    result.provider_status === 'passed'
                                        ? 'Verification checks completed. A reviewer will make the final decision.'
                                        : 'Automated checks did not pass. Your submission cannot be approved.',
                                    result.provider_status === 'passed' ? 'success' : 'warning',
                                );
                                panel.replaceChildren();
                                panel.append(element('h2', translate('Identity verification')));
                                await load();
                            } catch (error) {
                                retry.disabled = false;
                                notify(error.message);
                            }
                        });
                        panel.append(retry);
                    }
                    return;
                }
                if (!config.providerConfigured) {
                    statusBox(panel, 'Automated checks are unavailable right now. Your documents will be reviewed securely by an authorized FAMIPAY reviewer.', 'warning');
                }
                renderStart(panel, latest?.status === 'draft' ? latest : null, cleanup, objectUrls);
            } catch (error) {
                if (disposed) return;
                info.remove();
                statusBox(panel, 'Status sync is temporarily unavailable. You can still start your verification and submit it for manual review.', 'warning');
                renderStart(panel, null, cleanup, objectUrls);
            }
        }

        load();
        return cleanup;
    }

    function renderExisting(parent, record) {
        const messages = {
            draft: 'You have an unfinished verification draft.',
            submitted: 'Your documents were submitted. Final approval requires successful automated checks and a reviewer decision.',
            approved: 'Your identity has been verified.',
            rejected: 'Your identity submission was not approved.',
        };
        const state = record.status === 'approved' ? 'success'
            : record.status === 'rejected' ? 'error'
                : 'info';
        statusBox(parent, messages[record.status] || 'Verification status is unavailable.', state);
        if (record.provider_status === 'not_checked')
            statusBox(parent, 'Automated document, liveness and face-match checks have not completed.', 'warning');
        if (record.provider_status === 'failed')
            statusBox(parent, 'Automated checks did not pass. Your submission cannot be approved.', 'error');
        if (record.review_note)
            statusBox(parent, record.review_note, record.status === 'rejected' ? 'error' : 'info');
    }

    function renderStart(parent, priorDraft, cleanup, objectUrls) {
        const form = element('div', null, 'fp-idv-start');
        const typeLabel = element('label', translate('Identity document'), 'fp-idv-field');
        const type = document.createElement('select');
        type.innerHTML = '';
        [
            ['td_national_id', 'Chad national identity card'],
            ['td_passport', 'Chad passport'],
        ].forEach(([value, name]) => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = translate(name);
            type.append(option);
        });
        if (priorDraft?.document_type) type.value = priorDraft.document_type;
        typeLabel.append(type);

        const lastFourLabel = element('label', translate('Last four characters of document number'), 'fp-idv-field');
        const lastFour = document.createElement('input');
        lastFour.autocomplete = 'off';
        lastFour.maxLength = 4;
        lastFour.required = true;
        lastFour.inputMode = 'text';
        lastFour.pattern = '[A-Za-z0-9]{4}';
        lastFour.placeholder = '••••';
        lastFourLabel.append(lastFour);

        const consentLabel = element('label', null, 'fp-idv-consent');
        const consent = document.createElement('input');
        consent.type = 'checkbox';
        const consentText = element('span', translate(
            'I consent to secure processing of my document images and live camera captures for identity, liveness and face-match checks.',
        ));
        consentLabel.append(consent, consentText);
        form.append(typeLabel, lastFourLabel, consentLabel);
        const status = statusBox(form, 'Your document images are stored privately and are only available to you and authorized reviewers.');
        const start = button('Continue to camera capture', 'fp-idv-primary', begin);
        start.disabled = !consent.checked;
        consent.addEventListener('change', () => { start.disabled = !consent.checked; });
        form.append(status, start);
        parent.append(form);

        async function begin() {
            if (!consent.checked) return;
            const normalized = lastFour.value.trim().toUpperCase();
            if (!/^[0-9A-Z]{4}$/.test(normalized)) {
                fail('Enter the last four letters or digits of your document number.', status);
                lastFour.focus();
                return;
            }
            start.disabled = true;
            let draft;
            try {
                draft = priorDraft?.id
                    ? priorDraft
                    : await window.Famina.api('/identity-verifications/drafts', {
                        method: 'POST',
                        background: true,
                        body: {documentType: type.value},
                    });
                if (!draft?.id) throw new Error('draft_missing');
                renderCaptureForDraft(draft);
            } catch (error) {
                // The provider and draft endpoint are optional. Keep the user in
                // the step-by-step flow and let the completed capture sync later.
                const localId = window.crypto?.randomUUID?.()
                    || `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
                draft = {id: localId, localOnly: true};
                status.className = 'fp-idv-status warning';
                status.textContent = translate('Connection unavailable. You can continue; your completed capture will be prepared for manual review.');
                renderCaptureForDraft(draft);
            }

            function renderCaptureForDraft(draft) {
                const capture = element('div');
                renderCapture(capture, draft, type.value, normalized, cleanup, objectUrls);
                form.replaceChildren(capture);
            }
        }

        function fail(message, target) {
            target.className = 'fp-idv-status error';
            target.textContent = translate(message);
            notify(message);
        }
    }

    function renderCapture(parent, draft, documentType, lastFour, cleanup, objectUrls) {
        const state = {stage: 'document', facing: 'environment', docSide: 'front', challengeIndex: 0};
        const captures = new Map();
        let stream = null;
        const heading = element('h3', translate('Capture your document'));
        const instructions = element('p', translate('Keep the document inside the frame and make sure all text is readable.'));
        const cameraFrame = element('div', null, 'fp-idv-camera-frame');
        const video = document.createElement('video');
        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;
        video.setAttribute('aria-label', translate('Live camera preview'));
        const scanLine = element('span', null, 'fp-idv-scan-line');
        scanLine.setAttribute('aria-hidden', 'true');
        cameraFrame.append(video, scanLine);
        const viewStatus = statusBox(parent, 'Camera is off.');
        const controls = element('div', null, 'fp-idv-controls');
        const previewGrid = element('div', null, 'fp-idv-previews');
        const stageControls = element('div', null, 'fp-idv-stage-controls');
        parent.append(heading, instructions, cameraFrame, viewStatus, controls, stageControls, previewGrid);

        const startCamera = button('Start rear camera', 'fp-idv-secondary', () => openCamera());
        const switchCamera = button('Switch camera', 'fp-idv-secondary', () => {
            state.facing = state.facing === 'environment' ? 'user' : 'environment';
            openCamera();
        });
        const capture = button('Capture photo', 'fp-idv-primary', () => {
            if (cleanup.timer !== null) window.clearTimeout(cleanup.timer);
            cleanup.timer = null;
            autoCapture.disabled = false;
            autoCapture.textContent = translate('Auto-capture in 3 seconds');
            captureCurrent();
        });
        const autoCapture = button('Auto-capture in 3 seconds', 'fp-idv-secondary', () => countdown());
        controls.append(startCamera, switchCamera, capture, autoCapture);
        switchCamera.hidden = true;
        capture.hidden = true;
        autoCapture.hidden = true;

        function setStage(name) {
            state.stage = name;
            if (cleanup.timer !== null) window.clearTimeout(cleanup.timer);
            cleanup.timer = null;
            autoCapture.disabled = false;
            if (name !== 'review') {
                cameraFrame.hidden = false;
                viewStatus.hidden = false;
                controls.hidden = false;
                startCamera.hidden = Boolean(stream);
                capture.hidden = !stream;
                autoCapture.hidden = !stream;
            }
            if (name === 'document') {
                heading.textContent = translate('Capture your document');
                instructions.textContent = translate('Keep the document inside the frame and make sure all text is readable.');
                state.facing = 'environment';
                startCamera.textContent = translate('Start rear camera');
                switchCamera.textContent = translate('Switch camera');
                switchCamera.hidden = false;
                stageControls.replaceChildren(...['front', 'back'].map(side => {
                    const item = button(side === 'front' ? 'Front side' : 'Back side',
                        `fp-idv-tab${state.docSide === side ? ' active' : ''}`,
                        () => { state.docSide = side; setStage('document'); });
                    return item;
                }));
                if (captures.has('front.jpg') && captures.has('back.jpg')) {
                    stageControls.append(button('Continue to face capture', 'fp-idv-primary', () => {
                        state.facing = 'user';
                        setStage('liveness');
                        openCamera();
                    }));
                }
            } else if (name === 'liveness') {
                heading.textContent = translate('Live face check');
                instructions.textContent = translate('Follow each prompt. The verification provider checks real blink and head movement; a still image alone is not proof of liveness.');
                state.facing = 'user';
                startCamera.textContent = translate('Start front camera');
                switchCamera.hidden = false;
                stageControls.replaceChildren();
                const filename = challengeSlots[state.challengeIndex];
                const action = filename.replace('.jpg', '');
                const actionLabel = labels[action];
                stageControls.append(element('p', `${state.challengeIndex + 1} / ${challengeSlots.length}: ${translate(actionLabel)}`, 'fp-idv-challenge'));
                if (captures.has(filename)) {
                    const next = button(state.challengeIndex === challengeSlots.length - 1
                        ? 'Review photos'
                        : 'Next liveness prompt', 'fp-idv-primary', () => {
                            if (state.challengeIndex < challengeSlots.length - 1) state.challengeIndex++;
                            else setStage('review');
                            setStage(state.stage === 'review' ? 'review' : 'liveness');
                        });
                    stageControls.append(next, button('Retake this capture', 'fp-idv-secondary', () => {
                        removeCapture(filename);
                        setStage('liveness');
                    }));
                }
            } else if (name === 'review') {
                heading.textContent = translate('Review your photos');
                instructions.textContent = translate('Check every image. Retake any photo that is blurred, dark or incomplete.');
                switchCamera.hidden = true;
                stream?.getTracks().forEach(track => track.stop());
                stream = null;
                cleanup.stream = null;
                cameraFrame.hidden = true;
                viewStatus.hidden = true;
                controls.hidden = true;
                stageControls.replaceChildren(
                    button('Retake documents', 'fp-idv-secondary', () => {
                        state.facing = 'environment';
                        setStage('document');
                        openCamera();
                    }),
                    button('Retake face checks', 'fp-idv-secondary', () => {
                        state.challengeIndex = 0;
                        setStage('liveness');
                    }),
                    button('Submit securely', 'fp-idv-primary', submit),
                );
            }
            renderPreviews();
        }

        async function openCamera() {
            try {
                if (stream) stream.getTracks().forEach(track => track.stop());
                stream = null;
                cleanup.stream = null;
                if (!navigator.mediaDevices?.getUserMedia)
                    throw new Error('Camera access is not available in this browser.');
                const nativeCamera = window.FaminaNativeCamera;
                if (window.Capacitor?.isNativePlatform() && nativeCamera?.requestPermissions) {
                    const permission = await nativeCamera.requestPermissions({permissions: ['camera']});
                    if (permission.camera !== 'granted')
                        throw new Error('Camera permission is required to verify your identity.');
                }
                stream = await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: {
                        facingMode: {ideal: state.facing},
                        width: {ideal: 1600},
                        height: {ideal: 1200},
                    },
                });
                cleanup.stream = stream;
                video.classList.toggle('fp-idv-mirrored', state.facing === 'user');
                video.srcObject = stream;
                await video.play();
                viewStatus.className = 'fp-idv-status success';
                viewStatus.textContent = translate(state.facing === 'user'
                    ? 'Front camera ready.'
                    : 'Rear camera ready.');
                capture.hidden = false;
                autoCapture.hidden = false;
                startCamera.hidden = true;
            } catch (error) {
                stream?.getTracks().forEach(track => track.stop());
                stream = null;
                cleanup.stream = null;
                viewStatus.className = 'fp-idv-status error';
                viewStatus.textContent = translate(error.message || 'Camera could not be started.');
                notify(error.message || 'Camera could not be started.');
            }
        }

        function captureCurrent() {
            if (!video.videoWidth || !video.videoHeight) {
                notify('Wait for the camera preview, then try again.');
                return;
            }
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 1600 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            const context = canvas.getContext('2d');
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(blob => {
                if (!blob) {
                    notify('Photo capture failed. Please try again.');
                    return;
                }
                const name = state.stage === 'document'
                    ? `${state.docSide}.jpg`
                    : challengeSlots[state.challengeIndex];
                removeCapture(name);
                captures.set(name, blob);
                viewStatus.className = 'fp-idv-status success';
                viewStatus.textContent = translate('Photo captured. Review it before continuing.');
                if (state.stage === 'liveness' && state.challengeIndex < challengeSlots.length - 1)
                    state.challengeIndex++;
                if (state.stage === 'liveness' && state.challengeIndex === challengeSlots.length)
                    setStage('review');
                else setStage(state.stage);
            }, 'image/jpeg', 0.88);
        }

        function countdown() {
            let remaining = 3;
            autoCapture.disabled = true;
            autoCapture.textContent = `${translate('Capturing in')} ${remaining}`;
            const tick = () => {
                if (cleanup.disposed) return;
                remaining--;
                if (remaining <= 0) {
                    autoCapture.disabled = false;
                    autoCapture.textContent = translate('Auto-capture in 3 seconds');
                    captureCurrent();
                    return;
                }
                autoCapture.textContent = `${translate('Capturing in')} ${remaining}`;
                cleanup.timer = window.setTimeout(tick, 1000);
            };
            cleanup.timer = window.setTimeout(tick, 1000);
        }

        function removeCapture(name) {
            const old = captures.get(name);
            if (old?.preview) {
                URL.revokeObjectURL(old.preview);
                objectUrls.delete(old.preview);
            }
            captures.delete(name);
        }

        function renderPreviews() {
            previewGrid.replaceChildren();
            for (const [name, blob] of captures) {
                if (!blob.preview) {
                    blob.preview = URL.createObjectURL(blob);
                    objectUrls.add(blob.preview);
                }
                const figure = element('figure', null, 'fp-idv-preview');
                const image = document.createElement('img');
                image.src = blob.preview;
                image.alt = translate(name.replace('.jpg', '').replaceAll('-', ' '));
                const caption = element('figcaption', translate(name.replace('.jpg', '').replaceAll('-', ' ')));
                figure.append(image, caption);
                previewGrid.append(figure);
            }
        }

        async function submit(event) {
            const submitButton = event?.currentTarget || stageControls.querySelector('.fp-idv-primary:last-child');
            if (submitButton?.disabled) return;
            if (captures.size !== 6) {
                notify('Capture both document sides and all four live face prompts.');
                return;
            }
            if (submitButton) submitButton.disabled = true;
            try {
                let syncError = null;
                for (const [name, blob] of captures) {
                    try {
                        const {error} = await window.Famina.client.storage
                            .from(bucket)
                            .upload(`${window.Famina.user.id}/${draft.id}/${name}`, blob, {
                                contentType: 'image/jpeg',
                                upsert: true,
                                cacheControl: '0',
                            });
                        if (error) throw error;
                    } catch (error) {
                        syncError = error;
                        break;
                    }
                }
                let response = null;
                if (!syncError && !draft.localOnly) {
                    const paths = challengeSlots.map(name => `${window.Famina.user.id}/${draft.id}/${name}`);
                    response = await window.Famina.api(`/identity-verifications/${encodeURIComponent(draft.id)}/submit`, {
                        method: 'POST',
                        background: true,
                        body: {
                            documentType,
                            documentLastFour: lastFour,
                            frontPath: `${window.Famina.user.id}/${draft.id}/front.jpg`,
                            backPath: `${window.Famina.user.id}/${draft.id}/back.jpg`,
                            livenessPaths: paths,
                        },
                    });
                }
                stream?.getTracks().forEach(track => track.stop());
                cleanup.stream = null;
                const message = syncError || draft.localOnly
                    ? 'Your capture is complete. It will be prepared for manual review when the connection is restored.'
                    : response.provider_status === 'passed'
                    ? 'Live checks passed. Your submission is awaiting a reviewer decision.'
                    : response.message || 'Your documents were submitted for verification.';
                const checksPassed = !syncError && !draft.localOnly && response.provider_status === 'passed';
                notify(message, checksPassed ? 'success' : 'warning');
                parent.replaceChildren(
                    element('h3', translate('Verification submitted')),
                    statusBox(parent, message, checksPassed ? 'success' : 'warning'),
                );
            } catch (error) {
                if (submitButton) submitButton.disabled = false;
                viewStatus.className = 'fp-idv-status error';
                viewStatus.textContent = translate(error.message || 'Verification submission failed.');
                notify(error.message || 'Verification submission failed.');
            }
        }

        setStage('document');
        cleanup.disposed = false;
        cleanup.timer = null;
    }

    function renderReview(container) {
        const panel = element('section', null, 'fp-identity-review');
        panel.append(
            element('h2', translate('Identity verification review')),
            element('p', translate('Inspect private documents and provider checks before making a decision.')),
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
        const checkList = element('ul', null, 'fp-idv-checks');
        [
            ['Document', item.document_check_passed],
            ['Liveness', item.liveness_check_passed],
            ['Face match', item.face_match_passed],
        ].forEach(([label, passed]) => {
            const row = element('li', `${translate(label)}: ${translate(passed === true ? 'Passed' : passed === false ? 'Failed' : 'Not checked')}`);
            row.classList.toggle('error', passed === false);
            checkList.append(row);
        });
        card.append(checkList);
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
                    .forEach(([label, src]) => {
                        const figure = element('figure', null, 'fp-idv-preview');
                        const image = document.createElement('img');
                        image.src = src;
                        image.alt = translate(label);
                        image.referrerPolicy = 'no-referrer';
                        figure.append(image, element('figcaption', translate(label)));
                        images.append(figure);
                    });
                status.remove();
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
        approve.disabled = !(
            item.provider_status === 'passed' &&
            item.document_check_passed === true &&
            item.liveness_check_passed === true &&
            item.face_match_passed === true
        );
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
                approve.disabled = !(
                    item.provider_status === 'passed' &&
                    item.document_check_passed === true &&
                    item.liveness_check_passed === true &&
                    item.face_match_passed === true
                );
                notify(error.message || 'Review decision could not be saved.');
            }
        }
    }

    window.FaminaIdentityUI = {render, renderReview};
})();
