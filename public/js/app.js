const API = 'https://nebula-store-api.onrender.com/api';
let token = localStorage.getItem('nebula_token');
let currentUser = JSON.parse(localStorage.getItem('nebula_user') || 'null');
let products = [];
let authMode = 'login';
let deferredInstallPrompt = null;
const $ = (selector) => document.querySelector(selector);

function toast(message) {
  const el = $('#toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 3200);
}
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Ocurrió un error.');
  return data;
}
function updateSessionUI() {
  $('#loginOpen').classList.toggle('hidden', !!currentUser);
  $('#registerOpen').classList.toggle('hidden', !!currentUser);
  $('#logoutBtn').classList.toggle('hidden', !currentUser);
}
function openModal(id) { $(`#${id}`).classList.remove('hidden'); }
function closeModal(id) { $(`#${id}`).classList.add('hidden'); }
function setAuthMode(mode) {
  authMode = mode;
  const register = mode === 'register';
  $('#authTitle').textContent = register ? 'Crea tu cuenta' : 'Inicia sesión';
  $('#authSubtitle').textContent = register ? 'Regístrate para disfrutar la experiencia Nébula.' : 'Ingresa a tu cuenta para continuar.';
  $('#nameField').classList.toggle('hidden', !register);
  $('#name').required = register;
  $('#password').autocomplete = register ? 'new-password' : 'current-password';
  $('#authSubmit').textContent = register ? 'Crear cuenta' : 'Iniciar sesión';
  $('#switchText').textContent = register ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?';
  $('#switchAuth').textContent = register ? 'Inicia sesión' : 'Regístrate';
}

$('#loginOpen').addEventListener('click', () => { setAuthMode('login'); openModal('authModal'); });
$('#registerOpen').addEventListener('click', () => { setAuthMode('register'); openModal('authModal'); });
$('#switchAuth').addEventListener('click', () => setAuthMode(authMode === 'login' ? 'register' : 'login'));
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.close)));
document.querySelectorAll('.modal-backdrop').forEach(backdrop => backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(backdrop.id); }));
$('#authForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = $('#authSubmit'); submit.disabled = true; submit.textContent = 'Procesando...';
  const payload = { email: $('#email').value, password: $('#password').value };
  if (authMode === 'register') payload.name = $('#name').value;
  try {
    if (authMode === 'register') {
      await api('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
      toast('Cuenta creada. Ahora inicia sesión.'); setAuthMode('login'); $('#password').value = '';
    } else {
      const data = await api('/auth/login', { method: 'POST', body: JSON.stringify(payload) });
      token = data.token; currentUser = data.user;
      localStorage.setItem('nebula_token', token); localStorage.setItem('nebula_user', JSON.stringify(currentUser));
      updateSessionUI(); closeModal('authModal'); $('#authForm').reset(); toast(`¡Bienvenido, ${currentUser.name}!`); requestWeather();
    }
  } catch (error) { toast(error.message); }
  finally { submit.disabled = false; submit.textContent = authMode === 'register' ? 'Crear cuenta' : 'Iniciar sesión'; }
});
$('#logoutBtn').addEventListener('click', () => {
  token = null; currentUser = null; localStorage.removeItem('nebula_token'); localStorage.removeItem('nebula_user'); updateSessionUI(); toast('Sesión cerrada.');
});

function money(value) { return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value)); }
async function loadProducts() {
  try {
    products = await api('/products');
    $('#productsGrid').innerHTML = products.map(product => `
      <article class="product-card"><div class="product-image"><img src="${escapeHtml(product.image_url || '')}" alt="${escapeHtml(product.name)}" loading="lazy" onerror="this.src='https://placehold.co/700x500/f0f2fa/5268ed?text=Nebula+Store'"></div>
      <div class="product-content"><span class="category">TECNOLOGÍA</span><h3>${escapeHtml(product.name)}</h3><p>${escapeHtml(product.description || '')}</p>
      <div class="product-bottom"><span class="price">${money(product.price)}</span><button class="buy-btn" data-buy="${product.id}" ${product.stock < 1 ? 'disabled' : ''}>${product.stock < 1 ? 'Agotado' : 'Comprar ↗'}</button></div></div></article>`).join('');
    document.querySelectorAll('[data-buy]').forEach(button => button.addEventListener('click', () => startPurchase(Number(button.dataset.buy))));
  } catch (error) { $('#productsGrid').innerHTML = `<p>No se pudo cargar el catálogo. ${escapeHtml(error.message)}</p>`; }
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function startPurchase(productId) {
  if (!currentUser || !token) { toast('Inicia sesión para realizar una compra.'); setAuthMode('login'); openModal('authModal'); return; }
  const product = products.find(item => item.id === productId); if (!product) return;
  $('#paymentProduct').innerHTML = `<b>${escapeHtml(product.name)}</b><strong>${money(product.price)}</strong>`;
  $('#paypalButtons').innerHTML = '<p class="payment-note">Conectando con PayPal...</p>';
  openModal('paymentModal');
  try {
    const order = await api('/payments/create-order', { method: 'POST', body: JSON.stringify({ productId }) });
    const clientId = window.PAYPAL_CLIENT_ID;
    if (!clientId) throw new Error('Falta configurar PAYPAL_CLIENT_ID en public/js/config.js. Consulta el README.');
    await loadPayPalSDK(clientId);
    $('#paypalButtons').innerHTML = '';
    window.paypal.Buttons({
      createOrder: () => order.id,
      onApprove: async (data) => {
        try { const result = await api('/payments/capture-order', { method: 'POST', body: JSON.stringify({ orderId: data.orderID }) }); closeModal('paymentModal'); toast(result.message); loadProducts(); }
        catch (error) { toast(error.message); }
      },
      onCancel: () => toast('Pago cancelado.'),
      onError: (error) => { console.error(error); toast('PayPal reportó un error en el pago.'); }
    }).render('#paypalButtons');
  } catch (error) { $('#paypalButtons').innerHTML = `<p class="payment-note">${escapeHtml(error.message)}</p>`; }
}
function loadPayPalSDK(clientId) {
  if (window.paypal) return Promise.resolve();
  if (document.querySelector('#paypal-sdk')) return new Promise((resolve, reject) => { document.querySelector('#paypal-sdk').addEventListener('load', resolve, { once: true }); document.querySelector('#paypal-sdk').addEventListener('error', reject, { once: true }); });
  return new Promise((resolve, reject) => { const script = document.createElement('script'); script.id = 'paypal-sdk'; script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=MXN&intent=capture`; script.onload = resolve; script.onerror = () => reject(new Error('No se pudo cargar el SDK de PayPal.')); document.head.appendChild(script); });
}

async function requestWeather() {
  const card = $('#weatherCard');
  if (!('geolocation' in navigator)) { toast('Este navegador no admite geolocalización.'); return; }
  card.innerHTML = '<div class="weather-placeholder"><span class="weather-symbol">⌁</span><div><b>Detectando ubicación...</b><small>Permite el acceso al GPS cuando el navegador lo solicite.</small></div></div>';
  navigator.geolocation.getCurrentPosition(async position => {
    const { latitude, longitude } = position.coords;
    try {
      const response = await fetch(`${API}/weather?lat=${latitude}&lon=${longitude}`);
      const data = await response.json(); if (!response.ok) throw new Error(data.message || 'No se pudo consultar el clima.');
      const condition = data.weather[0];
      card.innerHTML = `<div class="weather-data"><img src="https://openweathermap.org/img/wn/${condition.icon}@2x.png" alt="${escapeHtml(condition.description)}"><span class="weather-temp">${Math.round(data.main.temp)}°</span><div class="weather-info"><b>${escapeHtml(data.name)} · ${escapeHtml(condition.description)}</b><small>Sensación ${Math.round(data.main.feels_like)}°C · Humedad ${data.main.humidity}% · Viento ${Math.round(data.wind.speed)} m/s</small></div></div>`;
    } catch (error) { card.innerHTML = `<div class="weather-placeholder"><span class="weather-symbol">!</span><div><b>No se pudo consultar el clima</b><small>${escapeHtml(error.message)}</small></div></div>`; }
  }, error => {
    const messages = { 1: 'Permiso de ubicación denegado.', 2: 'No se pudo determinar tu ubicación.', 3: 'La solicitud de ubicación tardó demasiado.' };
    card.innerHTML = `<div class="weather-placeholder"><span class="weather-symbol">⌖</span><div><b>Ubicación no disponible</b><small>${messages[error.code] || 'Activa la ubicación e inténtalo nuevamente.'}</small></div></div>`;
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 300000 });
}
$('#weatherBtn').addEventListener('click', requestWeather);

$('#menuToggle').addEventListener('click', () => $('#mainNav').classList.toggle('open'));
document.querySelectorAll('.nav-link').forEach(link => link.addEventListener('click', () => $('#mainNav').classList.remove('open')));
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); deferredInstallPrompt = event; $('#installBtn').classList.remove('hidden'); });
$('#installBtn').addEventListener('click', async () => { if (!deferredInstallPrompt) return; deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; deferredInstallPrompt = null; $('#installBtn').classList.add('hidden'); });
window.addEventListener('appinstalled', () => toast('Nébula Store se instaló correctamente.'));
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(error => console.error('SW:', error)));
updateSessionUI(); loadProducts();
if (currentUser) requestWeather();
