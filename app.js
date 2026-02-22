// ==================== CONFIGURATION ==================== //
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { 
    getFirestore, collection, getDocs, addDoc, doc, updateDoc, getDoc, onSnapshot, 
    query, where, orderBy, limit 
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// TODO: Replace with your actual Firebase Config
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// ==================== GLOBAL VARIABLES ==================== //
let apps = [];
let isAdmin = false;
let isBulkUnlocked = false;

// Timer Constants
const COOLDOWN_SECONDS = 60;
const TIMER_KEY = 'arw_comment_timer';

// ==================== INITIALIZATION ==================== //
document.addEventListener('DOMContentLoaded', () => {
    checkMaintenance();
    loadApps();
    loadNotifications();
    loadNames();
    setupTheme();
    checkTimer();
    checkBulkSession();
    
    // Hide loader after setup
    setTimeout(() => {
        document.getElementById('loader').classList.add('hidden');
    }, 1500);
});

// ==================== SIDEBAR FUNCTIONS ==================== //
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.querySelector('.sidebar-overlay');
    
    sidebar.classList.toggle('active');
    overlay.classList.toggle('active');
    
    // Prevent body scroll when sidebar is open
    document.body.style.overflow = sidebar.classList.contains('active') ? 'hidden' : '';
}

// ==================== FIREBASE DATA LOADING ==================== //
async function loadApps() {
    try {
        const querySnapshot = await getDocs(collection(db, "apps"));
        const select = document.getElementById('app-select');
        const bulkSelect = document.getElementById('bulk-app-select');
        const adminSelect = document.getElementById('admin-app-select');
        
        select.innerHTML = '<option value="" disabled selected>Select Platform</option>';
        
        querySnapshot.forEach((doc) => {
            const data = doc.data();
            apps.push({ id: doc.id, ...data });
            
            const option = `<option value="${doc.id}">${data.name}</option>`;
            select.innerHTML += option;
            bulkSelect.innerHTML += option;
            adminSelect.innerHTML += option;
        });
        
        if (querySnapshot.empty) {
            select.innerHTML = '<option value="" disabled>No apps found</option>';
        }
    } catch (error) {
        console.error("Error loading apps:", error);
        document.getElementById('app-select').innerHTML = '<option value="" disabled>Error loading</option>';
    }
}

// ==================== FIREBASE DATA LOADING (CONT.) ==================== //
function loadNotifications() {
    onSnapshot(query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(10)), (snapshot) => {
        const list = document.getElementById('notif-list');
        list.innerHTML = '';
        
        if (snapshot.empty) {
            list.innerHTML = '<li>No notifications</li>';
        } else {
            snapshot.forEach(doc => {
                const data = doc.data();
                const date = data.createdAt ? new Date(data.createdAt.seconds * 1000).toLocaleDateString() : '';
                list.innerHTML += `<li>${data.message} <small>(${date})</small></li>`;
            });
        }
        
        document.getElementById('notif-badge').innerText = snapshot.size;
    });
}

function loadNames() {
    onSnapshot(query(collection(db, "liveNames"), orderBy("name")), (snapshot) => {
        const container = document.getElementById('names-list');
        container.innerHTML = '';
        
        if (snapshot.empty) {
            container.innerHTML = '<p class="sub-text">No names available</p>';
        } else {
            snapshot.forEach(doc => {
                const name = doc.data().name;
                container.innerHTML += `<div class="name-tag">${name}</div>`;
            });
        }
    });
}

// ==================== CORE LOGIC: GENERATE COMMENT ==================== //
async function generateComment() {
    const appId = document.getElementById('app-select').value;
    if (!appId) return alert("Please select an app!");

    // Check Cooldown
    const now = Date.now();
    const lastGen = localStorage.getItem(TIMER_KEY);
    if (lastGen && (now - lastGen < COOLDOWN_SECONDS * 1000)) {
        alert("Please wait for the cooldown timer!");
        return;
    }

    // UI Loading State
    const btn = document.getElementById('gen-btn');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Generating...';
    btn.disabled = true;

    try {
        const q = query(collection(db, "comments"), where("appId", "==", appId));
        const snapshot = await getDocs(q);
        
        let comments = [];
        snapshot.forEach(doc => comments.push(doc.data().text));

        if (comments.length === 0) {
            alert("No comments found for this app. Please add comments in Admin Panel.");
            btn.innerHTML = originalText;
            btn.disabled = false;
            return;
        }

        const randomComment = comments[Math.floor(Math.random() * comments.length)];

        document.getElementById('generated-text').innerText = randomComment;
        document.getElementById('result-area').classList.remove('hidden');

        startCooldown();

    } catch (error) {
        console.error("Error generating comment:", error);
        alert("Error generating comment. Please try again.");
    } finally {
        btn.innerHTML = originalText;
    }
}

function startCooldown() {
    const now = Date.now();
    localStorage.setItem(TIMER_KEY, now);
    
    const btn = document.getElementById('gen-btn');
    const timerBox = document.getElementById('timer-display');
    const countdownSpan = document.getElementById('countdown');
    const progressFill = document.getElementById('progress-fill');

    btn.disabled = true;
    timerBox.classList.remove('hidden');
    
    let timeLeft = COOLDOWN_SECONDS;
    
    const interval = setInterval(() => {
        timeLeft--;
        countdownSpan.innerText = timeLeft;
        
        const percentage = ((COOLDOWN_SECONDS - timeLeft) / COOLDOWN_SECONDS) * 100;
        progressFill.style.width = `${percentage}%`;

        if (timeLeft <= 0) {
            clearInterval(interval);
            localStorage.removeItem(TIMER_KEY);
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Generate Comment';
            timerBox.classList.add('hidden');
            progressFill.style.width = '0%';
        }
    }, 1000);
}

function checkTimer() {
    const lastGen = localStorage.getItem(TIMER_KEY);
    if (lastGen) {
        const now = Date.now();
        const diff = now - lastGen;
        if (diff < COOLDOWN_SECONDS * 1000) {
            const remaining = Math.ceil((COOLDOWN_SECONDS * 1000 - diff) / 1000);
            document.getElementById('gen-btn').disabled = true;
            document.getElementById('timer-display').classList.remove('hidden');
            
            let timeLeft = remaining;
            const countdownSpan = document.getElementById('countdown');
            const progressFill = document.getElementById('progress-fill');

            const interval = setInterval(() => {
                timeLeft--;
                countdownSpan.innerText = timeLeft;
                const percentage = ((COOLDOWN_SECONDS - timeLeft) / COOLDOWN_SECONDS) * 100;
                progressFill.style.width = `${percentage}%`;

                if (timeLeft <= 0) {
                    clearInterval(interval);
                    localStorage.removeItem(TIMER_KEY);
                    document.getElementById('gen-btn').disabled = false;
                    document.getElementById('timer-display').classList.add('hidden');
                    progressFill.style.width = '0%';
                }
            }, 1000);
        }
    }
}

// ==================== UTILITIES ==================== //
function copyToClipboard() {
    const text = document.getElementById('generated-text').innerText;
    navigator.clipboard.writeText(text).then(() => {
        const btn = document.querySelector('.copy-btn');
        const original = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
        setTimeout(() => btn.innerHTML = original, 2000);
    });
}

// ==================== BULK GENERATOR (PIN PROTECTED) ==================== //
function openBulkPinModal() {
    document.getElementById('bulk-pin-modal').classList.add('active');
    document.getElementById('bulk-pin-input').value = '';
    document.getElementById('bulk-pin-error').classList.add('hidden');
    document.getElementById('bulk-pin-input').focus();
}

function closeBulkPinModal() {
    document.getElementById('bulk-pin-modal').classList.remove('active');
}

async function verifyBulkPin() {
    const inputPin = document.getElementById('bulk-pin-input').value;
    const errorMsg = document.getElementById('bulk-pin-error');
    
    if (!inputPin) {
        errorMsg.innerText = "Please enter PIN";
        errorMsg.classList.remove('hidden');
        return;
    }
    
    try {
        const docRef = doc(db, "settings", "config");
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists() && docSnap.data().adminPin === inputPin) {
            isBulkUnlocked = true;
            sessionStorage.setItem('bulkUnlocked', 'true');
            closeBulkPinModal();
            unlockBulkUI();
        } else {
            errorMsg.innerText = "Incorrect PIN!";
            errorMsg.classList.remove('hidden');
        }
    } catch (error) {
        console.error("PIN Verification Error:", error);
        alert("Error verifying PIN");
    }
}

function unlockBulkUI() {
    document.getElementById('bulk-content').classList.remove('hidden');
    document.getElementById('bulk-locked-msg').classList.add('hidden');
    document.getElementById('bulk-lock-btn').innerHTML = '<i class="fa-solid fa-unlock"></i>';
}

function lockBulkUI() {
    document.getElementById('bulk-content').classList.add('hidden');
    document.getElementById('bulk-locked-msg').classList.remove('hidden');
    document.getElementById('bulk-lock-btn').innerHTML = '<i class="fa-solid fa-lock"></i>';
}

function checkBulkSession() {
    const unlocked = sessionStorage.getItem('bulkUnlocked');
    if (unlocked === 'true') {
        isBulkUnlocked = true;
        unlockBulkUI();
    }
}

async function generateBulkComments() {
    if (!isBulkUnlocked) {
        openBulkPinModal();
        return;
    }
    
    const appId = document.getElementById('bulk-app-select').value;
    const count = parseInt(document.getElementById('bulk-count').value);
    
    if (!appId) return alert("Select an app!");
    if (!count || count < 1) return alert("Enter valid count!");
    if (count > 100) return alert("Maximum 100 comments allowed!");
    
    const btn = document.querySelector('#bulk .primary-btn');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Generating...';
    btn.disabled = true;
    
    try {
        const q = query(collection(db, "comments"), where("appId", "==", appId));
        const snapshot = await getDocs(q);
        
        let allComments = [];
        snapshot.forEach(doc => allComments.push(doc.data().text));
        
        if (allComments.length === 0) {
            alert("No comments found for this app.");
            btn.innerHTML = originalText;
            btn.disabled = false;
            return;
        }
        
        if (allComments.length < count) {
            alert(`Not enough comments! Available: ${allComments.length}, Requested: ${count}`);
            btn.innerHTML = originalText;
            btn.disabled = false;
            return;
        }
        
        // Shuffle and pick unique comments
        const shuffled = allComments.sort(() => 0.5 - Math.random());
        const selected = shuffled.slice(0, count);
        
        const container = document.getElementById('bulk-results');
        container.innerHTML = '';
        container.classList.remove('hidden');
        
        selected.forEach((comment, index) => {
            const safeComment = comment.replace(/'/g, "\\'");
            container.innerHTML += `
                <div class="bulk-item">
                    <span>${index + 1}. ${comment}</span>
                    <button class="copy-btn" onclick="copyBulkComment('${safeComment}', this)">
                        <i class="fa-regular fa-copy"></i> Copy
                    </button>
                </div>
            `;
        });
        
    } catch (error) {
        console.error("Error generating bulk comments:", error);
        alert("Error generating comments.");
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

function copyBulkComment(text, btnElement) {
    navigator.clipboard.writeText(text).then(() => {
        const original = btnElement.innerHTML;
        btnElement.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
        setTimeout(() => {
            btnElement.innerHTML = original;
        }, 1500);
    });
}

// ==================== ADMIN & AUTH ==================== //
function promptAdminLogin() {
    if (isAdmin) {
        showSection('admin');
    } else {
        document.getElementById('pin-modal').classList.add('active');
        document.getElementById('admin-pin-input').value = '';
        document.getElementById('pin-error').classList.add('hidden');
        document.getElementById('admin-pin-input').focus();
    }
}

function closeAdminPinModal() {
    document.getElementById('pin-modal').classList.remove('active');
}

async function verifyPin() {
    const inputPin = document.getElementById('admin-pin-input').value;
    const errorMsg = document.getElementById('pin-error');
    
    if (!inputPin) {
        errorMsg.innerText = "Please enter PIN";
        errorMsg.classList.remove('hidden');
        return;
    }
    
    try {
        const docRef = doc(db, "settings", "config");
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists() && docSnap.data().adminPin === inputPin) {
            isAdmin = true;
            closeAdminPinModal();
            errorMsg.classList.add('hidden');
            showSection('admin');
        } else {
            errorMsg.innerText = "Incorrect PIN!";
            errorMsg.classList.remove('hidden');
        }
    } catch (error) {
        console.error("PIN Verification Error:", error);
        alert("Error verifying PIN");
    }
}

function logoutAdmin() {
    isAdmin = false;
    showSection('dashboard');
}

// ==================== ADMIN ACTIONS ==================== //
async function addNewApp() {
    const name = document.getElementById('new-app-name').value.trim();
    if (!name) return alert("Enter app name!");
    
    try {
        await addDoc(collection(db, "apps"), { name: name });
        alert("App added successfully!");
        document.getElementById('new-app-name').value = '';
        loadApps();
    } catch (error) {
        console.error("Error adding app:", error);
        alert("Error adding app");
    }
}

async function addNewComment() {
    const appId = document.getElementById('admin-app-select').value;
    const text = document.getElementById('new-comment-text').value.trim();
    
    if (!appId || !text) return alert("Fill all fields!");
    
    try {
        await addDoc(collection(db, "comments"), {
            appId: appId,
            text: text,
            createdAt: new Date()
        });
        alert("Comment added successfully!");
        document.getElementById('new-comment-text').value = '';
    } catch (error) {
        console.error("Error adding comment:", error);
        alert("Error adding comment");
    }
}

async function toggleMaintenance() {
    const isChecked = document.getElementById('maint-toggle').checked;
    
    try {
        const docRef = doc(db, "settings", "config");
        await updateDoc(docRef, { maintenanceMode: isChecked });
        alert(isChecked ? "Maintenance Mode ON" : "Maintenance Mode OFF");
    } catch (error) {
        console.error("Error toggling maintenance:", error);
        alert("Error updating settings");
    }
}

async function checkMaintenance() {
    try {
        const docRef = doc(db, "settings", "config");
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists() && docSnap.data().maintenanceMode) {
            document.body.innerHTML = `
                <div style="display:flex;justify-content:center;align-items:center;height:100vh;flex-direction:column;text-align:center;background:linear-gradient(-45deg, #ee7752, #e73c7e, #23a6d5, #23d5ab);background-size:400% 400%;animation:gradientBG 15s ease infinite;">
                    <h1 style="font-size:4rem;">🚧</h1>
                    <h1 style="color:white;font-size:2rem;">Site Under Maintenance</h1>
                    <p style="color:white;font-size:1.2rem;">Please check back later.</p>
                </div>
                <style>
                    @keyframes gradientBG {
                        0% {background-position:0% 50%} 50% {background-position:100% 50%} 100% {background-position:0% 50%}
                    }
                </style>
            `;
        }
    } catch (error) {
        console.error("Error checking maintenance:", error);
    }
}

// ==================== UI NAVIGATION ==================== //
function showSection(sectionId) {
    // Hide all sections
    document.querySelectorAll('section').forEach(sec => {
        sec.classList.remove('active-section');
        sec.classList.add('hidden-section');
    });
    
    // Show target section
    const target = document.getElementById(sectionId);
    target.classList.remove('hidden-section');
    target.classList.add('active-section');
    
    // Special handling for Bulk section
    if (sectionId === 'bulk') {
        if (isBulkUnlocked) {
            unlockBulkUI();
        } else {
            lockBulkUI();
        }
    }
    
    // Close sidebar on mobile
    if (window.innerWidth <= 768) {
        toggleSidebar();
    }
}

function switchAdminTab(tabName) {
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.add('hidden'));
    document.getElementById(`tab-${tabName}`).classList.remove('hidden');
    
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
}

function showNotifications() {
    document.getElementById('notif-modal').classList.add('active');
}

function closeNotifications() {
    document.getElementById('notif-modal').classList.remove('active');
}

// ==================== THEME TOGGLE ==================== //
function setupTheme() {
    const toggle = document.getElementById('theme-toggle');
    const sidebarToggle = document.getElementById('sidebar-theme-toggle');
    
    // Check for saved theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') {
        document.body.classList.add('light-mode');
        toggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
        sidebarToggle.checked = false;
    }
    
    // Main toggle
    toggle.addEventListener('click', () => {
        toggleTheme();
    });
    
    // Sidebar toggle
    sidebarToggle.addEventListener('change', () => {
        toggleTheme();
    });
}

function toggleTheme() {
    const sidebarToggle = document.getElementById('sidebar-theme-toggle');
    
    document.body.classList.toggle('light-mode');
    const isLight = document.body.classList.contains('light-mode');
    
    // Update main toggle icon
    const mainIcon = document.querySelector('#theme-toggle i');
    if (isLight) {
        mainIcon.classList.remove('fa-moon');
        mainIcon.classList.add('fa-sun');
        sidebarToggle.checked = false;
        localStorage.setItem('theme', 'light');
    } else {
        mainIcon.classList.remove('fa-sun');
        mainIcon.classList.add('fa-moon');
        sidebarToggle.checked = true;
        localStorage.setItem('theme', 'dark');
    }
}

// ==================== EVENT LISTENERS ==================== //
// Close modals on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal').forEach(modal => {
            modal.classList.remove('active');
        });
    }
});

// ==================== EVENT LISTENERS (CONT.) ==================== //
// Close modals when clicking outside
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
    }
});

// Handle Enter key for PIN inputs
document.getElementById('admin-pin-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') verifyPin();
});

document.getElementById('bulk-pin-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') verifyBulkPin();
});

// Handle window resize
window.addEventListener('resize', () => {
    const sidebar = document.getElementById('sidebar');
    if (window.innerWidth > 768) {
        sidebar.classList.remove('active');
        document.querySelector('.sidebar-overlay').classList.remove('active');
        document.body.style.overflow = '';
    }
});

// ==================== EXPORT FUNCTIONS ==================== //
// Make functions globally available
window.toggleSidebar = toggleSidebar;
window.showSection = showSection;
window.generateComment = generateComment;
window.copyToClipboard = copyToClipboard;
window.startCooldown = startCooldown;
window.openBulkPinModal = openBulkPinModal;
window.closeBulkPinModal = closeBulkPinModal;
window.verifyBulkPin = verifyBulkPin;
window.generateBulkComments = generateBulkComments;
window.copyBulkComment = copyBulkComment;
window.promptAdminLogin = promptAdminLogin;
window.verifyPin = verifyPin;
window.logoutAdmin = logoutAdmin;
window.addNewApp = addNewApp;
window.addNewComment = addNewComment;
window.toggleMaintenance = toggleMaintenance;
window.switchAdminTab = switchAdminTab;
window.showNotifications = showNotifications;
window.closeNotifications = closeNotifications;
window.toggleTheme = toggleTheme;