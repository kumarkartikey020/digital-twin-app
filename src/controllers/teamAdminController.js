const teamModel = require('../models/teamModel');

function escapeHtml(unsafe) {
  return (unsafe || '').toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderTeamAdmin(team) {
  const safeTeamJson = JSON.stringify(team).replace(/</g, '\\u003c');
  const memberRows = team.map(m => {
    const initials = escapeHtml((m.name || 'TM').substring(0, 2).toUpperCase());
    return `
    <tr>
      <td>
        ${m.image_url ? `<img src="${escapeHtml(m.image_url)}" data-team-thumb style="width:40px;height:40px;border-radius:50%;object-fit:cover;" /><div style="width:40px;height:40px;border-radius:50%;background:#374151;display:none;align-items:center;justify-content:center;font-weight:bold;">${initials}</div>` : `<div style="width:40px;height:40px;border-radius:50%;background:#374151;display:flex;align-items:center;justify-content:center;font-weight:bold;">${initials}</div>`}
      </td>
      <td><strong>${escapeHtml(m.name)}</strong><br/><span style="font-size:12px;color:#9ca3af;">${escapeHtml(m.role)}</span></td>
      <td>${escapeHtml(m.category || '-')}</td>
      <td>
        <span style="padding:3px 8px;border-radius:12px;background:${m.is_active ? 'rgba(46,204,113,0.2)' : 'rgba(231,76,60,0.2)'};color:${m.is_active ? '#2ecc71' : '#e74c3c'};">${m.is_active ? 'Active' : 'Hidden'}</span>
      </td>
      <td>
        <span style="padding:3px 8px;border-radius:12px;background:${m.is_featured ? 'rgba(241,196,15,0.2)' : 'rgba(149,165,166,0.2)'};color:${m.is_featured ? '#f1c40f' : '#95a5a6'};">${m.is_featured ? 'Featured' : 'Normal'}</span>
      </td>
      <td>${m.display_order}</td>
      <td>
        <button type="button" data-edit-member="${escapeHtml(m.id)}" style="background:#3b82f6;color:white;border:none;padding:6px 12px;cursor:pointer;border-radius:6px;font-weight:bold;margin-right:5px;">Edit</button>
        <button type="button" data-toggle-member="${escapeHtml(m.id)}" data-next-active="${!m.is_active}" style="background:${m.is_active ? '#e74c3c' : '#2ecc71'};color:white;border:none;padding:6px 12px;cursor:pointer;border-radius:6px;font-weight:bold;margin-right:5px;">${m.is_active ? 'Hide' : 'Show'}</button>
        <button type="button" data-delete-member="${escapeHtml(m.id)}" style="background:#ef4444;color:white;border:none;padding:6px 12px;cursor:pointer;border-radius:6px;font-weight:bold;">Delete</button>
      </td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Team Management | Digital Twin Verse</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Inter', Arial, sans-serif; margin: 0; padding: 32px; background: #0b1322; color: #e8f0f8; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 20px; margin-bottom: 32px; }
    .header h1 { margin: 0; font-size: 32px; background: linear-gradient(135deg, #38bdf8, #818cf8); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    .btn-primary { background: linear-gradient(135deg, #2563eb, #1d4ed8); color: #fff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; cursor: pointer; transition: 0.3s; }
    .btn-primary:hover { opacity: 0.9; }
    .btn-secondary { background: rgba(255,255,255,0.1); color: #fff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; cursor: pointer; }
    .table-container { background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.2); }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { padding: 14px 18px; border-bottom: 1px solid rgba(255,255,255,0.05); font-size: 14px; }
    th { background: rgba(255,255,255,0.04); font-weight: 600; color: #94a3b8; text-transform: uppercase; font-size: 12px; letter-spacing: 0.5px; }
    tr:last-child td { border-bottom: none; }
    tr:hover { background: rgba(255,255,255,0.02); }

    /* Modal Styles */
    .modal-overlay { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.7); backdrop-filter: blur(5px); z-index: 1000; align-items: center; justify-content: center; }
    .modal { background: #1e293b; width: 100%; max-width: 500px; border-radius: 16px; padding: 24px; border: 1px solid rgba(255,255,255,0.1); max-height: 90vh; overflow-y: auto; }
    .modal h2 { margin-top: 0; margin-bottom: 20px; font-size: 20px; }
    .form-group { margin-bottom: 16px; }
    .form-group label { display: block; margin-bottom: 6px; font-size: 13px; color: #94a3b8; font-weight: 600; }
    .form-group input, .form-group textarea, .form-group select { width: 100%; padding: 10px; background: rgba(0,0,0,0.2); border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; color: #fff; box-sizing: border-box; font-family: inherit; }
    .form-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px; }

    .image-preview { width: 100px; height: 100px; border-radius: 12px; background: rgba(0,0,0,0.2); margin-top: 10px; border: 1px dashed rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .image-preview img { width: 100%; height: 100%; object-fit: cover; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Team Management</h1>
      <p style="color: #a78bfa; margin-top:5px; font-weight:600; font-size: 14px;">Manage the Digital Twin Verse Team Ecosystem</p>
    </div>
    <div>
      <button type="button" data-goto="/dashboard" style="background:transparent; color: #94a3b8; border: none; cursor: pointer; margin-right: 20px; font-weight: 600; padding:0; font-size:14px;">← Back to Main Dashboard</button>
      <button type="button" id="addMemberBtn" class="btn-primary">+ Add Member</button>
    </div>
  </div>

  <div class="table-container">
    <table>
      <thead>
        <tr>
          <th>Photo</th>
          <th>Name &amp; Role</th>
          <th>Category</th>
          <th>Status</th>
          <th>Featured</th>
          <th>Order</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${memberRows || '<tr><td colspan="7" style="text-align:center;color:#64748b;padding:30px;">No team members found. Click Add Member to create one.</td></tr>'}
      </tbody>
    </table>
  </div>

  <!-- Add/Edit Modal -->
  <div class="modal-overlay" id="memberModal">
    <div class="modal">
      <h2 id="modalTitle">Add Team Member</h2>
      <form id="memberForm">
        <input type="hidden" id="memberId" />

        <div class="form-group">
          <label>Photo Upload (JPG, PNG, WEBP, GIF, AVIF)</label>
          <input type="file" id="photoInput" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,.jpg,.jpeg,.png,.webp,.gif,.avif,.jfif" />
          <div id="uploadProgress" style="font-size: 12px; color: #38bdf8; margin-top: 6px; display: none;">Uploading...</div>
          <div style="display: flex; align-items: center; gap: 12px; margin-top: 10px;">
            <div class="image-preview" id="imagePreviewContainer" style="margin-top: 0; flex-shrink: 0;">
              <span style="font-size: 12px; color: #94a3b8;">No Image</span>
            </div>
            <div style="flex: 1;">
              <label style="font-size: 12px; color: #94a3b8; margin-bottom: 4px; display: block;">Image URL (auto-filled after upload, or paste URL)</label>
              <div style="display: flex; gap: 8px;">
                <input type="text" id="imageUrl" placeholder="/api/v1/files/public/... or https://..." />
                <button type="button" id="clearPhotoBtn" class="btn-secondary" style="padding: 8px 12px; font-size: 12px;">Clear</button>
              </div>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label>Name *</label>
          <input type="text" id="name" required placeholder="John Doe" />
        </div>

        <div class="form-group">
          <label>Role *</label>
          <input type="text" id="role" required placeholder="Full-Stack Engineer" />
        </div>

        <div class="form-group">
          <label>Category</label>
          <input type="text" id="category" placeholder="Engineering, Design, Leadership..." />
        </div>

        <div class="form-group">
          <label>Short Bio</label>
          <textarea id="bio" rows="3" placeholder="A brief description about the member..."></textarea>
        </div>

        <div class="form-group">
          <label>Skills (comma separated)</label>
          <input type="text" id="skills" placeholder="e.g. React, Node.js, AWS" />
        </div>

        <div style="display: flex; gap: 16px;">
          <div class="form-group" style="flex:1;">
            <label>Display Order</label>
            <input type="number" id="displayOrder" value="0" />
          </div>
          <div class="form-group" style="flex:1; display:flex; align-items:center; gap: 8px; margin-top: 15px;">
            <input type="checkbox" id="isFeatured" style="width: auto;" />
            <label style="margin-bottom: 0;">Featured</label>
          </div>
        </div>

        <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin: 20px 0;" />

        <div class="form-group">
          <label>LinkedIn URL</label>
          <input type="url" id="linkedinUrl" placeholder="https://linkedin.com/in/..." />
        </div>
        <div class="form-group">
          <label>GitHub URL</label>
          <input type="url" id="githubUrl" placeholder="https://github.com/..." />
        </div>

        <div class="form-actions">
          <button type="button" id="cancelModalBtn" class="btn-secondary">Cancel</button>
          <button type="submit" class="btn-primary" id="saveBtn">Save Member</button>
        </div>
      </form>
    </div>
  </div>

  <script id="team-members-data" type="application/json">${safeTeamJson}</script>
  <script src="/js/team-admin.js?v=1"></script>
</body>
</html>`;
}

const index = async function(req, res, next) {
  try {
    const team = await teamModel.getAll({ activeOnly: false });
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(renderTeamAdmin(team));
  } catch (err) {
    next(err);
  }
};

module.exports = {
  index
};
