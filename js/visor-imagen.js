(() => {
    const viewer = document.getElementById('image-viewer');
    if (!viewer || typeof viewer.showModal !== 'function') return;

    const stage = viewer.querySelector('.image-viewer-stage');
    const image = stage.querySelector('img');
    const status = stage.querySelector('.image-viewer-status');
    const title = viewer.querySelector('h2');
    const original = viewer.querySelector('[data-image-original]');
    const zoomIn = viewer.querySelector('[data-image-zoom="in"]');
    const zoomOut = viewer.querySelector('[data-image-zoom="out"]');
    const reset = viewer.querySelector('[data-image-zoom="reset"]');
    const fitWidth = viewer.querySelector('[data-image-zoom="width"]');
    const output = viewer.querySelector('output');
    const slider = viewer.querySelector('input[type="range"]');
    const mapToggle = viewer.querySelector('[data-image-map-toggle]');
    const map = viewer.querySelector('.image-viewer-map');
    const thumbnail = map.querySelector('canvas');
    const mapFrame = map.querySelector('.image-viewer-map-frame');
    const layout = viewer.querySelector('.image-viewer-layout');
    const fullscreen = viewer.querySelector('[data-image-fullscreen]');
    const fullscreenLabel = fullscreen.querySelector('.image-viewer-fullscreen-label');
    const pointers = new Map();
    const zoomStep = 1.25;
    const center = { x: 0, y: 0 };
    let geometry = null;
    let mapVisible = false;
    let mapPointer = null;
    let widthMode = false;
    let scale = 1;
    let x = 0;
    let y = 0;

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function measure() {
        if (image.hidden || !viewer.open || !stage.clientWidth || !stage.clientHeight) return;

        const stageWidth = stage.clientWidth;
        const stageHeight = stage.clientHeight;
        const fit = Math.min(stageWidth / image.naturalWidth, stageHeight / image.naturalHeight);
        const widthScale = (stageWidth / image.naturalWidth) / fit;
        // Aun una infografía muy alta puede ajustarse al ancho y ampliarse más.
        const maxScale = Math.max(10, widthScale * 2, 2 / fit);
        const nextScale = widthMode ? widthScale : Math.min(scale, maxScale);
        if (geometry) {
            const ratio = (fit * nextScale) / (geometry.fit * scale);
            x *= ratio;
            y *= ratio;
        }
        geometry = { stageWidth, stageHeight, fit, widthScale, maxScale };
        scale = nextScale;
        draw();
    }

    function draw() {
        const ready = Boolean(geometry) && !image.hidden;
        const focused = document.activeElement;
        zoomIn.disabled = !ready || scale === geometry.maxScale;
        zoomOut.disabled = reset.disabled = !ready || scale === 1;
        slider.disabled = fitWidth.disabled = !ready;
        const percentage = ready ? Math.max(1, Math.round(geometry.fit * scale * 100)) : null;
        const level = ready ? `${percentage}%` : '—';
        if (output.value !== level) output.value = level;

        if (!viewer.open || !ready) {
            map.hidden = mapToggle.disabled = true;
            mapToggle.setAttribute('aria-expanded', 'false');
            return;
        }

        const { stageWidth, stageHeight, fit, maxScale } = geometry;
        const width = image.naturalWidth * fit * scale;
        const height = image.naturalHeight * fit * scale;
        const limitX = Math.max(0, (width - stageWidth) / 2);
        const limitY = Math.max(0, (height - stageHeight) / 2);
        const canPan = limitX > .5 || limitY > .5;

        x = clamp(x, -limitX, limitX);
        y = clamp(y, -limitY, limitY);
        image.style.width = `${width}px`;
        image.style.height = `${height}px`;
        image.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
        stage.classList.toggle('can-pan', canPan);

        const progress = 100 * Math.log(scale) / Math.log(maxScale);
        slider.value = progress;
        slider.style.setProperty('--zoom-progress', `${progress}%`);
        slider.setAttribute('aria-valuetext', `${percentage} % del tamaño original`);

        map.hidden = !canPan || !mapVisible;
        mapToggle.disabled = !canPan;
        mapToggle.setAttribute('aria-expanded', String(!map.hidden));
        if (!map.hidden) {
            mapFrame.style.left = `${100 * Math.max(0, (width - stageWidth) / 2 - x) / width}%`;
            mapFrame.style.top = `${100 * Math.max(0, (height - stageHeight) / 2 - y) / height}%`;
            mapFrame.style.width = `${100 * Math.min(1, stageWidth / width)}%`;
            mapFrame.style.height = `${100 * Math.min(1, stageHeight / height)}%`;
        }

        if ((focused === map && map.hidden) || ([zoomIn, zoomOut, reset, mapToggle].includes(focused) && focused.disabled)) {
            stage.focus();
        }
    }

    function changeZoom(nextScale, from = center, to = from) {
        if (!geometry) return;

        nextScale = clamp(nextScale, 1, geometry.maxScale);
        const ratio = nextScale / scale;
        x = to.x - (from.x - x) * ratio;
        y = to.y - (from.y - y) * ratio;
        scale = nextScale;
        widthMode = false;
        draw();
    }

    function resetZoom() {
        widthMode = false;
        scale = 1;
        x = y = 0;
        draw();
    }

    function stagePoint(clientX, clientY) {
        const rect = stage.getBoundingClientRect();
        return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
    }

    image.addEventListener('load', () => {
        if (!viewer.open) return;
        const reduction = 240 / Math.max(image.naturalWidth, image.naturalHeight);
        thumbnail.width = Math.max(1, Math.round(image.naturalWidth * reduction));
        thumbnail.height = Math.max(1, Math.round(image.naturalHeight * reduction));
        thumbnail.getContext('2d')?.drawImage(image, 0, 0, thumbnail.width, thumbnail.height);
        image.hidden = false;
        status.hidden = true;
        measure();
    });

    image.addEventListener('error', () => {
        if (!viewer.open) return;
        image.hidden = true;
        status.hidden = false;
        status.textContent = 'No se pudo mostrar la imagen. Puedes intentar abrir el original.';
        draw();
    });

    document.addEventListener('click', event => {
        const link = event.target.closest('a[data-image-preview]');
        if (!link || event.defaultPrevented || event.button !== 0 ||
            event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if (!/^(https?:|file:)$/.test(link.protocol)) return;

        event.preventDefault();
        title.textContent = link.dataset.imagePreview;
        image.alt = link.dataset.imagePreview;
        original.href = link.href;
        image.hidden = true;
        geometry = null;
        mapVisible = window.matchMedia('(min-width: 700px) and (min-height: 450px)').matches;
        pointers.clear();
        stage.classList.remove('is-dragging', 'can-pan');
        status.hidden = false;
        status.textContent = 'Cargando imagen…';
        viewer.showModal();
        resetZoom();
        image.src = link.href;
    });

    viewer.querySelector('[data-image-close]').addEventListener('click', () => viewer.close());
    viewer.addEventListener('close', () => {
        if (viewer.open) return;
        image.hidden = true;
        image.removeAttribute('src');
        pointers.clear();
        mapPointer = null;
        stage.classList.remove('is-dragging', 'can-pan');
        viewer.classList.remove('is-expanded');
        if (document.fullscreenElement === layout) document.exitFullscreen().catch(() => {});
        updateFullscreenButton();
    });

    zoomIn.addEventListener('click', () => changeZoom(scale * zoomStep));
    zoomOut.addEventListener('click', () => changeZoom(scale / zoomStep));
    reset.addEventListener('click', resetZoom);
    fitWidth.addEventListener('click', () => {
        const wasOverview = scale === 1;
        changeZoom(geometry.widthScale);
        widthMode = true;
        if (wasOverview) {
            y = image.naturalHeight * geometry.fit * scale / 2;
            draw();
        }
    });
    slider.addEventListener('input', () => changeZoom(geometry.maxScale ** (slider.valueAsNumber / 100)));

    mapToggle.addEventListener('click', () => {
        mapVisible = !mapVisible;
        draw();
    });

    function jumpFromMap(event) {
        const rect = thumbnail.getBoundingClientRect();
        const column = clamp((event.clientX - rect.left) / rect.width, 0, 1);
        const row = clamp((event.clientY - rect.top) / rect.height, 0, 1);
        x = (.5 - column) * image.naturalWidth * geometry.fit * scale;
        y = (.5 - row) * image.naturalHeight * geometry.fit * scale;
        draw();
    }

    map.addEventListener('pointerdown', event => {
        if (event.button !== 0 || mapPointer !== null) return;
        mapPointer = event.pointerId;
        map.setPointerCapture(mapPointer);
        jumpFromMap(event);
    });
    map.addEventListener('pointermove', event => {
        if (event.pointerId === mapPointer && !map.hidden) jumpFromMap(event);
    });
    map.addEventListener('lostpointercapture', () => { mapPointer = null; });
    map.addEventListener('click', event => {
        if (event.detail !== 0) return;
        x = y = 0;
        draw();
    });

    function updateFullscreenButton() {
        const active = document.fullscreenElement === layout || viewer.classList.contains('is-expanded');
        const label = active ? 'Salir de pantalla completa' : 'Pantalla completa';
        fullscreenLabel.textContent = label;
        fullscreen.title = label;
        fullscreen.setAttribute('aria-label', label);
    }

    fullscreen.addEventListener('click', async () => {
        if (document.fullscreenElement === layout) {
            await document.exitFullscreen().catch(() => {});
        } else if (viewer.classList.contains('is-expanded')) {
            viewer.classList.remove('is-expanded');
        } else {
            try {
                await layout.requestFullscreen();
            } catch {
                if (viewer.open) viewer.classList.add('is-expanded');
            }
        }
        updateFullscreenButton();
    });
    document.addEventListener('fullscreenchange', updateFullscreenButton);
    viewer.addEventListener('cancel', event => {
        if (!viewer.classList.contains('is-expanded')) return;
        event.preventDefault();
        viewer.classList.remove('is-expanded');
        updateFullscreenButton();
    });

    stage.addEventListener('wheel', event => {
        if (image.hidden || !event.deltaY) return;
        event.preventDefault();
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
        const step = Math.min(.35, Math.max(-.35, -event.deltaY * unit * .003));
        changeZoom(scale * Math.exp(step), stagePoint(event.clientX, event.clientY));
    }, { passive: false });

    stage.addEventListener('pointerdown', event => {
        if (image.hidden || event.button !== 0 || pointers.size >= 2) return;
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        stage.setPointerCapture(event.pointerId);
        stage.classList.add('is-dragging');
    });

    stage.addEventListener('pointermove', event => {
        if (!pointers.has(event.pointerId)) return;

        const previous = pointers.get(event.pointerId);
        const current = { x: event.clientX, y: event.clientY };
        pointers.set(event.pointerId, current);

        if (pointers.size === 1) {
            x += current.x - previous.x;
            y += current.y - previous.y;
            draw();
            return;
        }

        const [, fixed] = [...pointers].find(([id]) => id !== event.pointerId);
        const before = Math.hypot(previous.x - fixed.x, previous.y - fixed.y);
        const after = Math.hypot(current.x - fixed.x, current.y - fixed.y);
        if (before < 1) return;

        const from = stagePoint((previous.x + fixed.x) / 2, (previous.y + fixed.y) / 2);
        const to = stagePoint((current.x + fixed.x) / 2, (current.y + fixed.y) / 2);
        changeZoom(scale * after / before, from, to);
    });

    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        stage.addEventListener(eventName, event => {
            pointers.delete(event.pointerId);
            if (!pointers.size) stage.classList.remove('is-dragging');
        });
    }

    viewer.addEventListener('keydown', event => {
        if (!geometry || event.target === slider || event.ctrlKey || event.metaKey || event.altKey) return;

        switch (event.key) {
            case '+': case '=': changeZoom(scale * zoomStep); break;
            case '-': changeZoom(scale / zoomStep); break;
            case '0': resetZoom(); break;
            case 'ArrowLeft': x += 48; draw(); break;
            case 'ArrowRight': x -= 48; draw(); break;
            case 'ArrowUp': y += 48; draw(); break;
            case 'ArrowDown': y -= 48; draw(); break;
            case 'PageUp': y += geometry.stageHeight * .85; draw(); break;
            case 'PageDown': y -= geometry.stageHeight * .85; draw(); break;
            case 'Home': y = image.naturalHeight * geometry.fit * scale / 2; draw(); break;
            case 'End': y = -image.naturalHeight * geometry.fit * scale / 2; draw(); break;
            default: return;
        }
        event.preventDefault();
    });

    new ResizeObserver(measure).observe(stage);
})();
