/* ============================================================
   InterviewAI HR — Backend Server
   Express + Firebase Admin SDK for secure HR operations
   ============================================================ */

const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');
const {Firestore} = require('@google-cloud/firestore');

const app = express();
const PORT = process.env.PORT || 3000;

/* =====================================================
   MIDDLEWARE
===================================================== */

app.use(cors({
    origin: process.env.FRONTEND_URL || '*',
    credentials: true
}));
app.use(express.json({limit: '10mb'}));
app.use(express.urlencoded({extended: true}));

/* =====================================================
   FIREBASE ADMIN INITIALIZATION
===================================================== */

let db = null;
let auth = null;

function initializeFirebaseAdmin() {
    try {
        // Check if already initialized
        if (admin.apps.length > 0) {
            admin.app();
        } else {
            // Use service account from environment variable
            const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT
                ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
                : require('./firebase-service-account.json');

            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
                projectId: serviceAccount.project_id
            });
        }

        db = admin.firestore();
        auth = admin.auth();

        console.log('✅ Firebase Admin initialized');
    } catch (error) {
        console.error('❌ Firebase Admin initialization failed:', error.message);
        // For development, use Firestore emulator or mock
        if (process.env.NODE_ENV === 'development') {
            console.log('⚠️ Running in development mode without Firebase Admin');
        }
    }
}

initializeFirebaseAdmin();

/* =====================================================
   AUTH MIDDLEWARE
===================================================== */

async function verifyHRToken(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({error: 'No token provided'});
    }

    const idToken = authHeader.split('Bearer ')[1];

    try {
        // Verify Firebase ID token
        const decodedToken = await auth.verifyIdToken(idToken);
        req.firebaseUser = decodedToken;

        // Get HR role from custom claims or Firestore
        const hrData = await getHRUserData(decodedToken.uid);
        if (!hrData) {
            return res.status(403).json({error: 'Not authorized for HR portal'});
        }

        req.hrUser = {
            uid: decodedToken.uid,
            email: decodedToken.email,
            name: decodedToken.name || decodedToken.email.split('@')[0],
            role: hrData.role,
            organizationId: hrData.organizationId,
            permissions: hrData.permissions || []
        };

        next();
    } catch (error) {
        console.error('Token verification failed:', error);
        return res.status(401).json({error: 'Invalid or expired token'});
    }
}

async function getHRUserData(uid) {
    if (!db) return null;

    try {
        // Check custom claims first
        const userRecord = await auth.getUser(uid);
        if (userRecord.customClaims && userRecord.customClaims.hrRole) {
            return {
                role: userRecord.customClaims.hrRole,
                organizationId: userRecord.customClaims.organizationId,
                permissions: userRecord.customClaims.permissions || []
            };
        }

        // Fallback to Firestore
        const doc = await db.collection('organization_members').doc(uid).get();
        if (doc.exists) {
            return doc.data();
        }

        return null;
    } catch (error) {
        console.error('Error getting HR user data:', error);
        return null;
    }
}

function requirePermission(permission) {
    return (req, res, next) => {
        if (!req.hrUser.permissions.includes(permission) &&
            !req.hrUser.permissions.includes('*') &&
            req.hrUser.role !== 'super-admin') {
            return res.status(403).json({error: `Permission required: ${permission}`});
        }
        next();
    };
}

/* =====================================================
   API ROUTES
===================================================== */

// Health check
app.get('/api/health', (req, res) => {
    res.json({status: 'ok', timestamp: new Date().toISOString()});
});

// Verify HR token endpoint
app.post('/api/hr/verify-token', verifyHRToken, async (req, res) => {
    try {
        res.json({
            role: req.hrUser.role,
            organizationId: req.hrUser.organizationId,
            permissions: req.hrUser.permissions,
            name: req.hrUser.name,
            email: req.hrUser.email
        });
    } catch (error) {
        res.status(500).json({error: 'Verification failed'});
    }
});

/* =====================================================
   CANDIDATES API
===================================================== */

// Get candidates with filters
app.get('/api/hr/candidates', verifyHRToken, requirePermission('candidate:read'), async (req, res) => {
    try {
        const {page = 1, limit = 20, status, job, skills, search} = req.query;
        const orgId = req.hrUser.organizationId;

        let query = db.collection('candidates')
            .where('organizationId', '==', orgId)
            .orderBy('createdAt', 'desc');

        if (status) query = query.where('status', '==', status);
        if (job) query = query.where('jobId', '==', job);

        // Get total count
        const countSnapshot = await query.count().get();
        const total = countSnapshot.data().count;

        // Apply pagination
        const offset = (page - 1) * limit;
        const snapshot = await query.limit(parseInt(limit)).offset(offset).get();

        const candidates = [];
        snapshot.forEach(doc => {
            candidates.push({id: doc.id, ...doc.data()});
        });

        // Filter by skills and search in memory (for now)
        let filtered = candidates;
        if (skills) {
            const skillTerms = skills.toLowerCase().split(',').map(s => s.trim());
            filtered = filtered.filter(c =>
                c.skills && c.skills.some(s => skillTerms.some(t => s.toLowerCase().includes(t)))
            );
        }
        if (search) {
            const term = search.toLowerCase();
            filtered = filtered.filter(c =>
                c.name?.toLowerCase().includes(term) ||
                c.email?.toLowerCase().includes(term)
            );
        }

        res.json({candidates: filtered, total: filtered.length});
    } catch (error) {
        console.error('Get candidates error:', error);
        res.status(500).json({error: 'Failed to fetch candidates'});
    }
});

// Get single candidate
app.get('/api/hr/candidates/:id', verifyHRToken, requirePermission('candidate:read'), async (req, res) => {
    try {
        const doc = await db.collection('candidates').doc(req.params.id).get();
        if (!doc.exists) {
            return res.status(404).json({error: 'Candidate not found'});
        }

        const candidate = {id: doc.id, ...doc.data()};

        // Verify organization access
        if (candidate.organizationId !== req.hrUser.organizationId) {
            return res.status(403).json({error: 'Access denied'});
        }

        // Get related interviews
        const interviewsSnap = await db.collection('interviews')
            .where('candidateId', '==', req.params.id)
            .orderBy('scheduledAt', 'desc')
            .get();
        candidate.interviews = interviewsSnap.docs.map(d => ({id: d.id, ...d.data()}));

        // Get evaluations
        const evalsSnap = await db.collection('evaluations')
            .where('candidateId', '==', req.params.id)
            .orderBy('createdAt', 'desc')
            .get();
        candidate.evaluations = evalsSnap.docs.map(d => ({id: d.id, ...d.data()}));

        res.json(candidate);
    } catch (error) {
        console.error('Get candidate error:', error);
        res.status(500).json({error: 'Failed to fetch candidate'});
    }
});

// Create candidate
app.post('/api/hr/candidates', verifyHRToken, requirePermission('candidate:create'), async (req, res) => {
    try {
        const data = {
            ...req.body,
            organizationId: req.hrUser.organizationId,
            createdBy: req.hrUser.uid,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        const docRef = await db.collection('candidates').add(data);

        // Create audit log
        await createAuditLog(req.hrUser.uid, 'candidate_created', {candidateId: docRef.id});

        res.status(201).json({id: docRef.id, ...data});
    } catch (error) {
        console.error('Create candidate error:', error);
        res.status(500).json({error: 'Failed to create candidate'});
    }
});

// Update candidate
app.put('/api/hr/candidates/:id', verifyHRToken, requirePermission('candidate:update'), async (req, res) => {
    try {
        const docRef = db.collection('candidates').doc(req.params.id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(404).json({error: 'Candidate not found'});
        }

        const candidate = doc.data();
        if (candidate.organizationId !== req.hrUser.organizationId) {
            return res.status(403).json({error: 'Access denied'});
        }

        const updates = {
            ...req.body,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // Prevent changing organization
        delete updates.organizationId;
        delete updates.createdBy;
        delete updates.createdAt;

        await docRef.update(updates);

        // Audit log
        await createAuditLog(req.hrUser.uid, 'candidate_updated', {candidateId: req.params.id, changes: Object.keys(req.body)});

        res.json({id: req.params.id, ...updates});
    } catch (error) {
        console.error('Update candidate error:', error);
        res.status(500).json({error: 'Failed to update candidate'});
    }
});

// Update candidate notes
app.put('/api/hr/candidates/:id/notes', verifyHRToken, requirePermission('candidate:update'), async (req, res) => {
    try {
        const {notes} = req.body;
        await db.collection('candidates').doc(req.params.id).update({
            notes,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        res.json({success: true});
    } catch (error) {
        res.status(500).json({error: 'Failed to update notes'});
    }
});

// Delete candidate
app.delete('/api/hr/candidates/:id', verifyHRToken, requirePermission('candidate:delete'), async (req, res) => {
    try {
        const docRef = db.collection('candidates').doc(req.params.id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(404).json({error: 'Candidate not found'});
        }

        if (doc.data().organizationId !== req.hrUser.organizationId) {
            return res.status(403).json({error: 'Access denied'});
        }

        await docRef.delete();
        await createAuditLog(req.hrUser.uid, 'candidate_deleted', {candidateId: req.params.id});

        res.json({success: true});
    } catch (error) {
        res.status(500).json({error: 'Failed to delete candidate'});
    }
});

// Get recent candidates
app.get('/api/hr/candidates/recent', verifyHRToken, requirePermission('candidate:read'), async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 5;
        const snapshot = await db.collection('candidates')
            .where('organizationId', '==', req.hrUser.organizationId)
            .orderBy('createdAt', 'desc')
            .limit(limit)
            .get();

        const candidates = snapshot.docs.map(d => ({id: d.id, ...d.data()}));
        res.json(candidates);
    } catch (error) {
        res.status(500).json({error: 'Failed to fetch recent candidates'});
    }
});

/* =====================================================
   JOBS API
===================================================== */

app.get('/api/hr/jobs', verifyHRToken, requirePermission('job:read'), async (req, res) => {
    try {
        const {limit = 50} = req.query;
        const snapshot = await db.collection('jobs')
            .where('organizationId', '==', req.hrUser.organizationId)
            .orderBy('createdAt', 'desc')
            .limit(parseInt(limit))
            .get();

        const jobs = snapshot.docs.map(d => ({id: d.id, ...d.data()}));
        res.json(jobs);
    } catch (error) {
        res.status(500).json({error: 'Failed to fetch jobs'});
    }
});

app.post('/api/hr/jobs', verifyHRToken, requirePermission('job:create'), async (req, res) => {
    try {
        const data = {
            ...req.body,
            organizationId: req.hrUser.organizationId,
            createdBy: req.hrUser.uid,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        const docRef = await db.collection('jobs').add(data);
        await createAuditLog(req.hrUser.uid, 'job_created', {jobId: docRef.id});

        res.status(201).json({id: docRef.id, ...data});
    } catch (error) {
        res.status(500).json({error: 'Failed to create job'});
    }
});

app.get('/api/hr/jobs/performance', verifyHRToken, requirePermission('reports:view'), async (req, res) => {
    try {
        const {limit = 10} = req.query;

        // Get jobs with application counts
        const jobsSnap = await db.collection('jobs')
            .where('organizationId', '==', req.hrUser.organizationId)
            .orderBy('createdAt', 'desc')
            .limit(parseInt(limit))
            .get();

        const jobs = [];
        for (const jobDoc of jobsSnap.docs) {
            const job = {id: jobDoc.id, ...jobDoc.data()};

            // Count applications
            const appsSnap = await db.collection('candidates')
                .where('jobId', '==', jobDoc.id)
                .get();
            job.applications = appsSnap.size;

            // Count interviews
            const interviewsSnap = await db.collection('interviews')
                .where('jobId', '==', jobDoc.id)
                .get();
            job.interviews = interviewsSnap.size;

            // Count hired
            const hiredSnap = await db.collection('candidates')
                .where('jobId', '==', jobDoc.id)
                .where('status', '==', 'selected')
                .get();
            job.hired = hiredSnap.size;

            jobs.push(job);
        }

        res.json(jobs);
    } catch (error) {
        res.status(500).json({error: 'Failed to fetch job performance'});
    }
});

/* =====================================================
   INTERVIEWS API
===================================================== */

app.get('/api/hr/interviews/upcoming', verifyHRToken, requirePermission('interview:view'), async (req, res) => {
    try {
        const {limit = 10} = req.query;
        const now = admin.firestore.Timestamp.now();

        const snapshot = await db.collection('interviews')
            .where('organizationId', '==', req.hrUser.organizationId)
            .where('scheduledAt', '>=', now)
            .where('status', 'in', ['scheduled', 'confirmed'])
            .orderBy('scheduledAt', 'asc')
            .limit(parseInt(limit))
            .get();

        const interviews = [];
        for (const doc of snapshot.docs) {
            const interview = {id: doc.id, ...doc.data()};

            // Get candidate name
            const candDoc = await db.collection('candidates').doc(interview.candidateId).get();
            if (candDoc.exists) {
                interview.candidateName = candDoc.data().name;
            }

            // Get job title
            if (interview.jobId) {
                const jobDoc = await db.collection('jobs').doc(interview.jobId).get();
                if (jobDoc.exists) {
                    interview.jobTitle = jobDoc.data().title;
                }
            }

            interviews.push(interview);
        }

        res.json(interviews);
    } catch (error) {
        res.status(500).json({error: 'Failed to fetch upcoming interviews'});
    }
});

app.post('/api/hr/interviews', verifyHRToken, requirePermission('interview:schedule'), async (req, res) => {
    try {
        const data = {
            ...req.body,
            organizationId: req.hrUser.organizationId,
            createdBy: req.hrUser.uid,
            status: 'scheduled',
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        const docRef = await db.collection('interviews').add(data);
        await createAuditLog(req.hrUser.uid, 'interview_scheduled', {interviewId: docRef.id});

        res.status(201).json({id: docRef.id, ...data});
    } catch (error) {
        res.status(500).json({error: 'Failed to schedule interview'});
    }
});

/* =====================================================
   DASHBOARD STATS API
===================================================== */

app.get('/api/hr/stats', verifyHRToken, requirePermission('reports:view'), async (req, res) => {
    try {
        const orgId = req.hrUser.organizationId;
        const now = new Date();
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        // Parallel queries
        const [
            totalCandidatesSnap,
            activeJobsSnap,
            newApplicationsSnap,
            shortlistedSnap,
            scheduledSnap,
            completedSnap,
            pendingEvalSnap,
            selectedSnap,
            rejectedSnap
        ] = await Promise.all([
            db.collection('candidates').where('organizationId', '==', orgId).count().get(),
            db.collection('jobs').where('organizationId', '==', orgId).where('status', '==', 'open').count().get(),
            db.collection('candidates').where('organizationId', '==', orgId).where('createdAt', '>=', admin.firestore.Timestamp.fromDate(thisMonth)).count().get(),
            db.collection('candidates').where('organizationId', '==', orgId).where('status', '==', 'shortlisted').count().get(),
            db.collection('interviews').where('organizationId', '==', orgId).where('status', 'in', ['scheduled', 'confirmed']).count().get(),
            db.collection('interviews').where('organizationId', '==', orgId).where('status', '==', 'completed').count().get(),
            db.collection('interviews').where('organizationId', '==', orgId).where('status', '==', 'completed').where('evaluationStatus', '==', 'pending').count().get(),
            db.collection('candidates').where('organizationId', '==', orgId).where('status', '==', 'selected').count().get(),
            db.collection('candidates').where('organizationId', '==', orgId).where('status', '==', 'rejected').count().get()
        ]);

        // Get trends (comparing to last month)
        const [
            lastMonthCandidates,
            lastMonthJobs,
            lastMonthApplications
        ] = await Promise.all([
            db.collection('candidates').where('organizationId', '==', orgId).where('createdAt', '>=', admin.firestore.Timestamp.fromDate(lastMonth)).where('createdAt', '<', admin.firestore.Timestamp.fromDate(thisMonth)).count().get(),
            db.collection('jobs').where('organizationId', '==', orgId).where('createdAt', '>=', admin.firestore.Timestamp.fromDate(lastMonth)).where('createdAt', '<', admin.firestore.Timestamp.fromDate(thisMonth)).count().get(),
            db.collection('candidates').where('organizationId', '==', orgId).where('createdAt', '>=', admin.firestore.Timestamp.fromDate(lastMonth)).where('createdAt', '<', admin.firestore.Timestamp.fromDate(thisMonth)).count().get()
        ]);

        const calcTrend = (current, previous) => {
            if (previous === 0) return current > 0 ? 100 : 0;
            return Math.round(((current - previous) / previous) * 100);
        };

        res.json({
            totalCandidates: totalCandidatesSnap.data().count,
            activeJobs: activeJobsSnap.data().count,
            newApplications: newApplicationsSnap.data().count,
            shortlisted: shortlistedSnap.data().count,
            scheduledInterviews: scheduledSnap.data().count,
            completedInterviews: completedSnap.data().count,
            pendingEvaluations: pendingEvalSnap.data().count,
            selected: selectedSnap.data().count,
            rejected: rejectedSnap.data().count,
            candidatesTrend: calcTrend(totalCandidatesSnap.data().count, lastMonthCandidates.data().count),
            jobsTrend: calcTrend(activeJobsSnap.data().count, lastMonthJobs.data().count),
            applicationsTrend: calcTrend(newApplicationsSnap.data().count, lastMonthApplications.data().count),
            shortlistedTrend: 0,
            scheduledTrend: 0,
            completedTrend: 0,
            pendingEvalTrend: 0,
            selectedTrend: 0,
            rejectedTrend: 0
        });
    } catch (error) {
        console.error('Stats error:', error);
        res.status(500).json({error: 'Failed to fetch stats'});
    }
});

app.get('/api/hr/pipeline', verifyHRToken, requirePermission('reports:view'), async (req, res) => {
    try {
        const orgId = req.hrUser.organizationId;
        const statuses = ['applied', 'review', 'shortlisted', 'scheduled', 'interviewed', 'decision'];

        const counts = {};
        for (const status of statuses) {
            const snap = await db.collection('candidates')
                .where('organizationId', '==', orgId)
                .where('status', '==', status)
                .count().get();
            counts[status] = snap.data().count;
        }

        res.json(counts);
    } catch (error) {
        res.status(500).json({error: 'Failed to fetch pipeline'});
    }
});

/* =====================================================
   ACTIVITY FEED
===================================================== */

app.get('/api/hr/activity/recent', verifyHRToken, requirePermission('reports:view'), async (req, res) => {
    try {
        const {limit = 20} = req.query;
        const snapshot = await db.collection('audit_logs')
            .where('organizationId', '==', req.hrUser.organizationId)
            .orderBy('timestamp', 'desc')
            .limit(parseInt(limit))
            .get();

        const activities = snapshot.docs.map(d => ({id: d.id, ...d.data()}));
        res.json(activities);
    } catch (error) {
        res.status(500).json({error: 'Failed to fetch activity'});
    }
});

/* =====================================================
   AI INSIGHTS
===================================================== */

app.get('/api/hr/insights', verifyHRToken, requirePermission('reports:view'), async (req, res) => {
    try {
        // Generate insights based on data
        const insights = [];

        // Check for pipeline bottlenecks
        const pipeline = await getPipelineCounts(req.hrUser.organizationId);
        const maxStage = Object.entries(pipeline).reduce((a, b) => pipeline[a[0]] > pipeline[b[0]] ? a : b);
        if (maxStage[1] > 10) {
            insights.push({
                type: 'bottleneck',
                message: `${formatStage(maxStage[0])} stage has ${maxStage[1]} candidates - consider adding more interviewers or reviewing criteria`
            });
        }

        // Check for pending evaluations
        const pendingEvalSnap = await db.collection('interviews')
            .where('organizationId', '==', req.hrUser.organizationId)
            .where('status', '==', 'completed')
            .where('evaluationStatus', '==', 'pending')
            .count().get();
        if (pendingEvalSnap.data().count > 5) {
            insights.push({
                type: 'pending_evaluations',
                message: `${pendingEvalSnap.data().count} interviews completed but awaiting evaluation - remind interviewers to submit feedback`
            });
        }

        // Check for jobs with no applications
        const jobsSnap = await db.collection('jobs')
            .where('organizationId', '==', req.hrUser.organizationId)
            .where('status', '==', 'open')
            .get();

        for (const jobDoc of jobsSnap.docs) {
            const appsSnap = await db.collection('candidates')
                .where('jobId', '==', jobDoc.id)
                .count().get();
            if (appsSnap.data().count === 0) {
                insights.push({
                    type: 'no_applications',
                    message: `Job "${jobDoc.data().title}" has 0 applications - consider promoting or adjusting requirements`
                });
            }
        }

        res.json(insights);
    } catch (error) {
        res.status(500).json({error: 'Failed to generate insights'});
    }
});

/* =====================================================
   HELPER FUNCTIONS
===================================================== */

async function createAuditLog(userId, action, metadata = {}) {
    if (!db) return;
    try {
        await db.collection('audit_logs').add({
            userId,
            action,
            metadata,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });
    } catch (error) {
        console.error('Audit log error:', error);
    }
}

async function getPipelineCounts(orgId) {
    const statuses = ['applied', 'review', 'shortlisted', 'scheduled', 'interviewed', 'decision'];
    const counts = {};
    for (const status of statuses) {
        const snap = await db.collection('candidates')
            .where('organizationId', '==', orgId)
            .where('status', '==', status)
            .count().get();
        counts[status] = snap.data().count;
    }
    return counts;
}

function formatStage(stage) {
    const labels = {
        'applied': 'Applied',
        'review': 'Under Review',
        'shortlisted': 'Shortlisted',
        'scheduled': 'Interview Scheduled',
        'interviewed': 'Interviewed',
        'decision': 'Decision Pending'
    };
    return labels[stage] || stage;
}

/* =====================================================
   SUPER ADMIN PROVISIONING
===================================================== */

// Endpoint to create initial super admin (run once)
app.post('/api/hr/provision-super-admin', async (req, res) => {
    // This should be protected by a secret key in production
    const {uid, email, secret} = req.body;

    if (secret !== process.env.SUPER_ADMIN_SECRET) {
        return res.status(403).json({error: 'Invalid provisioning secret'});
    }

    try {
        // Set custom claims
        await auth.setCustomUserClaims(uid, {
            hrRole: 'super-admin',
            organizationId: 'default-org',
            permissions: ['*']
        });

        // Create organization member record
        await db.collection('organization_members').doc(uid).set({
            role: 'super-admin',
            organizationId: 'default-org',
            permissions: ['*'],
            email,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        res.json({success: true, message: 'Super admin provisioned'});
    } catch (error) {
        console.error('Provisioning error:', error);
        res.status(500).json({error: 'Provisioning failed'});
    }
});

/* =====================================================
   ERROR HANDLING
===================================================== */

app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({error: 'Internal server error'});
});

/* =====================================================
   START SERVER
===================================================== */

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`🚀 InterviewAI HR Server running on port ${PORT}`);
        console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
    });
}

module.exports = app;