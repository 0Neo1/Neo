document.addEventListener('DOMContentLoaded', () => {
    const authForm = document.getElementById('authForm');
    const formTitle = document.getElementById('formTitle');
    const submitBtn = document.getElementById('submitBtn');
    const switchText = document.getElementById('switchText');
    const switchBtn = document.getElementById('switchBtn');
    const errorMessage = document.getElementById('errorMessage');
    const usernameInput = document.getElementById('username');

    let isLoginMode = true;

    // Check if pre-filled username exists (from profile picker)
    const urlParams = new URLSearchParams(window.location.search);
    const prefilledUser = urlParams.get('user');
    if (prefilledUser) {
        usernameInput.value = prefilledUser;
    }

    switchBtn.addEventListener('click', () => {
        isLoginMode = !isLoginMode;
        updateUI();
    });

    function updateUI() {
        if (isLoginMode) {
            formTitle.textContent = 'Login';
            submitBtn.textContent = 'Login';
            switchText.textContent = "Don't have an account?";
            switchBtn.textContent = 'Register';
            errorMessage.style.display = 'none';
        } else {
            formTitle.textContent = 'Register';
            submitBtn.textContent = 'Register';
            switchText.textContent = 'Already have an account?';
            switchBtn.textContent = 'Login';
            errorMessage.style.display = 'none';
        }
    }

    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;

        const endpoint = isLoginMode ? '/api/auth/login' : '/api/auth/register';

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (response.ok) {
                if (isLoginMode) {
                    // Save token and redirect
                    localStorage.setItem('neo_token', data.token);
                    localStorage.setItem('neo_user', data.username);
                    window.location.href = 'admin.html';
                } else {
                    // Registration successful, switch to login
                    alert('Registration successful! Please login.');
                    isLoginMode = true;
                    updateUI();
                }
            } else {
                showError(data.error || 'Authentication failed');
            }
        } catch (error) {
            showError('Network error. Please try again.');
        }
    });

    function showError(msg) {
        errorMessage.textContent = msg;
        errorMessage.style.display = 'block';
    }
});
