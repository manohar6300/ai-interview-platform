/* ============================================================
   InterviewAI HR — Shared Authentication Module
   Used by all HR portal pages for role verification and permissions.
   ============================================================ */

(() => {
    'use strict';

    const HR_STORAGE_KEYS = {
        loggedIn: 'ai_hr_logged_in',
        userName: 'ai_hr_user_name',
        userEmail: 'ai_hr_user_email',
        firebaseUid: 'ai_hr_firebase_uid',
        role: 'ai_hr_role',
        organizationId: 'ai_hr_organization_id',
        permissions: 'ai_hr_permissions'
    };

    const ROLES = {
        SUPER_ADMIN: 'super-admin',
        HR_ADMIN: 'hr-admin',
        RECRUITER: 'recruiter',
        INTERVIEWER: 'interviewer',
        VIEWER: 'viewer',
        CANDIDATE: 'candidate'
    };

    const ROLE_HIERARCHY = {
        [ROLES.SUPER_ADMIN]: 6,
        [ROLES.HR_ADMIN]: 5,
        [ROLES.RECRUITER]: 4,
        [ROLES.INTERVIEWER]: 3,
        [ROLES.VIEWER]: 2,
        [ROLES.CANDIDATE]: 1
    };

    const PERMISSIONS = {
        // Candidate management
        CANDIDATE_CREATE: 'candidate:create',
        CANDIDATE_READ: 'candidate:read',
        CANDIDATE_UPDATE: 'candidate:update',
        CANDIDATE_DELETE: 'candidate:delete',
        CANDIDATE_INVITE: 'candidate:invite',
        CANDIDATE_RESUME: 'candidate:resume',

        // Job management
        JOB_CREATE: 'job:create',
        JOB_READ: 'job:read',
        JOB_UPDATE: 'job:update',
        JOB_DELETE: 'job:delete',
        JOB_PUBLISH: 'job:publish',

        // Application management
        APPLICATION_READ: 'application:read',
        APPLICATION_UPDATE: 'application:update',
        APPLICATION_STATUS: 'application:status',

        // Interview scheduling
        INTERVIEW_SCHEDULE: 'interview:schedule',
        INTERVIEW_RESCHEDULE: 'interview:reschedule',
        INTERVIEW_CANCEL: 'interview:cancel',
        INTERVIEW_VIEW: 'interview:view',
        INTERVIEW_CONDUCT: 'interview:conduct',

        // Evaluation
        EVALUATION_CREATE: 'evaluation:create',
        EVALUATION_READ: 'evaluation:read',
        EVALUATION_UPDATE: 'evaluation:update',
        EVALUATION_FINALIZE: 'evaluation:finalize',

        // Reports
        REPORTS_VIEW: 'reports:view',
        REPORTS_EXPORT: 'reports:export',

        // Organization
        ORG_MANAGE_USERS: 'org:manage_users',
        ORG_SETTINGS: 'org:settings',
        ORG_BILLING: 'org:billing',

        // System
        SYSTEM_AUDIT: 'system:audit',
        SYSTEM_CONFIG: 'system:config'
    };

    const ROLE_PERMISSIONS = {
        [ROLES.SUPER_ADMIN]: Object.values(PERMISSIONS),
        [ROLES.HR_ADMIN]: [
            PERMISSIONS.CANDIDATE_CREATE, PERMISSIONS.CANDIDATE_READ, PERMISSIONS.CANDIDATE_UPDATE,
            PERMISSIONS.CANDIDATE_INVITE, PERMISSIONS.CANDIDATE_RESUME,
            PERMISSIONS.JOB_CREATE, PERMISSIONS.JOB_READ, PERMISSIONS.JOB_UPDATE, PERMISSIONS.JOB_PUBLISH,
            PERMISSIONS.APPLICATION_READ, PERMISSIONS.APPLICATION_UPDATE, PERMISSIONS.APPLICATION_STATUS,
            PERMISSIONS.INTERVIEW_SCHEDULE, PERMISSIONS.INTERVIEW_RESCHEDULE, PERMISSIONS.INTERVIEW_CANCEL,
            PERMISSIONS.INTERVIEW_VIEW, PERMISSIONS.INTERVIEW_CONDUCT,
            PERMISSIONS.EVALUATION_CREATE, PERMISSIONS.EVALUATION_READ, PERMISSIONS.EVALUATION_UPDATE,
            PERMISSIONS.EVALUATION_FINALIZE,
            PERMISSIONS.REPORTS_VIEW, PERMISSIONS.REPORTS_EXPORT,
            PERMISSIONS.ORG_MANAGE_USERS, PERMISSIONS.ORG_SETTINGS
        ],
        [ROLES.RECRUITER]: [
            PERMISSIONS.CANDIDATE_CREATE, PERMISSIONS.CANDIDATE_READ, PERMISSIONS.CANDIDATE_UPDATE,
            PERMISSIONS.CANDIDATE_INVITE, PERMISSIONS.CANDIDATE_RESUME,
            PERMISSIONS.JOB_READ, PERMISSIONS.JOB_UPDATE,
            PERMISSIONS.APPLICATION_READ, PERMISSIONS.APPLICATION_UPDATE, PERMISSIONS.APPLICATION_STATUS,
            PERMISSIONS.INTERVIEW_SCHEDULE, PERMISSIONS.INTERVIEW_RESCHEDULE, PERMISSIONS.INTERVIEW_CANCEL,
            PERMISSIONS.INTERVIEW_VIEW,
            PERMISSIONS.EVALUATION_READ,
            PERMISSIONS.REPORTS_VIEW
        ],
        [ROLES.INTERVIEWER]: [
            PERMISSIONS.CANDIDATE_READ,
            PERMISSIONS.APPLICATION_READ,
            PERMISSIONS.INTERVIEW_VIEW, PERMISSIONS.INTERVIEW_CONDUCT,
            PERMISSIONS.EVALUATION_CREATE, PERMISSIONS.EVALUATION_READ, PERMISSIONS.EVALUATION_UPDATE
        ],
        [ROLES.VIEWER]: [
            PERMISSIONS.CANDIDATE_READ,
            PERMISSIONS.JOB_READ,
            PERMISSIONS.APPLICATION_READ,
            PERMISSIONS.INTERVIEW_VIEW,
            PERMISSIONS.EVALUATION_READ,
            PERMISSIONS.REPORTS_VIEW
        ],
        [ROLES.CANDIDATE]: []
    };

    /* ==========================================================
       PUBLIC API
       ========================================================== */

    window.HRAuth = {
        ROLES,
        PERMISSIONS,
        ROLE_HIERARCHY,
        ROLE_PERMISSIONS,
        HR_STORAGE_KEYS,

        isLoggedIn: () => localStorage.getItem(HR_STORAGE_KEYS.loggedIn) === 'true',

        getRole: () => localStorage.getItem(HR_STORAGE_KEYS.role) || ROLES.CANDIDATE,

        getOrganizationId: () => localStorage.getItem(HR_STORAGE_KEYS.organizationId) || '',

        getUserName: () => localStorage.getItem(HR_STORAGE_KEYS.userName) || 'HR User',

        getUserEmail: () => localStorage.getItem(HR_STORAGE_KEYS.userEmail) || '',

        getFirebaseUid: () => localStorage.getItem(HR_STORAGE_KEYS.firebaseUid) || '',

        getPermissions: () => {
            try {
                return JSON.parse(localStorage.getItem(HR_STORAGE_KEYS.permissions) || '[]');
            } catch {
                return [];
            }
        },

        hasPermission: (permission) => {
            const permissions = window.HRAuth.getPermissions();
            return permissions.includes(permission);
        },

        hasRole: (role) => {
            const currentRole = window.HRAuth.getRole();
            return ROLE_HIERARCHY[currentRole] >= ROLE_HIERARCHY[role];
        },

        hasAnyRole: (roles) => {
            return roles.some(role => window.HRAuth.hasRole(role));
        },

        canAccessPage: (requiredPermissions) => {
            if (!Array.isArray(requiredPermissions) || requiredPermissions.length === 0) {
                return true;
            }
            return requiredPermissions.some(p => window.HRAuth.hasPermission(p));
        },

        requireAuth: (requiredPermissions = []) => {
            if (!window.HRAuth.isLoggedIn()) {
                window.location.href = 'hr-login.html';
                return false;
            }

            if (!window.HRAuth.canAccessPage(requiredPermissions)) {
                showUnauthorizedMessage();
                return false;
            }

            return true;
        },

        logout: () => {
            Object.values(HR_STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
            window.location.href = 'hr-login.html';
        },

        getAuthHeaders: () => {
            // This will be populated by Firebase when the page loads
            return {
                'Authorization': 'Bearer ' + (window.HR_ID_TOKEN || ''),
                'X-Organization-ID': window.HRAuth.getOrganizationId()
            };
        },

        initPage: async (requiredPermissions = []) => {
            // Check if user is logged in
            if (!window.HRAuth.isLoggedIn()) {
                window.location.href = 'hr-login.html';
                return false;
            }

            // Verify token with backend and refresh role data
            try {
                await window.HRAuth.refreshSession();
            } catch (error) {
                console.error('Session refresh failed:', error);
                window.HRAuth.logout();
                return false;
            }

            // Check permissions
            if (!window.HRAuth.canAccessPage(requiredPermissions)) {
                showUnauthorizedMessage();
                return false;
            }

            // Update UI with user info
            window.HRAuth.updateUserUI();

            return true;
        },

        refreshSession: async () => {
            // Get fresh ID token from Firebase
            if (typeof firebase !== 'undefined' && firebase.auth().currentUser) {
                const idToken = await firebase.auth().currentUser.getIdToken(true);
                window.HR_ID_TOKEN = idToken;

                // Verify with backend
                const response = await fetch('/api/hr/verify-token', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + idToken
                    }
                });

                if (!response.ok) {
                    throw new Error('Token verification failed');
                }

                const data = await response.json();

                // Update localStorage with fresh role data
                localStorage.setItem(HR_STORAGE_KEYS.role, data.role);
                localStorage.setItem(HR_STORAGE_KEYS.organizationId, data.organizationId || '');
                localStorage.setItem(HR_STORAGE_KEYS.permissions, JSON.stringify(data.permissions || []));

                return data;
            }

            throw new Error('No Firebase user');
        },

        updateUserUI: () => {
            const nameEl = document.getElementById('hr-user-name');
            const emailEl = document.getElementById('hr-user-email');
            const roleEl = document.getElementById('hr-user-role');
            const orgEl = document.getElementById('hr-org-name');
            const avatarEl = document.getElementById('hr-avatar');

            const name = window.HRAuth.getUserName();
            const email = window.HRAuth.getUserEmail();
            const role = window.HRAuth.getRole();

            if (nameEl) nameEl.textContent = name;
            if (emailEl) emailEl.textContent = email;
            if (roleEl) {
                const roleLabels = {
                    'super-admin': 'Super Admin',
                    'hr-admin': 'HR Admin',
                    'recruiter': 'Recruiter',
                    'interviewer': 'Interviewer',
                    'viewer': 'Viewer'
                };
                roleEl.textContent = roleLabels[role] || role;
                roleEl.className = 'role-badge role-' + role;
            }
            if (orgEl) orgEl.textContent = 'InterviewAI'; // Will be updated with org name from backend
            if (avatarEl) avatarEl.textContent = name.charAt(0).toUpperCase();
        }
    };

    function showUnauthorizedMessage() {
        const container = document.querySelector('main') || document.querySelector('.main') || document.body;
        container.innerHTML = `
            <div style="
                display:flex;flex-direction:column;align-items:center;justify-content:center;
                min-height:60vh;text-align:center;padding:40px;
                background:rgba(251,113,133,0.1);border:1px solid rgba(251,113,133,0.3);
                border-radius:20px;margin:20px;
            ">
                <div style="font-size:48px;margin-bottom:16px;">🔒</div>
                <h2 style="font-family:var(--head);font-size:28px;margin-bottom:12px;">Access Denied</h2>
                <p style="color:var(--muted);font-size:14px;max-width:400px;margin-bottom:24px;">
                    You don't have permission to access this page. Contact your HR administrator
                    if you believe this is an error.
                </p>
                <button class="primary-btn" onclick="window.HRAuth.logout()" style="width:auto;padding:12px 24px;">
                    Return to Login
                </button>
            </div>
        `;
    }

    /* ==========================================================
       AUTO-INIT: Attach logout handlers
       ========================================================== */

    document.addEventListener('click', (e) => {
        const logoutBtn = e.target.closest('[data-hr-logout]');
        if (logoutBtn) {
            e.preventDefault();
            window.HRAuth.logout();
        }
    });

})();