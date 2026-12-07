(function() {
  var TEAM_MEMBERS = [];
  try {
    TEAM_MEMBERS = JSON.parse((document.getElementById('team-members-data') || {}).textContent || '[]');
  } catch (e) {}
  var isUploading = false;

  function getToken() {
    var token = localStorage.getItem('token') || localStorage.getItem('adminToken') || '';
    var userStr = localStorage.getItem('dt_user') || sessionStorage.getItem('dt_appdata_v3');
    if (!token && userStr) {
      try {
        var parsed = JSON.parse(userStr);
        if (parsed && parsed.token) token = parsed.token;
        else if (parsed && parsed.userData && parsed.userData.token) token = parsed.userData.token;
      } catch (e) {}
    }
    if (!token && window.opener && window.opener.APP_DATA && window.opener.APP_DATA.userData) {
      token = window.opener.APP_DATA.userData.token || '';
    }
    return token;
  }

  function getAuthHeaders(includeJson) {
    var token = getToken();
    var headers = {
      'Authorization': 'Bearer ' + token,
      'X-Auth-Token': 'Bearer ' + token
    };
    if (includeJson) headers['Content-Type'] = 'application/json';
    return headers;
  }

  function goTo(url) {
    var headers = getAuthHeaders(false);
    headers['Accept'] = 'text/html';
    fetch(url, { headers: headers })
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

  function setSaveBusy(busy, label) {
    var btn = document.getElementById('saveBtn');
    if (!btn) return;
    btn.disabled = busy;
    btn.innerText = label || (busy ? 'Please wait...' : 'Save Member');
  }

  function updateImagePreview(url) {
    var container = document.getElementById('imagePreviewContainer');
    if (!container) return;
    var cleanUrl = (url || '').trim();
    if (!cleanUrl) {
      container.innerHTML = '<span style="font-size: 12px; color: #94a3b8;">No Image</span>';
      return;
    }
    container.innerHTML = '';
    var img = document.createElement('img');
    img.src = cleanUrl;
    img.alt = 'Preview';
    img.onerror = function() {
      container.innerHTML = '<span style="font-size: 11px; color: #f87171; text-align:center; padding:4px;">Preview unavailable</span>';
    };
    container.appendChild(img);
  }

  function clearPhoto() {
    var urlInput = document.getElementById('imageUrl');
    if (urlInput) urlInput.value = '';
    var progress = document.getElementById('uploadProgress');
    if (progress) progress.style.display = 'none';
    updateImagePreview('');
  }

  function openAddModal() {
    document.getElementById('modalTitle').innerText = 'Add Team Member';
    document.getElementById('memberForm').reset();
    document.getElementById('memberId').value = '';
    document.getElementById('imageUrl').value = '';
    var progress = document.getElementById('uploadProgress');
    if (progress) progress.style.display = 'none';
    updateImagePreview('');
    setSaveBusy(false, 'Save Member');
    document.getElementById('memberModal').style.display = 'flex';
  }

  function editMemberById(id) {
    var m = TEAM_MEMBERS.find(function(item) { return String(item.id) === String(id); });
    if (!m) {
      alert('Team member not found.');
      return;
    }
    document.getElementById('modalTitle').innerText = 'Edit Team Member';
    document.getElementById('memberId').value = m.id;
    document.getElementById('name').value = m.name || '';
    document.getElementById('role').value = m.role || '';
    document.getElementById('category').value = m.category || '';
    document.getElementById('bio').value = m.bio || '';
    var skillsArr = Array.isArray(m.skills) ? m.skills : [];
    document.getElementById('skills').value = skillsArr.join(', ');
    document.getElementById('displayOrder').value = m.display_order || 0;
    document.getElementById('isFeatured').checked = Boolean(m.is_featured);
    document.getElementById('imageUrl').value = m.image_url || '';
    var progress = document.getElementById('uploadProgress');
    if (progress) progress.style.display = 'none';

    if (m.social_links) {
      document.getElementById('linkedinUrl').value = m.social_links.linkedin || '';
      document.getElementById('githubUrl').value = m.social_links.github || '';
    } else {
      document.getElementById('linkedinUrl').value = '';
      document.getElementById('githubUrl').value = '';
    }

    updateImagePreview(m.image_url || '');
    setSaveBusy(false, 'Save Member');
    document.getElementById('memberModal').style.display = 'flex';
  }

  function closeModal() {
    if (isUploading) return;
    document.getElementById('memberModal').style.display = 'none';
  }

  function compressImageIfNeeded(file) {
    return new Promise(function(resolve) {
      if (!file || !file.type || !file.type.startsWith('image/') || file.type === 'image/gif') {
        return resolve(file);
      }
      if (file.size <= 800 * 1024) {
        return resolve(file);
      }
      var img = new Image();
      var objectUrl = URL.createObjectURL(file);
      img.onload = function() {
        URL.revokeObjectURL(objectUrl);
        var maxDim = 1000;
        var w = img.width;
        var h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        if (!ctx) return resolve(file);
        ctx.drawImage(img, 0, 0, w, h);
        var outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        canvas.toBlob(function(blob) {
          if (!blob || blob.size >= file.size) return resolve(file);
          var ext = outType === 'image/png' ? '.png' : '.jpg';
          var baseName = (file.name || 'photo').replace(/\.[^.]+$/, '');
          try {
            resolve(new File([blob], baseName + ext, { type: outType }));
          } catch (e) {
            blob.name = baseName + ext;
            resolve(blob);
          }
        }, outType, 0.85);
      };
      img.onerror = function() {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });
  }

  async function uploadPhoto(e) {
    var rawFile = e.target.files && e.target.files[0];
    if (!rawFile) return;

    var token = getToken();
    if (!token) {
      alert('Auth token required. Please sign in as Admin again.');
      e.target.value = '';
      return;
    }

    var progress = document.getElementById('uploadProgress');
    progress.innerText = 'Preparing & uploading photo...';
    progress.style.color = '#38bdf8';
    progress.style.display = 'block';
    isUploading = true;
    setSaveBusy(true, 'Uploading photo...');

    try {
      var uploadFileObj = await compressImageIfNeeded(rawFile);
      var formData = new FormData();
      formData.append('file', uploadFileObj, uploadFileObj.name || rawFile.name || 'photo.jpg');

      var res = await fetch('/api/v1/files/upload?scope=team', {
        method: 'POST',
        headers: getAuthHeaders(false),
        body: formData
      });

      var rawText = await res.text();
      var data = null;
      try { data = JSON.parse(rawText); } catch (_jsonErr) {}

      if (res.ok && data && data.file && data.file.url) {
        progress.innerText = '✅ Photo uploaded! Click "Save Member" below to apply.';
        progress.style.color = '#34d399';
        document.getElementById('imageUrl').value = data.file.url;
        updateImagePreview(data.file.url);
      } else {
        var errMsg = (data && (data.error || data.message)) || ('HTTP ' + res.status + ' upload error');
        progress.innerText = '❌ Upload failed: ' + errMsg;
        progress.style.color = '#ef4444';
      }
    } catch (err) {
      progress.innerText = '❌ Upload error: ' + (err && err.message ? err.message : 'Network error');
      progress.style.color = '#ef4444';
    } finally {
      isUploading = false;
      setSaveBusy(false, 'Save Member');
      e.target.value = '';
    }
  }

  async function saveMember() {
    if (isUploading) {
      alert('Please wait for the photo upload to finish before saving.');
      return;
    }

    var id = document.getElementById('memberId').value;
    setSaveBusy(true, 'Saving...');

    var rawSkills = document.getElementById('skills').value || '';
    var skills = rawSkills.split(',').map(function(s) { return s.trim(); }).filter(Boolean);

    var payload = {
      name: document.getElementById('name').value,
      role: document.getElementById('role').value,
      category: document.getElementById('category').value,
      bio: document.getElementById('bio').value,
      imageUrl: document.getElementById('imageUrl').value.trim(),
      skills: skills,
      displayOrder: parseInt(document.getElementById('displayOrder').value, 10) || 0,
      isFeatured: document.getElementById('isFeatured').checked,
      socialLinks: {}
    };

    var li = document.getElementById('linkedinUrl').value;
    if (li) payload.socialLinks.linkedin = li;
    var gh = document.getElementById('githubUrl').value;
    if (gh) payload.socialLinks.github = gh;

    var method = id ? 'PUT' : 'POST';
    var url = '/api/v1/team' + (id ? '/' + id : '');

    try {
      var res = await fetch(url, {
        method: method,
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        goTo('/dashboard/team');
      } else {
        var err = await res.json().catch(function() { return {}; });
        alert('Error: ' + (err.error || err.message || 'Failed to save'));
        setSaveBusy(false, 'Save Member');
      }
    } catch (err) {
      alert('Network Error');
      setSaveBusy(false, 'Save Member');
    }
  }

  async function toggleActive(id, isActive) {
    if (!confirm(isActive ? 'Show this member on the public page?' : 'Hide this member from the public page?')) return;
    try {
      var res = await fetch('/api/v1/team/' + id + '/status', {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ isActive: isActive })
      });
      if (res.ok) {
        goTo('/dashboard/team');
      } else {
        alert('Failed to update status');
      }
    } catch (err) {
      alert('Network error');
    }
  }

  async function deleteMember(id) {
    if (!confirm('Are you sure you want to completely delete this team member? This action cannot be undone.')) return;
    try {
      var res = await fetch('/api/v1/team/' + id, {
        method: 'DELETE',
        headers: getAuthHeaders(false)
      });
      if (res.ok) {
        goTo('/dashboard/team');
      } else {
        alert('Failed to delete member');
      }
    } catch (err) {
      alert('Network error');
    }
  }

  document.addEventListener('click', function(ev) {
    var navBtn = ev.target.closest('[data-goto]');
    if (navBtn) { goTo(navBtn.dataset.goto); return; }

    if (ev.target.closest('#addMemberBtn')) { openAddModal(); return; }
    if (ev.target.closest('#clearPhotoBtn')) { clearPhoto(); return; }
    if (ev.target.closest('#cancelModalBtn')) { closeModal(); return; }

    var editBtn = ev.target.closest('[data-edit-member]');
    if (editBtn) { editMemberById(editBtn.dataset.editMember); return; }

    var toggleBtn = ev.target.closest('[data-toggle-member]');
    if (toggleBtn) { toggleActive(toggleBtn.dataset.toggleMember, toggleBtn.dataset.nextActive === 'true'); return; }

    var delBtn = ev.target.closest('[data-delete-member]');
    if (delBtn) { deleteMember(delBtn.dataset.deleteMember); return; }
  });

  var photoInput = document.getElementById('photoInput');
  if (photoInput) photoInput.addEventListener('change', uploadPhoto);

  var imageUrlInput = document.getElementById('imageUrl');
  if (imageUrlInput) imageUrlInput.addEventListener('input', function() { updateImagePreview(imageUrlInput.value); });

  var memberForm = document.getElementById('memberForm');
  if (memberForm) memberForm.addEventListener('submit', function(ev) { ev.preventDefault(); saveMember(); });

  document.querySelectorAll('img[data-team-thumb]').forEach(function(imgEl) {
    imgEl.addEventListener('error', function() {
      imgEl.style.display = 'none';
      if (imgEl.nextElementSibling) imgEl.nextElementSibling.style.display = 'flex';
    });
  });
})();
