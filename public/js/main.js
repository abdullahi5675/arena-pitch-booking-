// Global State Management & Multi-Role Navigation Router

const state = {
    user: null,
    token: null,
    pricing: []
};

// Initialize Application
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Restore persistent authentication state
    const savedUser = localStorage.getItem('user');
    const savedToken = localStorage.getItem('token');

    if (savedUser && savedToken) {
        try {
            state.user = JSON.parse(savedUser);
            state.token = savedToken;
        } catch (e) {
            localStorage.removeItem('user');
            localStorage.removeItem('token');
        }
    }

    // 2. Fetch active dynamic pricing (only if created by management)
    await fetchPricingData();

    // 3. Render Navbar according to current role
    updateAuthUI();

    // 4. Load initial view based on role
    routeInitialView();
});

/**
 * Fetch dynamic category rates from backend
 */
async function fetchPricingData() {
    try {
        const res = await fetch('/api/pricing');
        const data = await res.json();
        if (data.success && data.data) {
            state.pricing = data.data;
        }
    } catch (err) {
        console.warn('Pricing fetch notice:', err);
    }
}

/**
 * Routes user to their appropriate landing view
 */
function routeInitialView() {
    if (!state.user) {
        loadHomePage();
    } else if (state.user.role === 'owner' || state.user.is_admin) {
        loadOwnerDashboard();
    } else if (state.user.role === 'manager') {
        loadManagerDashboard();
    } else {
        loadBookingPage();
    }
}

/**
 * Dynamically updates Navbar based on exact user role
 */
function updateAuthUI() {
    const navContainer = document.getElementById('navLinksContainer');
    if (!navContainer) return;

    if (!state.user) {
        // GUEST (Not Logged In)
        navContainer.innerHTML = `
            <li class="nav-item">
                <a class="nav-link" href="#" id="navHome"><i class="bi bi-house-door me-1"></i> Home</a>
            </li>
            <li class="nav-item ms-lg-2">
                <a class="btn btn-outline-light btn-sm px-3" href="#" id="navLogin"><i class="bi bi-box-arrow-in-right me-1"></i> Sign In</a>
            </li>
            <li class="nav-item ms-lg-1">
                <a class="btn btn-success btn-sm px-3 fw-bold" href="#" id="navRegister"><i class="bi bi-person-plus me-1"></i> Register</a>
            </li>
        `;

        document.getElementById('navHome')?.addEventListener('click', (e) => { e.preventDefault(); loadHomePage(); });
        document.getElementById('navLogin')?.addEventListener('click', (e) => { e.preventDefault(); loadLoginPage(); });
        document.getElementById('navRegister')?.addEventListener('click', (e) => { e.preventDefault(); loadRegisterPage(); });

    } else if (state.user.role === 'owner' || state.user.is_admin) {
        // PITCH OWNER / EXECUTIVE SUITE
        navContainer.innerHTML = `
            <li class="nav-item">
                <a class="nav-link text-white fw-bold" href="#" id="navOwnerDash"><i class="bi bi-speedometer2 me-1"></i> Executive Suite</a>
            </li>
            <li class="nav-item">
                <a class="nav-link" href="#" id="navOwnerRemittance"><i class="bi bi-cash-stack me-1"></i> Gate Takings</a>
            </li>
            <li class="nav-item">
                <a class="nav-link" href="#" id="navOwnerPricing"><i class="bi bi-sliders me-1"></i> Pricing Matrix</a>
            </li>
            <li class="nav-item">
                <a class="nav-link" href="#" id="navOwnerBookings"><i class="bi bi-journal-text me-1"></i> Audit Log</a>
            </li>
            <li class="nav-item ms-lg-2">
                <span class="badge bg-dark border border-secondary text-light py-2 px-3">
                    <i class="bi bi-shield-lock me-1 text-success"></i> ${state.user.username}
                </span>
            </li>
            <li class="nav-item ms-lg-1">
                <button class="btn btn-outline-light btn-sm" id="navLogout"><i class="bi bi-box-arrow-right"></i> Logout</button>
            </li>
        `;

        document.getElementById('navOwnerDash')?.addEventListener('click', (e) => { e.preventDefault(); loadOwnerDashboard(); });
        document.getElementById('navOwnerRemittance')?.addEventListener('click', (e) => { e.preventDefault(); loadOwnerRemittanceView(); });
        document.getElementById('navOwnerPricing')?.addEventListener('click', (e) => { e.preventDefault(); loadOwnerPricingView(); });
        document.getElementById('navOwnerBookings')?.addEventListener('click', (e) => { e.preventDefault(); loadOwnerAuditLogView(); });
        document.getElementById('navLogout')?.addEventListener('click', handleLogout);

    } else if (state.user.role === 'manager') {
        // FACILITY MANAGER CONSOLE
        navContainer.innerHTML = `
            <li class="nav-item">
                <a class="nav-link text-white fw-bold" href="#" id="navMgrDash"><i class="bi bi-grid-fill me-1"></i> Manager Console</a>
            </li>
            <li class="nav-item">
                <a class="nav-link" href="#" id="navMgrQueue"><i class="bi bi-hourglass-split me-1"></i> Approval Queue</a>
            </li>
            <li class="nav-item">
                <a class="nav-link" href="#" id="navMgrPricing"><i class="bi bi-tag-fill me-1"></i> Set Pricing</a>
            </li>
            <li class="nav-item">
                <a class="nav-link text-success fw-bold" href="#" id="navMgrScanner"><i class="bi bi-qr-code-scan me-1"></i> Gate Scanner</a>
            </li>
            <li class="nav-item ms-lg-2">
                <span class="badge bg-dark border border-secondary text-light py-2 px-3">
                    <i class="bi bi-person-gear me-1 text-info"></i> ${state.user.username}
                </span>
            </li>
            <li class="nav-item ms-lg-1">
                <button class="btn btn-outline-light btn-sm" id="navLogout"><i class="bi bi-box-arrow-right"></i> Logout</button>
            </li>
        `;

        document.getElementById('navMgrDash')?.addEventListener('click', (e) => { e.preventDefault(); loadManagerDashboard(); });
        document.getElementById('navMgrQueue')?.addEventListener('click', (e) => { e.preventDefault(); loadManagerQueueView(); });
        document.getElementById('navMgrPricing')?.addEventListener('click', (e) => { e.preventDefault(); loadManagerPricingView(); });
        document.getElementById('navMgrScanner')?.addEventListener('click', (e) => { e.preventDefault(); loadGateScannerView(); });
        document.getElementById('navLogout')?.addEventListener('click', handleLogout);

    } else {
        // CUSTOMER / APPLICANT / PLAYER
        navContainer.innerHTML = `
            <li class="nav-item">
                <a class="nav-link" href="#" id="navHome"><i class="bi bi-house-door me-1"></i> Home</a>
            </li>
            <li class="nav-item">
                <a class="nav-link text-white fw-bold" href="#" id="navBookPitch"><i class="bi bi-calendar-plus me-1"></i> Book Slot</a>
            </li>
            <li class="nav-item">
                <a class="nav-link" href="#" id="navMyPasses"><i class="bi bi-ticket-perforated me-1"></i> My Bookings & Passes</a>
            </li>
            <li class="nav-item ms-lg-2">
                <span class="badge bg-dark border border-secondary text-light py-2 px-3">
                    <i class="bi bi-person me-1 text-success"></i> ${state.user.username}
                </span>
            </li>
            <li class="nav-item ms-lg-1">
                <button class="btn btn-outline-light btn-sm" id="navLogout"><i class="bi bi-box-arrow-right"></i> Logout</button>
            </li>
        `;

        document.getElementById('navHome')?.addEventListener('click', (e) => { e.preventDefault(); loadHomePage(); });
        document.getElementById('navBookPitch')?.addEventListener('click', (e) => { e.preventDefault(); loadBookingPage(); });
        document.getElementById('navMyPasses')?.addEventListener('click', (e) => { e.preventDefault(); loadCaptainTrackingPage(); });
        document.getElementById('navLogout')?.addEventListener('click', handleLogout);
    }

    // Brand link routing
    document.getElementById('brandLink')?.addEventListener('click', (e) => {
        e.preventDefault();
        routeInitialView();
    });
}

/**
 * Logs out user and resets UI
 */
function handleLogout(e) {
    if (e) e.preventDefault();
    state.user = null;
    state.token = null;
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    updateAuthUI();
    loadHomePage();
}

/**
 * Universal Section Renderer
 */
function showSection(htmlContent) {
    const main = document.getElementById('mainContent');
    if (main) {
        main.innerHTML = `<div class="container py-3">${htmlContent}</div>`;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

/**
 * Homepage for Guests & Public Visitors
 */
function loadHomePage() {
    let heroActionHtml = '';

    if (!state.user) {
        heroActionHtml = `
            <div class="d-flex flex-wrap gap-3 mt-4">
                <button class="btn btn-success btn-lg fw-bold px-4" id="heroRegisterBtn">
                    <i class="bi bi-person-plus me-2"></i>Create Account
                </button>
                <button class="btn btn-outline-light btn-lg px-4" id="heroLoginBtn">
                    <i class="bi bi-box-arrow-in-right me-2"></i>Sign In
                </button>
            </div>
        `;
    } else if (state.user.role === 'owner' || state.user.is_admin) {
        heroActionHtml = `
            <div class="d-flex flex-wrap gap-3 mt-4">
                <button class="btn btn-success btn-lg fw-bold px-4" id="heroOwnerBtn">
                    <i class="bi bi-speedometer2 me-2"></i>Open Executive Suite
                </button>
            </div>
        `;
    } else if (state.user.role === 'manager') {
        heroActionHtml = `
            <div class="d-flex flex-wrap gap-3 mt-4">
                <button class="btn btn-success btn-lg fw-bold px-4" id="heroManagerBtn">
                    <i class="bi bi-grid-fill me-2"></i>Open Manager Console
                </button>
            </div>
        `;
    } else {
        heroActionHtml = `
            <div class="d-flex flex-wrap gap-3 mt-4">
                <button class="btn btn-success btn-lg fw-bold px-4" id="heroBookBtn">
                    <i class="bi bi-calendar-check me-2"></i>Book a Slot Now
                </button>
                <button class="btn btn-outline-light btn-lg px-4" id="heroMyPassesBtn">
                    <i class="bi bi-ticket-perforated me-2"></i>My Bookings
                </button>
            </div>
        `;
    }

    // Dynamic pricing cards (ONLY render if manager has configured categories)
    let dynamicPricingHtml = '';
    if (state.pricing && state.pricing.length > 0) {
        const cards = state.pricing.map(p => `
            <div class="col-md-6 col-lg-3">
                <div class="card p-4 text-center h-100">
                    <span class="badge bg-light text-dark border py-2 px-3 fw-bold rounded-pill mb-3">
                        ${p.category.toUpperCase().replace('_', ' ')}
                    </span>
                    <h6 class="fw-bold text-dark mb-2">${p.name}</h6>
                    <p class="text-muted small mb-4">${p.description || 'Facility access'}</p>
                    <div class="mt-auto">
                        <div class="fs-4 fw-bold text-success">₦${Number(p.hourly_rate).toLocaleString()}</div>
                        <small class="text-muted">per hour</small>
                    </div>
                </div>
            </div>
        `).join('');

        dynamicPricingHtml = `
            <div class="py-4">
                <div class="text-center mb-4">
                    <h4 class="fw-bold text-dark">Category Rates</h4>
                    <p class="text-muted small">Hourly rates configured by facility management</p>
                </div>
                <div class="row g-4">
                    ${cards}
                </div>
            </div>
        `;
    }

    showSection(`
        <!-- Hero Section with Dual Watermark & Dark Overlay -->
        <div class="hero-wrapper shadow-sm">
            <div class="row align-items-center position-relative" style="z-index: 2;">
                <div class="col-lg-8">
                    <div class="d-inline-flex align-items-center gap-2 px-3 py-1 bg-white bg-opacity-10 border border-white border-opacity-10 rounded-pill small mb-3 text-white">
                        <i class="bi bi-shield-check text-success"></i> 7-a-side Synthetic Turf & Event Venue
                    </div>
                    <h1 class="hero-title mb-3">Pitch Booking & Facility Management</h1>
                    <p class="hero-subtitle mb-4">
                        Seamless reservation for football matches, squad trainings, corporate events, and celebrations. Digital QR match passes, payment on arrival at the gate, and synchronized live session clocks.
                    </p>
                    ${heroActionHtml}
                </div>
            </div>
        </div>

        <!-- Optional Dynamic Pricing (Rendered only when configured) -->
        ${dynamicPricingHtml}

        <!-- Live Pitch Availability & Time Slot Schedule Section -->
        <div class="py-4 my-2" id="homepageScheduleSection">
            <div class="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
                <div class="card-header bg-dark text-white p-4">
                    <div class="d-flex justify-content-between align-items-center flex-wrap gap-3">
                        <div>
                            <span class="badge bg-success bg-opacity-25 text-white border border-success border-opacity-50 py-1 px-3 fw-bold rounded-pill mb-2">
                                <i class="bi bi-clock-fill me-1"></i> LIVE FIXTURE SCHEDULE
                            </span>
                            <h4 class="fw-bold text-white mb-1">Today's Pitch Slot Availability</h4>
                            <p class="text-white-50 small mb-0">Check live booked vs available hours before reserving</p>
                        </div>
                        <div class="d-flex align-items-center gap-2">
                            <button class="btn btn-outline-light btn-sm" id="btnPrevDate" title="Previous Day">
                                <i class="bi bi-chevron-left"></i>
                            </button>
                            <input type="date" class="form-control form-control-sm bg-light fw-bold" id="publicScheduleDate" style="max-width: 160px;">
                            <button class="btn btn-outline-light btn-sm" id="btnNextDate" title="Next Day">
                                <i class="bi bi-chevron-right"></i>
                            </button>
                            <button class="btn btn-success btn-sm fw-bold px-3" id="btnTodaySchedule">
                                Today
                            </button>
                        </div>
                    </div>
                </div>

                <div class="p-4">
                    <!-- Schedule Stats Bar -->
                    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3 pb-2 border-bottom">
                        <div class="d-flex align-items-center gap-3 small">
                            <span><i class="bi bi-circle-fill text-success me-1"></i> <strong>Available Slot</strong></span>
                            <span><i class="bi bi-circle-fill text-danger me-1"></i> <strong>Booked / Reserved</strong></span>
                            <span><i class="bi bi-circle-fill text-primary me-1"></i> <strong>Live On Turf</strong></span>
                        </div>
                        <div id="scheduleOpenCounter" class="text-muted small fw-semibold">
                            Loading schedule...
                        </div>
                    </div>

                    <!-- Slots Grid Container -->
                    <div id="publicSlotsGridContainer" class="row g-3">
                        <div class="text-center py-4">
                            <div class="spinner-border text-success" role="status"></div>
                            <p class="text-muted small mt-2">Checking pitch time slots...</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Facility Value Pillars -->
        <div class="row g-4 py-4">
            <div class="col-md-4">
                <div class="card h-100 p-4 border shadow-sm">
                    <div class="stat-icon bg-light text-success mb-3">
                        <i class="bi bi-qr-code"></i>
                    </div>
                    <h6 class="fw-bold">Digital QR Pass</h6>
                    <p class="text-muted small mb-0">Instant scannable match ticket generated with every approved booking. Show code on arrival.</p>
                </div>
            </div>
            <div class="col-md-4">
                <div class="card h-100 p-4 border shadow-sm">
                    <div class="stat-icon bg-light text-primary mb-3">
                        <i class="bi bi-cash-coin"></i>
                    </div>
                    <h6 class="fw-bold">Pay at the Gate</h6>
                    <p class="text-muted small mb-0">Zero online banking network failures. Pay by cash, POS or transfer at the entrance desk.</p>
                </div>
            </div>
            <div class="col-md-4">
                <div class="card h-100 p-4 border shadow-sm">
                    <div class="stat-icon bg-light text-danger mb-3">
                        <i class="bi bi-clock-history"></i>
                    </div>
                    <h6 class="fw-bold">Synchronized Match Timer</h6>
                    <p class="text-muted small mb-0">Reception check-in kicks off an automated countdown clock to ensure fair time allocation.</p>
                </div>
            </div>
        </div>
    `);

    // Attach Action Listeners
    document.getElementById('heroRegisterBtn')?.addEventListener('click', () => loadRegisterPage());
    document.getElementById('heroLoginBtn')?.addEventListener('click', () => loadLoginPage());
    document.getElementById('heroBookBtn')?.addEventListener('click', () => loadBookingPage());
    document.getElementById('heroMyPassesBtn')?.addEventListener('click', () => loadCaptainTrackingPage());
    document.getElementById('heroManagerBtn')?.addEventListener('click', () => loadManagerDashboard());
    document.getElementById('heroOwnerBtn')?.addEventListener('click', () => loadOwnerDashboard());

    // Public Schedule Date Picker Handler
    const scheduleDateInput = document.getElementById('publicScheduleDate');
    const todayStr = new Date().toISOString().split('T')[0];
    if (scheduleDateInput) {
        scheduleDateInput.value = todayStr;
        scheduleDateInput.min = todayStr;

        scheduleDateInput.addEventListener('change', () => {
            fetchAndRenderPublicSchedule(scheduleDateInput.value);
        });

        document.getElementById('btnTodaySchedule')?.addEventListener('click', () => {
            scheduleDateInput.value = todayStr;
            fetchAndRenderPublicSchedule(todayStr);
        });

        document.getElementById('btnPrevDate')?.addEventListener('click', () => {
            const cur = new Date(scheduleDateInput.value);
            cur.setDate(cur.getDate() - 1);
            const prevStr = cur.toISOString().split('T')[0];
            if (prevStr >= todayStr) {
                scheduleDateInput.value = prevStr;
                fetchAndRenderPublicSchedule(prevStr);
            }
        });

        document.getElementById('btnNextDate')?.addEventListener('click', () => {
            const cur = new Date(scheduleDateInput.value);
            cur.setDate(cur.getDate() + 1);
            scheduleDateInput.value = cur.toISOString().split('T')[0];
            fetchAndRenderPublicSchedule(scheduleDateInput.value);
        });

        // Initial fetch
        fetchAndRenderPublicSchedule(todayStr);
    }
}

/**
 * Fetches and displays available vs booked time slots on the public homepage
 */
async function fetchAndRenderPublicSchedule(dateStr) {
    const grid = document.getElementById('publicSlotsGridContainer');
    const counter = document.getElementById('scheduleOpenCounter');
    if (!grid) return;

    grid.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-success"></div><p class="text-muted small mt-2">Loading schedule...</p></div>';

    try {
        const res = await fetch(`/api/bookings/available-slots/${dateStr}`);
        const data = await res.json();

        if (data.success && data.slots) {
            const total = data.slots.length;
            const availableCount = data.slots.filter(s => s.available).length;
            const bookedCount = total - availableCount;

            if (counter) {
                counter.innerHTML = `<span class="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25 px-2 py-1 me-2">${availableCount} Open</span> <span class="badge bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25 px-2 py-1">${bookedCount} Booked</span>`;
            }

            grid.innerHTML = data.slots.map(s => {
                if (s.available) {
                    return `
                        <div class="col-md-6 col-lg-3">
                            <div class="card p-3 border-success border-opacity-25 bg-success bg-opacity-10 h-100 rounded-3 text-center transition-card">
                                <div class="d-flex justify-content-between align-items-center mb-2">
                                    <span class="badge bg-success py-1 px-2 fw-bold"><i class="bi bi-check-circle me-1"></i>Available</span>
                                    <small class="text-muted fw-bold">₦15k/hr</small>
                                </div>
                                <h6 class="fw-bold text-dark mb-1">${s.display} - ${s.endTime}</h6>
                                <p class="text-muted small mb-3">Floodlit Turf Ready</p>
                                <button class="btn btn-success btn-sm w-100 fw-bold btn-book-slot-public" data-date="${dateStr}" data-time="${s.time}">
                                    <i class="bi bi-calendar-plus me-1"></i>Reserve Slot
                                </button>
                            </div>
                        </div>
                    `;
                } else {
                    const info = s.bookingInfo || {};
                    const isLive = info.isLive;
                    const purposeName = (info.purpose || 'Reserved Fixture').toUpperCase().replace('_', ' ');

                    const badgeHtml = isLive 
                        ? `<span class="badge badge-live py-1 px-2 fw-bold"><i class="bi bi-record-circle me-1"></i>Match Live</span>`
                        : `<span class="badge bg-danger py-1 px-2 fw-bold"><i class="bi bi-lock-fill me-1"></i>Booked</span>`;

                    const bgStyle = isLive ? 'bg-primary bg-opacity-10 border-primary border-opacity-25' : 'bg-light border-danger border-opacity-25';

                    return `
                        <div class="col-md-6 col-lg-3">
                            <div class="card p-3 ${bgStyle} h-100 rounded-3 text-center">
                                <div class="d-flex justify-content-between align-items-center mb-2">
                                    ${badgeHtml}
                                    <small class="text-muted font-monospace fw-bold">Reserved</small>
                                </div>
                                <h6 class="fw-bold text-dark mb-1">${s.display} - ${s.endTime}</h6>
                                <p class="text-muted small mb-3">${purposeName}</p>
                                <button class="btn btn-secondary btn-sm w-100 disabled" disabled>
                                    <i class="bi bi-x-circle me-1"></i>Slot Reserved
                                </button>
                            </div>
                        </div>
                    `;
                }
            }).join('');

            // Attach listeners to "Reserve Slot" buttons
            grid.querySelectorAll('.btn-book-slot-public').forEach(btn => {
                btn.addEventListener('click', () => {
                    const slotTime = btn.getAttribute('data-time');
                    const slotDate = btn.getAttribute('data-date');

                    if (!state.user) {
                        alert(`⚽ You selected slot: ${slotTime} on ${slotDate}. Please create an account or sign in to confirm your booking.`);
                        loadRegisterPage();
                    } else {
                        loadBookingPage();
                    }
                });
            });

        } else {
            grid.innerHTML = '<div class="alert alert-info text-center">No slot information found for this date.</div>';
        }

    } catch (e) {
        console.error('Schedule fetch error:', e);
        grid.innerHTML = '<div class="alert alert-danger text-center">Failed to load schedule for this date.</div>';
    }
}
