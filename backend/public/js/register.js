const form = document.getElementById('registerForm');
const message = document.getElementById('message');
const select = document.getElementById('barangay');

// Fill the dropdown from the public barangays endpoint
(async () => {
  try {
    const res = await fetch('/api/barangays');
    const list = await res.json();
    list.forEach((b) => {
      const option = document.createElement('option');
      option.value = b.id;
      option.textContent = b.name;
      select.appendChild(option);
    });
  } catch (err) {
    message.textContent = 'Could not load barangays';
  }
})();

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.className = 'message';
  message.textContent = '';

  const body = {
    full_name: document.getElementById('full_name').value,
    email: document.getElementById('email').value,
    password: document.getElementById('password').value
  };
  if (select.value) body.barangay_id = Number(select.value);

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) {
      message.textContent = data.errors
        ? data.errors.map((er) => `${er.path}: ${er.msg}`).join(', ')
        : data.message || 'Registration failed';
      return;
    }
    message.className = 'message ok';
    message.textContent = 'Account created. Redirecting to login...';
    setTimeout(() => { window.location.href = '/index.html'; }, 1500);
  } catch (err) {
    message.textContent = 'Cannot reach the server';
  }
});