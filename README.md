# InterviewAI HR & Recruiter Management Platform

A premium anime-inspired AI-powered recruitment platform with dual portals:
- **Candidate Portal** - Interview practice, resume analysis, career progression
- **HR Portal** - Complete recruitment management system

## 🎯 Features

### Candidate Portal (Existing)
- ✅ AI-powered mock interviews
- ✅ Resume analysis & optimization
- ✅ Career Quest gamified progression
- ✅ Training Arena with DSA/System Design/Behavioural tracks
- ✅ Badges, achievements, XP & streak system
- ✅ Career Twin AI mentor
- ✅ Interview results & analytics

### HR Portal (New)
- ✅ **HR Login** - Role-based authentication with Firebase
- ✅ **Dashboard** - KPI cards, recruitment pipeline, AI insights
- ✅ **Candidate Management** - CRUD, profiles, resumes, status tracking
- ✅ **Job Openings** - Create, manage, track performance
- ✅ **Interview Scheduling** - Calendar (month/week/list), conflict detection
- ✅ **Interview Room** - 3-panel workspace (candidate, questions, notes/evaluation)
- ✅ **Evaluations** - Scorecards, AI analysis, hiring recommendations
- ✅ **Reports** - Funnel, time-to-hire, conversion rates, interviewer workload
- ✅ **Settings** - Profile, notifications, appearance, team, security, integrations, billing

## 🏗️ Architecture

```
├── Candidate Portal (Preserved)
│   ├── index.html           # Login/Register
│   ├── dashboard.html       # Main dashboard
│   ├── interview.html       # Interview arena
│   ├── resume.html          # Resume analysis
│   ├── result.html          # Interview results
│   ├── Quest.html           # Career Quest
│   ├── badges.html          # Achievements
│   ├── training-arena.html  # Practice modes
│   ├── settings.html        # User settings
│   ├── session.html         # Session management
│   ├── home.html            # Landing page
│   ├── app-sync.js          # State synchronization
│   └── engine.js            # Progression intelligence
│
├── HR Portal (New)
│   ├── hr-login.html        # HR authentication
│   ├── hr-dashboard.html    # Command center
│   ├── hr-candidates.html   # Candidate management
│   ├── hr-jobs.html         # Job openings
│   ├── hr-schedule.html     # Interview calendar
│   ├── hr-interview-room.html # Live interview workspace
│   ├── hr-evaluations.html  # Assessment review
│   ├── hr-reports.html      # Analytics & export
│   ├── hr-settings.html     # Configuration
│   └── hr-auth.js           # Shared auth module
│
├── Backend
│   ├── server.js            # Express + Firebase Admin
│   ├── package.json         # Dependencies
│   ├── vercel.json          # Vercel deployment config
│   ├── firestore.rules      # Security rules
│   └── firestore.indexes.json # Query indexes
│
└── Assets
    ├── *.png                # Anime artwork
    └── background images
```

## 🔐 Role System

| Role | Permissions |
|------|-------------|
| **Super Admin** | Full platform administration |
| **HR Admin** | Manage company recruitment, HR users |
| **Recruiter** | Candidates, applications, scheduling |
| **Interviewer** | Assigned interviews, evaluations |
| **Viewer** | Read-only recruitment data |
| **Candidate** | Candidate portal only |

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Firebase project with Authentication & Firestore
- Vercel account (for deployment)

### Local Development

```bash
# Install dependencies
npm install

# Set environment variables
cp .env.example .env
# Edit .env with your Firebase credentials

# Start development server
npm run dev
```

### Environment Variables

```env
# Firebase Admin (server-side only)
FIREBASE_SERVICE_ACCOUNT={"type":"service_account",...}
SUPER_ADMIN_SECRET=your-secret-key
FRONTEND_URL=http://localhost:3000

# Firebase Client (in HTML files)
FIREBASE_API_KEY=your-api-key
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
FIREBASE_MESSAGING_SENDER_ID=your-sender-id
FIREBASE_APP_ID=your-app-id
```

### Firebase Setup

1. **Authentication** → Enable Email/Password, Google, GitHub, Microsoft
2. **Firestore** → Create database, apply `firestore.rules` and `firestore.indexes.json`
3. **Custom Claims** (for HR roles):
   ```javascript
   // Run once to create super admin
   await admin.auth().setCustomUserClaims(uid, {
     hrRole: 'super-admin',
     organizationId: 'your-org-id',
     permissions: ['*']
   });
   ```

### Provisioning Super Admin

```bash
# Via API (requires SUPER_ADMIN_SECRET)
curl -X POST https://your-domain/api/hr/provision-super-admin \
  -H "Content-Type: application/json" \
  -d '{"uid":"USER_UID","email":"admin@company.com","secret":"YOUR_SECRET"}'
```

## 📦 Deployment

### Vercel (Recommended)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

Configure environment variables in Vercel dashboard:
- `FIREBASE_SERVICE_ACCOUNT` (JSON)
- `SUPER_ADMIN_SECRET`
- `FRONTEND_URL` (your production URL)

### Manual Deployment

```bash
# Build (no build step for static frontend)
# Deploy server.js to your Node.js hosting
# Deploy HTML/JS/CSS to static hosting
# Configure API routes to proxy to server
```

## 🗄️ Database Schema

### Collections
- `organizations` - Company settings
- `organization_members` - HR users with roles
- `jobs` - Job openings
- `candidates` - Candidate profiles & applications
- `interviews` - Scheduled/completed interviews
- `evaluations` - Interview assessments
- `audit_logs` - Security audit trail
- `notifications` - User notifications

### Key Relationships
```
Organization 1──┬──M Organization Members
                ├──M Jobs
                ├──M Candidates
                ├──M Interviews
                └──M Evaluations

Job 1──M Candidates (applications)
Candidate 1──M Interviews
Interview 1──M Evaluations
```

## 🎨 Design System

### Colors
- Background: `#050712`
- Panel: `rgba(15,18,40,.78)`
- Purple: `#8b5cf6`
- Violet: `#a855f7`
- Pink: `#ec4899`
- Blue: `#38bdf8`
- Cyan: `#22d3ee`
- Green: `#34d399`
- Yellow: `#fbbf24`
- Red: `#fb7185`

### Animations
- Card entrance: `dashboardFadeUp`
- Progress bars: `progressShine`
- Pulse indicators: `pulse`
- Hover effects on all interactive elements
- Respects `prefers-reduced-motion`

## 🔒 Security

- Firebase ID token verification on every API call
- Server-side role verification via Firebase Admin SDK
- Organization-level data isolation (Firestore rules)
- Custom claims for HR roles
- Audit logging for sensitive actions
- No secrets in frontend code
- CORS configured for production domains

## 📱 Responsive Breakpoints
- Desktop: >1200px
- Tablet: 900-1200px
- Mobile: <900px (collapsible sidebar)

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | HTML5, CSS3, Vanilla JS (ES6+) |
| Auth | Firebase Authentication |
| Database | Cloud Firestore |
| Backend | Node.js, Express |
| AI | OpenAI API (via backend) |
| Deployment | Vercel |
| Styling | CSS Variables, Glassmorphism, Anime aesthetic |

## 📋 Implementation Phases

| Phase | Status | Description |
|-------|--------|-------------|
| 1 | ✅ | Auth & Permissions |
| 2 | ✅ | HR Dashboard |
| 3 | ✅ | Candidate Management |
| 4 | ✅ | Job Management |
| 5 | ✅ | Interview Scheduling |
| 6 | ✅ | Interview Workspace |
| 7 | ✅ | Evaluations |
| 8 | ✅ | Reports & Analytics |
| 9 | 🔄 | Live Video (Future) |

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Follow existing code style
4. Test all existing candidate features
5. Submit PR

## 📄 License

MIT License - see LICENSE file

## 🙏 Acknowledgments

- Anime artwork: Original illustrations
- Firebase: Backend infrastructure
- Vercel: Deployment platform
- OpenAI: AI question generation
- Google Fonts: Inter, Syne, Cinzel, Manrope

---

**Built with ⚡ for the future of recruitment**