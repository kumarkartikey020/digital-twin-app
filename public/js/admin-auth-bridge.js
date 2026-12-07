(function() {
  var userStr = localStorage.getItem('dt_user') || sessionStorage.getItem('dt_appdata_v3');
  var token = localStorage.getItem('token') || localStorage.getItem('adminToken') || '';
  if (!token && userStr) {
    try {
      var data = JSON.parse(userStr);
      if (data.token) token = data.token;
      else if (data.userData && data.userData.token) token = data.userData.token;
      else if (data.accessToken) token = data.accessToken;
    } catch (e) {}
  }
  if (!token && window.opener && window.opener.APP_DATA && window.opener.APP_DATA.userData) {
    token = window.opener.APP_DATA.userData.token || '';
  }
  if (!token) {
    window.location.href = '/login.html';
    return;
  }

  fetch(window.location.href, {
    headers: {
      'Authorization': 'Bearer ' + token,
      'X-Auth-Token': 'Bearer ' + token,
      'Accept': 'text/html'
    }
  })
  .then(function(res) {
    if (!res.ok) {
      window.location.href = '/login.html';
      return null;
    }
    return res.text();
  })
  .then(function(html) {
    if (html) {
      document.open();
      document.write(html);
      document.close();
    }
  })
  .catch(function() {
    var msg = document.getElementById('auth-bridge-msg');
    if (msg) msg.textContent = 'Connection error while authenticating admin session.';
  });
})();
