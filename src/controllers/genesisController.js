const genesisModel = require('../models/genesisModel');
const db = require('../db');
const logger = require('../config/logger');

/**
 * GET /api/genesis/twin
 * POST /api/genesis/init
 * Fetch or Initialize student's persistent Digital Twin ID & Capability State
 */
async function initDigitalTwin(req, res) {
    try {
        const sessionId = req.headers['x-genesis-session-id'] || req.query.session_id || req.body?.session_id || 'default_session';
        const userId = req.user ? req.user.id : null;

        const twinData = await genesisModel.getOrCreateTwin(sessionId, userId);

        return res.status(200).json({
            success: true,
            twin: twinData
        });
    } catch (err) {
        logger.error('Error initializing Genesis Digital Twin:', err);
        return res.status(500).json({
            success: false,
            message: 'Failed to initialize Digital Twin state',
            error: err.message
        });
    }
}

/**
 * POST /api/genesis/calibrate
 * Save/Update 5-Axis Capability Radar scores & archetype calibration
 */
async function calibrateDigitalTwin(req, res) {
    try {
        const sessionId = req.headers['x-genesis-session-id'] || req.body?.session_id || 'default_session';
        const twinId = req.headers['x-digital-twin-id'] || req.body?.twin_id;
        const { scores, archetype, confidence } = req.body;
        const userId = req.user ? req.user.id : null;

        if (!scores || typeof scores !== 'object') {
            return res.status(400).json({
                success: false,
                message: 'Valid 5-axis capability scores object required'
            });
        }

        const updatedTwin = await genesisModel.updateCalibration(sessionId, twinId, scores, archetype, confidence, userId);

        // When student is authenticated, promote assessment calibration to verified skills in profile
        if (userId) {
            try {
                const pRes = await db.query(
                    `SELECT id FROM student_intelligence_profiles WHERE user_id = $1`,
                    [userId]
                );
                let profileId = pRes.rows.length > 0 ? pRes.rows[0].id : null;
                if (!profileId) {
                    const insP = await db.query(
                        `INSERT INTO student_intelligence_profiles (user_id, student_segment, academic_class, stream_or_focus, target_career_path, weekly_goal_hours, onboarding_completed, updated_at)
                         VALUES ($1, 'school', '10', 'General Exploratory', 'Technology & Innovation', 5.0, false, now())
                         ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
                         RETURNING id`,
                        [userId]
                    );
                    profileId = insP.rows[0].id;
                }

                if (profileId) {
                    const assessmentSkills = [
                        { name: 'Cognitive Logic & Analysis', level: (Number(scores.logic) >= 85 ? 'advanced' : 'intermediate'), cat: 'aptitude' },
                        { name: 'Quantitative Problem Solving', level: (Number(scores.domain) >= 85 ? 'advanced' : 'intermediate'), cat: 'aptitude' },
                        { name: 'Learning Velocity & Agility', level: (Number(scores.velocity) >= 85 ? 'advanced' : 'intermediate'), cat: 'aptitude' },
                        { name: 'Grit & Focus Endurance', level: (Number(scores.grit) >= 85 ? 'advanced' : 'intermediate'), cat: 'aptitude' }
                    ];

                    const evidenceRef = JSON.stringify({
                        source: 'Genesis Diagnostic Assessment',
                        twinId: updatedTwin.twin_id || twinId,
                        archetype: archetype || updatedTwin.archetype,
                        confidence: confidence || updatedTwin.confidence,
                        scores: scores,
                        calibratedAt: new Date().toISOString()
                    });

                    for (const s of assessmentSkills) {
                        await db.query(
                            `INSERT INTO student_profile_skills (profile_id, skill_name, proficiency_level, category, provenance_type, verified, evidence_reference, updated_at)
                             VALUES ($1, $2, $3, $4, 'ASSESSMENT_VERIFIED', true, $5, now())
                             ON CONFLICT (profile_id, skill_name) 
                             DO UPDATE SET 
                               proficiency_level = EXCLUDED.proficiency_level,
                               provenance_type = 'ASSESSMENT_VERIFIED',
                               verified = true,
                               evidence_reference = EXCLUDED.evidence_reference,
                               updated_at = now()`,
                            [profileId, s.name, s.level, s.cat, evidenceRef]
                        );
                    }
                }
            } catch (syncErr) {
                logger.warn('Non-blocking Genesis skill calibration sync notice:', syncErr.message);
            }
        }

        return res.status(200).json({
            success: true,
            message: 'Genesis Digital Twin calibration updated successfully',
            twin: updatedTwin
        });
    } catch (err) {
        logger.error('Error calibrating Genesis Digital Twin:', err);
        return res.status(500).json({
            success: false,
            message: 'Failed to update Digital Twin calibration',
            error: err.message
        });
    }
}

module.exports = {
    initDigitalTwin,
    calibrateDigitalTwin
};
