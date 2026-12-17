// Delete-account page: wires the buttons to the existing API (POST /auth/anonymous, /auth/login, /me/delete).
(function () {
  var API = (document.documentElement.getAttribute('data-api') || 'https://api-production-60cc.up.railway.app').replace(/\/$/, '');
  var DEVICE_KEY = 'ga_device_key';
  function post(path, body, token) {
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(API + path, { method: 'POST', headers: headers, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) throw new Error((data && data.detail) || ('Request failed (' + r.status + ')'));
        return data;
      });
    });
  }
  function clearLocal() {
    ['ga_access_token', 'ga_refresh_token', DEVICE_KEY].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    try { sessionStorage.clear(); } catch (e) {}
  }
  var browserBtn = document.getElementById('delete-browser');
  var browserStatus = document.getElementById('browser-status');
  var key = null;
  try { key = localStorage.getItem(DEVICE_KEY); } catch (e) {}
  if (key) {
    browserBtn.disabled = false;
    browserStatus.textContent = 'This browser has anonymous STANDALONE ASSISTANT data.';
  } else {
    browserStatus.textContent = 'No anonymous data from this browser was found.';
  }
  browserBtn.addEventListener('click', function () {
    if (!key || !window.confirm('Permanently delete this browser\'s data? This cannot be undone.')) return;
    browserBtn.disabled = true;
    browserStatus.textContent = 'Deleting…';
    post('/auth/anonymous', { device_key: key })
      .then(function (s) { return post('/me/delete', { password: key, confirm: 'DELETE' }, s.access_token); })
      .then(function () { clearLocal(); key = null; browserStatus.textContent = 'Deleted. This browser\'s data was removed.'; })
      .catch(function (e) { browserBtn.disabled = false; browserStatus.textContent = 'Could not delete: ' + e.message; });
  });
  var accountBtn = document.getElementById('delete-account');
  var accountStatus = document.getElementById('account-status');
  accountBtn.addEventListener('click', function () {
    var email = document.getElementById('del-email').value.trim();
    var password = document.getElementById('del-password').value;
    var confirmWord = document.getElementById('del-confirm').value.trim().toUpperCase();
    if (!email || !password) { accountStatus.textContent = 'Enter your email and password.'; return; }
    if (confirmWord !== 'DELETE') { accountStatus.textContent = 'Type DELETE to confirm.'; return; }
    accountBtn.disabled = true;
    accountStatus.textContent = 'Deleting…';
    post('/auth/login', { email: email, password: password })
      .then(function (s) { return post('/me/delete', { password: password, confirm: 'DELETE' }, s.access_token); })
      .then(function () { clearLocal(); accountStatus.textContent = 'Deleted. Your account and its data were removed.'; })
      .catch(function (e) { accountBtn.disabled = false; accountStatus.textContent = 'Could not delete: ' + e.message; });
  });
})();
