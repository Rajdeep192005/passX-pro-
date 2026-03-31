// ========== GLOBAL STATE ==========
let currentUser = null;
let masterKey = null;
let vaultEntries = [];
let editIndex = -1;

// Predefined user
const PREDEFINED_USER = "rajdeep";
const PREDEFINED_PASSWORD = "rajdeep123";
const PREDEFINED_HASH = CryptoJS.SHA256("rajdeep123").toString();

// ========== HELPER FUNCTIONS ==========
function showToast(msg, isError = false) {
    const toast = document.getElementById('alertToast');
    const span = document.getElementById('toastMsg');
    span.innerText = msg;
    toast.style.backgroundColor = isError ? '#dc2626' : '#1e293b';
    toast.style.opacity = '1';
    setTimeout(() => { toast.style.opacity = '0'; }, 2000);
}

function getStrength(password) {
    if (!password) return { label: 'None', score: 0, color: '#94a3b8' };
    let score = 0;
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    if (score <= 2) return { label: 'Weak', score: 1, color: '#f97316' };
    if (score <= 4) return { label: 'Medium', score: 2, color: '#eab308' };
    return { label: 'Strong', score: 3, color: '#22c55e' };
}

function encryptData(dataObj) {
    const jsonStr = JSON.stringify(dataObj);
    return CryptoJS.AES.encrypt(jsonStr, masterKey).toString();
}

function decryptData(cipherText) {
    try {
        const bytes = CryptoJS.AES.decrypt(cipherText, masterKey);
        const decrypted = bytes.toString(CryptoJS.enc.Utf8);
        if (!decrypted) return [];
        return JSON.parse(decrypted);
    } catch(e) { return []; }
}

function persistVault() {
    if (!currentUser) return;
    const encrypted = encryptData(vaultEntries);
    localStorage.setItem(`passx_vault_${currentUser}`, encrypted);
}

function loadVault() {
    if (!currentUser) return [];
    const stored = localStorage.getItem(`passx_vault_${currentUser}`);
    if (!stored) return [];
    return decryptData(stored);
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

// ========== RENDER TABLE ==========
function renderVaultTable() {
    const filterStrength = document.getElementById('strengthFilter')?.value || 'all';
    const searchTerm = document.getElementById('searchInput')?.value.toLowerCase() || '';
    let filtered = [...vaultEntries];
    
    if (searchTerm) {
        filtered = filtered.filter(entry => 
            entry.website.toLowerCase().includes(searchTerm) || 
            entry.username.toLowerCase().includes(searchTerm)
        );
    }
    if (filterStrength !== 'all') {
        filtered = filtered.filter(entry => 
            getStrength(entry.password).label.toLowerCase() === filterStrength
        );
    }
    
    const tbody = document.getElementById('passwordTableBody');
    if (!tbody) return;
    
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr class="empty-row"><td colspan="5"><i class="fas fa-lock-open"></i> No credentials found. Add your first password below.</td></tr>';
    } else {
        tbody.innerHTML = filtered.map((entry, idx) => {
            const originalIdx = vaultEntries.findIndex((e, i) => e === entry);
            const strength = getStrength(entry.password);
            const maskedPw = '•'.repeat(Math.min(10, entry.password.length));
            return `
                <tr>
                    <td><i class="fas fa-globe" style="color:#6366f1; margin-right:8px;"></i>${escapeHtml(entry.website)}</td>
                    <td>${escapeHtml(entry.username)}</td>
                    <td>
                        <span class="pw-mask-${originalIdx}">${maskedPw}</span>
                        <button class="copy-btn" data-copy-pw="${originalIdx}"><i class="fas fa-copy"></i> Copy</button>
                        <button class="toggle-view" data-idx="${originalIdx}"><i class="fas fa-eye"></i></button>
                    </td>
                    <td><span class="password-strength" style="background:${strength.color}20; color:${strength.color};">${strength.label}</span></td>
                    <td>
                        <button class="edit-btn" data-edit="${originalIdx}"><i class="fas fa-pen"></i> Edit</button>
                        <button class="delete-btn" data-delete="${originalIdx}"><i class="fas fa-trash"></i> Delete</button>
                    </td>
                </tr>
            `;
        }).join('');
    }
    
    attachTableEvents();
    updateStats();
}

function attachTableEvents() {
    document.querySelectorAll('[data-copy-pw]').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.copyPw);
            if (vaultEntries[idx]) {
                navigator.clipboard.writeText(vaultEntries[idx].password);
                showToast('Password copied!');
            }
        });
    });
    
    document.querySelectorAll('.toggle-view').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx);
            const row = btn.closest('tr');
            const pwSpan = row.querySelector(`.pw-mask-${idx}`);
            if (!pwSpan) return;
            const current = pwSpan.innerText;
            const realPw = vaultEntries[idx].password;
            if (current === realPw) {
                pwSpan.innerText = '•'.repeat(Math.min(10, realPw.length));
            } else {
                pwSpan.innerText = realPw;
            }
        });
    });
    
    document.querySelectorAll('[data-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.edit);
            editIndex = idx;
            const entry = vaultEntries[idx];
            document.getElementById('webInput').value = entry.website;
            document.getElementById('userInput').value = entry.username;
            document.getElementById('pwInput').value = entry.password;
            document.getElementById('formModeLabel').innerHTML = '<i class="fas fa-edit"></i> Edit Credential';
            document.getElementById('cancelEditBtn').style.display = 'inline-block';
            document.getElementById('saveCredBtn').innerHTML = '<i class="fas fa-sync-alt"></i> Update';
            updateStrengthHint(entry.password);
        });
    });
    
    document.querySelectorAll('[data-delete]').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.delete);
            if (confirm('Delete this password entry?')) {
                vaultEntries.splice(idx, 1);
                persistVault();
                loadAndRender();
                showToast('Entry deleted');
            }
        });
    });
}

function updateStrengthHint(pw) {
    const str = getStrength(pw);
    const hintDiv = document.getElementById('pwStrengthHint');
    if (hintDiv) hintDiv.innerHTML = `<i class="fas fa-chart-simple"></i> Password Strength: <span style="color:${str.color}; font-weight:600;">${str.label}</span>`;
}

function updateStats() {
    const total = vaultEntries.length;
    const weak = vaultEntries.filter(e => getStrength(e.password).label === 'Weak').length;
    let scoreSum = vaultEntries.reduce((acc, e) => acc + getStrength(e.password).score, 0);
    let secPercent = total === 0 ? 100 : Math.round((scoreSum / (total * 3)) * 100);
    document.getElementById('totalEntries').innerText = total;
    document.getElementById('weakCount').innerText = weak;
    document.getElementById('secScore').innerText = secPercent + '%';
}

function loadAndRender() {
    vaultEntries = loadVault();
    renderVaultTable();
}

function saveCurrentEntry() {
    const website = document.getElementById('webInput').value.trim();
    const username = document.getElementById('userInput').value.trim();
    const password = document.getElementById('pwInput').value;
    
    if (!website || !username || !password) {
        showToast('All fields required!', true);
        return;
    }
    
    if (editIndex === -1) {
        vaultEntries.unshift({ website, username, password });
    } else {
        vaultEntries[editIndex] = { website, username, password };
        editIndex = -1;
        document.getElementById('formModeLabel').innerHTML = '<i class="fas fa-plus-circle"></i> Add New Credential';
        document.getElementById('cancelEditBtn').style.display = 'none';
        document.getElementById('saveCredBtn').innerHTML = '<i class="fas fa-save"></i> Save Password';
    }
    
    persistVault();
    loadAndRender();
    clearForm();
    showToast('Vault updated successfully');
}

function clearForm() {
    document.getElementById('webInput').value = '';
    document.getElementById('userInput').value = '';
    document.getElementById('pwInput').value = '';
    updateStrengthHint('');
}

function cancelEdit() {
    editIndex = -1;
    clearForm();
    document.getElementById('formModeLabel').innerHTML = '<i class="fas fa-plus-circle"></i> Add New Credential';
    document.getElementById('cancelEditBtn').style.display = 'none';
    document.getElementById('saveCredBtn').innerHTML = '<i class="fas fa-save"></i> Save Password';
}

function generateRandomPassword(len = 14) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789!@#$%&*?';
    let pass = '';
    for (let i = 0; i < len; i++) {
        pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return pass;
}

// ========== EXPORT/IMPORT FUNCTIONS ==========
function exportToJSON() {
    const data = JSON.stringify(vaultEntries, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `passx_backup_${new Date().toISOString().slice(0, 19)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Backup exported successfully!');
}

function importFromJSON(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const imported = JSON.parse(e.target.result);
            if (Array.isArray(imported)) {
                vaultEntries = [...imported, ...vaultEntries];
                persistVault();
                loadAndRender();
                showToast(`Imported ${imported.length} entries successfully!`);
            } else {
                showToast('Invalid file format', true);
            }
        } catch(err) {
            showToast('Failed to parse JSON file', true);
        }
    };
    reader.readAsText(file);
}

// ========== AUTHENTICATION ==========
function initializePredefinedUser() {
    let users = JSON.parse(localStorage.getItem('passx_users') || '{}');
    if (!users[PREDEFINED_USER]) {
        users[PREDEFINED_USER] = { hash: PREDEFINED_HASH };
        localStorage.setItem('passx_users', JSON.stringify(users));
    }
    
    const vaultKey = `passx_vault_${PREDEFINED_USER}`;
    if (!localStorage.getItem(vaultKey)) {
        const demoEntries = [
            { website: "https://github.com/rajdeep", username: "rajdeep@github.com", password: "GitHub@Strong2024" },
            { website: "https://outlook.live.com", username: "rajdeep@outlook.com", password: "Outlook#Pass99" },
            { website: "https://college.edu", username: "rajdeep.cs", password: "College@123" },
            { website: "https://linkedin.com", username: "rajdeep.linkedin", password: "LinkedIn@Career" }
        ];
        const tempKey = CryptoJS.SHA256(PREDEFINED_PASSWORD + PREDEFINED_USER).toString().substring(0, 32);
        const encrypted = CryptoJS.AES.encrypt(JSON.stringify(demoEntries), tempKey).toString();
        localStorage.setItem(vaultKey, encrypted);
    }
}

function loginUser(username, masterPw) {
    const users = JSON.parse(localStorage.getItem('passx_users') || '{}');
    if (!users[username]) return { success: false, msg: 'User not found' };
    const hashInput = CryptoJS.SHA256(masterPw).toString();
    if (users[username].hash !== hashInput) return { success: false, msg: 'Wrong master password' };
    const encKey = CryptoJS.SHA256(masterPw + username).toString().substring(0, 32);
    return { success: true, encKey, msg: 'ok' };
}

function handleAuthSubmit() {
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    
    if (!username || !password) {
        showToast('Enter username & master password', true);
        return;
    }
    
    const res = loginUser(username, password);
    if (!res.success) {
        showToast(res.msg, true);
        return;
    }
    
    currentUser = username;
    masterKey = res.encKey;
    vaultEntries = loadVault();
    document.getElementById('displayUser').innerText = currentUser;
    document.getElementById('authSection').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    renderVaultTable();
    showToast(`Welcome back, ${username} 🔓 Vault unlocked`);
}

function logout() {
    currentUser = null;
    masterKey = null;
    vaultEntries = [];
    document.getElementById('authSection').style.display = 'block';
    document.getElementById('mainApp').style.display = 'none';
    document.getElementById('loginUsername').value = 'rajdeep';
    document.getElementById('loginPassword').value = 'rajdeep123';
    showToast('Vault locked securely');
}

// ========== TOGGLE PASSWORD VISIBILITY ==========
function setupPasswordToggle() {
    const toggleBtn = document.getElementById('togglePasswordBtn');
    const pwInput = document.getElementById('pwInput');
    if (toggleBtn && pwInput) {
        toggleBtn.addEventListener('click', () => {
            const type = pwInput.getAttribute('type') === 'password' ? 'text' : 'password';
            pwInput.setAttribute('type', type);
            toggleBtn.innerHTML = type === 'password' ? '<i class="fas fa-eye"></i>' : '<i class="fas fa-eye-slash"></i>';
        });
    }
}

// ========== EVENT LISTENERS ==========
document.addEventListener('DOMContentLoaded', () => {
    initializePredefinedUser();
    setupPasswordToggle();
    
    // Auth
    document.getElementById('authSubmitBtn').addEventListener('click', handleAuthSubmit);
    document.getElementById('logoutMainBtn').addEventListener('click', logout);
    
    // CRUD Operations
    document.getElementById('saveCredBtn').addEventListener('click', saveCurrentEntry);
    document.getElementById('cancelEditBtn').addEventListener('click', cancelEdit);
    document.getElementById('generatePwBtn').addEventListener('click', () => {
        const newPw = generateRandomPassword(14);
        document.getElementById('pwInput').value = newPw;
        updateStrengthHint(newPw);
    });
    document.getElementById('pwInput').addEventListener('input', (e) => updateStrengthHint(e.target.value));
    
    // Search & Filter
    document.getElementById('searchInput').addEventListener('input', () => renderVaultTable());
    document.getElementById('strengthFilter').addEventListener('change', () => renderVaultTable());
    
    // Export/Import
    document.getElementById('exportBtn').addEventListener('click', exportToJSON);
    document.getElementById('importBtn').addEventListener('click', () => {
        document.getElementById('importFile').click();
    });
    document.getElementById('importFile').addEventListener('change', (e) => {
        if (e.target.files.length) importFromJSON(e.target.files[0]);
        e.target.value = '';
    });
    
    // Show auth screen initially
    document.getElementById('mainApp').style.display = 'none';
    document.getElementById('authSection').style.display = 'block';
});