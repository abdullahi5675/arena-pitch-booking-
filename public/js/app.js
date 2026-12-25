// PitchPro Arena — Guest Booking & 2-Role Staff Portal (Manager & Owner)

const state = {
  user: null,
  token: null,
  activities: [],
  allActivities: [],
  selectedDate: new Date().toISOString().slice(0, 10),
  selectedStartTime: '',
  currentView: 'home',
  qrScanner: null,
  deferredPrompt: null,
  managerTab: 'bookings',
  ownerTab: 'paid',
  cachedBookings: [],
  cachedEnquiries: []
};

const CURRENCY = '₦';

function fmtMoney(val) {
  return `${CURRENCY}${Number(val || 0).toLocaleString()}`;
}

function fmtDate(val) {
  if (!val) return '-';
  const s = String(val).slice(0, 10);
  const d = new Date(`${s}T00:00:00`);
  if (isNaN(d)) return s;
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDateTime(val) {
  if (!val) return '-';
  let s = String(val).trim();
  // SQLite datetime('now') produces "YYYY-MM-DD HH:MM:SS" in UTC without Z
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) {
    s = s.replace(' ', 'T') + 'Z';
  }
  const d = new Date(s);
  if (isNaN(d)) return val;
  return d.toLocaleString();
}

function fmtTime(t) {
  if (!t) return '';
  const [hh, mm = '00'] = String(t).split(':');
  const h = parseInt(hh, 10);
  if (isNaN(h)) return t;
  const period = h >= 12 ? 'PM' : 'AM';
  const dh = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${dh}:${mm} ${period}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function normalizePhoneForWhatsApp(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  // Local 11-digit Nigerian format e.g. 08012345678 -> 2348012345678
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = '234' + digits.slice(1);
  }
  return digits;
}

function buildWhatsAppUrl(phone, message) {
  const digits = normalizePhoneForWhatsApp(phone);
  if (!digits) return '#';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function activityNameByCode(code) {
  const found =
    state.allActivities.find((a) => a.category === code) ||
    state.activities.find((a) => a.category === code);
  return found ? found.name : code || 'Pitch Booking';
}

function statusBadge(status) {
  const map = {
    pending: '<span class="badge bg-warning text-dark">Pending Approval</span>',
    confirmed: '<span class="badge bg-success">Approved</span>',
    completed: '<span class="badge bg-dark">Completed</span>',
    cancelled: '<span class="badge bg-danger">Rejected / Cancelled</span>'
  };
  return map[status] || `<span class="badge bg-secondary">${escapeHtml(status)}</span>`;
}

function paymentBadge(paymentStatus) {
  if (paymentStatus === 'paid') return '<span class="badge bg-success"><i class="bi bi-check-circle me-1"></i>Paid</span>';
  if (paymentStatus === 'refunded') return '<span class="badge bg-secondary">Refunded</span>';
  return '<span class="badge bg-light text-dark border">Unpaid</span>';
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  const bg = type === 'danger' ? 'text-bg-danger' : type === 'warning' ? 'text-bg-warning' : 'text-bg-success';
  el.className = `toast align-items-center ${bg} border-0 show mb-2`;
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body fw-medium">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

async function apiFetch(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && res.status === 401 && state.token && !url.includes('/auth/login')) {
    logout();
    throw new Error('Your session expired. Please sign in again.');
  }
  return { ok: res.ok, status: res.status, data };
}

function stopQrScanner() {
  if (state.qrScanner) {
    state.qrScanner.stop().catch(() => {}).finally(() => {
      state.qrScanner = null;
    });
  }
}

// =========================================================
// INITIALIZATION & ROUTING
// =========================================================

document.addEventListener('DOMContentLoaded', async () => {
  // Restore staff session
  try {
    const savedUser = localStorage.getItem('user');
    const savedToken = localStorage.getItem('token');
    if (savedUser && savedToken) {
      const parsed = JSON.parse(savedUser);
      if (['manager', 'owner', 'admin'].includes(parsed.role) || parsed.is_admin) {
        state.user = parsed;
        state.token = savedToken;
      } else {
        localStorage.removeItem('user');
        localStorage.removeItem('token');
      }
    }
  } catch (e) {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
  }

  // Register PWA service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    document.getElementById('triggerNativeInstallBtn')?.classList.remove('d-none');
  });

  async function handleInstallClick() {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      await state.deferredPrompt.userChoice;
      state.deferredPrompt = null;
      document.getElementById('triggerNativeInstallBtn')?.classList.add('d-none');
      bootstrap.Modal.getInstance(document.getElementById('installModal'))?.hide();
    } else {
      bootstrap.Modal.getOrCreateInstance(document.getElementById('installModal')).show();
    }
  }

  document.getElementById('installAppBtn')?.addEventListener('click', handleInstallClick);
  document.getElementById('installAppNavBtn')?.addEventListener('click', handleInstallClick);
  document.getElementById('triggerNativeInstallBtn')?.addEventListener('click', handleInstallClick);

  document.getElementById('brandLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (state.user) {
      routeStaffHome();
    } else {
      navigate('home');
    }
  });

  // Wire global modal forms
  initModalForms();

  await fetchPublicActivities();
  renderNavbar();

  // Deep link support (?token=PP-123456)
  const params = new URLSearchParams(window.location.search);
  const deepToken = params.get('token');
  if (deepToken) {
    navigate('status', { query: deepToken });
  } else if (state.user) {
    routeStaffHome();
  } else {
    navigate('home');
  }
});

async function fetchPublicActivities() {
  try {
    const { data } = await apiFetch('/api/pricing');
    if (data.success) state.activities = data.data || [];
  } catch (e) {
    console.warn('Could not load activities:', e.message);
  }
}

async function fetchAllActivities() {
  try {
    const { data } = await apiFetch('/api/pricing?includeInactive=true');
    if (data.success) state.allActivities = data.data || [];
  } catch (e) {
    console.warn('Could not load all activities:', e.message);
  }
}

function routeStaffHome() {
  if (!state.user) return navigate('home');
  if (state.user.role === 'owner' || state.user.role === 'admin' || state.user.is_admin) {
    navigate('owner');
  } else {
    navigate('manager');
  }
}

function renderNavbar() {
  const nav = document.getElementById('navLinks');
  if (!nav) return;

  if (!state.user) {
    nav.innerHTML = `
      <li class="nav-item"><a class="nav-link ${state.currentView === 'home' ? 'active' : ''}" href="#" data-nav="home"><i class="bi bi-calendar-check me-1"></i>Available Hours</a></li>
      <li class="nav-item"><a class="nav-link ${state.currentView === 'book' ? 'active' : ''}" href="#" data-nav="book"><i class="bi bi-plus-circle me-1"></i>Book Now</a></li>
      <li class="nav-item"><a class="nav-link ${state.currentView === 'status' ? 'active' : ''}" href="#" data-nav="status"><i class="bi bi-search me-1"></i>Check Status</a></li>
      <li class="nav-item"><a class="nav-link ${state.currentView === 'enquiry' ? 'active' : ''}" href="#" data-nav="enquiry"><i class="bi bi-chat-left-text me-1"></i>Enquiries</a></li>
      <li class="nav-item ms-lg-2"><button class="btn btn-light-green btn-sm px-3" data-nav="login"><i class="bi bi-shield-lock me-1"></i>Staff Login</button></li>
    `;
  } else {
    const isOwner = state.user.role === 'owner' || state.user.role === 'admin' || state.user.is_admin;
    nav.innerHTML = `
      <li class="nav-item"><a class="nav-link ${state.currentView === 'home' ? 'active' : ''}" href="#" data-nav="home">Public View</a></li>
      ${isOwner
        ? `<li class="nav-item"><a class="nav-link ${state.currentView === 'owner' ? 'active' : ''}" href="#" data-nav="owner"><i class="bi bi-graph-up-arrow me-1"></i>Owner Dashboard</a></li>`
        : `<li class="nav-item"><a class="nav-link ${state.currentView === 'manager' ? 'active' : ''}" href="#" data-nav="manager"><i class="bi bi-clipboard-check me-1"></i>Manager Portal</a></li>`}
      <li class="nav-item ms-lg-2"><span class="badge bg-success-subtle text-dark py-2 px-3"><i class="bi bi-person-badge me-1"></i>${escapeHtml(state.user.username || state.user.role)} (${isOwner ? 'Owner' : 'Manager'})</span></li>
      <li class="nav-item ms-lg-1"><button class="btn btn-outline-light btn-sm" id="logoutBtn"><i class="bi bi-box-arrow-right me-1"></i>Logout</button></li>
    `;
  }

  nav.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(el.getAttribute('data-nav'));
      const collapse = document.getElementById('mainNav');
      if (collapse?.classList.contains('show')) {
        bootstrap.Collapse.getOrCreateInstance(collapse).hide();
      }
    });
  });

  document.getElementById('logoutBtn')?.addEventListener('click', logout);
  renderMobileTabs();
}

function renderMobileTabs() {
  const bar = document.getElementById('mobileTabBar');
  if (!bar) return;

  if (!state.user) {
    bar.innerHTML = `
      <button type="button" class="mobile-tab-btn ${state.currentView === 'home' ? 'active' : ''}" data-mnav="home">
        <i class="bi bi-calendar-check"></i><span>Hours</span>
      </button>
      <button type="button" class="mobile-tab-btn ${state.currentView === 'book' ? 'active' : ''}" data-mnav="book">
        <i class="bi bi-plus-circle-fill"></i><span>Book</span>
      </button>
      <button type="button" class="mobile-tab-btn ${state.currentView === 'status' ? 'active' : ''}" data-mnav="status">
        <i class="bi bi-search"></i><span>Status</span>
      </button>
      <button type="button" class="mobile-tab-btn ${state.currentView === 'enquiry' ? 'active' : ''}" data-mnav="enquiry">
        <i class="bi bi-chat-dots"></i><span>Enquire</span>
      </button>
      <button type="button" class="mobile-tab-btn ${state.currentView === 'login' ? 'active' : ''}" data-mnav="login">
        <i class="bi bi-shield-lock"></i><span>Staff</span>
      </button>
    `;
  } else {
    const isOwner = state.user.role === 'owner' || state.user.role === 'admin' || state.user.is_admin;
    bar.innerHTML = `
      <button type="button" class="mobile-tab-btn ${state.currentView === 'home' ? 'active' : ''}" data-mnav="home">
        <i class="bi bi-globe"></i><span>Public</span>
      </button>
      <button type="button" class="mobile-tab-btn ${state.currentView === (isOwner ? 'owner' : 'manager') ? 'active' : ''}" data-mnav="${isOwner ? 'owner' : 'manager'}">
        <i class="bi bi-${isOwner ? 'graph-up-arrow' : 'clipboard-check'}"></i><span>${isOwner ? 'Owner' : 'Manager'}</span>
      </button>
      <button type="button" class="mobile-tab-btn" id="mobileLogoutBtn">
        <i class="bi bi-box-arrow-right"></i><span>Logout</span>
      </button>
    `;
  }

  bar.querySelectorAll('[data-mnav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.getAttribute('data-mnav')));
  });
  document.getElementById('mobileLogoutBtn')?.addEventListener('click', logout);
}

function logout() {
  stopQrScanner();
  state.user = null;
  state.token = null;
  localStorage.removeItem('user');
  localStorage.removeItem('token');
  showToast('Logged out successfully.');
  navigate('home');
}

function navigate(view, opts = {}) {
  stopQrScanner();
  state.currentView = view;
  renderNavbar();
  window.scrollTo({ top: 0, behavior: 'instant' });

  if (view === 'home') renderHomePage();
  else if (view === 'book') renderBookingPage(opts);
  else if (view === 'status') renderStatusPage(opts.query || '');
  else if (view === 'enquiry') renderEnquiryPage();
  else if (view === 'login') renderLoginPage();
  else if (view === 'manager') renderManagerDashboard();
  else if (view === 'owner') renderOwnerDashboard();
}

function setRoot(html) {
  document.getElementById('appRoot').innerHTML = html;
}

// =========================================================
// PUBLIC HOME PAGE — AVAILABLE HOURS & PRICES
// =========================================================

async function renderHomePage() {
  setRoot(`
    <section class="hero-banner mb-4">
      <div class="row align-items-center g-4">
        <div class="col-lg-8">
          <span class="hero-badge mb-3"><i class="bi bi-lightning-charge-fill"></i>No Account Needed — Instant Ticket & QR</span>
          <h1 class="display-6 fw-extrabold mb-2">Book Your Pitch Hours in Seconds</h1>
          <p class="mb-4 text-white-50 fs-6" style="max-width: 580px;">
            Check live available hours below, choose your activity and duration, get your booking token & QR ticket immediately, and pay on arrival after manager approval.
          </p>
          <div class="d-flex flex-wrap gap-2">
            <button class="btn btn-light-green btn-lg px-4" id="heroBookBtn"><i class="bi bi-calendar-plus me-2"></i>Book a Slot</button>
            <button class="btn btn-outline-light btn-lg px-4" id="heroStatusBtn"><i class="bi bi-search me-2"></i>Check Booking Status</button>
            <button class="btn btn-outline-light btn-lg px-3" id="heroEnquiryBtn"><i class="bi bi-chat-dots me-2"></i>Make Enquiry</button>
          </div>
        </div>
        <div class="col-lg-4">
          <div class="bg-white text-dark-green rounded-4 p-3 shadow-sm">
            <div class="fw-bold small text-uppercase text-mid-green mb-2">How It Works</div>
            <div class="d-flex gap-2 mb-2 small"><span class="badge bg-success rounded-pill">1</span><span>Pick an available hour & activity</span></div>
            <div class="d-flex gap-2 mb-2 small"><span class="badge bg-success rounded-pill">2</span><span>Enter name, email & WhatsApp phone</span></div>
            <div class="d-flex gap-2 mb-2 small"><span class="badge bg-success rounded-pill">3</span><span>Get QR ticket & token to track approval</span></div>
            <div class="d-flex gap-2 small"><span class="badge bg-success rounded-pill">4</span><span>Show QR at arena & pay on arrival</span></div>
          </div>
        </div>
      </div>
    </section>

    <section class="surface-card p-3 p-md-4 mb-4">
      <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-3">
        <div>
          <h2 class="h5 fw-bold text-dark-green mb-1"><i class="bi bi-clock-history me-2 text-mid-green"></i>Available Hours</h2>
          <p class="small text-muted mb-0">Tap any green slot to book that hour right away.</p>
        </div>
        <div class="d-flex align-items-center gap-2">
          <label for="homeDatePicker" class="small fw-semibold text-muted text-nowrap">Select Date:</label>
          <input type="date" id="homeDatePicker" class="form-control form-control-sm" value="${state.selectedDate}" min="${new Date().toISOString().slice(0, 10)}">
        </div>
      </div>
      <div class="d-flex flex-wrap gap-3 small mb-3">
        <span><span class="d-inline-block rounded-1 me-1" style="width:12px;height:12px;background:#dcfce7;border:1px solid #22c55e;"></span>Available</span>
        <span><span class="d-inline-block rounded-1 me-1" style="width:12px;height:12px;background:#e5e7eb;border:1px solid #cbd5e1;"></span>Booked / Pending</span>
      </div>
      <div id="homeSlotsArea" class="slots-grid">
        <div class="text-muted small">Loading available hours...</div>
      </div>
    </section>

    <section class="mb-4">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h5 fw-bold text-dark-green mb-0"><i class="bi bi-tags me-2 text-mid-green"></i>Allowed Activities & Hourly Prices</h2>
        <button class="btn btn-sm btn-outline-green" id="viewEnquiryLink">Have a question?</button>
      </div>
      <div class="row g-3" id="homeActivitiesGrid"></div>
    </section>
  `);

  document.getElementById('heroBookBtn')?.addEventListener('click', () => navigate('book'));
  document.getElementById('heroStatusBtn')?.addEventListener('click', () => navigate('status'));
  document.getElementById('heroEnquiryBtn')?.addEventListener('click', () => navigate('enquiry'));
  document.getElementById('viewEnquiryLink')?.addEventListener('click', () => navigate('enquiry'));

  document.getElementById('homeDatePicker')?.addEventListener('change', (e) => {
    state.selectedDate = e.target.value;
    loadHomeSlots(state.selectedDate);
  });

  renderHomeActivities();
  await loadHomeSlots(state.selectedDate);
}

function renderHomeActivities() {
  const grid = document.getElementById('homeActivitiesGrid');
  if (!grid) return;
  if (!state.activities.length) {
    grid.innerHTML = `<div class="col-12"><div class="alert alert-light border">No activities are currently listed. Please check back soon.</div></div>`;
    return;
  }
  grid.innerHTML = state.activities.map((a) => `
    <div class="col-md-6 col-lg-4">
      <div class="activity-card d-flex flex-column justify-content-between">
        <div>
          <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
            <h3 class="h6 fw-bold text-dark-green mb-0">${escapeHtml(a.name)}</h3>
            <span class="badge bg-success-subtle text-success-emphasis text-nowrap">${fmtMoney(a.hourly_rate)}/hr</span>
          </div>
          <p class="small text-muted mb-3">${escapeHtml(a.description || 'Standard arena booking.')}</p>
        </div>
        <button class="btn btn-sm btn-outline-green w-100 book-activity-btn" data-activity="${escapeHtml(a.category)}">Book This Activity</button>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.book-activity-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigate('book', { activity: btn.getAttribute('data-activity') }));
  });
}

async function loadHomeSlots(date) {
  const area = document.getElementById('homeSlotsArea');
  if (!area) return;
  area.innerHTML = `<div class="text-muted small">Loading hours for ${fmtDate(date)}...</div>`;
  try {
    const { data } = await apiFetch(`/api/bookings/available-slots/${date}`);
    if (!data.success || !data.slots) {
      area.innerHTML = `<div class="text-danger small">Could not load available hours.</div>`;
      return;
    }
    area.innerHTML = data.slots.map((s) => `
      <button type="button" class="slot-tile ${s.available ? '' : 'slot-unavailable'}" data-time="${s.time}" ${s.available ? '' : 'disabled'}>
        <div class="slot-time">${escapeHtml(s.display)}</div>
        <div class="slot-state">${s.available ? 'Available' : (s.bookingInfo?.status === 'pending' ? 'Pending' : 'Booked')}</div>
      </button>
    `).join('');

    area.querySelectorAll('.slot-tile:not(.slot-unavailable)').forEach((tile) => {
      tile.addEventListener('click', () => {
        state.selectedStartTime = tile.getAttribute('data-time');
        navigate('book', { date, startTime: state.selectedStartTime });
      });
    });
  } catch (e) {
    area.innerHTML = `<div class="text-danger small">Failed to load hours.</div>`;
  }
}

// =========================================================
// PUBLIC GUEST BOOKING PAGE (NO ACCOUNT REQUIRED)
// =========================================================

async function renderBookingPage(opts = {}) {
  await fetchPublicActivities();
  const dateVal = opts.date || state.selectedDate || new Date().toISOString().slice(0, 10);
  const startVal = opts.startTime || state.selectedStartTime || '16:00';
  const activityVal = opts.activity || state.activities[0]?.category || '';

  setRoot(`
    <div class="row g-4">
      <div class="col-lg-8">
        <div class="surface-card p-3 p-md-4">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h1 class="h4 fw-bold text-dark-green mb-1">Book Pitch Hours</h1>
              <p class="small text-muted mb-0">No account needed. Just enter your details and get your QR ticket immediately.</p>
            </div>
            <button class="btn btn-sm btn-outline-green" id="backHomeBtn"><i class="bi bi-arrow-left me-1"></i>Hours</button>
          </div>

          <div id="bookingAlert" class="alert d-none"></div>

          <form id="guestBookingForm">
            <div class="row g-3">
              <div class="col-md-6">
                <label class="form-label fw-semibold" for="bookDate">Booking Date</label>
                <input type="date" class="form-control" id="bookDate" value="${dateVal}" min="${new Date().toISOString().slice(0, 10)}" required>
              </div>
              <div class="col-md-3 col-6">
                <label class="form-label fw-semibold" for="bookStartTime">Start Hour</label>
                <select class="form-select" id="bookStartTime" required>
                  ${Array.from({ length: 14 }, (_, i) => {
                    const h = 8 + i;
                    const val = `${String(h).padStart(2, '0')}:00`;
                    return `<option value="${val}" ${val === startVal ? 'selected' : ''}>${fmtTime(val)}</option>`;
                  }).join('')}
                </select>
              </div>
              <div class="col-md-3 col-6">
                <label class="form-label fw-semibold" for="bookHours">Hours</label>
                <select class="form-select" id="bookHours" required>
                  ${[1, 2, 3, 4, 5, 6, 8].map((h) => `<option value="${h}">${h} Hour${h > 1 ? 's' : ''}</option>`).join('')}
                </select>
              </div>

              <div class="col-12">
                <label class="form-label fw-semibold" for="bookActivity">What will you use the pitch for?</label>
                <select class="form-select" id="bookActivity" required>
                  ${state.activities.map((a) => `
                    <option value="${escapeHtml(a.category)}" data-rate="${a.hourly_rate}" ${a.category === activityVal ? 'selected' : ''}>
                      ${escapeHtml(a.name)} — ${fmtMoney(a.hourly_rate)}/hr
                    </option>
                  `).join('')}
                </select>
              </div>

              <div class="col-12"><hr class="my-1"><div class="small fw-bold text-mid-green text-uppercase">Your Contact Information</div></div>

              <div class="col-md-4">
                <label class="form-label fw-semibold" for="guestName">Full Name</label>
                <input type="text" class="form-control" id="guestName" required placeholder="e.g. Musa Ibrahim">
              </div>
              <div class="col-md-4">
                <label class="form-label fw-semibold" for="guestEmail">Email Address</label>
                <input type="email" class="form-control" id="guestEmail" required placeholder="you@example.com">
              </div>
              <div class="col-md-4">
                <label class="form-label fw-semibold" for="guestPhone">Phone / WhatsApp</label>
                <input type="tel" class="form-control" id="guestPhone" required placeholder="08012345678">
              </div>

              <div class="col-12">
                <label class="form-label fw-semibold" for="guestNotes">Extra Notes (Optional)</label>
                <textarea class="form-control" id="guestNotes" rows="2" placeholder="Team name, opponent, or any event details..."></textarea>
              </div>

              <div class="col-12 pt-2">
                <button type="submit" class="btn btn-primary-green btn-lg w-100 fw-bold" id="submitBookingBtn">
                  <i class="bi bi-ticket-perforated me-2"></i>Submit Booking & Get QR Ticket
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="surface-card p-3 p-md-4 bg-soft-green sticky-lg-top" style="top: 84px;">
          <h2 class="h6 fw-bold text-dark-green text-uppercase mb-3">Booking Summary</h2>
          <div class="d-flex justify-content-between small mb-2"><span class="text-muted">Date</span><strong id="sumDate">${fmtDate(dateVal)}</strong></div>
          <div class="d-flex justify-content-between small mb-2"><span class="text-muted">Time</span><strong id="sumTime">${fmtTime(startVal)}</strong></div>
          <div class="d-flex justify-content-between small mb-2"><span class="text-muted">Duration</span><strong id="sumHours">1 Hour</strong></div>
          <div class="d-flex justify-content-between small mb-2"><span class="text-muted">Activity</span><strong id="sumActivity" class="text-end"></strong></div>
          <div class="d-flex justify-content-between small mb-2"><span class="text-muted">Rate</span><strong id="sumRate"></strong></div>
          <hr>
          <div class="d-flex justify-content-between align-items-center mb-3">
            <span class="fw-bold text-dark-green">Estimated Total</span>
            <span class="fs-4 fw-extrabold text-mid-green" id="sumTotal">₦0</span>
          </div>
          <div class="small text-muted">
            <i class="bi bi-info-circle text-mid-green me-1"></i>
            Your request starts as <strong>Pending Approval</strong>. Payment is made on arrival after the manager approves and verifies your QR code/token.
          </div>
        </div>
      </div>
    </div>
  `);

  document.getElementById('backHomeBtn')?.addEventListener('click', () => navigate('home'));

  function updateSummary() {
    const sel = document.getElementById('bookActivity');
    const opt = sel?.options[sel.selectedIndex];
    const rate = parseFloat(opt?.getAttribute('data-rate') || '0');
    const hours = parseInt(document.getElementById('bookHours')?.value || '1', 10);
    const start = document.getElementById('bookStartTime')?.value || '16:00';
    const endH = parseInt(start.split(':')[0], 10) + hours;
    const endStr = `${String(endH).padStart(2, '0')}:00`;
    const date = document.getElementById('bookDate')?.value || '';

    document.getElementById('sumDate').textContent = fmtDate(date);
    document.getElementById('sumTime').textContent = `${fmtTime(start)} – ${fmtTime(endStr)}`;
    document.getElementById('sumHours').textContent = `${hours} Hour${hours > 1 ? 's' : ''}`;
    document.getElementById('sumActivity').textContent = opt ? opt.text.split('—')[0].trim() : '-';
    document.getElementById('sumRate').textContent = `${fmtMoney(rate)}/hr`;
    document.getElementById('sumTotal').textContent = fmtMoney(rate * hours);
  }

  ['bookDate', 'bookStartTime', 'bookHours', 'bookActivity'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', updateSummary);
  });
  updateSummary();

  document.getElementById('guestBookingForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('submitBookingBtn');
    const alertBox = document.getElementById('bookingAlert');
    alertBox.className = 'alert d-none';
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Submitting...`;

    try {
      const payload = {
        name: document.getElementById('guestName').value.trim(),
        email: document.getElementById('guestEmail').value.trim(),
        phone: document.getElementById('guestPhone').value.trim(),
        booking_date: document.getElementById('bookDate').value,
        start_time: document.getElementById('bookStartTime').value,
        duration_hours: parseInt(document.getElementById('bookHours').value, 10),
        purpose: document.getElementById('bookActivity').value,
        event_description: document.getElementById('guestNotes').value.trim()
      };

      const { ok, data } = await apiFetch('/api/bookings/public', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (!ok || !data.success) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = data.message || 'Could not submit booking.';
      } else {
        showToast(`Booking submitted! Token: ${data.pass_code}`);
        openTicketModal({
          ...data.booking,
          pass_code: data.pass_code,
          amount: data.amount,
          customer_name: payload.name,
          customer_phone: payload.phone,
          customer_email: payload.email
        });
        document.getElementById('guestBookingForm').reset();
        updateSummary();
      }
    } catch (err) {
      alertBox.className = 'alert alert-danger';
      alertBox.textContent = err.message || 'Network error.';
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<i class="bi bi-ticket-perforated me-2"></i>Submit Booking & Get QR Ticket`;
    }
  });
}

function openTicketModal(booking) {
  const body = document.getElementById('ticketModalBody');
  const statusUrl = `${window.location.origin}/?token=${encodeURIComponent(booking.pass_code || '')}`;
  body.innerHTML = `
    <div class="ticket-card text-center">
      <div class="mb-2">${statusBadge(booking.status || 'pending')} ${paymentBadge(booking.payment_status || 'unpaid')}</div>
      <div class="small text-muted mb-1">Your Booking Token</div>
      <div class="mb-3"><span class="token-chip">${escapeHtml(booking.pass_code || 'N/A')}</span></div>
      <div class="qr-box mb-3"><div id="modalQrCanvas"></div></div>
      <div class="text-start small bg-white rounded-3 p-3 border mb-3">
        <div class="d-flex justify-content-between mb-1"><span class="text-muted">Name</span><strong>${escapeHtml(booking.customer_name || booking.username || 'Guest')}</strong></div>
        <div class="d-flex justify-content-between mb-1"><span class="text-muted">Date</span><strong>${fmtDate(booking.booking_date)}</strong></div>
        <div class="d-flex justify-content-between mb-1"><span class="text-muted">Time</span><strong>${fmtTime(booking.start_time)} – ${fmtTime(booking.end_time)} (${booking.duration_hours}hr)</strong></div>
        <div class="d-flex justify-content-between mb-1"><span class="text-muted">Activity</span><strong>${escapeHtml(booking.activity_name || activityNameByCode(booking.purpose))}</strong></div>
        <div class="d-flex justify-content-between"><span class="text-muted">Amount Due</span><strong class="text-mid-green">${fmtMoney(booking.amount)}</strong></div>
        ${booking.rejection_reason ? `<div class="alert alert-danger py-2 px-2 mt-2 mb-0 small"><strong>Rejection Reason:</strong> ${escapeHtml(booking.rejection_reason)}</div>` : ''}
      </div>
      <p class="small text-muted mb-3">
        Save or screenshot this ticket. Use your token on <strong>Check Status</strong> to see when the manager approves or rejects your booking.
      </p>
      <div class="d-flex flex-wrap justify-content-center gap-2">
        <button class="btn btn-sm btn-primary-green" id="copyTokenBtn"><i class="bi bi-clipboard me-1"></i>Copy Token</button>
        <button class="btn btn-sm btn-outline-green" id="printTicketBtn"><i class="bi bi-printer me-1"></i>Print / Save</button>
        <button class="btn btn-sm btn-outline-green" id="checkThisStatusBtn"><i class="bi bi-search me-1"></i>Track Status</button>
      </div>
    </div>
  `;

  if (typeof QRCode !== 'undefined' && booking.pass_code) {
    new QRCode(document.getElementById('modalQrCanvas'), {
      text: booking.pass_code,
      width: 150,
      height: 150,
      colorDark: '#0b3d2e',
      colorLight: '#ffffff'
    });
  }

  document.getElementById('copyTokenBtn')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(booking.pass_code || statusUrl).then(() => showToast('Token copied!'));
  });
  document.getElementById('printTicketBtn')?.addEventListener('click', () => window.print());
  document.getElementById('checkThisStatusBtn')?.addEventListener('click', () => {
    bootstrap.Modal.getInstance(document.getElementById('ticketModal'))?.hide();
    navigate('status', { query: booking.pass_code });
  });

  bootstrap.Modal.getOrCreateInstance(document.getElementById('ticketModal')).show();
}

// =========================================================
// PUBLIC CHECK BOOKING & ENQUIRY STATUS PAGE
// =========================================================

function renderStatusPage(initialQuery = '') {
  setRoot(`
    <div class="row justify-content-center">
      <div class="col-lg-9">
        <div class="surface-card p-3 p-md-4 mb-4">
          <h1 class="h4 fw-bold text-dark-green mb-1"><i class="bi bi-search me-2 text-mid-green"></i>Check Booking & Enquiry Status</h1>
          <p class="small text-muted mb-3">Enter your <strong>Booking Token</strong> (e.g. <code>PP-123456</code>), <strong>Enquiry Code</strong> (e.g. <code>ENQ-123456</code>), phone number, or email address.</p>
          <form id="statusLookupForm" class="input-group input-group-lg">
            <input type="text" class="form-control" id="statusQueryInput" value="${escapeHtml(initialQuery)}" placeholder="Token, phone number, or email..." required>
            <button class="btn btn-primary-green px-4 fw-bold" type="submit">Check</button>
          </form>
        </div>
        <div id="statusResultsArea"></div>
      </div>
    </div>
  `);

  document.getElementById('statusLookupForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    runStatusLookup(document.getElementById('statusQueryInput').value.trim());
  });

  if (initialQuery) runStatusLookup(initialQuery);
}

async function runStatusLookup(query) {
  const area = document.getElementById('statusResultsArea');
  if (!area || !query) return;
  area.innerHTML = `<div class="text-center py-4"><div class="spinner-border text-success"></div></div>`;

  try {
    const [bRes, eRes] = await Promise.all([
      apiFetch(`/api/bookings/lookup?q=${encodeURIComponent(query)}`),
      apiFetch(`/api/enquiries/lookup?q=${encodeURIComponent(query)}`)
    ]);

    const bookings = bRes.data?.bookings || [];
    const enquiries = eRes.data?.enquiries || [];

    if (!bookings.length && !enquiries.length) {
      area.innerHTML = `
        <div class="alert alert-light border text-center py-4">
          <i class="bi bi-inbox fs-2 text-muted d-block mb-2"></i>
          No bookings or enquiries matched <strong>${escapeHtml(query)}</strong>. Double-check your token, phone number, or email.
        </div>`;
      return;
    }

    let html = '';

    if (bookings.length) {
      html += `<h2 class="h6 fw-bold text-dark-green text-uppercase mb-2">Bookings (${bookings.length})</h2>`;
      html += bookings.map((b) => `
        <div class="surface-card p-3 mb-3">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <div>
              <span class="token-chip fs-6 me-2">${escapeHtml(b.pass_code || '')}</span>
              ${statusBadge(b.status)} ${paymentBadge(b.payment_status)}
            </div>
            <button class="btn btn-sm btn-outline-green view-ticket-btn" data-json='${escapeHtml(JSON.stringify(b))}'>
              <i class="bi bi-qr-code me-1"></i>View QR Ticket
            </button>
          </div>
          <div class="row g-2 small">
            <div class="col-sm-4"><span class="text-muted d-block">Date & Time</span><strong>${fmtDate(b.booking_date)} · ${fmtTime(b.start_time)}–${fmtTime(b.end_time)}</strong></div>
            <div class="col-sm-4"><span class="text-muted d-block">Activity</span><strong>${escapeHtml(activityNameByCode(b.purpose))}</strong></div>
            <div class="col-sm-4"><span class="text-muted d-block">Amount</span><strong class="text-mid-green">${fmtMoney(b.amount)}</strong></div>
          </div>
          ${b.status === 'cancelled' && b.rejection_reason ? `
            <div class="alert alert-danger py-2 px-3 mt-3 mb-0 small d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span><strong>Rejected:</strong> ${escapeHtml(b.rejection_reason)}</span>
              <button class="btn btn-sm btn-danger rebook-btn">Pick Another Slot</button>
            </div>
          ` : ''}
          ${b.status === 'pending' ? `<div class="small text-muted mt-2"><i class="bi bi-hourglass-split me-1"></i>Waiting for manager approval. Check back shortly!</div>` : ''}
          ${b.status === 'confirmed' && b.payment_status !== 'paid' ? `<div class="small text-mid-green mt-2 fw-semibold"><i class="bi bi-check-circle me-1"></i>Approved! Bring your QR ticket/token and pay on arrival.</div>` : ''}
        </div>
      `).join('');
    }

    if (enquiries.length) {
      html += `<h2 class="h6 fw-bold text-dark-green text-uppercase mt-4 mb-2">Enquiries (${enquiries.length})</h2>`;
      html += enquiries.map((eq) => `
        <div class="surface-card p-3 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="token-chip fs-6">${escapeHtml(eq.reference_code)}</span>
            <span class="badge ${eq.status === 'answered' ? 'bg-success' : eq.status === 'closed' ? 'bg-secondary' : 'bg-warning text-dark'} text-uppercase">${escapeHtml(eq.status)}</span>
          </div>
          <div class="small mb-2"><strong>${escapeHtml(eq.subject || 'General Enquiry')}:</strong> ${escapeHtml(eq.message)}</div>
          ${eq.reply
            ? `<div class="p-3 rounded-3 bg-soft-green small"><strong><i class="bi bi-reply-fill me-1 text-mid-green"></i>Manager Reply:</strong> ${escapeHtml(eq.reply)}</div>`
            : `<div class="small text-muted"><i class="bi bi-hourglass-split me-1"></i>Awaiting manager response.</div>`}
        </div>
      `).join('');
    }

    area.innerHTML = html;
    area.querySelectorAll('.view-ticket-btn').forEach((btn) => {
      btn.addEventListener('click', () => openTicketModal(JSON.parse(btn.getAttribute('data-json'))));
    });
    area.querySelectorAll('.rebook-btn').forEach((btn) => {
      btn.addEventListener('click', () => navigate('home'));
    });
  } catch (err) {
    area.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

// =========================================================
// PUBLIC ENQUIRY FORM (NO ACCOUNT REQUIRED)
// =========================================================

function renderEnquiryPage() {
  setRoot(`
    <div class="row justify-content-center">
      <div class="col-lg-7">
        <div class="surface-card p-3 p-md-4">
          <h1 class="h4 fw-bold text-dark-green mb-1"><i class="bi bi-chat-left-text me-2 text-mid-green"></i>Make an Enquiry</h1>
          <p class="small text-muted mb-3">Ask about tournaments, private events, pricing, or arena rules. You'll receive a reference code to check the manager's answer.</p>
          <div id="enquiryAlert" class="alert d-none"></div>
          <form id="enquiryForm">
            <div class="row g-3">
              <div class="col-md-4">
                <label class="form-label fw-semibold" for="enqName">Name</label>
                <input type="text" class="form-control" id="enqName" required placeholder="Your name">
              </div>
              <div class="col-md-4">
                <label class="form-label fw-semibold" for="enqEmail">Email</label>
                <input type="email" class="form-control" id="enqEmail" required placeholder="you@example.com">
              </div>
              <div class="col-md-4">
                <label class="form-label fw-semibold" for="enqPhone">Phone / WhatsApp</label>
                <input type="tel" class="form-control" id="enqPhone" required placeholder="08012345678">
              </div>
              <div class="col-12">
                <label class="form-label fw-semibold" for="enqSubject">Subject</label>
                <input type="text" class="form-control" id="enqSubject" placeholder="e.g. Weekend tournament booking">
              </div>
              <div class="col-12">
                <label class="form-label fw-semibold" for="enqMessage">Your Question</label>
                <textarea class="form-control" id="enqMessage" rows="4" required placeholder="Type your question here..."></textarea>
              </div>
              <div class="col-12">
                <button type="submit" class="btn btn-primary-green btn-lg w-100 fw-bold" id="enqSubmitBtn">Send Enquiry</button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  `);

  document.getElementById('enquiryForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('enqSubmitBtn');
    const alertBox = document.getElementById('enquiryAlert');
    btn.disabled = true;

    try {
      const { ok, data } = await apiFetch('/api/enquiries', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('enqName').value.trim(),
          email: document.getElementById('enqEmail').value.trim(),
          phone: document.getElementById('enqPhone').value.trim(),
          subject: document.getElementById('enqSubject').value.trim(),
          message: document.getElementById('enqMessage').value.trim()
        })
      });

      if (!ok || !data.success) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = data.message || 'Could not submit enquiry.';
      } else {
        alertBox.className = 'alert alert-success';
        alertBox.innerHTML = `Enquiry sent! Your reference code is <strong>${escapeHtml(data.reference_code)}</strong>. <a href="#" id="trackEnqLink" class="fw-bold text-dark-green">Check reply status</a>.`;
        document.getElementById('trackEnqLink')?.addEventListener('click', (ev) => {
          ev.preventDefault();
          navigate('status', { query: data.reference_code });
        });
        document.getElementById('enquiryForm').reset();
      }
    } catch (err) {
      alertBox.className = 'alert alert-danger';
      alertBox.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });
}

// =========================================================
// STAFF LOGIN (MANAGER & OWNER ONLY)
// =========================================================

function renderLoginPage() {
  setRoot(`
    <div class="row justify-content-center py-3">
      <div class="col-md-6 col-lg-5">
        <div class="surface-card overflow-hidden">
          <div class="p-4 text-center" style="background: var(--dark-green); color: white;">
            <i class="bi bi-shield-lock-fill fs-2 mb-1 d-block" style="color:#86efac;"></i>
            <h1 class="h4 fw-bold mb-1">Staff Login</h1>
            <p class="small text-white-50 mb-0">Authorized access for Manager and Owner accounts only</p>
          </div>
          <div class="p-4">
            <div class="d-flex justify-content-center gap-2 mb-3">
              <button type="button" class="btn btn-sm btn-outline-green" id="fillManagerBtn">Demo Manager</button>
              <button type="button" class="btn btn-sm btn-outline-green" id="fillOwnerBtn">Demo Owner</button>
            </div>
            <div id="loginAlert" class="alert alert-danger d-none small py-2"></div>
            <form id="staffLoginForm">
              <div class="mb-3">
                <label class="form-label fw-semibold" for="loginEmail">Email</label>
                <input type="email" class="form-control" id="loginEmail" required placeholder="manager@pitchbooking.com">
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold" for="loginPassword">Password</label>
                <input type="password" class="form-control" id="loginPassword" required placeholder="••••••••">
              </div>
              <button type="submit" class="btn btn-primary-green btn-lg w-100 fw-bold" id="loginSubmitBtn">Sign In</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  `);

  document.getElementById('fillManagerBtn')?.addEventListener('click', () => {
    document.getElementById('loginEmail').value = 'manager@pitchbooking.com';
    document.getElementById('loginPassword').value = 'manager123';
  });
  document.getElementById('fillOwnerBtn')?.addEventListener('click', () => {
    document.getElementById('loginEmail').value = 'admin@pitchbooking.com';
    document.getElementById('loginPassword').value = 'admin123';
  });

  document.getElementById('staffLoginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertBox = document.getElementById('loginAlert');
    const btn = document.getElementById('loginSubmitBtn');
    alertBox.classList.add('d-none');
    btn.disabled = true;

    try {
      const { ok, data } = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: document.getElementById('loginEmail').value.trim(),
          password: document.getElementById('loginPassword').value
        })
      });

      if (!ok || !data.success || !data.token) {
        alertBox.textContent = data.message || 'Invalid credentials.';
        alertBox.classList.remove('d-none');
        return;
      }

      const role = data.user?.role || (data.user?.is_admin ? 'owner' : '');
      if (!['manager', 'owner', 'admin'].includes(role) && !data.user?.is_admin) {
        alertBox.textContent = 'Only Manager and Owner accounts can sign in here. Customers can book directly without an account.';
        alertBox.classList.remove('d-none');
        return;
      }

      state.user = data.user;
      state.token = data.token;
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem('token', data.token);
      showToast(`Welcome, ${data.user.username || 'Staff'}!`);
      routeStaffHome();
    } catch (err) {
      alertBox.textContent = err.message || 'Login failed.';
      alertBox.classList.remove('d-none');
    } finally {
      btn.disabled = false;
    }
  });
}

// =========================================================
// MANAGER DASHBOARD
// =========================================================

async function renderManagerDashboard() {
  if (!state.user) return navigate('login');
  await fetchAllActivities();

  setRoot(`
    <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3">
      <div>
        <h1 class="h4 fw-bold text-dark-green mb-0"><i class="bi bi-clipboard-check me-2 text-mid-green"></i>Manager Portal</h1>
        <p class="small text-muted mb-0">Approve/reject bookings, scan QR tickets, mark payments, manage activities & reply to enquiries.</p>
      </div>
      <button class="btn btn-sm btn-outline-green" id="mgrRefreshBtn"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
    </div>

    <ul class="nav nav-pills gap-2 mb-3 bg-soft-green p-2 rounded-3" id="mgrTabs">
      <li class="nav-item"><button class="nav-link ${state.managerTab === 'bookings' ? 'active' : ''}" data-tab="bookings"><i class="bi bi-calendar-event me-1"></i>Bookings</button></li>
      <li class="nav-item"><button class="nav-link ${state.managerTab === 'verify' ? 'active' : ''}" data-tab="verify"><i class="bi bi-qr-code-scan me-1"></i>Verify QR / Token</button></li>
      <li class="nav-item"><button class="nav-link ${state.managerTab === 'activities' ? 'active' : ''}" data-tab="activities"><i class="bi bi-tags me-1"></i>Activities & Prices</button></li>
      <li class="nav-item"><button class="nav-link ${state.managerTab === 'enquiries' ? 'active' : ''}" data-tab="enquiries"><i class="bi bi-chat-dots me-1"></i>Enquiries</button></li>
    </ul>

    <div id="mgrTabContent"></div>
  `);

  document.getElementById('mgrRefreshBtn')?.addEventListener('click', () => loadManagerTab(state.managerTab));
  document.querySelectorAll('#mgrTabs [data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopQrScanner();
      state.managerTab = btn.getAttribute('data-tab');
      document.querySelectorAll('#mgrTabs .nav-link').forEach((n) => n.classList.remove('active'));
      btn.classList.add('active');
      loadManagerTab(state.managerTab);
    });
  });

  loadManagerTab(state.managerTab);
}

async function loadManagerTab(tab) {
  const area = document.getElementById('mgrTabContent');
  if (!area) return;
  area.innerHTML = `<div class="text-center py-4"><div class="spinner-border text-success"></div></div>`;

  if (tab === 'bookings') await renderManagerBookings(area);
  else if (tab === 'verify') renderManagerVerifyQR(area);
  else if (tab === 'activities') await renderActivitiesManager(area);
  else if (tab === 'enquiries') await renderManagerEnquiries(area);
}

async function renderManagerBookings(area) {
  try {
    const { data } = await apiFetch('/api/bookings');
    const bookings = data.bookings || [];
    state.cachedBookings = bookings;

    if (!bookings.length) {
      area.innerHTML = `<div class="surface-card p-4 text-center text-muted">No bookings yet.</div>`;
      return;
    }

    area.innerHTML = `
      <div class="surface-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover table-green mb-0">
            <thead>
              <tr>
                <th>Token</th>
                <th>Customer</th>
                <th>Slot</th>
                <th>Activity</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Payment</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${bookings.map((b) => {
                const name = b.username || b.guest_name || 'Guest';
                const phone = b.phone || b.guest_phone || '';
                const waMsg = b.status === 'cancelled'
                  ? `Hello ${name}, your PitchPro booking (${b.pass_code}) for ${fmtDate(b.booking_date)} at ${fmtTime(b.start_time)} was REJECTED. Reason: ${b.rejection_reason || 'Slot unavailable'}. Check status: ${window.location.origin}/?token=${b.pass_code}`
                  : b.status === 'confirmed'
                  ? `Hello ${name}, your PitchPro booking (${b.pass_code}) for ${fmtDate(b.booking_date)} at ${fmtTime(b.start_time)} is APPROVED! Show this token at the arena and pay ${fmtMoney(b.amount)} on arrival.`
                  : `Hello ${name}, regarding your PitchPro booking (${b.pass_code}) for ${fmtDate(b.booking_date)} at ${fmtTime(b.start_time)}. Track status: ${window.location.origin}/?token=${b.pass_code}`;
                return `
                  <tr>
                    <td><strong class="font-monospace text-dark-green">${escapeHtml(b.pass_code || '#' + b.id)}</strong></td>
                    <td>
                      <div class="fw-semibold">${escapeHtml(name)}</div>
                      <div class="small text-muted">${escapeHtml(phone)}</div>
                    </td>
                    <td class="text-nowrap">
                      <div>${fmtDate(b.booking_date)}</div>
                      <div class="small text-muted">${fmtTime(b.start_time)}–${fmtTime(b.end_time)} (${b.duration_hours}hr)</div>
                    </td>
                    <td>${escapeHtml(activityNameByCode(b.purpose))}</td>
                    <td class="fw-bold text-mid-green">${fmtMoney(b.amount)}</td>
                    <td>${statusBadge(b.status)}${b.rejection_reason ? `<div class="small text-danger mt-1">${escapeHtml(b.rejection_reason)}</div>` : ''}</td>
                    <td>${paymentBadge(b.payment_status)}</td>
                    <td class="text-end text-nowrap">
                      <div class="btn-group btn-group-sm">
                        ${b.status === 'pending' ? `<button class="btn btn-primary-green act-approve" data-id="${b.id}" title="Approve"><i class="bi bi-check-lg"></i></button>` : ''}
                        ${b.status === 'pending' || b.status === 'confirmed' ? `<button class="btn btn-outline-danger act-reject" data-id="${b.id}" title="Reject"><i class="bi bi-x-lg"></i></button>` : ''}
                        ${b.status !== 'cancelled' && b.payment_status !== 'paid' ? `<button class="btn btn-success act-paid" data-id="${b.id}" title="Mark Paid">Paid</button>` : ''}
                        ${phone ? `<a class="btn btn-whatsapp" href="${buildWhatsAppUrl(phone, waMsg)}" target="_blank" rel="noopener" title="Message on WhatsApp"><i class="bi bi-whatsapp"></i></a>` : ''}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    area.querySelectorAll('.act-approve').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const { ok, data } = await apiFetch(`/api/bookings/${id}/approve`, { method: 'POST' });
        showToast(data.message || (ok ? 'Approved!' : 'Failed'), ok ? 'success' : 'danger');
        if (ok) renderManagerBookings(area);
      });
    });

    area.querySelectorAll('.act-reject').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('rejectBookingId').value = btn.getAttribute('data-id');
        document.getElementById('rejectReasonInput').value = '';
        document.getElementById('rejectTemplate').value = '';
        bootstrap.Modal.getOrCreateInstance(document.getElementById('rejectModal')).show();
      });
    });

    area.querySelectorAll('.act-paid').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const { ok, data } = await apiFetch(`/api/bookings/${id}/verify-payment`, {
          method: 'POST',
          body: JSON.stringify({ payment_status: 'paid', reference: `ARENA_GATE_${Date.now()}` })
        });
        showToast(data.message || (ok ? 'Marked as paid!' : 'Failed'), ok ? 'success' : 'danger');
        if (ok) renderManagerBookings(area);
      });
    });
  } catch (err) {
    area.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function renderManagerVerifyQR(area) {
  area.innerHTML = `
    <div class="row g-4">
      <div class="col-md-6">
        <div class="surface-card p-3 p-md-4 h-100">
          <h2 class="h6 fw-bold text-dark-green mb-2"><i class="bi bi-keyboard me-1"></i>Enter Booking Token</h2>
          <p class="small text-muted">Type the token shown on the customer's ticket (e.g. <code>PP-123456</code>).</p>
          <form id="verifyTokenForm" class="input-group mb-3">
            <input type="text" class="form-control" id="verifyTokenInput" placeholder="PP-123456" required>
            <button class="btn btn-primary-green fw-bold" type="submit">Verify</button>
          </form>
          <hr>
          <h2 class="h6 fw-bold text-dark-green mb-2"><i class="bi bi-camera me-1"></i>Or Scan QR Code</h2>
          <button class="btn btn-outline-green btn-sm mb-2" id="startScannerBtn"><i class="bi bi-qr-code-scan me-1"></i>Open Camera Scanner</button>
          <div id="qrReader" class="rounded-3 overflow-hidden"></div>
        </div>
      </div>
      <div class="col-md-6">
        <div class="surface-card p-3 p-md-4 h-100" id="verifyResultBox">
          <div class="text-center text-muted py-5">
            <i class="bi bi-qr-code fs-1 d-block mb-2"></i>
            Verified ticket details will appear here.
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('verifyTokenForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    lookupTicketForManager(document.getElementById('verifyTokenInput').value.trim());
  });

  document.getElementById('startScannerBtn')?.addEventListener('click', () => {
    if (typeof Html5Qrcode === 'undefined') {
      showToast('Camera QR library not loaded.', 'danger');
      return;
    }
    stopQrScanner();
    const scanner = new Html5Qrcode('qrReader');
    state.qrScanner = scanner;
    scanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: 220 },
      (decodedText) => {
        stopQrScanner();
        document.getElementById('verifyTokenInput').value = decodedText.trim();
        lookupTicketForManager(decodedText.trim());
      },
      () => {}
    ).catch((err) => {
      showToast('Camera access denied or unavailable.', 'warning');
      console.warn(err);
    });
  });
}

async function lookupTicketForManager(code) {
  const box = document.getElementById('verifyResultBox');
  if (!box || !code) return;
  box.innerHTML = `<div class="text-center py-4"><div class="spinner-border text-success"></div></div>`;

  try {
    const { ok, data } = await apiFetch(`/api/bookings/verify-pass/${encodeURIComponent(code)}`);
    if (!ok || !data.success || !data.booking) {
      box.innerHTML = `<div class="alert alert-danger mb-0">${escapeHtml(data.message || 'Booking not found.')}</div>`;
      return;
    }
    const b = data.booking;
    box.innerHTML = `
      <div class="mb-2">${statusBadge(b.status)} ${paymentBadge(b.payment_status)}</div>
      <div class="h5 fw-bold text-dark-green font-monospace mb-3">${escapeHtml(b.pass_code || '#' + b.id)}</div>
      <div class="small mb-3">
        <div class="d-flex justify-content-between py-1 border-bottom"><span class="text-muted">Customer</span><strong>${escapeHtml(b.username || 'Guest')}</strong></div>
        <div class="d-flex justify-content-between py-1 border-bottom"><span class="text-muted">Phone</span><strong>${escapeHtml(b.phone || '-')}</strong></div>
        <div class="d-flex justify-content-between py-1 border-bottom"><span class="text-muted">Date</span><strong>${fmtDate(b.booking_date)}</strong></div>
        <div class="d-flex justify-content-between py-1 border-bottom"><span class="text-muted">Time</span><strong>${fmtTime(b.start_time)} – ${fmtTime(b.end_time)} (${b.duration_hours}hr)</strong></div>
        <div class="d-flex justify-content-between py-1 border-bottom"><span class="text-muted">Activity</span><strong>${escapeHtml(activityNameByCode(b.purpose))}</strong></div>
        <div class="d-flex justify-content-between py-1"><span class="text-muted">Amount</span><strong class="text-mid-green fs-6">${fmtMoney(b.amount)}</strong></div>
      </div>
      <div class="d-grid gap-2">
        ${b.status !== 'cancelled' && b.payment_status !== 'paid'
          ? `<button class="btn btn-primary-green fw-bold" id="verifyMarkPaidBtn"><i class="bi bi-cash-coin me-1"></i>Mark as Paid (${fmtMoney(b.amount)})</button>`
          : ''}
        ${b.status === 'pending'
          ? `<button class="btn btn-outline-green fw-bold" id="verifyApproveBtn"><i class="bi bi-check-circle me-1"></i>Approve Booking</button>`
          : ''}
      </div>
    `;

    document.getElementById('verifyMarkPaidBtn')?.addEventListener('click', async () => {
      const { ok: pOk, data: pData } = await apiFetch(`/api/bookings/${b.id}/verify-payment`, {
        method: 'POST',
        body: JSON.stringify({ payment_status: 'paid', reference: `GATE_QR_${Date.now()}` })
      });
      showToast(pData.message || (pOk ? 'Marked as paid!' : 'Failed'), pOk ? 'success' : 'danger');
      if (pOk) lookupTicketForManager(code);
    });

    document.getElementById('verifyApproveBtn')?.addEventListener('click', async () => {
      const { ok: aOk, data: aData } = await apiFetch(`/api/bookings/${b.id}/approve`, { method: 'POST' });
      showToast(aData.message || (aOk ? 'Approved!' : 'Failed'), aOk ? 'success' : 'danger');
      if (aOk) lookupTicketForManager(code);
    });
  } catch (err) {
    box.innerHTML = `<div class="alert alert-danger mb-0">${escapeHtml(err.message)}</div>`;
  }
}

async function renderActivitiesManager(area) {
  await fetchAllActivities();
  area.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold text-dark-green mb-0">Allowed Activities & Hourly Pricing</h2>
      <button class="btn btn-sm btn-primary-green fw-semibold" id="addActivityBtn"><i class="bi bi-plus-lg me-1"></i>Add Activity</button>
    </div>
    <div class="surface-card overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover table-green mb-0">
          <thead>
            <tr>
              <th>Activity</th>
              <th>Hourly Price</th>
              <th>Status</th>
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody>
            ${state.allActivities.map((a) => `
              <tr>
                <td>
                  <div class="fw-bold text-dark-green">${escapeHtml(a.name)}</div>
                  <div class="small text-muted">${escapeHtml(a.description || '')}</div>
                </td>
                <td class="fw-bold text-mid-green">${fmtMoney(a.hourly_rate)}/hr</td>
                <td>${a.is_active ? '<span class="badge bg-success">Allowed</span>' : '<span class="badge bg-secondary">Hidden</span>'}</td>
                <td class="text-end">
                  <button class="btn btn-sm btn-outline-green edit-act-btn" data-json='${escapeHtml(JSON.stringify(a))}'>
                    <i class="bi bi-pencil me-1"></i>Edit
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('addActivityBtn')?.addEventListener('click', () => {
    document.getElementById('activityModalTitle').innerHTML = `<i class="bi bi-plus-circle me-2"></i>Add New Activity`;
    document.getElementById('activityCategorySlug').value = '';
    document.getElementById('activityName').value = '';
    document.getElementById('activityRate').value = '';
    document.getElementById('activityDesc').value = '';
    document.getElementById('activityActive').checked = true;
    bootstrap.Modal.getOrCreateInstance(document.getElementById('activityModal')).show();
  });

  area.querySelectorAll('.edit-act-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const a = JSON.parse(btn.getAttribute('data-json'));
      document.getElementById('activityModalTitle').innerHTML = `<i class="bi bi-pencil me-2"></i>Edit Activity & Price`;
      document.getElementById('activityCategorySlug').value = a.category;
      document.getElementById('activityName').value = a.name;
      document.getElementById('activityRate').value = a.hourly_rate;
      document.getElementById('activityDesc').value = a.description || '';
      document.getElementById('activityActive').checked = a.is_active !== false;
      bootstrap.Modal.getOrCreateInstance(document.getElementById('activityModal')).show();
    });
  });
}

async function renderManagerEnquiries(area) {
  try {
    const { data } = await apiFetch('/api/enquiries');
    const enquiries = data.enquiries || [];
    state.cachedEnquiries = enquiries;

    if (!enquiries.length) {
      area.innerHTML = `<div class="surface-card p-4 text-center text-muted">No enquiries yet.</div>`;
      return;
    }

    area.innerHTML = enquiries.map((eq) => {
      const waReplyMsg = eq.reply
        ? `Hello ${eq.name}, regarding your PitchPro enquiry (${eq.reference_code}): ${eq.reply}`
        : `Hello ${eq.name}, we received your PitchPro enquiry (${eq.reference_code}).`;
      return `
        <div class="surface-card p-3 mb-3">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <div>
              <span class="font-monospace fw-bold text-dark-green me-2">${escapeHtml(eq.reference_code)}</span>
              <span class="badge ${eq.status === 'answered' ? 'bg-success' : eq.status === 'closed' ? 'bg-secondary' : 'bg-warning text-dark'} text-uppercase">${escapeHtml(eq.status)}</span>
            </div>
            <div class="small text-muted">${fmtDate(eq.created_at)}</div>
          </div>
          <div class="small mb-1"><strong>${escapeHtml(eq.name)}</strong> · ${escapeHtml(eq.email)} · ${escapeHtml(eq.phone)}</div>
          <div class="small mb-2"><strong>${escapeHtml(eq.subject || 'Enquiry')}:</strong> ${escapeHtml(eq.message)}</div>
          ${eq.reply ? `<div class="p-2 rounded-3 bg-soft-green small mb-2"><strong>Reply:</strong> ${escapeHtml(eq.reply)}</div>` : ''}
          <div class="d-flex gap-2">
            <button class="btn btn-sm btn-primary-green reply-enq-btn" data-json='${escapeHtml(JSON.stringify(eq))}'><i class="bi bi-reply me-1"></i>${eq.reply ? 'Edit Reply' : 'Reply'}</button>
            <a class="btn btn-sm btn-whatsapp" href="${buildWhatsAppUrl(eq.phone, waReplyMsg)}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>Send on WhatsApp</a>
          </div>
        </div>
      `;
    }).join('');

    area.querySelectorAll('.reply-enq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eq = JSON.parse(btn.getAttribute('data-json'));
        document.getElementById('replyEnquiryId').value = eq.id;
        document.getElementById('enquiryPreviewBox').innerHTML = `<strong>${escapeHtml(eq.name)}</strong> (${escapeHtml(eq.reference_code)}): ${escapeHtml(eq.message)}`;
        document.getElementById('replyEnquiryText').value = eq.reply || '';
        bootstrap.Modal.getOrCreateInstance(document.getElementById('replyEnquiryModal')).show();
      });
    });
  } catch (err) {
    area.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

// =========================================================
// OWNER DASHBOARD (TOTALS, WHO PAID, LOGS, CSV DOWNLOAD)
// =========================================================

async function renderOwnerDashboard() {
  if (!state.user) return navigate('login');
  await fetchAllActivities();

  setRoot(`
    <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3">
      <div>
        <h1 class="h4 fw-bold text-dark-green mb-0"><i class="bi bi-graph-up-arrow me-2 text-mid-green"></i>Owner Dashboard</h1>
        <p class="small text-muted mb-0">Overview of total bookings, who paid, total collected, and activity logs.</p>
      </div>
      <div class="d-flex gap-2">
        <button class="btn btn-sm btn-primary-green fw-semibold" id="downloadCsvBtn"><i class="bi bi-download me-1"></i>Download CSV Report</button>
        <button class="btn btn-sm btn-outline-green" id="ownerRefreshBtn"><i class="bi bi-arrow-clockwise"></i></button>
      </div>
    </div>

    <div class="row g-3 mb-4" id="ownerKpiRow">
      <div class="col-6 col-lg-3"><div class="kpi-card"><div class="kpi-label">Total Bookings</div><div class="kpi-value" id="kpiTotal">-</div></div></div>
      <div class="col-6 col-lg-3"><div class="kpi-card"><div class="kpi-label">Paid Bookings</div><div class="kpi-value text-mid-green" id="kpiPaid">-</div></div></div>
      <div class="col-6 col-lg-3"><div class="kpi-card kpi-dark"><div class="kpi-label">Total Collected</div><div class="kpi-value" id="kpiRevenue">-</div></div></div>
      <div class="col-6 col-lg-3"><div class="kpi-card"><div class="kpi-label">Unpaid Amount</div><div class="kpi-value text-muted" id="kpiPending">-</div></div></div>
    </div>

    <ul class="nav nav-pills gap-2 mb-3 bg-soft-green p-2 rounded-3" id="ownerTabs">
      <li class="nav-item"><button class="nav-link ${state.ownerTab === 'paid' ? 'active' : ''}" data-tab="paid"><i class="bi bi-cash-stack me-1"></i>Who Paid</button></li>
      <li class="nav-item"><button class="nav-link ${state.ownerTab === 'all' ? 'active' : ''}" data-tab="all"><i class="bi bi-list-ul me-1"></i>All Bookings</button></li>
      <li class="nav-item"><button class="nav-link ${state.ownerTab === 'logs' ? 'active' : ''}" data-tab="logs"><i class="bi bi-journal-text me-1"></i>Activity Logs</button></li>
      <li class="nav-item"><button class="nav-link ${state.ownerTab === 'activities' ? 'active' : ''}" data-tab="activities"><i class="bi bi-tags me-1"></i>Activities & Prices</button></li>
    </ul>

    <div id="ownerTabContent"></div>
  `);

  document.getElementById('ownerRefreshBtn')?.addEventListener('click', () => loadOwnerData());
  document.getElementById('downloadCsvBtn')?.addEventListener('click', downloadOwnerCsv);
  document.querySelectorAll('#ownerTabs [data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ownerTab = btn.getAttribute('data-tab');
      document.querySelectorAll('#ownerTabs .nav-link').forEach((n) => n.classList.remove('active'));
      btn.classList.add('active');
      loadOwnerTab();
    });
  });

  await loadOwnerData();
}

async function loadOwnerData() {
  try {
    const { data } = await apiFetch('/api/bookings/admin/analytics');
    if (data.success && data.analytics) {
      const s = data.analytics.summary || {};
      document.getElementById('kpiTotal').textContent = s.total_bookings ?? 0;
      document.getElementById('kpiPaid').textContent = s.paid_bookings ?? 0;
      document.getElementById('kpiRevenue').textContent = fmtMoney(s.total_revenue || 0);
      document.getElementById('kpiPending').textContent = fmtMoney(s.pending_revenue || 0);
      state.cachedBookings = data.analytics.auditLog || [];
    }
  } catch (err) {
    showToast(err.message, 'danger');
  }
  loadOwnerTab();
}

async function loadOwnerTab() {
  const area = document.getElementById('ownerTabContent');
  if (!area) return;

  if (state.ownerTab === 'paid') {
    const paid = state.cachedBookings.filter((b) => b.payment_status === 'paid');
    if (!paid.length) {
      area.innerHTML = `<div class="surface-card p-4 text-center text-muted">No paid bookings recorded yet.</div>`;
      return;
    }
    area.innerHTML = `
      <div class="surface-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover table-green mb-0">
            <thead>
              <tr><th>Token</th><th>Who Paid</th><th>Phone</th><th>Date & Time</th><th>Activity</th><th>Amount</th><th>Paid At</th></tr>
            </thead>
            <tbody>
              ${paid.map((b) => `
                <tr>
                  <td class="font-monospace fw-bold text-dark-green text-nowrap">${escapeHtml(b.pass_code || '#' + b.id)}</td>
                  <td class="fw-semibold">${escapeHtml(b.captain_name || 'Guest')}</td>
                  <td>${escapeHtml(b.captain_phone || '-')}</td>
                  <td>${fmtDate(b.booking_date)} · ${fmtTime(b.start_time)}</td>
                  <td>${escapeHtml(activityNameByCode(b.purpose))}</td>
                  <td class="fw-bold text-mid-green text-nowrap">${fmtMoney(b.amount)}</td>
                  <td class="small text-muted text-nowrap">${fmtDateTime(b.paid_at)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (state.ownerTab === 'all') {
    const all = state.cachedBookings;
    if (!all.length) {
      area.innerHTML = `<div class="surface-card p-4 text-center text-muted">No bookings yet.</div>`;
      return;
    }
    area.innerHTML = `
      <div class="surface-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover table-green mb-0">
            <thead>
              <tr><th>Token</th><th>Customer</th><th>Slot</th><th>Activity</th><th>Status</th><th>Payment</th><th>Amount</th></tr>
            </thead>
            <tbody>
              ${all.map((b) => `
                <tr>
                  <td class="font-monospace fw-bold text-dark-green">${escapeHtml(b.pass_code || '#' + b.id)}</td>
                  <td>${escapeHtml(b.captain_name || 'Guest')}<div class="small text-muted">${escapeHtml(b.captain_phone || '')}</div></td>
                  <td>${fmtDate(b.booking_date)} · ${fmtTime(b.start_time)}</td>
                  <td>${escapeHtml(activityNameByCode(b.purpose))}</td>
                  <td>${statusBadge(b.status)}</td>
                  <td>${paymentBadge(b.payment_status)}</td>
                  <td class="fw-bold text-mid-green">${fmtMoney(b.amount)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (state.ownerTab === 'logs') {
    area.innerHTML = `<div class="text-center py-4"><div class="spinner-border text-success"></div></div>`;
    try {
      const { data } = await apiFetch('/api/bookings/admin/activity-logs?limit=150');
      const logs = data.logs || [];
      if (!logs.length) {
        area.innerHTML = `<div class="surface-card p-4 text-center text-muted">No activity logs yet.</div>`;
        return;
      }
      area.innerHTML = `
        <div class="surface-card overflow-hidden">
          <div class="table-responsive">
            <table class="table table-sm table-hover table-green mb-0">
              <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Details</th></tr></thead>
              <tbody>
                ${logs.map((l) => `
                  <tr>
                    <td class="small text-muted text-nowrap">${fmtDateTime(l.created_at)}</td>
                    <td><strong>${escapeHtml(l.actor_name)}</strong> <span class="badge bg-light text-dark border">${escapeHtml(l.actor_role)}</span></td>
                    <td><span class="badge bg-success-subtle text-success-emphasis">${escapeHtml(l.action)}</span></td>
                    <td class="small">${escapeHtml(l.details)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } catch (err) {
      area.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  } else if (state.ownerTab === 'activities') {
    await renderActivitiesManager(area);
  }
}

async function downloadOwnerCsv() {
  try {
    const res = await fetch('/api/bookings/admin/export-csv', {
      headers: { Authorization: `Bearer ${state.token}` }
    });
    if (!res.ok) throw new Error('Could not download report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pitchpro-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('CSV report downloaded!');
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

// =========================================================
// GLOBAL MODAL FORM HANDLERS
// =========================================================

function initModalForms() {
  document.getElementById('rejectTemplate')?.addEventListener('change', (e) => {
    if (e.target.value) {
      document.getElementById('rejectReasonInput').value = e.target.value;
    }
  });

  document.getElementById('rejectForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('rejectBookingId').value;
    const reason = document.getElementById('rejectReasonInput').value.trim();
    const { ok, data } = await apiFetch(`/api/bookings/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
    bootstrap.Modal.getInstance(document.getElementById('rejectModal'))?.hide();
    showToast(data.message || (ok ? 'Booking rejected.' : 'Failed'), ok ? 'success' : 'danger');
    if (ok && state.currentView === 'manager') loadManagerTab('bookings');
  });

  document.getElementById('replyEnquiryForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('replyEnquiryId').value;
    const reply = document.getElementById('replyEnquiryText').value.trim();
    const { ok, data } = await apiFetch(`/api/enquiries/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply, status: 'answered' })
    });
    bootstrap.Modal.getInstance(document.getElementById('replyEnquiryModal'))?.hide();
    showToast(data.message || (ok ? 'Reply saved!' : 'Failed'), ok ? 'success' : 'danger');
    if (ok && state.currentView === 'manager') loadManagerTab('enquiries');
  });

  document.getElementById('activityForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const slug = document.getElementById('activityCategorySlug').value;
    const payload = {
      name: document.getElementById('activityName').value.trim(),
      hourly_rate: parseFloat(document.getElementById('activityRate').value),
      description: document.getElementById('activityDesc').value.trim(),
      is_active: document.getElementById('activityActive').checked
    };

    const { ok, data } = slug
      ? await apiFetch(`/api/pricing/${encodeURIComponent(slug)}`, { method: 'PUT', body: JSON.stringify(payload) })
      : await apiFetch('/api/pricing', { method: 'POST', body: JSON.stringify(payload) });

    bootstrap.Modal.getInstance(document.getElementById('activityModal'))?.hide();
    showToast(data.message || (ok ? 'Saved!' : 'Failed'), ok ? 'success' : 'danger');
    if (ok) {
      await fetchPublicActivities();
      await fetchAllActivities();
      if (state.currentView === 'manager') loadManagerTab('activities');
      else if (state.currentView === 'owner') loadOwnerTab();
    }
  });
}
