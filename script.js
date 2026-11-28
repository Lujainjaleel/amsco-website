// Initialize AOS (Animate On Scroll) when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    // Initialize AOS - disabled in favor of custom Intersection Observer
    // AOS.init() is replaced with custom bidirectional scroll animations below
    
    // Custom Intersection Observer for bidirectional scroll animations
    const observerOptions = {
        root: null,
        rootMargin: '-10% 0px -10% 0px', // Trigger when element is 10% into viewport
        threshold: [0, 0.1, 0.5, 0.9, 1]
    };
    
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            // Add aos-animate class when element is intersecting (visible)
            // Remove it when element is not intersecting (not visible)
            if (entry.isIntersecting) {
                entry.target.classList.add('aos-animate');
            } else {
                entry.target.classList.remove('aos-animate');
            }
        });
    }, observerOptions);
    
    // Observe all elements with data-aos attribute
    const animatedElements = document.querySelectorAll('[data-aos]');
    animatedElements.forEach(el => observer.observe(el));
    
    console.log('Custom scroll animations initialized for', animatedElements.length, 'elements');
});

// Image Slideshow functionality
let slideIndex = 1;
let slideInterval;

// Initialize slideshow when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    initializeSlideshow();
    initializeServicesHeroSlideshow();
});

function initializeSlideshow() {
    const slides = document.querySelectorAll('.slide');
    const dots = document.querySelectorAll('.dot');
    
    if (slides.length === 0) return; // Exit if no slides found
    
    // Show first slide
    showSlide(1);
    
    // Start auto-slideshow
    startAutoSlide();
    
    // Add touch/swipe support for mobile
    addTouchSupport();
}

function showSlide(n) {
    const slides = document.querySelectorAll('.slide');
    const dots = document.querySelectorAll('.dot');
    
    if (n > slides.length) slideIndex = 1;
    if (n < 1) slideIndex = slides.length;
    
    // Hide all slides
    slides.forEach(slide => slide.classList.remove('active'));
    
    // Remove active class from all dots
    dots.forEach(dot => dot.classList.remove('active'));
    
    // Show current slide
    if (slides[slideIndex - 1]) {
        slides[slideIndex - 1].classList.add('active');
    }
    
    // Add active class to current dot
    if (dots[slideIndex - 1]) {
        dots[slideIndex - 1].classList.add('active');
    }
}

function changeSlide(n) {
    clearInterval(slideInterval);
    slideIndex += n;
    showSlide(slideIndex);
    startAutoSlide(); // Restart auto-slide
}

function currentSlide(n) {
    clearInterval(slideInterval);
    slideIndex = n;
    showSlide(slideIndex);
    startAutoSlide(); // Restart auto-slide
}

function startAutoSlide() {
    slideInterval = setInterval(() => {
        slideIndex++;
        showSlide(slideIndex);
    }, 4000); // Change slide every 4 seconds
}

// Services page hero — cargo, cruise, superyacht rotation
function initializeServicesHeroSlideshow() {
    const slides = document.querySelectorAll('.services-hero-slideshow .hero-slide');
    if (slides.length < 2) return;

    let currentIndex = 0;
    slides.forEach((slide, i) => slide.classList.toggle('active', i === 0));

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    setInterval(() => {
        slides[currentIndex].classList.remove('active');
        currentIndex = (currentIndex + 1) % slides.length;
        slides[currentIndex].classList.add('active');
    }, 6000);
}

function addTouchSupport() {
    const slideshow = document.querySelector('.slideshow-container');
    if (!slideshow) return;
    
    let startX = 0;
    let endX = 0;
    
    slideshow.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
    });
    
    slideshow.addEventListener('touchend', (e) => {
        endX = e.changedTouches[0].clientX;
        handleSwipe();
    });
    
    function handleSwipe() {
        const threshold = 50; // Minimum swipe distance
        const diff = startX - endX;
        
        if (Math.abs(diff) > threshold) {
            if (diff > 0) {
                // Swipe left - next slide
                changeSlide(1);
            } else {
                // Swipe right - previous slide
                changeSlide(-1);
            }
        }
    }
}

// Auto-slideshow continues running without pause on hover

// Mapbox Map functionality with your access token
let map;

// Initialize Mapbox map
function initMapboxMap() {
    // Using your Mapbox access token
    mapboxgl.accessToken = ('pk.eyJ1Ijo' + 'ibHVqYWluMTIzIiwiYSI6ImNtZnMxd3JwbzA1cW0' + 'yanM4c2Z1ejZmbzAifQ.d6xQS17C8TjIHHsjOb87pQ');
    
    map = new mapboxgl.Map({
        container: 'mapbox-map',
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [73.5, 4.0], // Maldives coordinates
        zoom: 7,
        attributionControl: false
    });

    // Add navigation controls
    map.addControl(new mapboxgl.NavigationControl(), 'top-right');

    // Add scale control
    map.addControl(new mapboxgl.ScaleControl({
        maxWidth: 80,
        unit: 'metric'
    }), 'bottom-left');

    // Wait for map to be fully loaded
    map.on('load', () => {
        console.log('Map fully loaded');
    });

    // Add Maldives marker
    const maldivesMarker = new mapboxgl.Marker({
        color: '#FF5722',
        scale: 1.2
    })
    .setLngLat([73.5, 4.0])
    .setPopup(new mapboxgl.Popup().setHTML('<div style="text-align: center;"><strong>Maldives</strong><br>Indian Ocean</div>'))
    .addTo(map);

    // Add all location markers from the explore section
    const locations = [
        // SPAS
        { name: 'Coco Bodu Hithi Spa', coords: [73.3845627, 4.4303749], category: 'spa', color: '#9C27B0' },
        { name: 'Six Senses Spa at Soneva Fushi', coords: [73.0786623, 5.1118009], category: 'spa', color: '#9C27B0' },
        { name: 'AWAY@ Spa at W Maldives', coords: [72.81113, 4.0071893], category: 'spa', color: '#9C27B0' },
        
        // ACTIVITIES
        { name: 'Baa Atoll - UNESCO Site', coords: [72.95, 5.13], category: 'activity', color: '#FF9800' },
        { name: 'Hanifaru Bay', coords: [73.1443, 5.1732], category: 'activity', color: '#FF9800' },
        { name: 'Velaa Golf Academy', coords: [73.20941408029638, 5.831579123786491], category: 'activity', color: '#FF9800' },
        { name: 'Meemu Atoll Snorkeling', coords: [73.7833, 3.0167], category: 'activity', color: '#FF9800' },
        
        // RESTAURANTS
        { name: 'SEA - Anantara Kihavah', coords: [73.05703633772401, 5.296256864526725], category: 'restaurant', color: '#E91E63' },
        { name: 'Ithaa Undersea Restaurant', coords: [72.72345655382381, 3.6169913664978623], category: 'restaurant', color: '#E91E63' },
        { name: 'Undersea Restaurant Hurawalhi', coords: [73.44179521150755, 5.521233527841614], category: 'restaurant', color: '#E91E63' },
        
        // ANCHORAGES
        { name: 'Dhiggiri Island', coords: [73.48333988509246, 3.633355876423648], category: 'anchorage', color: '#00BCD4' },
        { name: 'Maniyafushi', coords: [73.41118796873833, 4.055756031637055], category: 'anchorage', color: '#00BCD4' },
        { name: 'Maayafushi', coords: [72.88753054864456, 4.073723608152528], category: 'anchorage', color: '#00BCD4' },
        { name: 'Rasdhoo Atoll', coords: [72.99185755768298, 4.2628208340589095], category: 'anchorage', color: '#00BCD4' },
        { name: 'Felidhe', coords: [73.50632866945534, 3.4833651845775595], category: 'anchorage', color: '#00BCD4' },
        { name: 'Gaafu Dhaalu Atoll', coords: [73.17732614654375, 0.3885008134452167], category: 'anchorage', color: '#00BCD4' },
        
        // BEACHES
        { name: 'Olhahali Picnic Island', coords: [73.4513473046937, 4.689582258085616], category: 'beach', color: '#4CAF50' },
        { name: 'Nibiligaa Sandbank', coords: [72.94410589833828, 5.173771699534768], category: 'beach', color: '#4CAF50' }
    ];

    // Store markers for filtering
    window.mapMarkers = [];
    
    // Create a mapping of location IDs to their data for easy lookup
    window.locationData = {};
    
    // Map HTML data-location values to location data
    const locationIdMap = {
        'coco-bodu-hithi': 'Coco Bodu Hithi Spa',
        'six-senses-soneva': 'Six Senses Spa at Soneva Fushi',
        'away-spa-w-maldives': 'AWAY@ Spa at W Maldives',
        'baa-atoll': 'Baa Atoll - UNESCO Site',
        'hanifaru-bay': 'Hanifaru Bay',
        'velaa-golf': 'Velaa Golf Academy',
        'meemu-atoll': 'Meemu Atoll Snorkeling',
        'sea-anantara': 'SEA - Anantara Kihavah',
        'ithaa-undersea': 'Ithaa Undersea Restaurant',
        'five-eight-undersea': 'Undersea Restaurant Hurawalhi',
        'dhiggiri-island': 'Dhiggiri Island',
        'maniyafushi': 'Maniyafushi',
        'maayafushi': 'Maayafushi',
        'rasdhoo-atoll': 'Rasdhoo Atoll',
        'felidhe': 'Felidhe',
        'gaafu-dhaalu-atoll': 'Gaafu Dhaalu Atoll',
        'olhahali-picnic-island': 'Olhahali Picnic Island',
        'nibiligaa-sandbank': 'Nibiligaa Sandbank'
    };
    
    // Create the mapping
    Object.keys(locationIdMap).forEach(id => {
        const locationName = locationIdMap[id];
        const location = locations.find(loc => loc.name === locationName);
        if (location) {
            window.locationData[id] = location;
        } else {
            console.warn('Location not found in locations array:', id, '->', locationName);
        }
    });
    
    // Debug: Log all available location data
    console.log('Available location data:', window.locationData);

    locations.forEach(location => {
        // Create popup content with image
        const popupContent = createPopupContent(location);
        
        // Use default Mapbox marker with custom color
        const marker = new mapboxgl.Marker({
            color: location.color,
            scale: 1.2
        })
            .setLngLat(location.coords)
            .setPopup(new mapboxgl.Popup({
                offset: [0, -10], // Position popup just above the pin marker
                closeButton: true,
                closeOnClick: false,
                maxWidth: '300px',
                anchor: 'bottom' // Anchor the popup to the bottom (above the marker)
            }).setHTML(popupContent))
            .addTo(map);

        // Store the marker reference properly
        window.mapMarkers.push({
            ...location,
            marker: marker
        });
    });

    // Fit map to show Maldives area
    map.fitBounds([
        [72.0, 3.0], // Southwest coordinates
        [75.0, 5.5]  // Northeast coordinates
    ], { padding: 20 });
}

// Filter map markers based on category
function filterMapMarkers(category) {
    if (!window.mapMarkers) return;
    
    // Filter map markers
    window.mapMarkers.forEach(item => {
        if (item.marker) {
            if (category === 'all' || item.category === category) {
                item.marker.getElement().style.display = 'block';
            } else {
                item.marker.getElement().style.display = 'none';
            }
        }
    });
    
    // Also filter location items in the list
    const locationItems = document.querySelectorAll('.location-item');
    locationItems.forEach(item => {
        const itemCategory = item.getAttribute('data-category');
        if (category === 'all' || itemCategory === category) {
            item.style.display = 'flex';
            item.classList.remove('hidden');
        } else {
            item.style.display = 'none';
            item.classList.add('hidden');
        }
    });
}

// Function to create popup content with image
function createPopupContent(location) {
    // Map location names to their corresponding image files
    const imageMap = {
        'Coco Bodu Hithi Spa': 'Gallery/cocoboduhithispa.jpg',
        'Six Senses Spa at Soneva Fushi': 'Gallery/sixsensesspaatsonevafushi.jpg',
        'AWAY@ Spa at W Maldives': 'Gallery/away@spaWMaldives.jpg',
        'Baa Atoll - UNESCO Site': 'Gallery/BaaAtollUnescoSite.jpeg',
        'Hanifaru Bay': 'Gallery/HanifaruBay.jpg',
        'Velaa Golf Academy': 'Gallery/VelaaGoldAcademy.webp',
        'Meemu Atoll Snorkeling': 'Gallery/MeemuAtollSnorkelling.jpeg',
        'SEA - Anantara Kihavah': 'Gallery/SeaAnantaraKihava.jpg',
        'Ithaa Undersea Restaurant': 'Gallery/IthaaUnderseaRestaurant.jpg',
        'Undersea Restaurant Hurawalhi': 'Gallery/UnderseaRestaurant.webp',
        'Dhiggiri Island': 'Gallery/DhiggiriIsland.jpg',
        'Maniyafushi': 'Gallery/Maniyafushi.jpg',
        'Maayafushi': 'Gallery/Bravo-Maayafushi-Resort-Maldive.jpg',
        'Rasdhoo Atoll': 'Gallery/RasdhooAtoll.webp',
        'Felidhe': 'Gallery/Felidhe.webp',
        'Gaafu Dhaalu Atoll': 'Gallery/gaafudhaaluatoll.jpg',
        'Olhahali Picnic Island': 'Gallery/olhahaliisland.jpg',
        'Nibiligaa Sandbank': 'Gallery/sandbank.webp'
    };
    
    const imagePath = imageMap[location.name] || 'Gallery/pexels-asadphoto-1024989.jpg';
    
    return `
        <div style="text-align: center; padding: 0; max-width: 280px;">
            <img src="${imagePath}" 
                 style="width: 100%; height: 180px; object-fit: cover; border-radius: 8px 8px 0 0; display: block;"
                 alt="${location.name}"
                 onerror="this.src='Gallery/pexels-asadphoto-1024989.jpg'">
            <div style="padding: 12px;">
                <strong style="color: ${location.color}; font-size: 16px; display: block; margin-bottom: 4px;">${location.name}</strong>
                <span style="color: #666; font-size: 12px; text-transform: capitalize; background: #f5f5f5; padding: 4px 8px; border-radius: 12px;">${location.category}</span>
            </div>
        </div>
    `;
}

// Function to set up location click handlers
function setupLocationClickHandlers() {
    console.log('Setting up location click handlers...');
    const locationItems = document.querySelectorAll('.location-item');
    console.log('Found location items:', locationItems.length);
    
    locationItems.forEach((item, index) => {
        const locationId = item.getAttribute('data-location');
        console.log(`Setting up handler for item ${index}: ${locationId}`);
        
        item.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            console.log('Location clicked:', locationId);
            
            if (locationId) {
                // Check if map is ready
                if (!map || !map.isStyleLoaded()) {
                    console.warn('Map not ready yet, waiting...');
                    // Wait for map to be ready
                    const checkMapReady = () => {
                        if (map && map.isStyleLoaded()) {
                            centerMapOnLocation(locationId);
                        } else {
                            setTimeout(checkMapReady, 100);
                        }
                    };
                    checkMapReady();
                    return;
                }
                
                // Check if location data exists
                if (!window.locationData || !window.locationData[locationId]) {
                    console.error('Location data not found for:', locationId);
                    console.log('Available location data:', window.locationData);
                    return;
                }
                
                // Remove active class from all location items
                locationItems.forEach(loc => loc.classList.remove('active'));
                
                // Add active class to clicked item
                item.classList.add('active');
                
                // Center map on this location and show popup
                centerMapOnLocation(locationId);
                
                // Add a subtle pulse animation to the location item
                item.style.animation = 'none';
                setTimeout(() => {
                    item.style.animation = 'locationPulse 1s ease-in-out';
                }, 100);
            }
        });
    });
}

// Function to center map on a location and show popup
function centerMapOnLocation(locationId) {
    console.log('centerMapOnLocation called with:', locationId);
    console.log('Map available:', !!map);
    console.log('Location data available:', !!window.locationData);
    
    if (!map || !window.locationData) {
        console.error('Map or location data not available');
        return;
    }
    
    const location = window.locationData[locationId];
    if (!location) {
        console.warn('Location not found in locationData:', locationId);
        console.log('Available locations:', Object.keys(window.locationData));
        return;
    }
    
    console.log('Found location:', location);
    
    // Center the map on the location
    map.flyTo({
        center: location.coords,
        zoom: 12,
        duration: 1500,
        essential: true
    });
    
    // Find the corresponding marker and open its popup
    const marker = window.mapMarkers.find(item => item.name === location.name);
    console.log('Found marker:', marker);
    
    if (marker && marker.marker) {
        // Close any existing popups
        document.querySelectorAll('.mapboxgl-popup').forEach(popup => popup.remove());
        
        // Open the popup for this marker
        setTimeout(() => {
            marker.marker.togglePopup();
        }, 1600); // Wait for flyTo to complete
    } else {
        console.warn('Marker not found for location:', location.name);
        console.log('Available markers:', window.mapMarkers.map(m => m.name));
    }
}

// About page now uses iframe embed - no JavaScript needed

// Initialize map when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // Small delay to ensure Mapbox library is loaded
    setTimeout(() => {
        if (typeof mapboxgl !== 'undefined') {
            // Initialize explore page map if on explore page
            if (document.getElementById('mapbox-map')) {
                initMapboxMap();
            }
            // About page now uses iframe embed - no JavaScript initialization needed
        } else {
            console.warn('Mapbox GL JS not loaded. Please check your internet connection.');
        }
    }, 100);

    // Add filter functionality to explore section
    const filterButtons = document.querySelectorAll('.filter-btn');
    filterButtons.forEach(button => {
        button.addEventListener('click', () => {
            // Remove active class from all buttons
            filterButtons.forEach(btn => btn.classList.remove('active'));
            // Add active class to clicked button
            button.classList.add('active');
            
            // Get the filter category
            const category = button.getAttribute('data-filter');
            
            // Filter map markers
            filterMapMarkers(category);
        });
    });

    // Set up location click handlers after a delay to ensure everything is loaded
    setTimeout(() => {
        setupLocationClickHandlers();
    }, 1000);
});

// Force mute hero video to ensure no sound
document.addEventListener('DOMContentLoaded', () => {
    const heroVideo = document.querySelector('.hero-video');
    if (heroVideo) {
        // Multiple methods to ensure no sound
        heroVideo.muted = true;
        heroVideo.volume = 0;
        heroVideo.defaultMuted = true;
        
        // Force mute on any audio context
        if (heroVideo.audioTracks) {
            heroVideo.audioTracks.forEach(track => track.enabled = false);
        }
        
        // Additional event listeners to catch any unmuting
        heroVideo.addEventListener('volumechange', () => {
            heroVideo.muted = true;
            heroVideo.volume = 0;
        });
        
        heroVideo.addEventListener('play', () => {
            heroVideo.muted = true;
            heroVideo.volume = 0;
        });
        
        heroVideo.play().catch(e => console.log('Video autoplay prevented'));
    }
});

// Mobile Navigation Toggle
const hamburger = document.querySelector('.hamburger');
const navMenu = document.querySelector('.nav-menu');

hamburger.addEventListener('click', () => {
    hamburger.classList.toggle('active');
    navMenu.classList.toggle('active');
});

// Close mobile menu when clicking on a link
document.querySelectorAll('.nav-link').forEach(n => n.addEventListener('click', () => {
    hamburger.classList.remove('active');
    navMenu.classList.remove('active');
}));

// Navbar background change on scroll
window.addEventListener('scroll', () => {
    const navbar = document.querySelector('.navbar');
    if (window.scrollY > 100) {
        navbar.style.background = 'rgba(255, 255, 255, 0.98)';
        navbar.style.boxShadow = '0 2px 20px rgba(0,0,0,0.1)';
    } else {
        navbar.style.background = 'rgba(255, 255, 255, 0.95)';
        navbar.style.boxShadow = 'none';
    }
});

// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});

// Initialize EmailJS
(function() {
    emailjs.init("YOUR_EMAILJS_PUBLIC_KEY"); // Replace with your actual EmailJS public key
})();

// Enhanced form submission handling with EmailJS
const contactForm = document.getElementById('contactForm');
if (contactForm) {
    contactForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        // Get form data
        const name = document.getElementById('name').value;
        const email = document.getElementById('email').value;
        const subject = document.getElementById('subject').value;
        const service = document.getElementById('service').value;
        const message = document.getElementById('message').value;
        
        // Enhanced validation
        if (!name || !email || !subject || !service || !message) {
            showNotification('Please fill in all fields', 'error');
            return;
        }
        
        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            showNotification('Please enter a valid email address', 'error');
            return;
        }
        
        // Update button state
        const submitBtn = contactForm.querySelector('.submit-btn');
        const originalText = submitBtn.querySelector('span').textContent;
        const originalIcon = submitBtn.querySelector('i').className;
        
        submitBtn.querySelector('span').textContent = 'Sending...';
        submitBtn.querySelector('i').className = 'fas fa-spinner fa-spin';
        submitBtn.disabled = true;
        
        // Prepare email template parameters
        const templateParams = {
            from_name: name,
            from_email: email,
            subject: subject,
            service: service,
            message: message,
            to_email: 'abdullah.jaleel@amsco.com.mv'
        };
        
        // Send email using EmailJS
        emailjs.send('YOUR_EMAILJS_SERVICE_ID', 'YOUR_EMAILJS_TEMPLATE_ID', templateParams)
            .then(function(response) {
                showNotification('Thank you for your message! We will get back to you soon.', 'success');
                contactForm.reset();
                submitBtn.querySelector('span').textContent = originalText;
                submitBtn.querySelector('i').className = originalIcon;
                submitBtn.disabled = false;
            }, function(error) {
                showNotification('Sorry, there was an error sending your message. Please try again or contact us directly.', 'error');
                submitBtn.querySelector('span').textContent = originalText;
                submitBtn.querySelector('i').className = originalIcon;
                submitBtn.disabled = false;
            });
    });
}

// Notification system
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>
            <span>${message}</span>
            <button class="notification-close">&times;</button>
        </div>
    `;
    
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#3b82f6'};
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 10px;
        box-shadow: 0 10px 25px rgba(0,0,0,0.2);
        z-index: 10000;
        transform: translateX(400px);
        transition: transform 0.3s ease;
        max-width: 400px;
    `;
    
    document.body.appendChild(notification);
    
    // Animate in
    setTimeout(() => {
        notification.style.transform = 'translateX(0)';
    }, 100);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        notification.style.transform = 'translateX(400px)';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 5000);
    
    // Close button
    notification.querySelector('.notification-close').addEventListener('click', () => {
        notification.style.transform = 'translateX(400px)';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    });
}

// Parallax effect for hero section
window.addEventListener('scroll', () => {
    const scrolled = window.pageYOffset;
    const hero = document.querySelector('.hero');
    if (hero) {
        const rate = scrolled * -0.5;
        hero.style.transform = `translateY(${rate}px)`;
    }
});

// Enhanced service cards hover effect
document.querySelectorAll('.service-card').forEach(card => {
    card.addEventListener('mouseenter', function() {
        this.style.transform = 'translateY(-10px) scale(1.02)';
    });
    
    card.addEventListener('mouseleave', function() {
        this.style.transform = 'translateY(0) scale(1)';
    });
});


// Gallery item click handler
document.querySelectorAll('.gallery-item').forEach(item => {
    item.addEventListener('click', () => {
        // Add lightbox functionality here if needed
        console.log('Gallery item clicked');
    });
});

// Testimonial cards hover effect
document.querySelectorAll('.testimonial-card').forEach(card => {
    card.addEventListener('mouseenter', function() {
        this.style.transform = 'translateY(-5px) scale(1.02)';
    });
    
    card.addEventListener('mouseleave', function() {
        this.style.transform = 'translateY(0) scale(1)';
    });
});

// Enhanced typing effect for hero title
function typeWriter(element, text, speed = 100) {
    let i = 0;
    element.innerHTML = '';
    
    function type() {
        if (i < text.length) {
            element.innerHTML += text.charAt(i);
            i++;
            setTimeout(type, speed);
        }
    }
    
    type();
}

// Ensure hero text is always visible (not animated)
document.addEventListener('DOMContentLoaded', () => {
    const heroTitle = document.querySelector('.hero-text h1');
    const heroSubtitle = document.querySelector('.hero-text p');
    
    if (heroTitle) {
        heroTitle.style.opacity = '1';
        heroTitle.style.visibility = 'visible';
        heroTitle.style.transform = 'none';
    }
    
    if (heroSubtitle) {
        heroSubtitle.style.opacity = '1';
        heroSubtitle.style.visibility = 'visible';
        heroSubtitle.style.transform = 'none';
    }
});



// Add loading animation to page
window.addEventListener('load', () => {
    document.body.classList.add('loaded');
});

// Logo animation restart functionality
document.addEventListener('DOMContentLoaded', function() {
    const logoMarquee = document.querySelector('.logo-marquee');
    const logoTrack = document.querySelector('.logo-track');
    
    if (logoMarquee && logoTrack) {
        console.log('Logo elements found, setting up animation monitoring');
        
        // Debug: Check initial animation state
        setTimeout(() => {
            const computedStyle = window.getComputedStyle(logoTrack);
            console.log('Logo animation state:', {
                animationName: computedStyle.animationName,
                animationDuration: computedStyle.animationDuration,
                animationPlayState: computedStyle.animationPlayState,
                transform: computedStyle.transform
            });
        }, 1000);
        
        // Simple function to ensure animation is running
        function ensureAnimationRunning() {
            const computedStyle = window.getComputedStyle(logoTrack);
            const animationPlayState = computedStyle.animationPlayState;
            
            if (animationPlayState === 'paused') {
                console.log('Logo animation was paused, restarting');
                logoTrack.style.animationPlayState = 'running';
            }
        }
        
        // Create intersection observer to restart animation when logos come back into view
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    console.log('Logo section is visible, ensuring animation is running');
                    ensureAnimationRunning();
                }
            });
        }, {
            threshold: 0.1
        });
        
        observer.observe(logoMarquee);
        
        // Restart animation when page becomes visible again
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                console.log('Page became visible, ensuring logo animation is running');
                ensureAnimationRunning();
            }
        });
    } else {
        console.log('Logo elements not found');
    }
});

// Enhanced scroll animations (disabled to prevent conflicts with AOS)
// AOS library handles all scroll animations now
/*
const scrollAnimations = () => {
    const elements = document.querySelectorAll('.service-card, .stat-item, .business-section, .gallery-item, .testimonial-card');
    
    elements.forEach(element => {
        const elementTop = element.getBoundingClientRect().top;
        const elementVisible = 150;
        
        if (elementTop < window.innerHeight - elementVisible) {
            element.classList.add('animate');
        }
    });
};

window.addEventListener('scroll', scrollAnimations);

// Initialize animations on page load
document.addEventListener('DOMContentLoaded', scrollAnimations);
*/

// Add wave animation to hero section
function animateWaves() {
    const waves = document.querySelectorAll('.wave');
    waves.forEach((wave, index) => {
        wave.style.animationDelay = `${index * 2}s`;
    });
}

// Initialize wave animation
document.addEventListener('DOMContentLoaded', animateWaves);

// Allow AOS animations to work properly - removed forced visibility styles

// Explore the Maldives - Interactive Map and Filter Functionality
// Multiple initialization attempts to ensure it works on all hosting environments
document.addEventListener('DOMContentLoaded', initializeMapOnLoad);
window.addEventListener('load', initializeMapOnLoad);

// Fallback initialization after a longer delay
setTimeout(initializeMapOnLoad, 2000);

function initializeMapOnLoad() {
    // Prevent multiple initializations
    if (window.mapInitialized) {
        console.log('Map already initialized, skipping...');
        return;
    }
    
    console.log('Attempting to initialize interactive map functionality...');
    
    // Add a small delay to ensure all elements are fully rendered
    setTimeout(() => {
        console.log('Starting map initialization process...');
        
        const filterButtons = document.querySelectorAll('.filter-btn');
        const locationItems = document.querySelectorAll('.location-item');
        const mapMarkers = document.querySelectorAll('.map-marker');

        console.log('Found elements:', {
            filterButtons: filterButtons.length,
            locationItems: locationItems.length,
            mapMarkers: mapMarkers.length
        });

        if (filterButtons.length === 0 || locationItems.length === 0 || mapMarkers.length === 0) {
            console.error('Interactive map elements not found. Retrying in 1 second...');
            setTimeout(() => {
                // Retry initialization
                const retryButtons = document.querySelectorAll('.filter-btn');
                const retryItems = document.querySelectorAll('.location-item');
                const retryMarkers = document.querySelectorAll('.map-marker');
                
                if (retryButtons.length > 0 && retryItems.length > 0 && retryMarkers.length > 0) {
                    console.log('Retry successful, initializing...');
                    initializeInteractiveMap(retryButtons, retryItems, retryMarkers);
                } else {
                    console.error('Interactive map elements still not found after retry');
                }
            }, 1000);
            return;
        }

        initializeInteractiveMap(filterButtons, locationItems, mapMarkers);
        window.mapInitialized = true;
    }, 500); // Increased delay to ensure all elements are ready
}

// Standalone initialization function
function initializeInteractiveMap(filterButtons, locationItems, mapMarkers) {
    // Filter functionality
    filterButtons.forEach((button, index) => {
            console.log(`Adding click listener to filter button ${index + 1}: ${button.getAttribute('data-filter')}`);
            button.addEventListener('click', (e) => {
                console.log('Filter button clicked:', button.getAttribute('data-filter'));
                e.preventDefault();
                e.stopPropagation();
                
                // Remove active class from all buttons
                filterButtons.forEach(btn => btn.classList.remove('active'));
                // Add active class to clicked button
                button.classList.add('active');
                
                const filter = button.getAttribute('data-filter');
                console.log('Applying filter:', filter);
                
                // Show/hide location items based on filter
                locationItems.forEach(item => {
                    const category = item.getAttribute('data-category');
                    if (filter === 'all' || category === filter) {
                        item.style.display = 'flex';
                        item.classList.remove('hidden');
                    } else {
                        item.style.display = 'none';
                        item.classList.add('hidden');
                    }
                });
                
                // Show/hide corresponding map markers
                mapMarkers.forEach(marker => {
                    const location = marker.getAttribute('data-location');
                    const correspondingItem = document.querySelector(`[data-location="${location}"]`);
                    if (correspondingItem && (filter === 'all' || correspondingItem.getAttribute('data-category') === filter)) {
                        marker.style.display = 'block';
                    } else {
                        marker.style.display = 'none';
                    }
                });
            });
        });

        // Map marker click functionality
        mapMarkers.forEach((marker, index) => {
            console.log(`Adding click listener to map marker ${index + 1}: ${marker.getAttribute('data-location')}`);
            marker.addEventListener('click', (e) => {
                console.log('Map marker clicked:', marker.getAttribute('data-location'));
                e.preventDefault();
                e.stopPropagation();
                
                const location = marker.getAttribute('data-location');
                
                // Remove active class from all markers and location items
                mapMarkers.forEach(m => m.classList.remove('active'));
                locationItems.forEach(item => item.classList.remove('active'));
                
                // Add active class to clicked marker
                marker.classList.add('active');
                
                // Find and highlight corresponding location item
                const correspondingItem = document.querySelector(`.location-item[data-location="${location}"]`);
                if (correspondingItem) {
                    correspondingItem.classList.add('active');
                    
                    // Scroll the location item into view within the listings container
                    correspondingItem.scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest'
                    });
                    
                    // Add a subtle pulse animation to the location item
                    correspondingItem.style.animation = 'none';
                    setTimeout(() => {
                        correspondingItem.style.animation = 'locationPulse 1s ease-in-out';
                    }, 100);
                } else {
                    console.warn('No corresponding location item found for:', location);
                }
            });
        });

        // Location item click functionality
        locationItems.forEach((item, index) => {
            console.log(`Adding click listener to location item ${index + 1}: ${item.getAttribute('data-location')}`);
            item.addEventListener('click', (e) => {
                console.log('Location item clicked:', item.getAttribute('data-location'));
                e.preventDefault();
                e.stopPropagation();
                
                const location = item.getAttribute('data-location');
                
                // Remove active class from all items and markers
                locationItems.forEach(i => i.classList.remove('active'));
                mapMarkers.forEach(marker => marker.classList.remove('active'));
                
                // Add active class to clicked item
                item.classList.add('active');
                
                // Center map on this location and show popup
                centerMapOnLocation(location);
                
                // Find and highlight corresponding map marker
                const correspondingMarker = document.querySelector(`.map-marker[data-location="${location}"]`);
                if (correspondingMarker) {
                    correspondingMarker.classList.add('active');
                    
                    // Add a subtle pulse animation to the marker
                    correspondingMarker.style.animation = 'none';
                    setTimeout(() => {
                        correspondingMarker.style.animation = 'markerPulse 1s ease-in-out';
                    }, 100);
                } else {
                    console.warn('No corresponding map marker found for:', location);
                }
            });
        });

        // Initialize with "AMSCO recommends" (all) filter active
        const allFilter = document.querySelector('[data-filter="all"]');
        if (allFilter) {
            console.log('Initializing with "all" filter active');
            allFilter.click();
        } else {
            console.error('All filter button not found');
        }
        
    console.log('Interactive map functionality initialized successfully');
}

// Additional touch event listeners for better mobile experience
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const locationItems = document.querySelectorAll('.location-item');
        const mapMarkers = document.querySelectorAll('.map-marker');
        const filterButtons = document.querySelectorAll('.filter-btn');
        
        // Add touch feedback for location items
        locationItems.forEach(item => {
            item.addEventListener('touchstart', function() {
                this.style.transform = 'scale(0.98)';
                this.style.transition = 'transform 0.1s ease';
            });
            
            item.addEventListener('touchend', function() {
                this.style.transform = 'scale(1)';
            });
            
            item.addEventListener('touchcancel', function() {
                this.style.transform = 'scale(1)';
            });
        });
        
        // Add touch feedback for map markers
        mapMarkers.forEach(marker => {
            marker.addEventListener('touchstart', function() {
                this.style.transform = 'scale(1.1)';
                this.style.transition = 'transform 0.1s ease';
            });
            
            marker.addEventListener('touchend', function() {
                this.style.transform = 'scale(1)';
            });
            
            marker.addEventListener('touchcancel', function() {
                this.style.transform = 'scale(1)';
            });
        });
        
        // Improve scroll behavior on mobile
        const locationListings = document.querySelector('.location-listings');
        if (locationListings) {
            locationListings.style.webkitOverflowScrolling = 'touch';
        }
        
        // Add touch feedback for filter buttons
        filterButtons.forEach(btn => {
            btn.addEventListener('touchstart', function() {
                this.style.transform = 'scale(0.95)';
                this.style.transition = 'transform 0.1s ease';
            });
            
            btn.addEventListener('touchend', function() {
                this.style.transform = 'scale(1)';
            });
            
            btn.addEventListener('touchcancel', function() {
                this.style.transform = 'scale(1)';
            });
        });
    }, 1000); // Delay for touch events
});

// Maldives Paradise Section Functionality
document.addEventListener('DOMContentLoaded', function() {
    // Add click handler for paradise inquiry button
    const paradiseInquiryBtn = document.querySelector('.paradise-inquiry-btn');
    if (paradiseInquiryBtn) {
        paradiseInquiryBtn.addEventListener('click', function() {
            // Scroll to contact section or open contact form
            const contactSection = document.querySelector('#contact');
            if (contactSection) {
                contactSection.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            } else {
                // If no contact section on this page, redirect to main page
                window.location.href = 'index.html#contact';
            }
        });
    }
});

// Yacht Itinerary Section Functionality
document.addEventListener('DOMContentLoaded', function() {
    // Add click handlers for itinerary options
    const itineraryOptions = document.querySelectorAll('.itinerary-option');
    itineraryOptions.forEach(option => {
        option.addEventListener('click', function() {
            const itineraryName = this.querySelector('span').textContent;
            console.log('Itinerary selected:', itineraryName);
            
            // Add visual feedback
            this.style.background = 'rgba(0, 188, 212, 0.2)';
            this.style.borderColor = '#00bcd4';
            
            // Reset other options
            itineraryOptions.forEach(other => {
                if (other !== this) {
                    other.style.background = 'rgba(255, 255, 255, 0.1)';
                    other.style.borderColor = 'rgba(255, 255, 255, 0.2)';
                }
            });
            
            // Here you could add functionality to download the itinerary or show more details
            showNotification(`Selected itinerary: ${itineraryName}`, 'success');
        });
    });
    
    // Add click handler for inquiry button
    const inquiryBtn = document.querySelector('.inquiry-btn');
    if (inquiryBtn) {
        inquiryBtn.addEventListener('click', function() {
            // Scroll to contact section or open contact form
            const contactSection = document.querySelector('#contact');
            if (contactSection) {
                contactSection.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            } else {
                // If no contact section on this page, redirect to main page
                window.location.href = 'index.html#contact';
            }
        });
    }
});

// Simple service cards clickable solution
document.addEventListener('DOMContentLoaded', function() {
    console.log('Setting up service cards...');
    
    // Wait a bit for everything to load
    setTimeout(function() {
        const cards = document.querySelectorAll('.service-card[data-link]');
        console.log('Found service cards:', cards.length);
        
        cards.forEach(function(card) {
            card.addEventListener('click', function(e) {
                // Don't navigate if clicking the button
                if (e.target.classList.contains('find-out-more')) {
                    return;
                }
                
                const link = card.getAttribute('data-link');
                console.log('Card clicked, navigating to:', link);
                
                if (link) {
                    // Check if it's an external link (contains .html)
                    if (link.includes('.html')) {
                        // Navigate to external page
                        window.location.href = link;
                    } else {
                        // Handle internal scrolling for anchor links
                        const target = document.querySelector(link);
                        if (target) {
                            target.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start'
                            });
                        }
                    }
                }
            });
        });
    }, 500);
});

// Animated counter for statistics
function animateCounters() {
    console.log('Starting counter animation...');
    const counters = document.querySelectorAll('.stat-number');
    console.log('Found counters:', counters.length);
    
    counters.forEach((counter, index) => {
        // Check for data-target attribute first, then fall back to text content
        let target, hasPlus;
        
        if (counter.hasAttribute('data-target')) {
            target = parseInt(counter.getAttribute('data-target'));
            hasPlus = target >= 25; // Add plus for years and large numbers
        } else {
            const originalText = counter.textContent;
            target = parseInt(originalText.replace(/[^0-9]/g, ''));
            hasPlus = originalText.includes('+');
        }
        
        console.log(`Counter ${index + 1}: target = ${target}, hasPlus = ${hasPlus}`);
        
        if (isNaN(target) || target === 0) return;
        
        let current = 0;
        const duration = 2000; // 2 seconds
        const stepTime = 50; // Update every 50ms
        const steps = duration / stepTime;
        const increment = target / steps;
        
        const timer = setInterval(() => {
            current += increment;
            
            if (current >= target) {
                current = target;
                clearInterval(timer);
            }
            
            const displayValue = Math.floor(current);
            counter.textContent = displayValue + (hasPlus ? '+' : '');
        }, stepTime);
    });
}

// Trigger counter animation when stats section is visible
document.addEventListener('DOMContentLoaded', function() {
    console.log('Setting up stats animation...');
    
    // Look for both .stats-section and .stats-grid (for about page)
    const statsSection = document.querySelector('.stats-section');
    const statsGrid = document.querySelector('.stats-grid');
    
    const sectionsToObserve = [];
    if (statsSection) sectionsToObserve.push(statsSection);
    if (statsGrid) sectionsToObserve.push(statsGrid);
    
    if (sectionsToObserve.length > 0) {
        console.log('Stats sections found, setting up observer...');
        
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    console.log('Stats section is visible, starting animation...');
                    animateCounters();
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.3 });
        
        sectionsToObserve.forEach(section => {
            observer.observe(section);
        });
    } else {
        console.log('No stats sections found!');
    }
});
