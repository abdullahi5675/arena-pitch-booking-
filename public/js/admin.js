// Manager & Pitch Owner Operations Module

let liveTimerInterval = null;
let html5QrScannerInstance = null;

// =========================================================================
//  FACILITY MANAGER VIEWS (Review/Reject Queue, Dynamic Pricing, Gate Scanner)
// =========================================================================

/**
 * Manager Dashboard Landing View
 */
async function loadManagerDashboard() {
    if (!state.user || (state.user.role !== 'manager' && state.user.role !== 'owner' && !state.user.is_admin)) {
        loadLoginPage();
        return;
    }

    showSection(`
        <div class="dashboard-header">
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-3">
                <div>
                    <span class="badge bg-success bg-opacity-25 text-white border border-success border-opacity-50 py-1 px-3 fw-bold rounded-pill mb-2">
                        <i class="bi bi-person-gear me-1"></i> FACILITY MANAGER CONSOLE
                    </span>
                    <h2 class="fw-bold text-white mb-1">Pitch Operations & Gate Management</h2>
                    <p class="text-white-50 small mb-0">Review incoming bookings, update category pricing, scan QR passes, and monitor active matches.</p>
                </div>
                <div class="d-flex gap-2">
                    <button class="btn btn-warning fw-bold text-dark shadow-sm" id="btnTabQueue">
                        <i class="bi bi-hourglass-split me-1"></i>Approval Queue
                    </button>
                    <button class="btn btn-success fw-bold shadow-sm" id="btnTabScanner">
                        <i class="bi bi-qr-code-scan me-1"></i>Gate Scanner
                    </button>
                </div>
            </div>
        </div>

        <!-- Manager Quick Navigation Pills -->
        <div class="card p-2 border-0 shadow-sm rounded-4 mb-4 bg-white">
            <ul class="nav nav-pills nav-fill gap-2" id="managerNavTabs">
                <li class="nav-item">
                    <a class="nav-link active fw-bold" href="#" id="mgrTabQueue"><i class="bi bi-hourglass-split me-1"></i> 1. Approval Queue</a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold text-dark" href="#" id="mgrTabPricing"><i class="bi bi-tag-fill me-1"></i> 2. Dynamic Pricing</a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold text-dark" href="#" id="mgrTabScanner"><i class="bi bi-qr-code-scan me-1"></i> 3. Gate Reception Scanner</a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold text-dark" href="#" id="mgrTabAll"><i class="bi bi-journal-text me-1"></i> 4. Operations Log</a>
                </li>
            </ul>
        </div>

        <!-- Dynamic Content Container -->
        <div id="managerTabContent">
            <div class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
                <p class="text-muted mt-2">Loading manager data...</p>
            </div>
        </div>
    `);

    // Tab Event Listeners
    const queueTab = document.getElementById('mgrTabQueue');
    const pricingTab = document.getElementById('mgrTabPricing');
    const scannerTab = document.getElementById('mgrTabScanner');
    const allTab = document.getElementById('mgrTabAll');

    function setActiveTab(activeEl) {
        [queueTab, pricingTab, scannerTab, allTab].forEach(el => {
            el.classList.remove('active', 'bg-success', 'text-white');
            el.classList.add('text-dark');
        });
        activeEl.classList.remove('text-dark');
        activeEl.classList.add('active', 'bg-success', 'text-white');
    }

    queueTab.addEventListener('click', (e) => { e.preventDefault(); setActiveTab(queueTab); renderManagerQueue(); });
    pricingTab.addEventListener('click', (e) => { e.preventDefault(); setActiveTab(pricingTab); renderManagerPricing(); });
    scannerTab.addEventListener('click', (e) => { e.preventDefault(); setActiveTab(scannerTab); renderGateScanner(); });
    allTab.addEventListener('click', (e) => { e.preventDefault(); setActiveTab(allTab); renderOperationsLog(); });

    document.getElementById('btnTabQueue')?.addEventListener('click', () => { setActiveTab(queueTab); renderManagerQueue(); });
    document.getElementById('btnTabScanner')?.addEventListener('click', () => { setActiveTab(scannerTab); renderGateScanner(); });

    // Initial Tab
    renderManagerQueue();
}

/**
 * Manager Helper: Alias routes for direct navbar clicks
 */
function loadManagerQueueView() { loadManagerDashboard(); }
function loadManagerPricingView() {
    loadManagerDashboard();
    setTimeout(() => {
        const pricingTab = document.getElementById('mgrTabPricing');
        if (pricingTab) pricingTab.click();
    }, 100);
}
function loadGateScannerView() {
    loadManagerDashboard();
    setTimeout(() => {
        const scannerTab = document.getElementById('mgrTabScanner');
        if (scannerTab) scannerTab.click();
    }, 100);
}

/**
 * 1. Manager Approval & Rejection Queue
 */
async function renderManagerQueue() {
    const container = document.getElementById('managerTabContent');
    container.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-success"></div></div>';

    try {
        const res = await fetch('/api/bookings?status=pending', {
            headers: { 'Authorization': `Bearer ${state.token}` }
        });
        const data = await res.json();

        if (data.success && data.bookings && data.bookings.length > 0) {
            container.innerHTML = `
                <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
                    <div class="card-header bg-white py-3 px-4 d-flex justify-content-between align-items-center">
                        <div>
                            <h5 class="fw-bold mb-0 text-dark"><i class="bi bi-hourglass-split text-warning me-2"></i>Pending Booking Requests</h5>
                            <small class="text-muted">${data.bookings.length} reservations awaiting review</small>
                        </div>
                    </div>
                    <div class="table-responsive">
                        <table class="table table-hover align-middle">
                            <thead>
                                <tr>
                                    <th>Pass Code</th>
                                    <th>Captain & Opponent</th>
                                    <th>Category</th>
                                    <th>Date & Time</th>
                                    <th>Fee Due</th>
                                    <th>Phone / Contact</th>
                                    <th class="text-end">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${data.bookings.map(b => {
                                    const opponent = b.opponent_team_name ? ` vs <span class="fw-bold text-primary">${b.opponent_team_name}</span>` : '';
                                    return `
                                        <tr>
                                            <td><span class="font-monospace fw-bold text-dark">${b.pass_code}</span></td>
                                            <td>
                                                <div class="fw-bold">${b.username || 'Captain'}</div>
                                                <small class="text-muted">${opponent}</small>
                                            </td>
                                            <td><span class="badge bg-light text-dark border">${b.purpose.toUpperCase().replace('_', ' ')}</span></td>
                                            <td>
                                                <div>${b.booking_date}</div>
                                                <small class="text-muted">${b.start_time} - ${b.end_time} (${b.duration_hours}h)</small>
                                            </td>
                                            <td><strong class="text-success">₦${Number(b.amount).toLocaleString()}</strong></td>
                                            <td><small class="text-muted">${b.phone || 'N/A'}</small></td>
                                            <td class="text-end">
                                                <button class="btn btn-success btn-sm me-1 btn-approve" data-id="${b.id}" data-code="${b.pass_code}">
                                                    <i class="bi bi-check-lg me-1"></i>Approve
                                                </button>
                                                <button class="btn btn-outline-danger btn-sm btn-reject" data-id="${b.id}">
                                                    <i class="bi bi-x-lg me-1"></i>Reject
                                                </button>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            // Attach Approve Listeners
            container.querySelectorAll('.btn-approve').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const id = btn.getAttribute('data-id');
                    const code = btn.getAttribute('data-code');
                    btn.disabled = true;
                    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span>';

                    try {
                        const approveRes = await fetch(`/api/bookings/${id}/approve`, {
                            method: 'POST',
                            headers: { 'Authorization': `Bearer ${state.token}` }
                        });
                        const approveData = await approveRes.json();
                        if (approveData.success) {
                            alert(`✅ Booking #${id} (${code}) approved! Confirmation SMS dispatched.`);
                            renderManagerQueue();
                        } else {
                            alert(approveData.message || 'Approval failed');
                            btn.disabled = false;
                        }
                    } catch (err) {
                        alert('Error approving booking');
                        btn.disabled = false;
                    }
                });
            });

            // Attach Reject Listeners (Opens modal)
            container.querySelectorAll('.btn-reject').forEach(btn => {
                btn.addEventListener('click', () => {
                    const id = btn.getAttribute('data-id');
                    document.getElementById('rejectBookingId').value = id;
                    document.getElementById('rejectReasonText').value = '';
                    document.getElementById('rejectReasonSelect').value = '';
                    const modal = new bootstrap.Modal(document.getElementById('rejectModal'));
                    modal.show();
                });
            });

        } else {
            container.innerHTML = `
                <div class="card p-5 text-center border-0 shadow-sm rounded-4">
                    <div class="stat-icon bg-light text-success mx-auto mb-3" style="width: 70px; height: 70px; font-size: 2rem;">
                        <i class="bi bi-check2-circle"></i>
                    </div>
                    <h4 class="fw-bold">Queue is Clean!</h4>
                    <p class="text-muted">No pending bookings waiting for review at this moment.</p>
                </div>
            `;
        }
    } catch (e) {
        container.innerHTML = `<div class="alert alert-danger">Error loading queue: ${e.message}</div>`;
    }
}

// Rejection Form Submission
document.addEventListener('DOMContentLoaded', () => {
    const rejectReasonSelect = document.getElementById('rejectReasonSelect');
    const rejectReasonText = document.getElementById('rejectReasonText');

    rejectReasonSelect?.addEventListener('change', () => {
        if (rejectReasonSelect.value && rejectReasonSelect.value !== 'custom') {
            rejectReasonText.value = rejectReasonSelect.value;
        }
    });

    const rejectForm = document.getElementById('rejectForm');
    rejectForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('rejectBookingId').value;
        const reason = rejectReasonText.value.trim();
        const confirmBtn = document.getElementById('confirmRejectBtn');

        if (!reason) {
            alert('Please provide a rejection reason.');
            return;
        }

        confirmBtn.disabled = true;
        confirmBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Rejecting...';

        try {
            const res = await fetch(`/api/bookings/${id}/reject`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${state.token}`
                },
                body: JSON.stringify({ reason })
            });

            const data = await res.json();
            if (data.success) {
                bootstrap.Modal.getInstance(document.getElementById('rejectModal')).hide();
                alert(`❌ Booking #${id} rejected. Reason recorded and SMS notification dispatched.`);
                renderManagerQueue();
            } else {
                alert(data.message || 'Failed to reject booking');
            }
        } catch (err) {
            alert('Error during rejection request');
        } finally {
            confirmBtn.disabled = false;
            confirmBtn.innerHTML = 'Confirm Rejection & Send SMS';
        }
    });
});

/**
 * 2. Dynamic Pricing Engine Manager
 */
async function renderManagerPricing() {
    const container = document.getElementById('managerTabContent');
    container.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-success"></div></div>';

    await fetchPricingData();

    container.innerHTML = `
        <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
            <div class="card-header bg-white py-3 px-4 d-flex justify-content-between align-items-center">
                <div>
                    <h5 class="fw-bold mb-0 text-dark"><i class="bi bi-tag-fill text-success me-2"></i>Pitch Category Dynamic Pricing Engine</h5>
                    <small class="text-muted">Set or adjust hourly rates per category. Changes apply immediately to new reservations.</small>
                </div>
            </div>
            <div class="table-responsive">
                <table class="table table-hover align-middle">
                    <thead>
                        <tr>
                            <th>Category</th>
                            <th>Purpose Title</th>
                            <th>Description</th>
                            <th>Current Hourly Rate</th>
                            <th class="text-end">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${state.pricing.map(p => `
                            <tr>
                                <td><span class="badge bg-light text-dark border font-monospace">${p.category}</span></td>
                                <td><strong class="text-dark">${p.name}</strong></td>
                                <td><small class="text-muted">${p.description || 'Standard access'}</small></td>
                                <td><h5 class="text-success fw-bold mb-0">₦${Number(p.hourly_rate).toLocaleString()}<small class="text-muted fs-6 fw-normal">/hr</small></h5></td>
                                <td class="text-end">
                                    <button class="btn btn-outline-success btn-sm btn-edit-pricing" data-category="${p.category}" data-name="${p.name}" data-rate="${p.hourly_rate}">
                                        <i class="bi bi-pencil-square me-1"></i>Update Rate
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    // Attach Edit Pricing Listeners
    container.querySelectorAll('.btn-edit-pricing').forEach(btn => {
        btn.addEventListener('click', () => {
            const cat = btn.getAttribute('data-category');
            const name = btn.getAttribute('data-name');
            const rate = btn.getAttribute('data-rate');

            document.getElementById('editPricingCategory').value = cat;
            document.getElementById('editPricingName').value = name;
            document.getElementById('editHourlyRate').value = rate;

            const modal = new bootstrap.Modal(document.getElementById('editPricingModal'));
            modal.show();
        });
    });
}

// Edit Pricing Form Submission
document.addEventListener('DOMContentLoaded', () => {
    const editPricingForm = document.getElementById('editPricingForm');
    editPricingForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const cat = document.getElementById('editPricingCategory').value;
        const rate = document.getElementById('editHourlyRate').value;
        const saveBtn = document.getElementById('savePricingBtn');

        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...';

        try {
            const res = await fetch(`/api/pricing/${cat}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${state.token}`
                },
                body: JSON.stringify({ hourly_rate: rate })
            });

            const data = await res.json();
            if (data.success) {
                bootstrap.Modal.getInstance(document.getElementById('editPricingModal')).hide();
                alert(data.message || 'Pricing rate updated successfully!');
                await fetchPricingData();
                renderManagerPricing();
            } else {
                alert(data.message || 'Failed to update rate');
            }
        } catch (err) {
            alert('Error updating pricing rate');
        } finally {
            saveBtn.disabled = false;
            saveBtn.innerHTML = 'Save & Apply Rate';
        }
    });
});

// Synthetic Audio Beep for QR Scanner
function playScannerBeep() {
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = 880; // A5 note
        gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        oscillator.start();
        oscillator.stop(audioCtx.currentTime + 0.15);
    } catch (e) {}
}

let html5QrCodeDirect = null;
let isScannerActive = false;

/**
 * 3. Gate Reception Scanner & Live Anti-Cheating Timer (Ultra-Stable QR Engine)
 */
function renderGateScanner() {
    const container = document.getElementById('managerTabContent');
    container.innerHTML = `
        <div class="row g-4 justify-content-center">
            <!-- Left Column: Camera Scanner & Image Upload -->
            <div class="col-lg-6">
                <div class="card p-4 border-0 shadow-sm rounded-4">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h5 class="fw-bold mb-0 text-dark"><i class="bi bi-qr-code-scan me-2 text-success"></i>Gate Scanner Station</h5>
                        <span class="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25 py-2 px-3 fw-bold" id="scannerStatusBadge">
                            <i class="bi bi-camera-video me-1"></i>Ready
                        </span>
                    </div>

                    <!-- Scanner Mode Switcher -->
                    <ul class="nav nav-pills nav-fill mb-3 bg-light p-1 rounded-3 small">
                        <li class="nav-item">
                            <a class="nav-link active py-2 fw-bold" href="#" id="modeLiveCamera"><i class="bi bi-camera me-1"></i> Live Webcam</a>
                        </li>
                        <li class="nav-item">
                            <a class="nav-link py-2 fw-bold text-dark" href="#" id="modeUploadQr"><i class="bi bi-image me-1"></i> Scan QR Image</a>
                        </li>
                    </ul>

                    <!-- Live Camera Viewport Container -->
                    <div id="cameraViewportSection">
                        <div class="mb-3 d-flex gap-2">
                            <select class="form-select form-select-sm" id="cameraSelect">
                                <option value="environment">📷 Rear / Environment Camera</option>
                                <option value="user">📷 Front / Webcam</option>
                            </select>
                            <button class="btn btn-success btn-sm px-3 fw-bold text-nowrap" id="btnToggleLiveCamera">
                                <i class="bi bi-camera-video me-1"></i><span id="btnCameraText">Start Camera</span>
                            </button>
                        </div>
                        <div id="qrDirectReader" style="width: 100%; min-height: 250px; background: #0b1320; border-radius: 14px; overflow: hidden;" class="position-relative d-flex align-items-center justify-content-center">
                            <div class="text-center text-white-50 p-4" id="cameraPlaceholder">
                                <i class="bi bi-camera fs-1 d-block mb-2 text-success"></i>
                                <span>Click <strong>"Start Camera"</strong> to scan ticket barcodes</span>
                            </div>
                        </div>
                    </div>

                    <!-- Upload Image Viewport Container -->
                    <div id="uploadViewportSection" class="d-none">
                        <div class="p-4 border-2 border-dashed rounded-3 text-center bg-light">
                            <i class="bi bi-file-earmark-image fs-1 text-primary d-block mb-2"></i>
                            <h6 class="fw-bold mb-1">Upload QR Code Ticket Screenshot</h6>
                            <p class="text-muted small mb-3">Drag & drop or select match ticket image (PNG/JPG)</p>
                            <input type="file" class="form-control form-control-sm mx-auto" id="qrFileInput" accept="image/*" style="max-width: 280px;">
                        </div>
                    </div>

                    <div class="alert alert-info py-2 px-3 small mt-3 mb-0 rounded-3">
                        <i class="bi bi-info-circle-fill me-1"></i> <strong>Tip:</strong> Camera scanning works on <code>localhost</code> and live <code>HTTPS</code> sites. On phones, ensure browser camera permission is allowed.
                    </div>
                </div>
            </div>

            <!-- Right Column: Manual Code Input & Verification Action -->
            <div class="col-lg-6">
                <div class="card p-4 border-0 shadow-sm rounded-4">
                    <h5 class="fw-bold mb-3"><i class="bi bi-keyboard me-2 text-primary"></i>Manual Pass Code / Barcode Gun</h5>
                    <form id="manualVerifyForm" class="mb-3">
                        <label for="manualPassInput" class="form-label text-muted small fw-semibold">Enter Reference Code from Captain's Pass</label>
                        <div class="input-group input-group-lg mb-2">
                            <span class="input-group-text bg-light font-monospace fw-bold">PP-</span>
                            <input type="text" class="form-control font-monospace fw-bold" id="manualPassInput" placeholder="103236" maxlength="10" autocomplete="off" required>
                            <button class="btn btn-primary px-4 fw-bold" type="submit" id="btnVerifyCode">
                                <span>Verify</span>
                            </button>
                        </div>
                    </form>

                    <!-- Verification Result Display Box -->
                    <div id="scanResultBox" class="d-none"></div>
                </div>
            </div>
        </div>
    `;

    // Mode switching handlers
    const modeLiveCamera = document.getElementById('modeLiveCamera');
    const modeUploadQr = document.getElementById('modeUploadQr');
    const cameraSection = document.getElementById('cameraViewportSection');
    const uploadSection = document.getElementById('uploadViewportSection');

    modeLiveCamera?.addEventListener('click', (e) => {
        e.preventDefault();
        modeLiveCamera.classList.add('active', 'bg-success', 'text-white');
        modeUploadQr.classList.remove('active', 'bg-success', 'text-white');
        cameraSection.classList.remove('d-none');
        uploadSection.classList.add('d-none');
    });

    modeUploadQr?.addEventListener('click', (e) => {
        e.preventDefault();
        modeUploadQr.classList.add('active', 'bg-success', 'text-white');
        modeLiveCamera.classList.remove('active', 'bg-success', 'text-white');
        uploadSection.classList.remove('d-none');
        cameraSection.classList.add('d-none');
        stopDirectCamera();
    });

    // File scan handler
    const fileInput = document.getElementById('qrFileInput');
    fileInput?.addEventListener('change', async (e) => {
        if (!e.target.files || e.target.files.length === 0) return;
        const file = e.target.files[0];

        try {
            const scanner = new Html5Qrcode("qrDirectReader");
            const decodedText = await scanner.scanFile(file, true);
            playScannerBeep();
            handleVerifyPass(decodedText);
        } catch (err) {
            alert('Could not find a valid QR Code in this image. Please ensure the QR Code is clearly visible.');
        }
    });

    // Live Camera start/stop toggle
    const btnToggleCamera = document.getElementById('btnToggleLiveCamera');
    btnToggleCamera?.addEventListener('click', () => {
        if (isScannerActive) {
            stopDirectCamera();
        } else {
            startDirectCamera();
        }
    });

    // Manual Form Submit
    document.getElementById('manualVerifyForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        let code = document.getElementById('manualPassInput').value.trim();
        if (!code.startsWith('PP-')) code = `PP-${code}`;
        handleVerifyPass(code);
    });
}

/**
 * Starts Camera using Html5Qrcode
 */
async function startDirectCamera() {
    const btn = document.getElementById('btnToggleLiveCamera');
    const btnText = document.getElementById('btnCameraText');
    const statusBadge = document.getElementById('scannerStatusBadge');
    const placeholder = document.getElementById('cameraPlaceholder');
    const cameraSelect = document.getElementById('cameraSelect');

    if (placeholder) placeholder.classList.add('d-none');

    try {
        if (html5QrCodeDirect) {
            try { await html5QrCodeDirect.stop(); } catch (e) {}
        }

        html5QrCodeDirect = new Html5Qrcode("qrDirectReader");

        const selectedFacing = cameraSelect ? cameraSelect.value : "environment";
        const config = { fps: 12, qrbox: { width: 220, height: 220 }, aspectRatio: 1.0 };

        await html5QrCodeDirect.start(
            { facingMode: selectedFacing },
            config,
            (decodedText) => {
                // Successful Scan Callback
                playScannerBeep();
                handleVerifyPass(decodedText);
            },
            (error) => {
                // Background frame parsing error (silent)
            }
        );

        isScannerActive = true;
        if (btn) btn.className = 'btn btn-danger btn-sm px-3 fw-bold text-nowrap';
        if (btnText) btnText.textContent = 'Stop Camera';
        if (statusBadge) {
            statusBadge.className = 'badge bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25 py-2 px-3 fw-bold';
            statusBadge.innerHTML = '<i class="bi bi-record-fill me-1"></i>Scanning Live';
        }

    } catch (err) {
        console.error('Camera startup error:', err);
        alert(`Camera access notice: ${err.message || 'Please check browser camera permissions'}. You can also use "Scan QR Image" or Manual Pass Code.`);
        stopDirectCamera();
    }
}

/**
 * Stops Camera gracefully
 */
async function stopDirectCamera() {
    const btn = document.getElementById('btnToggleLiveCamera');
    const btnText = document.getElementById('btnCameraText');
    const statusBadge = document.getElementById('scannerStatusBadge');
    const placeholder = document.getElementById('cameraPlaceholder');

    if (html5QrCodeDirect && isScannerActive) {
        try {
            await html5QrCodeDirect.stop();
        } catch (e) {}
    }

    isScannerActive = false;
    if (placeholder) placeholder.classList.remove('d-none');
    if (btn) btn.className = 'btn btn-success btn-sm px-3 fw-bold text-nowrap';
    if (btnText) btnText.textContent = 'Start Camera';
    if (statusBadge) {
        statusBadge.className = 'badge bg-success bg-opacity-10 text-success border border-success border-opacity-25 py-2 px-3 fw-bold';
        statusBadge.innerHTML = '<i class="bi bi-camera-video me-1"></i>Ready';
    }
}

/**
 * Verifies Pass Code and displays Reception Action Card
 */
async function handleVerifyPass(passCode) {
    const resultBox = document.getElementById('scanResultBox');
    if (!resultBox) return;

    resultBox.className = 'card p-4 border-0 rounded-4 shadow-sm mt-3 bg-light';
    resultBox.innerHTML = '<div class="text-center py-3"><div class="spinner-border text-success"></div><p class="text-muted small mt-2">Verifying match pass...</p></div>';

    try {
        const res = await fetch(`/api/bookings/verify-pass/${passCode}`, {
            headers: { 'Authorization': `Bearer ${state.token}` }
        });
        const data = await res.json();

        if (data.success && data.booking) {
            const b = data.booking;
            const opponent = b.opponent_team_name ? ` vs ${b.opponent_team_name}` : '';
            const feeDue = Number(b.amount || 0).toLocaleString();

            let actionHtml = '';

            if (data.isExpired) {
                actionHtml = `
                    <div class="alert alert-danger py-2 mb-3 fw-bold">
                        <i class="bi bi-x-octagon me-2"></i>PASS EXPIRED & CONCLUDED
                    </div>
                `;
            } else if (b.is_checked_in) {
                actionHtml = `
                    <div class="alert alert-info py-2 mb-3">
                        <i class="bi bi-stopwatch me-1"></i>Match Already Checked-In & Live!
                    </div>
                    <div class="text-center bg-dark text-success p-3 rounded-3 mb-3">
                        <span class="text-white-50 small d-block mb-1">LIVE GAME CLOCK</span>
                        <div id="liveMatchTimer">00:00:00</div>
                    </div>
                `;
                startLiveMatchCountdown(data.remainingSeconds);
            } else {
                actionHtml = `
                    <div class="d-grid">
                        <button class="btn btn-success btn-lg py-3 fw-bold shadow" id="btnCollectAndStart" data-id="${b.id}" data-fee="${b.amount}">
                            <i class="bi bi-cash-coin me-2"></i>Collect ₦${feeDue} & Start Match Live
                        </button>
                    </div>
                `;
            }

            resultBox.innerHTML = `
                <div class="d-flex justify-content-between align-items-start mb-3">
                    <div>
                        <span class="badge bg-success py-2 px-3 fw-bold rounded-pill">VERIFIED PASS</span>
                        <h4 class="fw-bold text-dark mt-2 mb-0">${b.username || 'Captain'}${opponent}</h4>
                    </div>
                    <span class="pass-code-pill fs-6">${b.pass_code}</span>
                </div>

                <div class="row g-2 mb-3 small">
                    <div class="col-6"><span class="text-muted">Category:</span> <strong>${b.purpose.toUpperCase().replace('_', ' ')}</strong></div>
                    <div class="col-6"><span class="text-muted">Duration:</span> <strong>${b.duration_hours} Hour(s)</strong></div>
                    <div class="col-6"><span class="text-muted">Date & Time:</span> <strong>${b.booking_date} (${b.start_time})</strong></div>
                    <div class="col-6"><span class="text-muted">Fee Amount:</span> <strong class="text-success fs-6">₦${feeDue}</strong></div>
                </div>

                ${actionHtml}
            `;

            document.getElementById('btnCollectAndStart')?.addEventListener('click', async () => {
                const id = b.id;
                const btn = document.getElementById('btnCollectAndStart');
                btn.disabled = true;
                btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Recording Payment & Starting...';

                try {
                    // Record Payment
                    await fetch(`/api/bookings/${id}/verify-payment`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${state.token}`
                        },
                        body: JSON.stringify({ reference: `GATE_CASH_${Date.now()}`, payment_status: 'paid' })
                    });

                    // Kickoff match live timer
                    const startRes = await fetch(`/api/bookings/${id}/check-in`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${state.token}` }
                    });
                    const startData = await startRes.json();

                    if (startData.success) {
                        alert(`⚽ Match is officially LIVE! Cash fee of ₦${feeDue} recorded.`);
                        handleVerifyPass(b.pass_code);
                    }
                } catch (e) {
                    alert('Error starting match');
                }
            });

        } else {
            resultBox.innerHTML = `
                <div class="alert alert-danger py-3 text-center mb-0">
                    <i class="bi bi-exclamation-triangle-fill fs-3 d-block mb-2"></i>
                    <strong>${data.message || 'Invalid Pass Code'}</strong>
                </div>
            `;
        }
    } catch (e) {
        resultBox.innerHTML = `<div class="alert alert-danger">Error verifying pass code.</div>`;
    }
}

/**
 * Live Countdown Clock
 */
function startLiveMatchCountdown(totalSeconds) {
    if (liveTimerInterval) clearInterval(liveTimerInterval);

    let remaining = totalSeconds;
    const timerEl = document.getElementById('liveMatchTimer');
    if (!timerEl) return;

    function tick() {
        if (remaining <= 0) {
            clearInterval(liveTimerInterval);
            timerEl.textContent = "00:00:00 [TIME'S UP!]";
            timerEl.classList.add('text-danger');
            return;
        }

        const hrs = Math.floor(remaining / 3600);
        const mins = Math.floor((remaining % 3600) / 60);
        const secs = remaining % 60;

        timerEl.textContent = `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        remaining--;
    }

    tick();
    liveTimerInterval = setInterval(tick, 1000);
}

/**
 * 4. Manager Operations Log
 */
async function renderOperationsLog() {
    const container = document.getElementById('managerTabContent');
    container.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-success"></div></div>';

    try {
        const res = await fetch('/api/bookings', {
            headers: { 'Authorization': `Bearer ${state.token}` }
        });
        const data = await res.json();

        if (data.success && data.bookings) {
            container.innerHTML = `
                <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
                    <div class="card-header bg-white py-3 px-4">
                        <h5 class="fw-bold mb-0 text-dark"><i class="bi bi-journal-text text-primary me-2"></i>Operations Log & Fixture History</h5>
                    </div>
                    <div class="table-responsive">
                        <table class="table table-hover align-middle small">
                            <thead>
                                <tr>
                                    <th>Pass Code</th>
                                    <th>Fixture / Teams</th>
                                    <th>Category</th>
                                    <th>Date & Time</th>
                                    <th>Fee</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${data.bookings.map(b => `
                                    <tr>
                                        <td><span class="font-monospace fw-bold">${b.pass_code}</span></td>
                                        <td><strong>${b.username || 'Captain'}</strong>${b.opponent_team_name ? ' vs ' + b.opponent_team_name : ''}</td>
                                        <td><span class="badge bg-light text-dark border">${b.purpose}</span></td>
                                        <td>${b.booking_date} (${b.start_time} - ${b.end_time})</td>
                                        <td><strong class="text-success">₦${Number(b.amount).toLocaleString()}</strong></td>
                                        <td><span class="badge bg-secondary">${b.status}</span></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }
    } catch (e) {
        container.innerHTML = `<div class="alert alert-danger">Error loading log</div>`;
    }
}


// =========================================================================
//  PITCH OWNER EXECUTIVE SUITE (Takings, Remittance Reconciliation, Charts)
// =========================================================================

/**
 * Pitch Owner Executive Suite Landing View
 */
async function loadOwnerDashboard() {
    if (!state.user || (state.user.role !== 'owner' && !state.user.is_admin)) {
        loadLoginPage();
        return;
    }

    showSection(`
        <div class="dashboard-header">
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-3">
                <div>
                    <span class="badge bg-warning text-dark py-1 px-3 fw-bold rounded-pill mb-2">
                        <i class="bi bi-shield-shaded me-1"></i> PITCH OWNER EXECUTIVE SUITE
                    </span>
                    <h2 class="fw-bold text-white mb-1">Financial Takings & Facility Oversight</h2>
                    <p class="text-white-50 small mb-0">Reconcile gate payments gathered, monitor pitch activities, and review category revenues.</p>
                </div>
                <div class="d-flex gap-2">
                    <select class="form-select fw-bold bg-white text-dark shadow-sm" id="ownerPeriodFilter">
                        <option value="today" selected>📅 Today's Gate Takings</option>
                        <option value="week">📅 This Week</option>
                        <option value="month">📅 This Month</option>
                        <option value="year">📅 Full Year</option>
                    </select>
                </div>
            </div>
        </div>

        <!-- Executive Summary Stat Cards -->
        <div class="row g-3 mb-4" id="ownerStatCards">
            <div class="col-md-3 col-sm-6">
                <div class="kpi-card">
                    <div class="d-flex justify-content-between align-items-center">
                        <span class="kpi-label">Gate Revenue</span>
                        <div class="kpi-icon bg-success bg-opacity-10 text-success"><i class="bi bi-cash-stack"></i></div>
                    </div>
                    <div class="kpi-value text-success" id="statRevenue">₦0</div>
                    <small class="text-muted mt-1">Verified cash & POS</small>
                </div>
            </div>
            <div class="col-md-3 col-sm-6">
                <div class="kpi-card">
                    <div class="d-flex justify-content-between align-items-center">
                        <span class="kpi-label">Active on Turf</span>
                        <div class="kpi-icon bg-danger bg-opacity-10 text-danger"><i class="bi bi-record-circle"></i></div>
                    </div>
                    <div class="kpi-value text-danger" id="statLiveMatches">0</div>
                    <small class="text-muted mt-1">Live game timers</small>
                </div>
            </div>
            <div class="col-md-3 col-sm-6">
                <div class="kpi-card">
                    <div class="d-flex justify-content-between align-items-center">
                        <span class="kpi-label">Hours Played</span>
                        <div class="kpi-icon bg-primary bg-opacity-10 text-primary"><i class="bi bi-stopwatch"></i></div>
                    </div>
                    <div class="kpi-value text-primary" id="statTotalHours">0h</div>
                    <small class="text-muted mt-1">Total pitch occupancy</small>
                </div>
            </div>
            <div class="col-md-3 col-sm-6">
                <div class="kpi-card">
                    <div class="d-flex justify-content-between align-items-center">
                        <span class="kpi-label">Total Bookings</span>
                        <div class="kpi-icon bg-warning bg-opacity-10 text-warning"><i class="bi bi-ticket-perforated"></i></div>
                    </div>
                    <div class="kpi-value text-dark" id="statTotalBookings">0</div>
                    <small class="text-muted mt-1">Across all categories</small>
                </div>
            </div>
        </div>

        <!-- Revenue Analytics Chart -->
        <div class="card p-4 border-0 shadow-sm rounded-4 mb-4">
            <h5 class="fw-bold mb-3"><i class="bi bi-graph-up text-success me-2"></i>Financial Revenue Trend</h5>
            <div style="height: 260px;">
                <canvas id="ownerRevenueChart"></canvas>
            </div>
        </div>

        <!-- Gate Remittance & Audit Reconciliation Table -->
        <div class="card border-0 shadow-sm rounded-4 overflow-hidden mb-4" id="ownerAuditCard">
            <div class="card-header bg-white py-3 px-4 d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div>
                    <h5 class="fw-bold mb-0 text-dark"><i class="bi bi-receipt text-primary me-2"></i>Gate Takings & Remittance Reconciliation Audit</h5>
                    <small class="text-muted">Exact breakdown of all bookings, fees collected on arrival, and staff reconciliations</small>
                </div>
            </div>
            <div class="table-responsive" id="ownerAuditTableContainer">
                <div class="text-center py-4"><div class="spinner-border text-success"></div></div>
            </div>
        </div>
    `);

    const filterSelect = document.getElementById('ownerPeriodFilter');
    filterSelect.addEventListener('change', () => fetchAndRenderOwnerAnalytics(filterSelect.value));

    fetchAndRenderOwnerAnalytics(filterSelect.value);
}

/**
 * Fetch and render Owner Financial Analytics & Audit Table
 */
let revenueChartInstance = null;

async function fetchAndRenderOwnerAnalytics(period = 'today') {
    try {
        const res = await fetch(`/api/bookings/admin/analytics?period=${period}`, {
            headers: { 'Authorization': `Bearer ${state.token}` }
        });
        const data = await res.json();

        if (data.success && data.analytics) {
            const sum = data.analytics.summary || {};
            const audit = data.analytics.auditLog || [];
            const timeline = data.analytics.timeline || [];

            // Update stats
            document.getElementById('statRevenue').textContent = `₦${Number(sum.total_revenue || 0).toLocaleString()}`;
            document.getElementById('statLiveMatches').textContent = sum.active_live_matches || 0;
            document.getElementById('statTotalHours').textContent = `${sum.total_hours_booked || 0} hrs`;
            document.getElementById('statTotalBookings').textContent = sum.total_bookings || 0;

            // Render Audit Table
            const tableContainer = document.getElementById('ownerAuditTableContainer');
            if (audit.length > 0) {
                tableContainer.innerHTML = `
                    <table class="table table-hover align-middle small">
                        <thead>
                            <tr>
                                <th>Pass Code</th>
                                <th>Date & Time</th>
                                <th>Fixture / Captain</th>
                                <th>Category</th>
                                <th>Rate (₦/hr)</th>
                                <th>Duration</th>
                                <th>Fee Collected</th>
                                <th>Gate Status</th>
                                <th>Staff / Approved By</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${audit.map(b => {
                                const opponent = b.opponent_team_name ? ` vs ${b.opponent_team_name}` : '';
                                const isPaid = b.payment_status === 'paid';
                                return `
                                    <tr>
                                        <td><span class="font-monospace fw-bold">${b.pass_code}</span></td>
                                        <td>${b.booking_date} <small class="text-muted">(${b.start_time})</small></td>
                                        <td>
                                            <strong class="text-dark">${b.captain_name || 'Captain'}${opponent}</strong>
                                            <small class="text-muted d-block">${b.captain_phone || ''}</small>
                                        </td>
                                        <td><span class="badge bg-light text-dark border">${b.purpose}</span></td>
                                        <td>₦${Number(b.hourly_rate_at_booking || 15000).toLocaleString()}</td>
                                        <td>${b.duration_hours}h</td>
                                        <td><strong class="${isPaid ? 'text-success' : 'text-danger'}">₦${Number(b.amount).toLocaleString()}</strong></td>
                                        <td>
                                            <span class="badge ${isPaid ? 'bg-success' : 'bg-warning text-dark'}">
                                                ${isPaid ? 'PAID AT GATE' : 'UNPAID'}
                                            </span>
                                        </td>
                                        <td><small class="text-muted">${b.approved_by_name || 'Staff'}</small></td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                `;
            } else {
                tableContainer.innerHTML = '<div class="p-5 text-center text-muted">No records found for this selected period.</div>';
            }

            // Render Revenue Trend Chart
            const chartCanvas = document.getElementById('ownerRevenueChart');
            if (chartCanvas) {
                if (revenueChartInstance) revenueChartInstance.destroy();

                const labels = timeline.length ? timeline.map(t => t.date) : ['Today'];
                const values = timeline.length ? timeline.map(t => parseFloat(t.revenue)) : [parseFloat(sum.total_revenue || 0)];

                revenueChartInstance = new Chart(chartCanvas, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Gate Takings Collected (₦)',
                            data: values,
                            backgroundColor: '#059669',
                            borderRadius: 6
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                            y: {
                                beginAtZero: true,
                                ticks: { callback: (val) => '₦' + val.toLocaleString() }
                            }
                        }
                    }
                });
            }
        }
    } catch (e) {
        console.error('Owner analytics error:', e);
    }
}

/**
 * Direct aliases for navbar navigation
 */
function loadOwnerRemittanceView() {
    loadOwnerDashboard();
    window.scrollTo({ top: 300, behavior: 'smooth' });
}

function loadOwnerPricingView() {
    loadManagerDashboard();
    setTimeout(() => {
        const pricingTab = document.getElementById('mgrTabPricing');
        if (pricingTab) pricingTab.click();
    }, 100);
}

function loadOwnerAuditLogView() {
    loadOwnerDashboard();
    window.scrollTo({ top: 550, behavior: 'smooth' });
}
