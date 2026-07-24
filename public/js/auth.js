function showError(message) {
  const banner = document.getElementById('error-banner');
  if (!banner) return;
  banner.textContent = message;
  banner.classList.add('visible');
}

function clearError() {
  const banner = document.getElementById('error-banner');
  if (!banner) return;
  banner.classList.remove('visible');
}

// If a session already exists, skip straight to the dashboard.
(async function redirectIfAuthenticated() {
  try {
    await api('/api/auth/me');
    window.location.href = '/dashboard.html';
  } catch (_) {
    // Not signed in - stay on this page.
  }
})();

const loginForm = document.getElementById('login-form');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    try {
      await api('/api/auth/login', { method: 'POST', body: { email, password } });
      window.location.href = '/dashboard.html';
    } catch (err) {
      showError(err.message);
    }
  });
}

const registerForm = document.getElementById('register-form');
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();
    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    if (password.length < 10) {
      showError('Пароль повинен містити щонайменше 10 символів.');
      return;
    }

    try {
      await api('/api/auth/register', { method: 'POST', body: { name, email, password } });
      window.location.href = '/dashboard.html';
    } catch (err) {
      showError(err.message);
    }
  });
}
