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
    const output = viewer.querySelector('output');
    const pointers = new Map();
    const maxScale = 10;
    const zoomStep = 1.25;
    const center = { x: 0, y: 0 };
    let scale = 1;
    let x = 0;
    let y = 0;

    function draw() {
        const ready = !image.hidden;
        const focused = document.activeElement;
        zoomIn.disabled = !ready || scale === maxScale;
        zoomOut.disabled = reset.disabled = !ready || scale === 1;
        if (viewer.open && [zoomIn, zoomOut, reset].includes(focused) && focused.disabled) {
            stage.focus();
        }
        const level = `${Math.round(scale * 100)}%`;
        if (output.value !== level) output.value = level;

        if (!viewer.open || !ready) return;

        const stageWidth = stage.clientWidth;
        const stageHeight = stage.clientHeight;
        const fit = Math.min(stageWidth / image.naturalWidth, stageHeight / image.naturalHeight, 1);
        const width = image.naturalWidth * fit * scale;
        const height = image.naturalHeight * fit * scale;
        const limitX = Math.max(0, (width - stageWidth) / 2);
        const limitY = Math.max(0, (height - stageHeight) / 2);

        x = Math.min(limitX, Math.max(-limitX, x));
        y = Math.min(limitY, Math.max(-limitY, y));
        image.style.width = `${width}px`;
        image.style.height = `${height}px`;
        image.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
        stage.classList.toggle('can-pan', limitX > 0 || limitY > 0);
    }

    function changeZoom(nextScale, from = center, to = from) {
        if (image.hidden) return;

        nextScale = Math.min(maxScale, Math.max(1, nextScale));
        const ratio = nextScale / scale;
        x = to.x - (from.x - x) * ratio;
        y = to.y - (from.y - y) * ratio;
        scale = nextScale;
        draw();
    }

    function resetZoom() {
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
        image.hidden = false;
        status.hidden = true;
        draw();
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
        stage.classList.remove('is-dragging', 'can-pan');
    });

    zoomIn.addEventListener('click', () => changeZoom(scale * zoomStep));
    zoomOut.addEventListener('click', () => changeZoom(scale / zoomStep));
    reset.addEventListener('click', resetZoom);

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
        if (image.hidden || event.ctrlKey || event.metaKey || event.altKey) return;

        switch (event.key) {
            case '+': case '=': changeZoom(scale * zoomStep); break;
            case '-': changeZoom(scale / zoomStep); break;
            case '0': resetZoom(); break;
            case 'ArrowLeft': x += 48; draw(); break;
            case 'ArrowRight': x -= 48; draw(); break;
            case 'ArrowUp': y += 48; draw(); break;
            case 'ArrowDown': y -= 48; draw(); break;
            default: return;
        }
        event.preventDefault();
    });

    new ResizeObserver(draw).observe(stage);
})();
