# Digital Twin Verse — Student Experience Architecture

**Document:** DTV Student Experience Architecture  
**Version:** 1.0.0  
**Status:** Approved for Implementation  
**Product URL:** [https://www.digitaltwinvrs.com/](https://www.digitaltwinvrs.com/)  
**Target Branch:** `feature/dtv-real-student-experience`

---

## 1. System Vision & Product Mission

Digital Twin Verse is a 100% Free Forever developmental ecosystem built to help every student understand:
1. **Where they currently stand** (honest, evidence-based baseline).
2. **What their genuine strengths and gaps are** (transparent, uninflated skill radar).
3. **What practical goal to pursue next** (age-appropriate career & learning trajectory).
4. **What exact actions to take today** (structured milestones, quests, and project evidence).
5. **What real, measurable progress they have achieved** (provable skills and verified portfolio).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              THE LIVING DIGITAL TWIN CYCLE                             │
│                                                                                        │
│   ┌────────────────┐      ┌────────────────┐      ┌────────────────┐                   │
│   │  Onboarding &  │ ───► │   Cognitive    │ ───► │   Holistic     │                   │
│   │ Academic Stage │      │   Diagnostic   │      │ Skill Baseline │                   │
│   └────────────────┘      └────────────────┘      └───────┬────────┘                   │
│                                                           │                            │
│   ┌────────────────┐      ┌────────────────┐              ▼                            │
│   │ Provable Proof │ ◄─── │ Actionable Qs  │ ◄─── ┌────────────────┐                   │
│   │  & Portfolio   │      │ & Roadmap Task │      │ Target Skill   │                   │
│   └───────┬────────┘      └────────────────┘      │  Gap Analysis  │                   │
│           │                                       └────────────────┘                   │
│           ▼                                                                            │
│   ┌────────────────────────────────────────────────────────┐                           │
│   │ Longitudinal Growth Intelligence & Authentic Milestone │                           │
│   └────────────────────────────────────────────────────────┘                           │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. The 4 Academic Cohort Pathways

DTV adapts its vocabulary, cognitive assessments, learning quests, roadmaps, and projects based on the student's academic developmental stage:

| Cohort | Academic Classes | Developmental Focus | Pedagogical Pillars | Minor Privacy Guardrails |
| :--- | :--- | :--- | :--- | :--- |
| **DTV Junior** | Classes 5–8 | Exploratory Curiosity & Foundational STEM | - Block coding logic & games<br>- Everyday science experiments<br>- Pattern deduction & math puzzles<br>- Creative problem solving | - Student full name masked<br>- Direct messaging disabled<br>- Guardian email consent required<br>- Zero external data sharing |
| **DTV School** | Classes 9–10 | Stream Aptitude & Foundations | - Stream selection discovery (PCM/PCB/Comm/Arts)<br>- Text-based programming (Python basics)<br>- Board exam study balance<br>- Real-world data analysis | - Strict guardian visibility<br>- Private portfolio by default<br>- Partner contact only with consent |
| **DTV Career** | Classes 11–12 | Trajectory Launchpad & Deep Work | - Entrance diagnostics (JEE/NEET/CUET/SAT)<br>- Focus sprints & study habit calibration<br>- College course & curriculum mapping<br>- Portfolio starter projects | - Privacy controls configurable<br>- Verified academic profile<br>- Curated college guidance |
| **DTV Professional** | College Undergrad, Grad, Early Career | Placement Readiness & Industry Portfolio | - Production REST APIs, SQL, System Design<br>- Full-stack development & open-source<br>- ATS resume calibration & technical interview prep<br>- Industry partner hackathons | - Public portfolio URL optional<br>- Verified project showcases<br>- Direct opportunity applications |

---

## 3. Skill Provenance & Evidence Hierarchy

To guarantee authentic student representation and eliminate fake verification, every skill in the Digital Twin Verse is assigned one of four strict provenance tiers:

$$\text{Skill Record} = \langle \text{Skill Name}, \text{Proficiency}, \text{Provenance Tier}, \text{Evidence Reference}, \text{Last Verified} \rangle$$

```
   ┌────────────────────────────────────────────────────────┐
   │ 4. PROJECT_VERIFIED                                    │  Highest Trust:
   │ Demonstrated in code repo, live demo, or org review.   │  Reviewed & validated
   ├────────────────────────────────────────────────────────┤
   │ 3. ASSESSMENT_VERIFIED                                 │  Objective Trust:
   │ Calibrated via Genesis Diagnostic or milestone quiz.   │  Standardized test
   ├────────────────────────────────────────────────────────┤
   │ 2. ACTIVITY_BASED                                      │  Participatory Trust:
   │ Logged via completed interactive learning quest.       │  Effort evidenced
   ├────────────────────────────────────────────────────────┤
   │ 1. SELF_DECLARED                                       │  Baseline:
   │ Claimed during onboarding or profile editing.          │  Unverified assertion
   └────────────────────────────────────────────────────────┘
```

### Trust Rules:
1. Selecting a skill in an onboarding chip or profile form **only** awards `SELF_DECLARED` status.
2. Verified badges (`ASSESSMENT_VERIFIED` or `PROJECT_VERIFIED`) can **never** be manually granted by a student.
3. If an authenticated student has no logged evidence for a skill or capability domain, the UI displays:
   > *"Not enough information yet. Complete an assessment or learning activity to build your profile."*

---

## 4. End-to-End Core Student Experience Loop

### Step 1: Registration & Mandatory Verification
- Email restricted to permitted `.com` domains.
- Mandatory 6-digit email OTP verification before session activation.
- Password protected with bcrypt (salt rounds $\ge 12$).

### Step 2: Minimal, High-Value Onboarding
Collects only essential information needed to calibrate the twin:
1. **Academic Level:** Class 5 through College Final Year (maps automatically to Junior, School, Career, or Professional).
2. **Academic Stream / Focus:** e.g., STEM, Computer Science, Commerce, Humanities.
3. **Core Interests:** Selected from curated cohort-specific tags.
4. **Current Skills:** Self-declared initial skills.
5. **Primary Target Goal:** Learning objective or career trajectory.
6. **Weekly Available Hours:** Expected learning commitment (1 to 20 hrs/week).
*Every question provides a clear tooltip explaining why it is asked and how it affects the twin's recommendations.*

### Step 3: Diagnostic Calibration (Genesis)
- Cohort-calibrated scenarios:
  - **Junior:** Logic puzzles, robotics concepts, scientific observations.
  - **School:** Stream alignment questions, algorithmic problem solving.
  - **Career:** Entrance exam problem decomposition, focus endurance.
  - **Professional:** Architecture tradeoffs, debugging, system constraints.
- Real calibration stored in database, updating 5-axis capability radar:
  - Logic & Quantitative Reasoning
  - Problem Solving & Creativity
  - Velocity & Learning Pace
  - Domain Knowledge
  - Grit & Focus Endurance

### Step 4: Transparent Skill Gap Analysis
- For the student's chosen career target and cohort, target skills are evaluated against proven skills.
- Each gap highlights:
  - **Current Level:** e.g., Beginner (Self-Declared) or None.
  - **Target Level:** e.g., Intermediate (Required for Trajectory).
  - **Gap Explanation:** Why this skill matters for this milestone.
  - **Recommended Action:** A direct link to a curated learning quest or project.
- *Notice: When benchmark data is derived from statistical averages rather than official standards, it is explicitly labeled as an "Estimated Learning Recommendation".*

### Step 5: Actionable Learning Roadmap & Project Proof
- 6-month adaptive roadmap with milestone months and weekly actionable tasks.
- Every task includes:
  - Clear learning objective and duration.
  - Practical exercise and submission criteria.
  - Action buttons: `Start Task`, `Submit Notes / Work`, `Mark Complete`.
- Roadmap completion percentage updates **strictly upon verified completion events** in the database.
- Project Showcase:
  - Students document real projects with problem statements, technologies, GitHub URLs, and live demo links.
  - Projects start as "Self-Documented"; verified badges require partner organization or automated test review.

### Step 6: Longitudinal Growth Intelligence
- Tracks real historical accomplishments over time:
  - Verified skills acquired.
  - Quests completed.
  - Active learning hours recorded.
  - Projects published.
- For new learners with 0 data, presents an encouraging starter state with a clear call-to-action to begin Quest 1.

---

## 5. Security, Authorization & Privacy Boundaries

1. **Isolation:** All queries enforce `WHERE user_id = $1` or `WHERE student_id = $1` derived exclusively from verified JWT session payload. Never trust client-supplied user IDs.
2. **Minor Protection:**
   - Under age 18, email and contact details are masked in public endpoints.
   - External mentorship contact requires explicit guardian consent.
3. **Free Forever Enforcement:**
   - Zero paywalls, zero subscription gates, zero upsell modals.
   - Historical payment records and operational transaction schemas are safely preserved for auditing without restricting any platform functionality.
