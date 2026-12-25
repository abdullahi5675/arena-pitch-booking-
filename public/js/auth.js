// Authentication Module (Register, Login, Password Visibility Toggle & Password Reset)

/**
 * Attaches eye toggle handlers to all password visibility buttons
 */
function initPasswordToggles() {
    document.querySelectorAll('.toggle-password-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const targetInput = targetId ? document.getElementById(targetId) : btn.closest('.input-group')?.querySelector('input');
            const icon = btn.querySelector('i');

            if (!targetInput) return;

            if (targetInput.type === 'password') {
                targetInput.type = 'text';
                if (icon) {
                    icon.classList.remove('bi-eye');
                    icon.classList.add('bi-eye-slash');
                }
                btn.setAttribute('title', 'Hide Password');
                btn.setAttribute('aria-label', 'Hide Password');
            } else {
                targetInput.type = 'password';
                if (icon) {
                    icon.classList.remove('bi-eye-slash');
                    icon.classList.add('bi-eye');
                }
                btn.setAttribute('title', 'Show Password');
                btn.setAttribute('aria-label', 'Show Password');
            }
        });
    });
}

/**
 * Renders the Login Page
 */
function loadLoginPage() {
    showSection(`
        <div class="row justify-content-center py-4">
            <div class="col-lg-5 col-md-7 col-sm-11">
                <div class="auth-card">
                    <div class="auth-header">
                        <div class="auth-icon-badge">
                            <i class="bi bi-shield-lock-fill"></i>
                        </div>
                        <h3 class="mb-1 fw-bold text-white">Sign In to PitchPro</h3>
                        <p class="text-white-50 small mb-0">Access your bookings, management console, or facility reports</p>
                    </div>
                    <div class="p-4 p-md-5">
                        <!-- Quick Role Demo Switchers -->
                        <div class="mb-4 text-center">
                            <span class="text-muted small d-block mb-2 fw-semibold">Quick Demo Login:</span>
                            <div class="d-flex justify-content-center flex-wrap gap-2">
                                <button type="button" class="auth-demo-pill" id="demoOwnerBtn">👑 Pitch Owner</button>
                                <button type="button" class="auth-demo-pill" id="demoManagerBtn">👔 Manager</button>
                                <button type="button" class="auth-demo-pill" id="demoCustomerBtn">⚽ Player / Captain</button>
                            </div>
                        </div>

                        <div id="loginAlert" class="alert alert-danger d-none py-2 small rounded-3"></div>
                        
                        <form id="loginForm">
                            <div class="mb-3">
                                <label for="email" class="form-label">Email Address</label>
                                <div class="input-group">
                                    <span class="input-group-text bg-light border-end-0"><i class="bi bi-envelope text-muted"></i></span>
                                    <input type="email" class="form-control border-start-0 ps-0" id="email" placeholder="name@example.com" autocomplete="email" required>
                                </div>
                            </div>
                            <div class="mb-2">
                                <label for="password" class="form-label">Password</label>
                                <div class="input-group">
                                    <span class="input-group-text bg-light border-end-0"><i class="bi bi-key text-muted"></i></span>
                                    <input type="password" class="form-control border-start-0 border-end-0 ps-0" id="password" placeholder="••••••••" autocomplete="current-password" required>
                                    <button class="btn btn-outline-secondary toggle-password-btn" type="button" data-target="password" title="Show/Hide Password" aria-label="Toggle password visibility">
                                        <i class="bi bi-eye"></i>
                                    </button>
                                </div>
                            </div>
                            <div class="d-flex justify-content-between align-items-center mb-4 mt-2">
                                <div class="form-check">
                                    <input class="form-check-input" type="checkbox" id="rememberMe" checked>
                                    <label class="form-check-label small text-muted" for="rememberMe">Remember me</label>
                                </div>
                                <a href="#" class="small text-success fw-bold text-decoration-none" id="forgotPasswordLink">
                                    Forgot Password?
                                </a>
                            </div>
                            <div class="d-grid mt-3">
                                <button type="submit" class="btn btn-success btn-lg py-3 fw-bold shadow-sm" id="loginBtn">
                                    <span id="loginBtnText"><i class="bi bi-box-arrow-in-right me-2"></i>Sign In</span>
                                    <span id="loginSpinner" class="spinner-border spinner-border-sm d-none ms-2"></span>
                                </button>
                            </div>
                        </form>
                    </div>
                    <div class="bg-light text-center py-3 border-top">
                        <p class="mb-0 text-muted small">Don't have an account yet? <a href="#" class="text-success fw-bold text-decoration-none" id="gotoRegister">Create Account</a></p>
                    </div>
                </div>
            </div>
        </div>
    `);

    initPasswordToggles();

    // Quick demo autofill buttons
    document.getElementById('demoOwnerBtn')?.addEventListener('click', () => {
        document.getElementById('email').value = 'admin@pitchbooking.com';
        document.getElementById('password').value = 'admin123';
    });
    document.getElementById('demoManagerBtn')?.addEventListener('click', () => {
        document.getElementById('email').value = 'manager@pitchbooking.com';
        document.getElementById('password').value = 'manager123';
    });
    document.getElementById('demoCustomerBtn')?.addEventListener('click', () => {
        document.getElementById('email').value = 'captain@pitchpro.com';
        document.getElementById('password').value = 'captain123';
    });

    const loginForm = document.getElementById('loginForm');
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        const alertBox = document.getElementById('loginAlert');
        const loginBtn = document.getElementById('loginBtn');
        const btnText = document.getElementById('loginBtnText');
        const spinner = document.getElementById('loginSpinner');

        alertBox.classList.add('d-none');
        loginBtn.disabled = true;
        btnText.textContent = 'Verifying...';
        spinner.classList.remove('d-none');

        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (data.success && data.token) {
                state.user = data.user;
                state.token = data.token;
                localStorage.setItem('user', JSON.stringify(state.user));
                localStorage.setItem('token', state.token);
                updateAuthUI();

                if (state.user.role === 'owner' || state.user.is_admin) {
                    loadOwnerDashboard();
                } else if (state.user.role === 'manager') {
                    loadManagerDashboard();
                } else {
                    loadBookingPage();
                }
            } else {
                alertBox.textContent = data.message || 'Invalid email or password. Please try again.';
                alertBox.classList.remove('d-none');
            }
        } catch (error) {
            console.error('Login error:', error);
            alertBox.textContent = 'Server connection error. Please verify network connection.';
            alertBox.classList.remove('d-none');
        } finally {
            loginBtn.disabled = false;
            btnText.innerHTML = '<i class="bi bi-box-arrow-in-right me-2"></i>Sign In';
            spinner.classList.add('d-none');
        }
    });

    document.getElementById('gotoRegister').addEventListener('click', (e) => {
        e.preventDefault();
        loadRegisterPage();
    });

    document.getElementById('forgotPasswordLink').addEventListener('click', (e) => {
        e.preventDefault();
        loadForgotPasswordPage();
    });
}

/**
 * Renders the Register Page
 */
function loadRegisterPage() {
    showSection(`
        <div class="row justify-content-center py-4">
            <div class="col-lg-6 col-md-8 col-sm-11">
                <div class="auth-card">
                    <div class="auth-header">
                        <div class="auth-icon-badge">
                            <i class="bi bi-person-plus-fill"></i>
                        </div>
                        <h3 class="mb-1 fw-bold text-white">Create PitchPro Account</h3>
                        <p class="text-white-50 small mb-0">Universal access for football teams, tournament organizers & events</p>
                    </div>
                    <div class="p-4 p-md-5">
                        <div id="registerAlert" class="alert alert-danger d-none py-2 small rounded-3"></div>
                        <form id="registerForm">
                            <div class="mb-3">
                                <label for="username" class="form-label">Full Name / Organizer Name</label>
                                <div class="input-group">
                                    <span class="input-group-text bg-light border-end-0"><i class="bi bi-person text-muted"></i></span>
                                    <input type="text" class="form-control border-start-0 ps-0" id="username" placeholder="e.g. Ibrahim Musa" required>
                                </div>
                            </div>
                            <div class="mb-3">
                                <label for="regEmail" class="form-label">Email Address</label>
                                <div class="input-group">
                                    <span class="input-group-text bg-light border-end-0"><i class="bi bi-envelope text-muted"></i></span>
                                    <input type="email" class="form-control border-start-0 ps-0" id="regEmail" placeholder="user@example.com" autocomplete="email" required>
                                </div>
                            </div>
                            <div class="mb-3">
                                <label for="phone" class="form-label">Mobile Phone Number (For SMS Match Pass)</label>
                                <div class="input-group">
                                    <span class="input-group-text bg-light border-end-0"><i class="bi bi-telephone text-muted"></i></span>
                                    <input type="tel" class="form-control border-start-0 ps-0" id="phone" placeholder="080XXXXXXXX" required>
                                </div>
                                <small class="text-muted">Your Pass Code and match confirmation SMS will be sent here</small>
                            </div>
                            <div class="row g-3 mb-3">
                                <div class="col-md-6">
                                    <label for="regPassword" class="form-label">Password</label>
                                    <div class="input-group">
                                        <input type="password" class="form-control border-end-0" id="regPassword" placeholder="Min. 6 chars" minlength="6" autocomplete="new-password" required>
                                        <button class="btn btn-outline-secondary toggle-password-btn" type="button" data-target="regPassword" title="Show/Hide Password" aria-label="Toggle password visibility">
                                            <i class="bi bi-eye"></i>
                                        </button>
                                    </div>
                                </div>
                                <div class="col-md-6">
                                    <label for="regConfirmPassword" class="form-label">Confirm Password</label>
                                    <div class="input-group">
                                        <input type="password" class="form-control border-end-0" id="regConfirmPassword" placeholder="Re-type password" minlength="6" autocomplete="new-password" required>
                                        <button class="btn btn-outline-secondary toggle-password-btn" type="button" data-target="regConfirmPassword" title="Show/Hide Password" aria-label="Toggle password visibility">
                                            <i class="bi bi-eye"></i>
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div class="d-grid mt-4">
                                <button type="submit" class="btn btn-success btn-lg py-3 fw-bold shadow-sm" id="regBtn">
                                    <span id="regBtnText"><i class="bi bi-check-circle me-2"></i>Register Account</span>
                                    <span id="regSpinner" class="spinner-border spinner-border-sm d-none ms-2"></span>
                                </button>
                            </div>
                        </form>
                    </div>
                    <div class="bg-light text-center py-3 border-top">
                        <p class="mb-0 text-muted small">Already have an account? <a href="#" class="text-success fw-bold text-decoration-none" id="gotoLogin">Sign In</a></p>
                    </div>
                </div>
            </div>
        </div>
    `);

    initPasswordToggles();

    const regForm = document.getElementById('registerForm');
    regForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('username').value.trim();
        const email = document.getElementById('regEmail').value.trim();
        const phone = document.getElementById('phone').value.trim();
        const password = document.getElementById('regPassword').value;
        const confirmPassword = document.getElementById('regConfirmPassword').value;
        const alertBox = document.getElementById('registerAlert');
        const regBtn = document.getElementById('regBtn');
        const btnText = document.getElementById('regBtnText');
        const spinner = document.getElementById('regSpinner');

        alertBox.classList.add('d-none');

        if (password !== confirmPassword) {
            alertBox.textContent = 'Passwords do not match. Please verify and re-type.';
            alertBox.classList.remove('d-none');
            return;
        }

        regBtn.disabled = true;
        btnText.textContent = 'Registering...';
        spinner.classList.remove('d-none');

        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, phone, password })
            });

            const data = await response.json();

            if (data.success && data.token) {
                state.user = data.user;
                state.token = data.token;
                localStorage.setItem('user', JSON.stringify(state.user));
                localStorage.setItem('token', state.token);
                updateAuthUI();
                alert(`🎉 Welcome ${state.user.username}! Your account has been created. You can now book your squad's match.`);
                loadBookingPage();
            } else {
                alertBox.textContent = data.message || 'Registration failed. Please check your details.';
                alertBox.classList.remove('d-none');
            }
        } catch (error) {
            console.error('Registration error:', error);
            alertBox.textContent = 'Server connection error during registration';
            alertBox.classList.remove('d-none');
        } finally {
            regBtn.disabled = false;
            btnText.innerHTML = '<i class="bi bi-check-circle me-2"></i>Create Account & Book';
            spinner.classList.add('d-none');
        }
    });

    document.getElementById('gotoLogin').addEventListener('click', (e) => {
        e.preventDefault();
        loadLoginPage();
    });
}

/**
 * Renders the Forgot & Reset Password Flow
 */
function loadForgotPasswordPage(initialIdentifier = '') {
    showSection(`
        <div class="row justify-content-center py-4">
            <div class="col-md-5 col-sm-11">
                <div class="card shadow border-0 rounded-4">
                    <div class="card-header bg-dark text-white py-4 text-center rounded-top-4">
                        <div class="bg-white text-dark d-inline-flex p-3 rounded-circle mb-2 shadow-sm">
                            <i class="bi bi-shield-lock-fill fs-2 text-warning"></i>
                        </div>
                        <h4 class="mb-0 fw-bold">Reset Your Password</h4>
                        <small class="text-white-50">Enter your registered email or phone to receive a 6-digit OTP</small>
                    </div>
                    <div class="card-body p-4 p-md-5">
                        <div id="resetAlert" class="alert alert-info py-2 small d-none"></div>

                        <!-- Step 1: Request Reset Code -->
                        <div id="step1Container">
                            <form id="requestOtpForm">
                                <div class="mb-3">
                                    <label for="resetIdentifier" class="form-label fw-semibold">Email Address or Phone Number</label>
                                    <div class="input-group input-group-lg">
                                        <span class="input-group-text bg-light"><i class="bi bi-person-badge text-muted"></i></span>
                                        <input type="text" class="form-control" id="resetIdentifier" placeholder="e.g. name@example.com or 08012345678" value="${initialIdentifier}" required>
                                    </div>
                                    <small class="text-muted">We'll dispatch a 6-digit security code via SMS / notification</small>
                                </div>
                                <div class="d-grid mt-4">
                                    <button type="submit" class="btn btn-warning btn-lg py-3 fw-bold text-dark shadow-sm" id="sendOtpBtn">
                                        <span id="sendOtpBtnText"><i class="bi bi-send me-2"></i>Send Security Code</span>
                                        <span id="sendOtpSpinner" class="spinner-border spinner-border-sm d-none ms-2"></span>
                                    </button>
                                </div>
                            </form>
                        </div>

                        <!-- Step 2: Enter Code & New Password -->
                        <div id="step2Container" class="d-none">
                            <form id="confirmResetForm">
                                <div class="mb-3">
                                    <label for="resetOtpCode" class="form-label fw-semibold text-center d-block">Enter 6-Digit Security Code</label>
                                    <input type="text" class="form-control form-control-lg otp-input text-center fw-bold" id="resetOtpCode" placeholder="••••••" maxlength="6" pattern="[0-9]{6}" required>
                                    <div class="text-center mt-1">
                                        <small class="text-muted">Code expires in 15 minutes</small>
                                    </div>
                                </div>
                                <div class="mb-3">
                                    <label for="newPassword" class="form-label fw-semibold">New Password</label>
                                    <div class="input-group input-group-lg">
                                        <span class="input-group-text bg-light"><i class="bi bi-lock text-muted"></i></span>
                                        <input type="password" class="form-control" id="newPassword" placeholder="Minimum 6 characters" minlength="6" autocomplete="new-password" required>
                                        <button class="btn btn-outline-secondary toggle-password-btn" type="button" data-target="newPassword" title="Show/Hide Password" aria-label="Toggle password visibility">
                                            <i class="bi bi-eye"></i>
                                        </button>
                                    </div>
                                </div>
                                <div class="mb-3">
                                    <label for="confirmNewPassword" class="form-label fw-semibold">Confirm New Password</label>
                                    <div class="input-group input-group-lg">
                                        <span class="input-group-text bg-light"><i class="bi bi-shield-check text-muted"></i></span>
                                        <input type="password" class="form-control" id="confirmNewPassword" placeholder="Re-type new password" minlength="6" autocomplete="new-password" required>
                                        <button class="btn btn-outline-secondary toggle-password-btn" type="button" data-target="confirmNewPassword" title="Show/Hide Password" aria-label="Toggle password visibility">
                                            <i class="bi bi-eye"></i>
                                        </button>
                                    </div>
                                </div>
                                <div class="d-grid mt-4">
                                    <button type="submit" class="btn btn-success btn-lg py-3 fw-bold shadow-sm" id="resetPassBtn">
                                        <span id="resetPassBtnText"><i class="bi bi-check2-circle me-2"></i>Update Password & Sign In</span>
                                        <span id="resetPassSpinner" class="spinner-border spinner-border-sm d-none ms-2"></span>
                                    </button>
                                </div>
                                <div class="text-center mt-3">
                                    <a href="#" class="small text-muted text-decoration-none" id="resendCodeLink"><i class="bi bi-arrow-repeat me-1"></i>Didn't get code? Request again</a>
                                </div>
                            </form>
                        </div>
                    </div>
                    <div class="card-footer bg-light text-center py-3 rounded-bottom-4 border-top">
                        <p class="mb-0 text-muted">Remembered your password? <a href="#" class="text-success fw-bold text-decoration-none" id="backToLogin">Back to Sign In</a></p>
                    </div>
                </div>
            </div>
        </div>
    `);

    initPasswordToggles();

    let targetIdentifier = '';
    const alertBox = document.getElementById('resetAlert');
    const step1Container = document.getElementById('step1Container');
    const step2Container = document.getElementById('step2Container');

    // Step 1: Request Code
    const requestForm = document.getElementById('requestOtpForm');
    requestForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        targetIdentifier = document.getElementById('resetIdentifier').value.trim();
        const sendOtpBtn = document.getElementById('sendOtpBtn');
        const btnText = document.getElementById('sendOtpBtnText');
        const spinner = document.getElementById('sendOtpSpinner');

        alertBox.className = 'alert alert-info py-2 small d-none';
        sendOtpBtn.disabled = true;
        btnText.textContent = 'Sending Code...';
        spinner.classList.remove('d-none');

        try {
            const response = await fetch('/api/auth/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identifier: targetIdentifier })
            });

            const data = await response.json();

            if (data.success) {
                alertBox.className = 'alert alert-success py-2 small';
                alertBox.textContent = data.message;
                alertBox.classList.remove('d-none');

                // Switch to Step 2
                step1Container.classList.add('d-none');
                step2Container.classList.remove('d-none');

                // Auto-focus the OTP input
                document.getElementById('resetOtpCode').focus();
            } else {
                alertBox.className = 'alert alert-danger py-2 small';
                alertBox.textContent = data.message || 'Unable to process reset request. Please check your detail.';
                alertBox.classList.remove('d-none');
            }
        } catch (error) {
            console.error('Forgot password error:', error);
            alertBox.className = 'alert alert-danger py-2 small';
            alertBox.textContent = 'Server error during password reset request.';
            alertBox.classList.remove('d-none');
        } finally {
            sendOtpBtn.disabled = false;
            btnText.innerHTML = '<i class="bi bi-send me-2"></i>Send Security Code';
            spinner.classList.add('d-none');
        }
    });

    // Step 2: Confirm OTP & Set New Password
    const confirmForm = document.getElementById('confirmResetForm');
    confirmForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const resetCode = document.getElementById('resetOtpCode').value.trim();
        const newPassword = document.getElementById('newPassword').value;
        const confirmNewPassword = document.getElementById('confirmNewPassword').value;
        const resetPassBtn = document.getElementById('resetPassBtn');
        const btnText = document.getElementById('resetPassBtnText');
        const spinner = document.getElementById('resetPassSpinner');

        if (newPassword !== confirmNewPassword) {
            alertBox.className = 'alert alert-danger py-2 small';
            alertBox.textContent = 'New passwords do not match. Please verify and re-type.';
            alertBox.classList.remove('d-none');
            return;
        }

        alertBox.className = 'alert alert-info py-2 small d-none';
        resetPassBtn.disabled = true;
        btnText.textContent = 'Updating Password...';
        spinner.classList.remove('d-none');

        try {
            const response = await fetch('/api/auth/reset-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    identifier: targetIdentifier,
                    resetCode,
                    newPassword
                })
            });

            const data = await response.json();

            if (data.success) {
                alert('✅ Password updated successfully! Please sign in with your new password.');
                loadLoginPage();
            } else {
                alertBox.className = 'alert alert-danger py-2 small';
                alertBox.textContent = data.message || 'Invalid or expired code. Please try again.';
                alertBox.classList.remove('d-none');
            }
        } catch (error) {
            console.error('Reset password error:', error);
            alertBox.className = 'alert alert-danger py-2 small';
            alertBox.textContent = 'Server connection error during password update.';
            alertBox.classList.remove('d-none');
        } finally {
            resetPassBtn.disabled = false;
            btnText.innerHTML = '<i class="bi bi-check2-circle me-2"></i>Update Password & Sign In';
            spinner.classList.add('d-none');
        }
    });

    // Resend link
    document.getElementById('resendCodeLink')?.addEventListener('click', (e) => {
        e.preventDefault();
        step2Container.classList.add('d-none');
        step1Container.classList.remove('d-none');
        alertBox.classList.add('d-none');
    });

    // Back to Login link
    document.getElementById('backToLogin').addEventListener('click', (e) => {
        e.preventDefault();
        loadLoginPage();
    });
}
