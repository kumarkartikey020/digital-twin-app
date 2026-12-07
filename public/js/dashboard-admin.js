(function() {
  function getAdminToken() {
    var token = localStorage.getItem('token') || localStorage.getItem('adminToken') || '';
    var userStr = localStorage.getItem('dt_user') || sessionStorage.getItem('dt_appdata_v3');
    if (!token && userStr) {
      try {
        var data = JSON.parse(userStr);
        if (data.token) token = data.token;
        else if (data.userData && data.userData.token) token = data.userData.token;
      } catch (e) {}
    }
    if (!token && window.opener && window.opener.APP_DATA && window.opener.APP_DATA.userData) {
      token = window.opener.APP_DATA.userData.token || '';
    }
    return token;
  }

  function goTo(url) {
    var token = getAdminToken();
    fetch(url, {
      headers: {
        'Authorization': 'Bearer ' + token,
        'X-Auth-Token': 'Bearer ' + token,
        'Accept': 'text/html'
      }
    })
    .then(function(res) {
      if (!res.ok) {
        alert('Failed to load: ' + res.statusText);
        return null;
      }
      return res.text();
    })
    .then(function(html) {
      if (html) {
        document.open();
        document.write(html);
        document.close();
        try { window.history.pushState({}, '', url); } catch (e) {}
      }
    })
    .catch(function() {
      alert('Network error loading ' + url);
    });
  }

  async function toggleStatus(btn, userId, makeActive) {
    if (!confirm(makeActive ? 'Unblock this user?' : 'Block this user?')) return;
    var originalText = btn.innerText;
    btn.innerText = 'Wait...';
    btn.disabled = true;

    var token = getAdminToken();
    try {
      var res = await fetch('/api/v1/users/' + userId + '/status', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token,
          'X-Auth-Token': 'Bearer ' + token
        },
        body: JSON.stringify({ isActive: makeActive })
      });

      if (res.ok) {
        var statusTd = document.getElementById('status-' + userId);
        if (statusTd) {
          statusTd.innerHTML = '<span style="padding:3px 8px;border-radius:12px;background:' + (makeActive ? 'rgba(46,204,113,0.2)' : 'rgba(231,76,60,0.2)') + ';color:' + (makeActive ? '#2ecc71' : '#e74c3c') + ';">' + (makeActive ? 'Active' : 'Blocked') + '</span>';
        }
        btn.innerText = makeActive ? 'Block' : 'Unblock';
        btn.style.background = makeActive ? '#e74c3c' : '#2ecc71';
        btn.dataset.nextActive = makeActive ? 'false' : 'true';
      } else {
        var data = await res.json().catch(function() { return {}; });
        alert('Error: ' + (data.error || data.message || 'Failed'));
        btn.innerText = originalText;
      }
    } catch (e) {
      alert('Network Error');
      btn.innerText = originalText;
    } finally {
      btn.disabled = false;
    }
  }

  document.addEventListener('click', function(ev) {
    var navBtn = ev.target.closest('[data-goto]');
    if (navBtn) {
      goTo(navBtn.dataset.goto);
      return;
    }
    var toggleBtn = ev.target.closest('[data-toggle-user]');
    if (toggleBtn) {
      toggleStatus(toggleBtn, toggleBtn.dataset.toggleUser, toggleBtn.dataset.nextActive === 'true');
    }
  });
})();
