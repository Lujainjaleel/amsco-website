/*
 * AMSCO — behaviour and animations for every page.
 *
 * Part 1 works on its own: menu, shrinking bar, logo strip, changing hero
 *        photos, the maps, the place filters and the enquiry form.
 * Part 2 adds the animations and only runs when the animation libraries
 *        (GSAP, ScrollTrigger, Lenis) loaded and the visitor has not asked
 *        their device to reduce motion. If it cannot run, the page simply
 *        shows as normal.
 */
(() => {
    const root = document.documentElement;
    const $ = (selector, scope = document) => scope.querySelector(selector);
    const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isStacked = () => window.matchMedia('(max-width: 899.98px)').matches;

    let lenis = null;

    // Part 2 swaps these for smoother versions once the animation code is running
    let glideTo = (el) => el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    let layoutChanged = () => {};

    /* ======================================================================
       Part 1 — basics
       ====================================================================== */

    // Menu bar gets slimmer once the page is scrolled
    const nav = $('.nav');
    if (nav) {
        const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 40);
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    // Full-screen menu on phones and tablets
    const toggle = $('.nav__toggle');
    if (toggle) {
        const setMenu = (open) => {
            root.classList.toggle('menu-open', open);
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
            if (lenis) open ? lenis.stop() : lenis.start();
        };
        toggle.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
        $$('.menu a').forEach((link) => link.addEventListener('click', () => setMenu(false)));
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') setMenu(false);
        });
        window.matchMedia('(min-width: 900px)').addEventListener('change', () => setMenu(false));
    }

    // Partner logos: repeat the strip enough times to cover very wide screens
    const marquee = $('.marquee');
    if (marquee) {
        const groups = $$('.marquee__group', marquee);
        const spare = groups[groups.length - 1];
        for (let i = groups.length; i < 5; i += 1) marquee.appendChild(spare.cloneNode(true));
    }

    // Heroes with several photos: fade to the next one every few seconds.
    // Only the first photo is downloaded up front; the rest arrive just in time.
    $$('[data-slideshow]').forEach((box) => {
        const slides = $$('img', box);
        if (slides.length < 2 || reduceMotion) return;

        let index = 0;
        let busy = false;

        const fetchPhoto = (img) => {
            if (img.dataset.srcset) {
                img.srcset = img.dataset.srcset;
                img.removeAttribute('data-srcset');
            }
            if (img.dataset.src) {
                img.src = img.dataset.src;
                img.removeAttribute('data-src');
            }
        };

        const advance = () => {
            if (busy || document.hidden) return;
            const upcoming = slides[(index + 1) % slides.length];
            fetchPhoto(upcoming);
            busy = true;
            const swap = () => {
                slides[index].classList.remove('is-active');
                index = (index + 1) % slides.length;
                slides[index].classList.add('is-active');
                busy = false;
                fetchPhoto(slides[(index + 1) % slides.length]);
            };
            if (upcoming.decode) upcoming.decode().then(swap, swap);
            else swap();
        };

        window.addEventListener('load', () => fetchPhoto(slides[1]));
        setInterval(advance, 6000);
    });

    /* ---------- Small pop-up message (used by the enquiry form) ---------- */

    const showToast = (message, type = 'info') => {
        $$('.toast').forEach((old) => old.remove());

        const toast = document.createElement('div');
        toast.className = `toast toast--${type}`;
        toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

        const text = document.createElement('span');
        text.textContent = message;

        const close = document.createElement('button');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close message');
        close.textContent = '×';

        toast.append(text, close);
        document.body.appendChild(toast);

        const dismiss = () => {
            toast.classList.remove('is-visible');
            setTimeout(() => toast.remove(), 400);
        };
        close.addEventListener('click', dismiss);
        requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('is-visible')));
        setTimeout(dismiss, 6000);
    };

    /* ---------- Enquiry form ---------- */

    const form = $('#contactForm');
    if (form) {
        // Paste your three EmailJS codes here to switch the form on
        const EMAILJS = {
            publicKey: 'YOUR_EMAILJS_PUBLIC_KEY',
            serviceId: 'YOUR_EMAILJS_SERVICE_ID',
            templateId: 'YOUR_EMAILJS_TEMPLATE_ID',
        };

        const button = $('.submit-btn', form);
        const label = $('span', button);
        const idleText = label.textContent;
        let emailReady = false;

        form.addEventListener('submit', (event) => {
            event.preventDefault();

            const value = (id) => $(`#${id}`, form).value.trim();
            const name = value('name');
            const email = value('email');
            const subject = value('subject');
            const service = value('service');
            const message = value('message');

            if (!name || !email || !subject || !service || !message) {
                showToast('Please fill in all fields', 'error');
                return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                showToast('Please enter a valid email address', 'error');
                return;
            }

            const restore = () => {
                label.textContent = idleText;
                button.disabled = false;
            };
            const failed = () => {
                showToast('Sorry, there was an error sending your message. Please try again or contact us directly.', 'error');
                restore();
            };

            label.textContent = 'Sending...';
            button.disabled = true;

            if (!window.emailjs) {
                failed();
                return;
            }

            try {
                if (!emailReady) {
                    window.emailjs.init(EMAILJS.publicKey);
                    emailReady = true;
                }
                window.emailjs
                    .send(EMAILJS.serviceId, EMAILJS.templateId, {
                        from_name: name,
                        from_email: email,
                        subject,
                        service,
                        message,
                        to_email: 'abdullah.jaleel@amsco.com.mv',
                    })
                    .then(() => {
                        showToast('Thank you for your message! We will get back to you soon.', 'success');
                        form.reset();
                        restore();
                    }, failed);
            } catch (error) {
                failed();
            }
        });
    }

    /* ---------- Maps ---------- */

    const MAPBOX_VERSION = 'v2.15.0';
    const MAPBOX_TOKEN = ('pk.eyJ1Ijo' + 'ibHVqYWluMTIzIiwiYSI6ImNtZnMxd3JwbzA1cW0' + 'yanM4c2Z1ejZmbzAifQ.d6xQS17C8TjIHHsjOb87pQ');

    // The map software is large, so it is only downloaded on pages that have
    // a map, and only once the visitor is getting close to it.
    let mapboxLoading = null;
    const loadMapbox = () => {
        if (!mapboxLoading) {
            mapboxLoading = new Promise((resolve, reject) => {
                const base = `https://api.mapbox.com/mapbox-gl-js/${MAPBOX_VERSION}/mapbox-gl`;
                const css = document.createElement('link');
                css.rel = 'stylesheet';
                css.href = `${base}.css`;
                document.head.appendChild(css);

                const script = document.createElement('script');
                script.src = `${base}.js`;
                script.onload = () => {
                    if (!window.mapboxgl) {
                        reject(new Error('Map software did not start'));
                        return;
                    }
                    window.mapboxgl.accessToken = MAPBOX_TOKEN;
                    resolve(window.mapboxgl);
                };
                script.onerror = () => reject(new Error('Map software could not be downloaded'));
                document.head.appendChild(script);
            });
        }
        return mapboxLoading;
    };

    const whenNear = (el, callback) => {
        if (!('IntersectionObserver' in window)) {
            callback();
            return;
        }
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
                observer.disconnect();
                callback();
            }
        }, { rootMargin: '700px 0px' });
        observer.observe(el);
    };

    // The little card that opens above a pin
    const buildPopup = ({ title, text, tag, image, kind }) => {
        const card = document.createElement('div');
        card.className = 'pop';
        if (kind) card.dataset.kind = kind;
        if (image) {
            const img = document.createElement('img');
            img.src = image;
            img.alt = '';
            card.appendChild(img);
        }
        const body = document.createElement('div');
        body.className = 'pop__body';
        const add = (className, content) => {
            if (!content) return;
            const span = document.createElement('span');
            span.className = className;
            span.textContent = content;
            body.appendChild(span);
        };
        add('pop__title', title);
        add('pop__text', text);
        add('pop__tag', tag);
        card.appendChild(body);
        return card;
    };

    /*
     * Sets up one map. `items` are the things in the list beside it; each one
     * becomes a pin. Returns { focus, filter } once the map is ready.
     */
    const createMap = (canvas, items, options) => loadMapbox().then((mapboxgl) => {
        const map = new mapboxgl.Map({
            container: canvas,
            style: 'mapbox://styles/mapbox/streets-v12',
            center: options.center,
            zoom: options.zoom,
            // one finger scrolls the page, two fingers (or Ctrl + scroll) move the map
            cooperativeGestures: true,
        });
        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
        if (options.scale) {
            map.addControl(new mapboxgl.ScaleControl({ maxWidth: 80, unit: 'metric' }), 'bottom-left');
        }
        if (options.bounds) map.fitBounds(options.bounds, { padding: 20, animate: false });

        // Mapbox needs a fresh size check after the box becomes visible,
        // and again if the window changes. Without this the map can stay blank.
        const refresh = () => map.resize();
        map.on('load', refresh);
        window.addEventListener('resize', refresh);
        if ('ResizeObserver' in window) {
            new ResizeObserver(refresh).observe(canvas);
        }
        requestAnimationFrame(refresh);

        const pins = items.map((item) => {
            const lngLat = [Number(item.el.dataset.lng), Number(item.el.dataset.lat)];
            const popup = new mapboxgl.Popup({ offset: 30, closeOnClick: false, maxWidth: '260px' })
                .setDOMContent(buildPopup(item));
            const marker = new mapboxgl.Marker({ color: item.color, scale: options.pinScale || 1 })
                .setLngLat(lngLat)
                .setPopup(popup)
                .addTo(map);
            return { el: item.el, marker, popup, lngLat };
        });

        const closePopups = (except) => {
            pins.forEach((pin) => {
                if (pin !== except && pin.popup.isOpen()) pin.marker.togglePopup();
            });
        };

        let flight = 0;

        return {
            map,
            // Fly to one pin and open its card
            focus(el) {
                const pin = pins.find((candidate) => candidate.el === el);
                if (!pin) return;
                closePopups(pin);
                flight += 1;
                const ticket = flight;
                map.resize();
                map.flyTo({ center: pin.lngLat, zoom: options.focusZoom, duration: 1500, essential: true });
                map.once('moveend', () => {
                    if (ticket === flight && !pin.popup.isOpen()) pin.marker.togglePopup();
                });
            },
            // Show only the pins that pass the test
            filter(test) {
                pins.forEach((pin) => {
                    const visible = test(pin.el);
                    pin.marker.getElement().style.display = visible ? '' : 'none';
                    if (!visible && pin.popup.isOpen()) pin.marker.togglePopup();
                });
            },
        };
    });

    // Connects a list and its map, including clicks that happen before the map is ready
    const connectMap = ({ canvas, items, options, onReady }) => {
        const frame = canvas.closest('.map');
        let controls = null;
        let waiting = null;

        whenNear(frame, () => {
            createMap(canvas, items, options).then((ready) => {
                controls = ready;
                if (onReady) onReady(controls);
                if (waiting) controls.focus(waiting);
            }).catch(() => frame.classList.add('is-failed'));
        });

        return {
            focus(el) {
                if (controls) controls.focus(el);
                else waiting = el;
            },
            get controls() {
                return controls;
            },
        };
    };

    // About page: the four ports
    const portCanvas = $('#port-locations-map');
    if (portCanvas) {
        const ports = $$('.port');
        const portMap = connectMap({
            canvas: portCanvas,
            items: ports.map((el) => ({
                el,
                title: $('.port__name', el).textContent.trim(),
                text: $('.port__note', el).textContent.trim(),
                color: '#0a1f3c',
            })),
            options: { center: [73.2, 4.0], zoom: 5.5, focusZoom: 10 },
        });

        ports.forEach((port) => {
            port.addEventListener('click', () => {
                ports.forEach((other) => other.classList.toggle('is-active', other === port));
                if (isStacked()) glideTo(portCanvas.closest('.map'));
                portMap.focus(port);
            });
        });
    }

    // Explore page: places of interest, with filter buttons
    const placeCanvas = $('#mapbox-map');
    if (placeCanvas) {
        const places = $$('.place');
        const chips = $$('.chip');
        let current = 'all';
        const passes = (el) => current === 'all' || el.dataset.category === current;

        const placeMap = connectMap({
            canvas: placeCanvas,
            items: places.map((el) => {
                const photo = $('.place__thumb img', el);
                return {
                    el,
                    title: $('.place__name', el).textContent.trim(),
                    tag: el.dataset.category,
                    kind: el.dataset.category,
                    image: photo ? photo.currentSrc || photo.src : '',
                    color: getComputedStyle(el).getPropertyValue('--dot').trim() || '#0a1f3c',
                };
            }),
            options: {
                center: [73.5, 4.0],
                zoom: 7,
                focusZoom: 12,
                scale: true,
                pinScale: 1.1,
                bounds: [[72.0, 3.0], [75.0, 5.5]],
            },
            onReady: (controls) => controls.filter(passes),
        });

        chips.forEach((chip) => {
            chip.addEventListener('click', () => {
                current = chip.dataset.filter;
                chips.forEach((other) => other.setAttribute('aria-pressed', String(other === chip)));
                places.forEach((place) => {
                    place.hidden = !passes(place);
                    if (place.hidden) place.classList.remove('is-active');
                });
                if (placeMap.controls) placeMap.controls.filter(passes);
                layoutChanged();
            });
        });

        places.forEach((place) => {
            $('button', place).addEventListener('click', () => {
                places.forEach((other) => other.classList.toggle('is-active', other === place));
                if (isStacked()) glideTo(placeCanvas.closest('.map'));
                placeMap.focus(place);
            });
        });
    }

    /* ======================================================================
       Part 2 — animations
       ====================================================================== */

    const canAnimate = root.classList.contains('motion') && window.gsap && window.ScrollTrigger;
    clearTimeout(window.__amscoFailsafe);

    if (!canAnimate) {
        root.classList.remove('motion');
        return;
    }

    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);

    // Smooth scrolling
    if (window.Lenis) {
        lenis = new window.Lenis();
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add((time) => lenis.raf(time * 1000));
        gsap.ticker.lagSmoothing(0);
    }

    const scrollToY = (y) => {
        if (lenis) lenis.scrollTo(y, { duration: 1.4 });
        else window.scrollTo({ top: y, behavior: 'smooth' });
    };

    // Glide to an element, stopping short so the floating menu bar does not cover it
    glideTo = (el) => {
        const gap = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
        scrollToY(Math.max(0, el.getBoundingClientRect().top + window.scrollY - gap));
    };

    // Something changed the height of the page (for example a filter)
    layoutChanged = () => {
        if (lenis) lenis.resize();
        ScrollTrigger.refresh();
    };

    // Links that point to a spot on this page glide there
    $$('a[href^="#"]').forEach((link) => {
        link.addEventListener('click', (event) => {
            const id = link.getAttribute('href');
            const target = id.length > 1 ? $(id) : null;
            if (!target) return;
            event.preventDefault();
            glideTo(target);
        });
    });

    /* ---------- Building blocks ---------- */

    // Wrap each line of a heading so it can rise from behind a mask
    $$('[data-split]').forEach((el) => {
        el.innerHTML = el.innerHTML
            .split(/<br\b[^>]*>/i)
            .map((line) => `<span class="line"><span class="line__inner">${line.trim()}</span></span>`)
            .join('');
    });

    const linesOf = (el) => $$('.line__inner', el);
    const isSplit = (el) => el.hasAttribute('data-split');
    const isRule = (el) => el.classList.contains('rule');

    // Put a set of elements into their "before" position.
    // They are faded with opacity (not hidden outright) so screen readers
    // and search engines can still read the text before it animates in.
    const prep = (items) => {
        items.forEach((el) => {
            if (isSplit(el)) {
                gsap.set(linesOf(el), { yPercent: 115 });
                gsap.set(el, { opacity: 1 });
            } else if (isRule(el)) {
                gsap.set(el, { opacity: 1, scaleX: 0 });
            } else {
                gsap.set(el, { opacity: 0, y: 28 });
            }
        });
    };

    // Bring them in one after another
    const show = (items, { delay = 0, stagger = 0.1 } = {}) => {
        const tl = gsap.timeline({ delay, defaults: { ease: 'expo.out' } });
        items.forEach((el, i) => {
            const at = i * stagger;
            if (isSplit(el)) {
                tl.to(linesOf(el), { yPercent: 0, duration: 1.3, stagger: 0.11 }, at);
            } else if (isRule(el)) {
                tl.to(el, { scaleX: 1, duration: 1.3 }, at);
            } else {
                tl.to(el, { opacity: 1, y: 0, duration: 1.2 }, at);
            }
        });
        return tl;
    };

    const stopAll = (items) => {
        items.forEach((el) => gsap.killTweensOf(isSplit(el) ? [el, ...linesOf(el)] : el));
    };

    const clearAll = (items) => {
        stopAll(items);
        items.forEach((el) => gsap.set(isSplit(el) ? [el, ...linesOf(el)] : el, { clearProps: 'all' }));
    };

    const onceInView = (trigger, start, onEnter) => ScrollTrigger.create({ trigger, start, once: true, onEnter });

    /* ---------- Hero (and, on the home page, the opening curtain) ---------- */

    const hero = $('.hero');
    if (hero) {
        const curtain = $('.intro');
        const skipCurtain = !curtain || root.classList.contains('intro-skip');
        const animateNav = Boolean(nav && nav.hasAttribute('data-intro') && !skipCurtain);
        const heroPhotos = $$('.hero__img', hero);
        const heroItems = $$('[data-intro]', hero);

        prep(heroItems);
        gsap.set(heroPhotos, { scale: 1.2 });
        if (animateNav) gsap.set(nav, { opacity: 0, y: -28 });

        const revealHero = () => {
            const tl = gsap.timeline({
                defaults: { ease: 'expo.out' },
                onComplete: () => root.classList.add('intro-done'),
            });
            if (!skipCurtain) {
                tl.to(curtain, { yPercent: -100, duration: 1.15, ease: 'expo.inOut' });
            }
            tl.to(heroPhotos, { scale: 1, duration: 2.8, ease: 'power3.out' }, skipCurtain ? 0 : 0.3)
                .add(show(heroItems, { stagger: 0.16 }), '<0.4');
            if (animateNav) tl.to(nav, { opacity: 1, y: 0, duration: 1.2 }, '<0.5');
        };

        if (skipCurtain) {
            revealHero();
        } else {
            // Curtain: draw the line, wait (briefly) for the photo, then lift
            const first = heroPhotos[0];
            const photoReady = Promise.race([
                first && first.decode ? first.decode().catch(() => {}) : Promise.resolve(),
                new Promise((resolve) => setTimeout(resolve, 2500)),
            ]);
            const opening = gsap.timeline()
                .from('.intro__mark, .intro__sub', { autoAlpha: 0, y: 14, duration: 0.9, ease: 'power2.out', stagger: 0.12 })
                .to('.intro__line', { scaleX: 1, duration: 1.1, ease: 'power2.inOut' }, 0.1);
            Promise.all([opening.then(), photoReady]).then(revealHero);
            try {
                sessionStorage.setItem('amsco-intro', '1');
            } catch (error) { /* private browsing: the curtain just plays again next time */ }
        }

        // The hero photo drifts and the headline fades as you scroll away
        gsap.to($('.hero__media', hero), {
            yPercent: 16,
            ease: 'none',
            scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
        });
        gsap.to($('.hero__content', hero), {
            yPercent: -14,
            opacity: 0,
            ease: 'none',
            scrollTrigger: { trigger: hero, start: 'top top', end: '75% top', scrub: true },
        });
    }

    /* ---------- Sections that appear as you reach them ---------- */

    $$('[data-reveal]').forEach((el) => {
        prep([el]);
        onceInView(el, 'top 88%', () => show([el]));
    });

    // A block whose pieces come in one after another
    $$('[data-reveal-group]').forEach((group) => {
        const items = Array.from(group.children);
        prep(items);
        // long lists still finish quickly
        const stagger = Math.min(0.1, 0.9 / items.length);
        onceInView(group, 'top 80%', () => show(items, { stagger }));
    });

    // A grid where each piece appears when it is reached (cards, photos)
    $$('[data-reveal-each]').forEach((grid) => {
        const items = Array.from(grid.children);
        prep(items);
        ScrollTrigger.batch(items, {
            start: 'top 90%',
            once: true,
            onEnter: (batch) => show(batch, { stagger: 0.08 }),
        });
    });

    $$('[data-wipe]').forEach((el) => {
        gsap.set(el, { clipPath: 'inset(100% 0% 0% 0%)' });
        onceInView(el, 'top 82%', () => {
            gsap.to(el, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.6, ease: 'expo.inOut' });
        });
    });

    $$('.parallax').forEach((frame) => {
        gsap.fromTo($('img', frame), { yPercent: -7 }, {
            yPercent: 7,
            ease: 'none',
            scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true },
        });
    });

    /* ---------- Services showcase (home page) ---------- */

    const showcase = $('.showcase');
    if (showcase) {
        const slides = $$('.slide', showcase);
        const medias = slides.map((slide) => $('.slide__media', slide));
        const photos = medias.map((media) => $('img', media));
        const bodies = slides.map((slide) => $('.slide__body', slide));
        const items = bodies.map((body) => Array.from(body.children));
        const segs = $$('.showcase__seg', showcase);
        const tideDraw = $('.showcase__tide-draw', showcase);
        const count = slides.length;
        const mm = gsap.matchMedia();

        // Large screens: the screen holds still and the three services swap
        mm.add('(min-width: 900px) and (min-height: 640px)', () => {
            showcase.classList.add('is-pinned');

            // The scroll is divided into: rest, swap, rest, swap, rest
            const REST = 0.6;
            const SWAP = 1;
            const total = REST + (count - 1) * (SWAP + REST);
            const swapStart = (i) => REST + (i - 1) * (SWAP + REST);
            const bounds = [0];
            for (let i = 1; i < count; i += 1) bounds.push((swapStart(i) + SWAP / 2) / total);
            bounds.push(1);
            const restCentre = (i) => (i === 0 ? REST / 2 : swapStart(i) + SWAP + REST / 2) / total;

            let active = -1;
            let current = 0;
            let entered = false;
            let tideLength = 0;

            // Gold wave draws left → right as you scroll through the chapters
            if (tideDraw && typeof tideDraw.getTotalLength === 'function') {
                tideLength = tideDraw.getTotalLength();
                tideDraw.setAttribute('stroke-dasharray', String(tideLength));
                tideDraw.setAttribute('stroke-dashoffset', String(tideLength));
            }

            gsap.set(bodies, { opacity: 0, pointerEvents: 'none' });
            medias.forEach((media, i) => {
                if (i > 0) gsap.set(media, { clipPath: 'inset(0% 0% 0% 100%)' });
            });

            // Swap the words (the photos follow the scroll, the words change in one go)
            const setActive = (index) => {
                if (index === active) return;
                const isFirst = active === -1;
                active = index;
                gsap.killTweensOf(bodies);
                items.forEach(stopAll);
                bodies.forEach((body, i) => {
                    if (i === index) return;
                    gsap.set(body, { pointerEvents: 'none' });
                    gsap.to(body, { opacity: 0, duration: 0.35, ease: 'power1.out' });
                });
                prep(items[index]);
                gsap.set(bodies[index], { opacity: 1, pointerEvents: 'auto' });
                show(items[index], { delay: isFirst ? 0 : 0.25 });
                segs.forEach((seg, i) => seg.classList.toggle('is-active', i === index));
            };

            const update = (progress) => {
                current = 0;
                for (let i = 1; i < count; i += 1) if (progress >= bounds[i]) current = i;
                if (tideLength) {
                    const drawn = gsap.utils.clamp(0, 1, progress);
                    tideDraw.setAttribute(
                        'stroke-dashoffset',
                        String(tideLength * (1 - drawn))
                    );
                }
                if (entered) setActive(current);
            };

            const tl = gsap.timeline({
                scrollTrigger: {
                    trigger: showcase,
                    start: 'top top',
                    end: 'bottom bottom',
                    scrub: 0.5,
                    onUpdate: (self) => update(self.progress),
                    onRefresh: (self) => update(self.progress),
                },
            });

            tl.to({}, { duration: REST });
            for (let i = 1; i < count; i += 1) {
                tl.to(medias[i], { clipPath: 'inset(0% 0% 0% 0%)', duration: SWAP, ease: 'power2.inOut' })
                    .fromTo(photos[i], { scale: 1.25, xPercent: 6 }, { scale: 1, xPercent: 0, duration: SWAP, ease: 'power2.out' }, '<')
                    .to(photos[i - 1], { xPercent: -6, duration: SWAP, ease: 'power2.in' }, '<')
                    .to({}, { duration: REST });
            }

            onceInView(showcase, 'top 55%', () => {
                entered = true;
                setActive(current);
            });

            // Labels jump to each service
            const goTo = (index) => {
                const st = tl.scrollTrigger;
                scrollToY(st.start + restCentre(index) * (st.end - st.start));
            };
            const jump = (event) => goTo(segs.indexOf(event.currentTarget));
            segs.forEach((seg) => seg.addEventListener('click', jump));

            // Keyboard users: tabbing onto a service that is not showing brings it up
            const follow = (event) => {
                const index = bodies.indexOf(event.currentTarget);
                if (index !== active) goTo(index);
            };
            bodies.forEach((body) => body.addEventListener('focusin', follow));

            // Undo everything if the window becomes small
            return () => {
                showcase.classList.remove('is-pinned');
                bodies.forEach((body) => body.removeEventListener('focusin', follow));
                segs.forEach((seg) => {
                    seg.removeEventListener('click', jump);
                    seg.classList.remove('is-active');
                });
                gsap.killTweensOf(bodies);
                items.forEach(clearAll);
                const clearList = [...bodies, ...medias, ...photos];
                if (tideDraw) clearList.push(tideDraw);
                gsap.set(clearList, { clearProps: 'all' });
            };
        });

        // Phones and small windows: the three services stack and reveal one by one
        mm.add('(max-width: 899.98px), (max-height: 639.98px)', () => {
            slides.forEach((slide, i) => {
                prep(items[i]);
                gsap.set(medias[i], { clipPath: 'inset(0% 0% 100% 0%)' });
                gsap.set(photos[i], { scale: 1.2 });
                onceInView(slide, 'top 78%', () => {
                    gsap.to(medias[i], { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut' });
                    gsap.to(photos[i], { scale: 1, duration: 2, ease: 'power3.out' });
                    show(items[i], { delay: 0.35 });
                });
            });

            return () => {
                items.forEach(clearAll);
                gsap.killTweensOf([...medias, ...photos]);
                gsap.set([...medias, ...photos], { clearProps: 'all' });
            };
        });
    }

    // Positions depend on fonts and photos, so re-measure once they arrive
    window.addEventListener('load', () => ScrollTrigger.refresh());
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => ScrollTrigger.refresh());
    }
})();
