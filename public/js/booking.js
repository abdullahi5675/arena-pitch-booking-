// Booking & Captain Tracking Module

/**
 * Renders the Captain Pitch Booking Page
 */
async function loadBookingPage() {
    if (!state.user) {
        loadLoginPage();
        return;
    }

    if (state.pricing.length === 0) {
        await fetchPricingData();
    }

    const today = new Date().toISOString().split('T')[0];

    showSection(`
        <div class="row justify-content-center py-2">
            <div class="col-lg-9 col-md-11">
                <div class="card shadow-sm border-0 rounded-4">
                    <div class="card-header bg-gradient bg-success text-white p-4 rounded-top-4">
                        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                            <div>
                                <h3 class="mb-1 fw-bold"><i class="bi bi-calendar-plus me-2"></i>Book Pitch Reservation</h3>
                                <small class="text-white-50">Reserve match fixture or event • Collect fee & pay on arrival at the gate</small>
                            </div>
                            <button class="btn btn-outline-light btn-sm" id="btnMyPassesTop">
                                <i class="bi bi-ticket-perforated me-1"></i>My Match Passes
                            </button>
                        </div>
                    </div>

                    <div class="card-body p-4 p-md-5">
                        <div id="bookingAlert" class="alert alert-danger py-2 small d-none"></div>

                        <form id="bookingForm">
                            <!-- Booking Purpose Category -->
                            <div class="row g-3 mb-4">
                                <div class="col-md-6">
                                    <label for="bookingPurpose" class="form-label fw-bold">Select Category / Purpose</label>
                                    <select class="form-select form-select-lg fw-semibold" id="bookingPurpose" required>
                                        <option value="football_match" selected>⚽ Standard 7-a-side Match (2 Teams)</option>
                                        <option value="training">🏃 Squad Tactical Training & Drills</option>
                                        <option value="event">🏆 Tournament / Corporate Sports Day</option>
                                        <option value="wedding">🎉 Wedding Reception & Celebration</option>
                                        <option value="other">📌 Other Custom Pitch Activity</option>
                                    </select>
                                </div>
                                <div class="col-md-6">
                                    <label for="durationHours" class="form-label fw-bold">Duration (Hours)</label>
                                    <select class="form-select form-select-lg fw-semibold" id="durationHours" required>
                                        <option value="1">1 Hour Session</option>
                                        <option value="2" selected>2 Hours Match (Standard)</option>
                                        <option value="3">3 Hours Tournament Slot</option>
                                        <option value="4">4 Hours Half-Day Event</option>
                                        <option value="5">5 Hours Custom Session</option>
                                        <option value="8">8 Hours Full-Day Booking</option>
                                    </select>
                                </div>
                            </div>

                            <!-- Teams Section (Dynamic for 7-a-side match) -->
                            <div class="card p-3 mb-4 bg-light border-0 rounded-3" id="matchTeamsContainer">
                                <h6 class="fw-bold text-success mb-3"><i class="bi bi-shield-shaded me-1"></i>7-a-side Match Fixture Squads</h6>
                                <div class="row g-3">
                                    <div class="col-md-6">
                                        <label for="homeTeamCaptain" class="form-label text-muted small fw-semibold">Home Squad / Booking Captain</label>
                                        <input type="text" class="form-control bg-white fw-bold" id="homeTeamCaptain" value="${state.user.username}" readonly>
                                    </div>
                                    <div class="col-md-6">
                                        <label for="opponentTeamName" class="form-label text-muted small fw-semibold">Opponent Squad Team Name</label>
                                        <input type="text" class="form-control bg-white fw-semibold" id="opponentTeamName" placeholder="e.g. Kano Pillars Youth / Red Devils FC" required>
                                        <small class="text-muted">Only one captain registers to book for both squads</small>
                                    </div>
                                </div>
                            </div>

                            <!-- Event Description (for non-match bookings) -->
                            <div class="mb-4 d-none" id="eventDescriptionContainer">
                                <label for="eventDescription" class="form-label fw-bold">Event Description / Notes</label>
                                <textarea class="form-control" id="eventDescription" rows="2" placeholder="Describe event details, setup requirements or company name..."></textarea>
                            </div>

                            <!-- Date Selection -->
                            <div class="mb-4">
                                <label for="bookingDate" class="form-label fw-bold">Match / Event Date</label>
                                <div class="input-group input-group-lg">
                                    <span class="input-group-text bg-light"><i class="bi bi-calendar-event text-success"></i></span>
                                    <input type="date" class="form-control fw-bold" id="bookingDate" min="${today}" value="${today}" required>
                                </div>
                            </div>

                            <!-- Available Time Slots -->
                            <div class="mb-4">
                                <label class="form-label fw-bold d-flex justify-content-between align-items-center">
                                    <span>Select Kickoff Time Slot</span>
                                    <small id="slotStatusHint" class="text-muted fw-normal">Loading available slots...</small>
                                </label>
                                <div class="d-flex flex-wrap gap-2" id="timeSlotsGrid">
                                    <div class="spinner-border spinner-border-sm text-success" role="status"></div>
                                </div>
                                <input type="hidden" id="selectedStartTime" required>
                            </div>

                            <!-- Live Price Summary Box -->
                            <div class="card bg-success bg-opacity-10 border-success border-opacity-25 p-4 rounded-4 mb-4">
                                <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                                    <div>
                                        <span class="badge bg-success mb-1">Gate Payment Summary</span>
                                        <h5 class="fw-bold mb-0 text-dark" id="summaryCategoryTitle">Standard 7-a-side Football Match</h5>
                                        <small class="text-muted" id="summaryRateCalculation">₦15,000/hr × 2 Hours</small>
                                    </div>
                                    <div class="text-md-end">
                                        <span class="text-muted small d-block">Total Fee (Pay on Arrival)</span>
                                        <h2 class="fw-bold text-success mb-0" id="summaryTotalAmount">₦30,000</h2>
                                    </div>
                                </div>
                            </div>

                            <!-- Submit Reservation Button -->
                            <div class="d-grid">
                                <button type="submit" class="btn btn-success btn-lg py-3 fw-bold shadow" id="btnSubmitBooking">
                                    <span id="btnSubmitBookingText"><i class="bi bi-qr-code me-2"></i>Generate Digital Match Pass Ticket</span>
                                    <span id="btnSubmitBookingSpinner" class="spinner-border spinner-border-sm d-none ms-2"></span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    `);

    document.getElementById('btnMyPassesTop')?.addEventListener('click', () => loadCaptainTrackingPage());

    // Category / Purpose change handler
    const purposeSelect = document.getElementById('bookingPurpose');
    const durationSelect = document.getElementById('durationHours');
    const matchContainer = document.getElementById('matchTeamsContainer');
    const eventContainer = document.getElementById('eventDescriptionContainer');
    const opponentInput = document.getElementById('opponentTeamName');

    function updateCategoryUI() {
        const purpose = purposeSelect.value;
        if (purpose === 'football_match') {
            matchContainer.classList.remove('d-none');
            eventContainer.classList.add('d-none');
            opponentInput.required = true;
        } else {
            matchContainer.classList.add('d-none');
            eventContainer.classList.remove('d-none');
            opponentInput.required = false;
        }
        updatePriceSummary();
    }

    function updatePriceSummary() {
        const purpose = purposeSelect.value;
        const duration = parseInt(durationSelect.value) || 1;
        const catPricing = state.pricing.find(p => p.category === purpose);
        const hourlyRate = catPricing ? parseFloat(catPricing.hourly_rate) : 15000;
        const total = hourlyRate * duration;

        const categoryTitle = catPricing ? catPricing.name : purpose.replace('_', ' ');
        document.getElementById('summaryCategoryTitle').textContent = categoryTitle;
        document.getElementById('summaryRateCalculation').textContent = `₦${hourlyRate.toLocaleString()}/hr × ${duration} Hour${duration > 1 ? 's' : ''}`;
        document.getElementById('summaryTotalAmount').textContent = `₦${total.toLocaleString()}`;
    }

    purposeSelect.addEventListener('change', updateCategoryUI);
    durationSelect.addEventListener('change', () => {
        updatePriceSummary();
        fetchAndRenderSlots();
    });

    // Date change handler
    const dateInput = document.getElementById('bookingDate');
    dateInput.addEventListener('change', fetchAndRenderSlots);

    // Initial slot load
    updateCategoryUI();
    fetchAndRenderSlots();

    async function fetchAndRenderSlots() {
        const date = dateInput.value;
        const grid = document.getElementById('timeSlotsGrid');
        const hint = document.getElementById('slotStatusHint');
        const startInput = document.getElementById('selectedStartTime');

        if (!date) return;

        grid.innerHTML = '<div class="spinner-border spinner-border-sm text-success"></div>';
        startInput.value = '';

        try {
            const res = await fetch(`/api/bookings/available-slots/${date}`);
            const data = await res.json();

            if (data.success && data.slots) {
                hint.textContent = `${data.slots.filter(s => s.available).length} slots available for ${date}`;
                grid.innerHTML = '';

                data.slots.forEach(slot => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = `btn btn-sm ${slot.available ? 'btn-outline-success' : 'btn-light text-muted border-0 text-decoration-line-through'}`;
                    btn.textContent = slot.display;
                    btn.disabled = !slot.available;

                    if (slot.available) {
                        btn.addEventListener('click', () => {
                            grid.querySelectorAll('button').forEach(b => b.classList.remove('btn-success', 'text-white'));
                            btn.classList.remove('btn-outline-success');
                            btn.classList.add('btn-success', 'text-white');
                            startInput.value = slot.time;
                        });
                    }

                    grid.appendChild(btn);
                });
            } else {
                hint.textContent = 'Could not load slots';
            }
        } catch (e) {
            console.error('Slot fetch error:', e);
            hint.textContent = 'Error loading slots';
        }
    }

    // Submit Booking Form
    const bookingForm = document.getElementById('bookingForm');
    bookingForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const alertBox = document.getElementById('bookingAlert');
        const startTime = document.getElementById('selectedStartTime').value;
        const duration = parseInt(durationSelect.value);
        const bookingDate = dateInput.value;
        const purpose = purposeSelect.value;
        const opponent = opponentInput.value.trim();
        const eventDesc = document.getElementById('eventDescription').value.trim();
        const submitBtn = document.getElementById('btnSubmitBooking');
        const btnText = document.getElementById('btnSubmitBookingText');
        const spinner = document.getElementById('btnSubmitBookingSpinner');

        if (!startTime) {
            alertBox.textContent = 'Please select a kickoff time slot from the available options.';
            alertBox.classList.remove('d-none');
            return;
        }

        // Calculate end time
        const startHour = parseInt(startTime.split(':')[0]);
        const endHour = startHour + duration;
        const endTime = `${endHour.toString().padStart(2, '0')}:00`;

        alertBox.classList.add('d-none');
        submitBtn.disabled = true;
        btnText.textContent = 'Generating Pass...';
        spinner.classList.remove('d-none');

        try {
            const res = await fetch('/api/bookings', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${state.token}`
                },
                body: JSON.stringify({
                    user_id: state.user.id,
                    booking_date: bookingDate,
                    start_time: startTime,
                    end_time: endTime,
                    duration_hours: duration,
                    purpose,
                    opponent_team_name: purpose === 'football_match' ? opponent : null,
                    event_description: eventDesc
                })
            });

            const data = await res.json();

            if (data.success && data.booking) {
                // Render Digital Ticket Modal
                renderMatchPassTicket(data.booking);
            } else {
                alertBox.textContent = data.message || 'Booking failed. Please try again.';
                alertBox.classList.remove('d-none');
            }
        } catch (error) {
            console.error('Booking submission error:', error);
            alertBox.textContent = 'Server connection error during booking submission.';
            alertBox.classList.remove('d-none');
        } finally {
            submitBtn.disabled = false;
            btnText.innerHTML = '<i class="bi bi-qr-code me-2"></i>Generate Digital Match Pass Ticket';
            spinner.classList.add('d-none');
        }
    });
}

/**
 * Renders the High-Resolution Digital Match Pass Ticket Modal
 */
function renderMatchPassTicket(booking) {
    const modalContent = document.getElementById('matchPassModalContent');
    if (!modalContent) return;

    const opponentText = booking.opponent_team_name ? ` vs ${booking.opponent_team_name}` : '';
    const feeFormatted = Number(booking.amount || 0).toLocaleString();

    modalContent.innerHTML = `
        <div class="ticket-container">
            <div class="ticket-header">
                <span class="badge bg-success bg-opacity-25 text-success border border-success border-opacity-25 py-2 px-3 fw-bold rounded-pill mb-2">
                    <i class="bi bi-shield-check me-1"></i> OFFICIAL DIGITAL MATCH PASS
                </span>
                <h4 class="fw-bold text-white mb-1">⚽ PitchPro 7-a-side Arena</h4>
                <p class="text-white-50 small mb-0">Present this QR code or 6-character Pass Code at security gate</p>
            </div>

            <div class="ticket-body">
                <div class="text-center my-2">
                    <div id="ticketQrCode" class="d-inline-block p-3 bg-white rounded-3 shadow-sm border"></div>
                    <div class="mt-3">
                        <span class="text-muted small d-block fw-semibold mb-1">REFERENCE PASS CODE</span>
                        <span class="pass-code-pill">${booking.pass_code}</span>
                    </div>
                </div>

                <div class="ticket-stub-divider"></div>

                <div class="bg-light p-3 rounded-3 mb-3 small">
                    <div class="d-flex justify-content-between mb-2">
                        <span class="text-muted">Activity:</span>
                        <strong class="text-dark">${booking.purpose?.toUpperCase().replace('_', ' ')}</strong>
                    </div>
                    <div class="d-flex justify-content-between mb-2">
                        <span class="text-muted">Fixture:</span>
                        <strong class="text-dark">${booking.username || state.user?.username}${opponentText}</strong>
                    </div>
                    <div class="d-flex justify-content-between mb-2">
                        <span class="text-muted">Date & Time:</span>
                        <strong class="text-dark">${booking.booking_date} (${booking.start_time} - ${booking.end_time})</strong>
                    </div>
                    <div class="d-flex justify-content-between mb-2">
                        <span class="text-muted">Duration:</span>
                        <strong class="text-dark">${booking.duration_hours} Hour(s)</strong>
                    </div>
                    <div class="d-flex justify-content-between pt-2 border-top">
                        <span class="text-muted fw-bold">Gate Fee Due:</span>
                        <strong class="text-success fs-6">₦${feeFormatted} (Pay on Arrival)</strong>
                    </div>
                </div>

                <div class="d-grid gap-2">
                    <button type="button" class="btn btn-success py-2 fw-bold shadow-sm" id="btnDownloadQrPass">
                        <i class="bi bi-download me-2"></i>Download Match Pass (Image / Ticket)
                    </button>
                    <button type="button" class="btn btn-outline-secondary py-2" data-bs-dismiss="modal">
                        <i class="bi bi-check2-circle me-1"></i> Close Ticket
                    </button>
                </div>
            </div>
        </div>
    `;

    // Generate QR Code with QRCode.js
    setTimeout(() => {
        const qrElement = document.getElementById('ticketQrCode');
        if (qrElement) {
            qrElement.innerHTML = '';
            new QRCode(qrElement, {
                text: booking.pass_code,
                width: 170,
                height: 170,
                colorDark: '#064e3b',
                colorLight: '#ffffff',
                correctLevel: QRCode.CorrectLevel.H
            });
        }
    }, 150);

    // Download QR Ticket Image listener
    document.getElementById('btnDownloadQrPass')?.addEventListener('click', () => {
        downloadMatchPassTicketImage(booking);
    });

    const modal = new bootstrap.Modal(document.getElementById('matchPassModal'));
    modal.show();
}

/**
 * Downloads a high-resolution Match Pass Ticket image (PNG)
 */
function downloadMatchPassTicketImage(booking) {
    const qrContainer = document.getElementById('ticketQrCode');
    const qrCanvas = qrContainer ? qrContainer.querySelector('canvas') : null;
    const qrImg = qrContainer ? qrContainer.querySelector('img') : null;

    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 820;
    const ctx = canvas.getContext('2d');

    // Background & Card Border
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 600, 820);

    // Top Header Banner
    const grad = ctx.createLinearGradient(0, 0, 600, 180);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#064e3b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 600, 180);

    // Header Text
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚽ PITCHPRO 7-A-SIDE ARENA', 300, 50);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('OFFICIAL DIGITAL MATCH PASS', 300, 90);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.font = '14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Show this QR ticket or pass code at the gate on arrival', 300, 125);

    // Draw QR Code
    const qrImageSource = qrCanvas || qrImg;
    if (qrImageSource) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(190, 210, 220, 220);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.strokeRect(190, 210, 220, 220);
        ctx.drawImage(qrImageSource, 200, 220, 200, 200);
    }

    // Pass Code Box
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(150, 455, 300, 55);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(`PASS: ${booking.pass_code}`, 300, 492);

    // Dashed Divider
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(30, 535);
    ctx.lineTo(570, 535);
    ctx.stroke();
    ctx.setLineDash([]); // Reset line dash

    // Details Box
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = '14px "Plus Jakarta Sans", sans-serif';

    const opponentText = booking.opponent_team_name ? ` vs ${booking.opponent_team_name}` : '';
    const details = [
        { label: 'Activity / Category:', val: (booking.purpose || 'Football Match').toUpperCase().replace('_', ' ') },
        { label: 'Fixture / Teams:', val: `${booking.username || 'Captain'}${opponentText}` },
        { label: 'Date & Time:', val: `${booking.booking_date} (${booking.start_time} - ${booking.end_time})` },
        { label: 'Session Duration:', val: `${booking.duration_hours} Hour(s)` },
        { label: 'Gate Fee Due (Pay on Arrival):', val: `₦${Number(booking.amount || 0).toLocaleString()}`, highlight: true }
    ];

    let startY = 575;
    details.forEach(d => {
        ctx.fillStyle = '#64748b';
        ctx.font = '14px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(d.label, 40, startY);

        ctx.fillStyle = d.highlight ? '#059669' : '#0f172a';
        ctx.font = d.highlight ? 'bold 18px "Plus Jakarta Sans", sans-serif' : 'bold 15px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(d.val, 560, startY);
        ctx.textAlign = 'left';

        startY += 34;
    });

    // Footer note
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('⚽ PitchPro Facility Management • Floodlit Turf & Events • 2026', 300, 785);

    // Trigger Download
    const link = document.createElement('a');
    link.download = `PitchPro_Pass_${booking.pass_code}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}

/**
 * Captain Tracking & Match Pass History Page
 */
async function loadCaptainTrackingPage() {
    if (!state.user) {
        loadLoginPage();
        return;
    }

    showSection(`
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
            <div>
                <h3 class="fw-bold mb-1"><i class="bi bi-ticket-perforated text-success me-2"></i>My Match Passes & Tracking</h3>
                <p class="text-muted mb-0">Track real-time approval status, view digital passes, and check rejection reasons</p>
            </div>
            <button class="btn btn-success fw-bold" id="btnNewBooking">
                <i class="bi bi-calendar-plus me-1"></i>Book New Match
            </button>
        </div>

        <div id="captainPassesContainer">
            <div class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
                <p class="text-muted mt-2">Loading your match passes...</p>
            </div>
        </div>
    `);

    document.getElementById('btnNewBooking')?.addEventListener('click', () => loadBookingPage());

    try {
        const res = await fetch(`/api/bookings/users/${state.user.id}/bookings`, {
            headers: { 'Authorization': `Bearer ${state.token}` }
        });
        const data = await res.json();
        const container = document.getElementById('captainPassesContainer');

        if (data.success && data.bookings && data.bookings.length > 0) {
            container.innerHTML = `
                <div class="row g-4">
                    ${data.bookings.map(b => {
                        let statusBadge = '';
                        let actionButton = '';

                        if (b.status === 'cancelled') {
                            statusBadge = `<span class="badge badge-rejected px-3 py-2 fw-bold"><i class="bi bi-x-circle me-1"></i>Rejected</span>`;
                        } else if (b.is_checked_in && !b.is_expired) {
                            statusBadge = `<span class="badge badge-live px-3 py-2 fw-bold"><i class="bi bi-record-circle me-1"></i>Match In Progress (Live)</span>`;
                        } else if (b.is_expired) {
                            statusBadge = `<span class="badge badge-completed px-3 py-2 fw-bold"><i class="bi bi-flag me-1"></i>Completed</span>`;
                        } else if (b.status === 'confirmed') {
                            statusBadge = `<span class="badge badge-confirmed px-3 py-2 fw-bold"><i class="bi bi-check-circle me-1"></i>Approved & Ready</span>`;
                        } else {
                            statusBadge = `<span class="badge badge-pending px-3 py-2 fw-bold"><i class="bi bi-hourglass-split me-1"></i>Pending Review</span>`;
                        }

                        // Rejection reason banner
                        const rejectionBanner = b.status === 'cancelled' && b.rejection_reason ? `
                            <div class="alert alert-danger py-2 px-3 small mt-3 mb-0 rounded-3">
                                <strong><i class="bi bi-info-circle me-1"></i>Rejection Reason:</strong> "${b.rejection_reason}"
                            </div>
                        ` : '';

                        const opponent = b.opponent_team_name ? ` vs ${b.opponent_team_name}` : '';

                        return `
                            <div class="col-md-6 col-lg-4">
                                <div class="card h-100 p-4 border-0 shadow-sm rounded-4 position-relative">
                                    <div class="d-flex justify-content-between align-items-start mb-3">
                                        <div>
                                            <span class="badge bg-light text-dark fw-bold border">${b.purpose.toUpperCase().replace('_', ' ')}</span>
                                        </div>
                                        ${statusBadge}
                                    </div>

                                    <h5 class="fw-bold text-dark mb-1">${b.username || state.user.username}${opponent}</h5>
                                    <p class="text-muted small mb-3"><i class="bi bi-calendar-event me-1"></i>${b.booking_date} • ${b.start_time} - ${b.end_time} (${b.duration_hours}h)</p>

                                    <div class="d-flex justify-content-between align-items-center bg-light p-3 rounded-3 mb-3">
                                        <div>
                                            <small class="text-muted d-block">Pass Code</small>
                                            <span class="font-monospace fw-bold text-dark">${b.pass_code}</span>
                                        </div>
                                        <div class="text-end">
                                            <small class="text-muted d-block">Fee Due</small>
                                            <strong class="text-success">₦${Number(b.amount).toLocaleString()}</strong>
                                        </div>
                                    </div>

                                    ${rejectionBanner}

                                    <div class="mt-auto pt-3">
                                        <button class="btn btn-outline-success w-100 fw-bold btn-view-pass" data-booking='${JSON.stringify(b)}'>
                                            <i class="bi bi-qr-code me-1"></i>View Digital Match Pass
                                        </button>
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;

            // Attach listeners to view pass buttons
            container.querySelectorAll('.btn-view-pass').forEach(btn => {
                btn.addEventListener('click', () => {
                    const b = JSON.parse(btn.getAttribute('data-booking'));
                    renderMatchPassTicket(b);
                });
            });

        } else {
            container.innerHTML = `
                <div class="card p-5 text-center border-0 shadow-sm rounded-4">
                    <div class="stat-icon bg-light text-muted mx-auto mb-3" style="width: 70px; height: 70px; font-size: 2rem;">
                        <i class="bi bi-ticket-perforated"></i>
                    </div>
                    <h4 class="fw-bold">No Match Passes Found</h4>
                    <p class="text-muted">You haven't reserved any match fixture or event slots yet.</p>
                    <div class="mt-2">
                        <button class="btn btn-success fw-bold px-4" id="btnEmptyBook">
                            <i class="bi bi-calendar-plus me-1"></i>Book Your First Match Slot
                        </button>
                    </div>
                </div>
            `;
            document.getElementById('btnEmptyBook')?.addEventListener('click', () => loadBookingPage());
        }
    } catch (e) {
        console.error('Tracking fetch error:', e);
    }
}
