import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, getDbPath, getDataDir, getUploadsDir } from './db.js';
import { signToken, requireAuth, requireAdmin } from './auth.js';
import { generateInviteCode, computeSecretSantaAssignments } from './matcher.js';
import { fetchLinkPreview } from './linkPreview.js';
import { getNotificationStatus, sendEmail, sendWebhook } from './notifications.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ALLOWED_THEMES = new Set(['pine', 'frost', 'crimson']);

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Lightweight in-memory rate limiter for auth & invite lookup routes
const authBuckets = new Map();
function rateLimitAuth(req, res, next) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 40;
  const key = req.ip || 'unknown';
  const entry = authBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    authBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return next();
  }
  entry.count += 1;
  if (entry.count > maxAttempts) {
    return res.status(429).json({ error: 'Too many attempts. Please try again in a few minutes.' });
  }
  return next();
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of authBuckets.entries()) {
    if (v.resetAt <= now) authBuckets.delete(k);
  }
}, 5 * 60 * 1000).unref();

// Serve uploaded wishlist images from persistent DATA_DIR/uploads
app.use('/uploads', express.static(getUploadsDir(), { maxAge: '7d' }));

function bootstrapAdminFromEnv() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();
  const name = process.env.ADMIN_NAME?.trim() || 'Holiday Host';
  if (!email || !password) return;

  const existing = db.prepare('SELECT id FROM users WHERE is_admin = 1 LIMIT 1').get();
  if (!existing) {
    const hash = bcrypt.hashSync(password, 10);
    db.prepare(
      'INSERT OR IGNORE INTO users (name, email, password_hash, is_admin) VALUES (?, ?, ?, 1)'
    ).run(name, email, hash);
    console.log(`[Noel Atelier] Bootstrapped admin account for ${email}`);
  }
}

bootstrapAdminFromEnv();

function normalizeUrl(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/uploads/')) return trimmed;
  return `https://${trimmed}`;
}

function cleanupUploadedImage(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
  const filename = path.basename(imageUrl);
  const fullPath = path.join(getUploadsDir(), filename);
  if (fs.existsSync(fullPath)) {
    fs.rmSync(fullPath, { force: true });
  }
}

function createUniqueInviteCode() {
  for (let i = 0; i < 20; i++) {
    const code = generateInviteCode();
    const exists = db.prepare('SELECT id FROM participants WHERE invite_code = ?').get(code);
    if (!exists) return code;
  }
  throw new Error('Failed to generate unique invite code');
}

function serializeUser(user) {
  const participations = db
    .prepare(
      `SELECT p.id, p.group_id, p.display_name, p.has_revealed, p.gift_status,
              g.name AS group_name, g.budget, g.exchange_date, g.location,
              g.theme, g.drawn_at, g.big_reveal_at
       FROM participants p
       JOIN groups g ON g.id = p.group_id
       WHERE p.user_id = ?
       ORDER BY g.created_at DESC`
    )
    .all(user.id);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isAdmin: Boolean(user.is_admin),
    participations: participations.map((p) => ({
      id: p.id,
      groupId: p.group_id,
      displayName: p.display_name,
      hasRevealed: Boolean(p.has_revealed),
      giftStatus: p.gift_status,
      groupName: p.group_name,
      budget: p.budget,
      exchangeDate: p.exchange_date,
      location: p.location,
      theme: ALLOWED_THEMES.has(p.theme) ? p.theme : 'pine',
      isDrawn: Boolean(p.drawn_at),
      bigRevealOpen: Boolean(p.big_reveal_at),
    })),
  };
}

// ---------------------------------------------------------------------------
// Health & System Status
// ---------------------------------------------------------------------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'noel-atelier', db: path.basename(getDbPath()) });
});

app.get('/api/status', (_req, res) => {
  const admin = db.prepare('SELECT id FROM users WHERE is_admin = 1 LIMIT 1').get();
  res.json({ needsSetup: !admin });
});

// ---------------------------------------------------------------------------
// Auth, Invite Claiming & Admin-Issued Password Reset
// ---------------------------------------------------------------------------

app.post('/api/auth/setup-admin', (req, res) => {
  const existingAdmin = db.prepare('SELECT id FROM users WHERE is_admin = 1 LIMIT 1').get();
  if (existingAdmin) {
    return res.status(400).json({ error: 'An admin account has already been configured.' });
  }

  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!name || !email || password.length < 6) {
    return res
      .status(400)
      .json({ error: 'Please provide your name, a valid email, and a password of at least 6 characters.' });
  }

  const hash = bcrypt.hashSync(password, 10);
  try {
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, is_admin) VALUES (?, ?, ?, 1)')
      .run(name, email, hash);
    const user = db
      .prepare('SELECT id, name, email, is_admin, created_at FROM users WHERE id = ?')
      .get(info.lastInsertRowid);
    return res.status(201).json({ token: signToken(user), user: serializeUser(user) });
  } catch {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
});

app.post('/api/auth/login', rateLimitAuth, (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  return res.json({ token: signToken(user), user: serializeUser(user) });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  return res.json({ user: serializeUser(req.user) });
});

app.get('/api/auth/reset/:token', (req, res) => {
  const token = (req.params.token || '').trim();
  const row = db
    .prepare(
      `SELECT r.*, u.email, u.name
       FROM password_reset_tokens r
       JOIN users u ON u.id = r.user_id
       WHERE r.token = ?`
    )
    .get(token);

  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return res.status(404).json({ error: 'This password reset link is invalid or has expired.' });
  }
  return res.json({ valid: true, email: row.email, name: row.name });
});

app.post('/api/auth/reset-password', rateLimitAuth, (req, res) => {
  const token = (req.body.token || '').trim();
  const password = String(req.body.password || '');
  if (!token || password.length < 6) {
    return res
      .status(400)
      .json({ error: 'Please enter a new password of at least 6 characters.' });
  }

  const row = db.prepare('SELECT * FROM password_reset_tokens WHERE token = ?').get(token);
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
  }

  const hash = bcrypt.hashSync(password, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, row.user_id);
  db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    row.id
  );

  const user = db
    .prepare('SELECT id, name, email, is_admin, created_at FROM users WHERE id = ?')
    .get(row.user_id);
  return res.json({ token: signToken(user), user: serializeUser(user) });
});

app.get('/api/invite/:code', rateLimitAuth, (req, res) => {
  const code = (req.params.code || '').trim().toUpperCase();
  const row = db
    .prepare(
      `SELECT p.id, p.display_name, p.user_id, g.name AS group_name, g.budget, g.exchange_date, g.location, g.theme
       FROM participants p
       JOIN groups g ON g.id = p.group_id
       WHERE p.invite_code = ?`
    )
    .get(code);

  if (!row) {
    return res.status(404).json({ error: 'We could not find an invitation with that code.' });
  }

  return res.json({
    displayName: row.display_name,
    groupName: row.group_name,
    budget: row.budget,
    exchangeDate: row.exchange_date,
    location: row.location,
    theme: row.theme,
    alreadyClaimed: Boolean(row.user_id),
  });
});

app.post('/api/auth/claim', rateLimitAuth, (req, res) => {
  const code = (req.body.code || '').trim().toUpperCase();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const customName = (req.body.name || '').trim();

  if (!code || !email || password.length < 6) {
    return res
      .status(400)
      .json({ error: 'Please provide your invite code, email, and a password (6+ characters).' });
  }

  const participant = db
    .prepare('SELECT * FROM participants WHERE invite_code = ?')
    .get(code);

  if (!participant) {
    return res.status(404).json({ error: 'Invalid invitation code. Please double-check with your group host.' });
  }

  if (participant.user_id) {
    return res
      .status(409)
      .json({ error: 'This invitation code has already been claimed. Please sign in with your email and password.' });
  }

  let user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (user) {
    if (!bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({
        error:
          'An account with this email already exists, and the password did not match. Enter your existing password to link this group.',
      });
    }
    const alreadyInGroup = db
      .prepare('SELECT id FROM participants WHERE group_id = ? AND user_id = ?')
      .get(participant.group_id, user.id);
    if (alreadyInGroup) {
      return res.status(409).json({ error: 'Your account is already linked to a participant in this group.' });
    }
  } else {
    const hash = bcrypt.hashSync(password, 10);
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, is_admin) VALUES (?, ?, ?, 0)')
      .run(customName || participant.display_name, email, hash);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  }

  db.prepare('UPDATE participants SET user_id = ? WHERE id = ?').run(user.id, participant.id);

  return res.status(201).json({
    token: signToken(user),
    user: serializeUser(user),
    claimedParticipantId: participant.id,
  });
});

app.post('/api/groups/join-code', requireAuth, (req, res) => {
  const code = (req.body.code || '').trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: 'Please enter an invitation code.' });
  }

  const participant = db
    .prepare('SELECT * FROM participants WHERE invite_code = ?')
    .get(code);
  if (!participant) {
    return res.status(404).json({ error: 'Invitation code not found.' });
  }
  if (participant.user_id) {
    return res.status(409).json({ error: 'That invitation code has already been claimed.' });
  }

  const existingInGroup = db
    .prepare('SELECT id FROM participants WHERE group_id = ? AND user_id = ?')
    .get(participant.group_id, req.user.id);
  if (existingInGroup) {
    return res.status(409).json({ error: 'You are already a participant in this group.' });
  }

  db.prepare('UPDATE participants SET user_id = ? WHERE id = ?').run(req.user.id, participant.id);
  return res.json({ user: serializeUser(req.user), claimedParticipantId: participant.id });
});

// ---------------------------------------------------------------------------
// Utilities: Smart Link Preview & Wishlist Image Upload
// ---------------------------------------------------------------------------

app.post('/api/utils/link-preview', requireAuth, async (req, res) => {
  const url = String(req.body.url || '').trim();
  if (!url) return res.status(400).json({ error: 'Please provide a URL to preview.' });
  try {
    const preview = await fetchLinkPreview(url);
    return res.json(preview);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Could not fetch link preview.' });
  }
});

app.post('/api/uploads/wishlist-image', requireAuth, (req, res) => {
  const dataUrl = String(req.body.dataUrl || '');
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Please upload a valid PNG, JPEG, WebP, or GIF image.' });
  }

  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength > 2.5 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image must be smaller than 2.5 MB.' });
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  const dest = path.join(getUploadsDir(), filename);
  fs.writeFileSync(dest, buffer);
  return res.status(201).json({ imageUrl: `/uploads/${filename}` });
});

// ---------------------------------------------------------------------------
// Admin Studio: Groups, Invites, Exclusions, Clone, Big Reveal, Backup, SMTP
// ---------------------------------------------------------------------------

app.get('/api/admin/notification-status', requireAuth, requireAdmin, (_req, res) => {
  return res.json(getNotificationStatus());
});

app.get('/api/admin/backup', requireAuth, requireAdmin, (_req, res) => {
  const stamp = new Date().toISOString().slice(0, 10);
  const tmpFile = path.join(getDataDir(), `backup-${crypto.randomUUID()}.sqlite`);
  try {
    db.exec(`VACUUM INTO '${tmpFile.replace(/'/g, "''")}'`);
    const fileBuf = fs.readFileSync(tmpFile);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="noel-atelier-backup-${stamp}.sqlite"`
    );
    return res.send(fileBuf);
  } catch (err) {
    return res.status(500).json({ error: `Backup failed: ${err.message}` });
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});

app.get('/api/admin/groups', requireAuth, requireAdmin, (_req, res) => {
  const groups = db
    .prepare(
      `SELECT g.*,
              (SELECT COUNT(*) FROM participants p WHERE p.group_id = g.id) AS participant_count,
              (SELECT COUNT(*) FROM participants p WHERE p.group_id = g.id AND p.user_id IS NOT NULL) AS claimed_count,
              (SELECT COUNT(*) FROM participants p WHERE p.group_id = g.id AND p.has_revealed = 1) AS revealed_count
       FROM groups g
       ORDER BY g.created_at DESC`
    )
    .all();

  return res.json({
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      budget: g.budget,
      exchangeDate: g.exchange_date,
      location: g.location,
      theme: ALLOWED_THEMES.has(g.theme) ? g.theme : 'pine',
      drawnAt: g.drawn_at,
      bigRevealAt: g.big_reveal_at,
      participantCount: g.participant_count,
      claimedCount: g.claimed_count,
      revealedCount: g.revealed_count,
      createdAt: g.created_at,
    })),
  });
});

app.post('/api/admin/groups', requireAuth, requireAdmin, (req, res) => {
  const name = (req.body.name || '').trim();
  const description = (req.body.description || '').trim();
  const budget = (req.body.budget || '').trim();
  const exchangeDate = (req.body.exchangeDate || '').trim();
  const location = (req.body.location || '').trim();
  const theme = ALLOWED_THEMES.has(req.body.theme) ? req.body.theme : 'pine';
  const initialParticipants = Array.isArray(req.body.initialParticipants)
    ? req.body.initialParticipants
    : [];

  if (!name) {
    return res.status(400).json({ error: 'Group name is required.' });
  }

  const info = db
    .prepare(
      'INSERT INTO groups (name, description, budget, exchange_date, location, theme, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(name, description, budget, exchangeDate, location, theme, req.user.id);

  const groupId = Number(info.lastInsertRowid);
  const insertParticipant = db.prepare(
    'INSERT INTO participants (group_id, display_name, invite_code) VALUES (?, ?, ?)'
  );

  for (const rawName of initialParticipants) {
    const clean = String(rawName || '').trim();
    if (clean) {
      insertParticipant.run(groupId, clean, createUniqueInviteCode());
    }
  }

  return res.status(201).json({ id: groupId });
});

app.get('/api/admin/groups/:groupId', requireAuth, requireAdmin, (req, res) => {
  const groupId = Number(req.params.groupId);
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!group) {
    return res.status(404).json({ error: 'Group not found.' });
  }

  const participants = db
    .prepare(
      `SELECT p.id, p.display_name, p.invite_code, p.user_id, p.has_revealed, p.gift_status,
              u.email AS user_email, u.name AS user_name,
              (SELECT COUNT(*) FROM wishlist_items w WHERE w.participant_id = p.id) AS wishlist_count
       FROM participants p
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.group_id = ?
       ORDER BY p.id ASC`
    )
    .all(groupId);

  const exclusions = db
    .prepare(
      `SELECT e.id, e.giver_participant_id, e.blocked_recipient_id,
              g.display_name AS giver_name, b.display_name AS blocked_name
       FROM exclusions e
       JOIN participants g ON g.id = e.giver_participant_id
       JOIN participants b ON b.id = e.blocked_recipient_id
       WHERE e.group_id = ?
       ORDER BY e.id ASC`
    )
    .all(groupId);

  return res.json({
    group: {
      id: group.id,
      name: group.name,
      description: group.description,
      budget: group.budget,
      exchangeDate: group.exchange_date,
      location: group.location,
      theme: ALLOWED_THEMES.has(group.theme) ? group.theme : 'pine',
      drawnAt: group.drawn_at,
      bigRevealAt: group.big_reveal_at,
      createdAt: group.created_at,
    },
    participants: participants.map((p) => ({
      id: p.id,
      displayName: p.display_name,
      inviteCode: p.invite_code,
      claimed: Boolean(p.user_id),
      userEmail: p.user_email || null,
      userName: p.user_name || null,
      hasRevealed: Boolean(p.has_revealed),
      giftStatus: p.gift_status,
      wishlistCount: p.wishlist_count,
    })),
    exclusions: exclusions.map((e) => ({
      id: e.id,
      giverId: e.giver_participant_id,
      blockedId: e.blocked_recipient_id,
      giverName: e.giver_name,
      blockedName: e.blocked_name,
    })),
  });
});

app.patch('/api/admin/groups/:groupId', requireAuth, requireAdmin, (req, res) => {
  const groupId = Number(req.params.groupId);
  const existing = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!existing) {
    return res.status(404).json({ error: 'Group not found.' });
  }

  const name = (req.body.name ?? existing.name).trim();
  const description = (req.body.description ?? existing.description).trim();
  const budget = (req.body.budget ?? existing.budget).trim();
  const exchangeDate = (req.body.exchangeDate ?? existing.exchange_date).trim();
  const location = (req.body.location ?? existing.location).trim();
  const theme = ALLOWED_THEMES.has(req.body.theme) ? req.body.theme : existing.theme;

  if (!name) {
    return res.status(400).json({ error: 'Group name cannot be empty.' });
  }

  db.prepare(
    'UPDATE groups SET name = ?, description = ?, budget = ?, exchange_date = ?, location = ?, theme = ? WHERE id = ?'
  ).run(name, description, budget, exchangeDate, location, theme, groupId);

  return res.json({ ok: true, theme });
});

app.delete('/api/admin/groups/:groupId', requireAuth, requireAdmin, (req, res) => {
  const groupId = Number(req.params.groupId);
  db.prepare('DELETE FROM groups WHERE id = ?').run(groupId);
  return res.json({ ok: true });
});

// Clone group for next year with automatic "no repeat from last year" exclusions
app.post('/api/admin/groups/:groupId/clone', requireAuth, requireAdmin, (req, res) => {
  const sourceId = Number(req.params.groupId);
  const source = db.prepare('SELECT * FROM groups WHERE id = ?').get(sourceId);
  if (!source) return res.status(404).json({ error: 'Source group not found.' });

  const customName = (req.body.name || '').trim();
  const preventRepeats = req.body.preventRepeats !== false;
  const keepLinkedAccounts = req.body.keepLinkedAccounts !== false;

  // Smartly bump year in group name if present (e.g. "2026" -> "2027")
  const bumpedName =
    customName ||
    (/\b(20\d{2})\b/.test(source.name)
      ? source.name.replace(/\b(20\d{2})\b/, (_, y) => String(Number(y) + 1))
      : `${source.name} (Next Year)`);

  let nextDate = source.exchange_date;
  if (/^20\d{2}-\d{2}-\d{2}$/.test(nextDate)) {
    nextDate = `${Number(nextDate.slice(0, 4)) + 1}${nextDate.slice(4)}`;
  }

  const newGroupId = Number(
    db
      .prepare(
        'INSERT INTO groups (name, description, budget, exchange_date, location, theme, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        bumpedName,
        source.description,
        source.budget,
        nextDate,
        source.location,
        source.theme || 'pine',
        req.user.id
      ).lastInsertRowid
  );

  const oldParticipants = db
    .prepare('SELECT * FROM participants WHERE group_id = ? ORDER BY id ASC')
    .all(sourceId);

  const oldToNewId = new Map();
  const insertP = db.prepare(
    `INSERT INTO participants (group_id, display_name, invite_code, user_id, likes, dislikes, sizing_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  for (const p of oldParticipants) {
    const newId = Number(
      insertP.run(
        newGroupId,
        p.display_name,
        createUniqueInviteCode(),
        keepLinkedAccounts ? p.user_id : null,
        p.likes,
        p.dislikes,
        p.sizing_notes
      ).lastInsertRowid
    );
    oldToNewId.set(p.id, newId);
  }

  const insertEx = db.prepare(
    'INSERT OR IGNORE INTO exclusions (group_id, giver_participant_id, blocked_recipient_id) VALUES (?, ?, ?)'
  );

  // Copy existing exclusions
  const oldExclusions = db
    .prepare('SELECT giver_participant_id, blocked_recipient_id FROM exclusions WHERE group_id = ?')
    .all(sourceId);
  for (const ex of oldExclusions) {
    const g = oldToNewId.get(ex.giver_participant_id);
    const b = oldToNewId.get(ex.blocked_recipient_id);
    if (g && b) insertEx.run(newGroupId, g, b);
  }

  // Add "No repeat from last year" exclusions
  let repeatExclusionsAdded = 0;
  if (preventRepeats) {
    for (const p of oldParticipants) {
      if (p.assigned_recipient_id) {
        const g = oldToNewId.get(p.id);
        const b = oldToNewId.get(p.assigned_recipient_id);
        if (g && b && g !== b) {
          insertEx.run(newGroupId, g, b);
          repeatExclusionsAdded++;
        }
      }
    }
  }

  return res.status(201).json({
    id: newGroupId,
    name: bumpedName,
    repeatExclusionsAdded,
  });
});

// Post-Exchange "Big Reveal" toggle
app.post('/api/admin/groups/:groupId/big-reveal', requireAuth, requireAdmin, async (req, res) => {
  const groupId = Number(req.params.groupId);
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!group) return res.status(404).json({ error: 'Group not found.' });
  if (!group.drawn_at) {
    return res.status(400).json({ error: 'Draw Secret Santa names before unlocking Big Reveal.' });
  }

  const enable = req.body.enable !== undefined ? Boolean(req.body.enable) : !group.big_reveal_at;
  const bigRevealAt = enable ? new Date().toISOString() : null;
  db.prepare('UPDATE groups SET big_reveal_at = ? WHERE id = ?').run(bigRevealAt, groupId);

  if (enable) {
    sendWebhook({
      event: 'big_reveal',
      groupName: group.name,
      title: `${group.name} — Big Reveal Unlocked!`,
      message: 'Sign in to Noel Atelier to see who everyone had for Secret Santa!',
    });
  }

  return res.json({ ok: true, bigRevealAt });
});

app.post('/api/admin/groups/:groupId/participants', requireAuth, requireAdmin, (req, res) => {
  const groupId = Number(req.params.groupId);
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!group) {
    return res.status(404).json({ error: 'Group not found.' });
  }

  const rawList = Array.isArray(req.body.names)
    ? req.body.names
    : req.body.name
      ? [req.body.name]
      : [];

  const cleanNames = rawList.map((n) => String(n || '').trim()).filter(Boolean);
  if (cleanNames.length === 0) {
    return res.status(400).json({ error: 'Please provide at least one participant name.' });
  }

  const insert = db.prepare(
    'INSERT INTO participants (group_id, display_name, invite_code) VALUES (?, ?, ?)'
  );
  const added = [];
  for (const name of cleanNames) {
    const code = createUniqueInviteCode();
    const info = insert.run(groupId, name, code);
    added.push({ id: Number(info.lastInsertRowid), displayName: name, inviteCode: code });
  }

  return res.status(201).json({ added });
});

app.delete(
  '/api/admin/groups/:groupId/participants/:participantId',
  requireAuth,
  requireAdmin,
  (req, res) => {
    const groupId = Number(req.params.groupId);
    const participantId = Number(req.params.participantId);

    const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found.' });

    if (group.drawn_at) {
      db.prepare(
        'UPDATE participants SET assigned_recipient_id = NULL, has_revealed = 0 WHERE group_id = ?'
      ).run(groupId);
      db.prepare('UPDATE groups SET drawn_at = NULL, big_reveal_at = NULL WHERE id = ?').run(
        groupId
      );
    }

    db.prepare('DELETE FROM participants WHERE id = ? AND group_id = ?').run(
      participantId,
      groupId
    );
    return res.json({ ok: true });
  }
);

app.post(
  '/api/admin/groups/:groupId/participants/:participantId/regenerate-code',
  requireAuth,
  requireAdmin,
  (req, res) => {
    const groupId = Number(req.params.groupId);
    const participantId = Number(req.params.participantId);
    const participant = db
      .prepare('SELECT * FROM participants WHERE id = ? AND group_id = ?')
      .get(participantId, groupId);

    if (!participant) return res.status(404).json({ error: 'Participant not found.' });
    if (participant.user_id) {
      return res.status(400).json({ error: 'Cannot regenerate code for an already claimed account.' });
    }

    const newCode = createUniqueInviteCode();
    db.prepare('UPDATE participants SET invite_code = ? WHERE id = ?').run(newCode, participantId);
    return res.json({ inviteCode: newCode });
  }
);

// Admin one-time password reset link generator for claimed guests
app.post(
  '/api/admin/groups/:groupId/participants/:participantId/reset-password-link',
  requireAuth,
  requireAdmin,
  (req, res) => {
    const groupId = Number(req.params.groupId);
    const participantId = Number(req.params.participantId);
    const participant = db
      .prepare('SELECT * FROM participants WHERE id = ? AND group_id = ?')
      .get(participantId, groupId);

    if (!participant || !participant.user_id) {
      return res.status(400).json({ error: 'This guest has not claimed an account yet.' });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    db.prepare(
      'INSERT INTO password_reset_tokens (token, user_id, expires_at) VALUES (?, ?, ?)'
    ).run(token, participant.user_id, expiresAt);

    return res.status(201).json({ token, expiresAt });
  }
);

// Optional SMTP invite email trigger from Admin Studio
app.post(
  '/api/admin/groups/:groupId/participants/:participantId/send-invite-email',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    const groupId = Number(req.params.groupId);
    const participantId = Number(req.params.participantId);
    const targetEmail = (req.body.email || '').trim().toLowerCase();
    const baseUrl = (req.body.baseUrl || process.env.APP_BASE_URL || '').replace(/\/$/, '');

    const row = db
      .prepare(
        `SELECT p.*, g.name AS group_name, g.budget, g.exchange_date, u.email AS user_email
         FROM participants p
         JOIN groups g ON g.id = p.group_id
         LEFT JOIN users u ON u.id = p.user_id
         WHERE p.id = ? AND p.group_id = ?`
      )
      .get(participantId, groupId);

    if (!row) return res.status(404).json({ error: 'Participant not found.' });
    const to = targetEmail || row.user_email;
    if (!to) return res.status(400).json({ error: 'Please provide an email address.' });

    const claimLink = baseUrl ? `${baseUrl}/?code=${row.invite_code}` : '';
    const result = await sendEmail({
      to,
      subject: `🎄 You're invited to ${row.group_name} Secret Santa!`,
      text: `Hi ${row.display_name},\n\nYou've been invited to ${row.group_name}!\n${
        row.budget ? `Budget: ${row.budget}\n` : ''
      }${row.exchange_date ? `Exchange Date: ${row.exchange_date}\n` : ''}\nYour unique invitation code: ${
        row.invite_code
      }\n${claimLink ? `Claim your invite directly: ${claimLink}\n` : ''}\nHappy Holidays!`,
    });

    if (!result.sent) {
      return res.status(400).json({
        error:
          result.reason === 'smtp_not_configured'
            ? 'SMTP is not configured. Add SMTP_HOST/SMTP_USER/SMTP_PASS env vars in Portainer.'
            : `Email failed: ${result.reason}`,
      });
    }
    return res.json({ ok: true });
  }
);

app.post('/api/admin/groups/:groupId/exclusions', requireAuth, requireAdmin, (req, res) => {
  const groupId = Number(req.params.groupId);
  const giverId = Number(req.body.giverId);
  const blockedId = Number(req.body.blockedId);
  const bidirectional = Boolean(req.body.bidirectional);

  if (!giverId || !blockedId || giverId === blockedId) {
    return res.status(400).json({ error: 'Select two distinct participants for an exclusion rule.' });
  }

  const insert = db.prepare(
    'INSERT OR IGNORE INTO exclusions (group_id, giver_participant_id, blocked_recipient_id) VALUES (?, ?, ?)'
  );
  insert.run(groupId, giverId, blockedId);
  if (bidirectional) {
    insert.run(groupId, blockedId, giverId);
  }
  return res.status(201).json({ ok: true });
});

app.delete(
  '/api/admin/groups/:groupId/exclusions/:exclusionId',
  requireAuth,
  requireAdmin,
  (req, res) => {
    const groupId = Number(req.params.groupId);
    const exclusionId = Number(req.params.exclusionId);
    db.prepare('DELETE FROM exclusions WHERE id = ? AND group_id = ?').run(exclusionId, groupId);
    return res.json({ ok: true });
  }
);

app.post('/api/admin/groups/:groupId/draw', requireAuth, requireAdmin, async (req, res) => {
  const groupId = Number(req.params.groupId);
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!group) return res.status(404).json({ error: 'Group not found.' });

  const participants = db
    .prepare(
      `SELECT p.id, p.display_name, u.email AS user_email
       FROM participants p
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.group_id = ?
       ORDER BY p.id ASC`
    )
    .all(groupId);

  if (participants.length < 3) {
    return res
      .status(400)
      .json({ error: 'Add at least 3 participants before drawing Secret Santa names.' });
  }

  const exclusions = db
    .prepare('SELECT giver_participant_id, blocked_recipient_id FROM exclusions WHERE group_id = ?')
    .all(groupId);

  const assignment = computeSecretSantaAssignments(
    participants.map((p) => p.id),
    exclusions
  );

  if (!assignment) {
    return res.status(400).json({
      error:
        'No valid Secret Santa pairing exists with the current exclusion rules. Please relax one or more exclusions and try again.',
    });
  }

  const update = db.prepare(
    `UPDATE participants
     SET assigned_recipient_id = ?, has_revealed = 0, gift_status = 'planning', gift_notes = '', gift_spent = '', nudge_count = 0, last_nudged_at = NULL
     WHERE id = ?`
  );
  for (const [giverId, recipientId] of assignment.entries()) {
    update.run(recipientId, giverId);
  }

  db.prepare('DELETE FROM santa_messages WHERE group_id = ?').run(groupId);
  const drawnAt = new Date().toISOString();
  db.prepare('UPDATE groups SET drawn_at = ?, big_reveal_at = NULL WHERE id = ?').run(
    drawnAt,
    groupId
  );

  // Fire optional webhook & SMTP notifications asynchronously
  const appUrl = process.env.APP_BASE_URL?.trim() || '';
  sendWebhook({
    event: 'names_drawn',
    groupName: group.name,
    title: `${group.name} — Secret Santa Names Drawn!`,
    message: `${participants.length} guests have been matched. Sign in to break your wax seal!`,
  });
  for (const p of participants) {
    if (p.user_email) {
      sendEmail({
        to: p.user_email,
        subject: `🎁 Names have been drawn for ${group.name}!`,
        text: `Hi ${p.display_name},\n\nSecret Santa names have just been drawn for ${group.name}! Sign in to break your gold wax seal and discover who you're buying for.${
          appUrl ? `\n\nOpen Noel Atelier: ${appUrl}` : ''
        }`,
      });
    }
  }

  return res.json({ ok: true, drawnAt });
});

// ---------------------------------------------------------------------------
// Participant Experience: Assignment, Reveal, Nudge, Big Reveal, Wishlist, Noticeboard
// ---------------------------------------------------------------------------

function getOwnedParticipant(participantId, userId) {
  return db
    .prepare(
      `SELECT p.*, g.name AS group_name, g.description AS group_description,
              g.budget, g.exchange_date, g.location, g.theme, g.drawn_at, g.big_reveal_at
       FROM participants p
       JOIN groups g ON g.id = p.group_id
       WHERE p.id = ? AND p.user_id = ?`
    )
    .get(participantId, userId);
}

app.get('/api/my/participations/:participantId/assignment', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  let recipient = null;
  let wishlist = [];
  let messages = [];
  let bigReveal = null;

  if (p.assigned_recipient_id) {
    const r = db
      .prepare(
        'SELECT id, display_name, likes, dislikes, sizing_notes, nudge_count, last_nudged_at FROM participants WHERE id = ?'
      )
      .get(p.assigned_recipient_id);
    if (r) {
      recipient = {
        id: r.id,
        displayName: r.display_name,
        likes: r.likes,
        dislikes: r.dislikes,
        sizingNotes: r.sizing_notes,
        nudgeCount: r.nudge_count,
        lastNudgedAt: r.last_nudged_at,
      };
      wishlist = db
        .prepare(
          "SELECT * FROM wishlist_items WHERE participant_id = ? ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, id DESC"
        )
        .all(r.id);
      messages = db
        .prepare(
          'SELECT id, sender_role, message, created_at FROM santa_messages WHERE recipient_participant_id = ? ORDER BY id ASC'
        )
        .all(r.id);
    }
  }

  if (p.big_reveal_at) {
    const pairs = db
      .prepare(
        `SELECT g.id AS giver_id, g.display_name AS giver_name, r.id AS recipient_id, r.display_name AS recipient_name
         FROM participants g
         JOIN participants r ON r.id = g.assigned_recipient_id
         WHERE g.group_id = ?
         ORDER BY g.display_name ASC`
      )
      .all(p.group_id);
    const mySanta = pairs.find((row) => row.recipient_id === p.id);
    bigReveal = {
      unlockedAt: p.big_reveal_at,
      mySantaName: mySanta?.giver_name || null,
      pairs: pairs.map((row) => ({
        giverName: row.giver_name,
        recipientName: row.recipient_name,
      })),
    };
  }

  return res.json({
    participant: {
      id: p.id,
      displayName: p.display_name,
      hasRevealed: Boolean(p.has_revealed),
      giftStatus: p.gift_status,
      giftNotes: p.gift_notes,
      giftSpent: p.gift_spent,
    },
    group: {
      id: p.group_id,
      name: p.group_name,
      description: p.group_description,
      budget: p.budget,
      exchangeDate: p.exchange_date,
      location: p.location,
      theme: ALLOWED_THEMES.has(p.theme) ? p.theme : 'pine',
      drawnAt: p.drawn_at,
      bigRevealAt: p.big_reveal_at,
    },
    recipient,
    wishlist,
    messages,
    bigReveal,
  });
});

app.post('/api/my/participations/:participantId/reveal', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });
  if (!p.assigned_recipient_id) {
    return res.status(400).json({ error: 'Names have not been drawn for this group yet.' });
  }
  db.prepare('UPDATE participants SET has_revealed = 1 WHERE id = ?').run(p.id);
  return res.json({ ok: true });
});

app.post('/api/my/participations/:participantId/nudge', requireAuth, async (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p || !p.assigned_recipient_id) {
    return res.status(404).json({ error: 'No assigned recipient found.' });
  }

  const recipient = db
    .prepare(
      `SELECT p.id, p.display_name, p.nudge_count, u.email AS user_email
       FROM participants p
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.id = ?`
    )
    .get(p.assigned_recipient_id);
  if (!recipient) return res.status(404).json({ error: 'Recipient not found.' });

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE participants SET nudge_count = nudge_count + 1, last_nudged_at = ? WHERE id = ?'
  ).run(now, recipient.id);

  if (recipient.user_email) {
    sendEmail({
      to: recipient.user_email,
      subject: `✨ Your Secret Santa nudged your wishlist (${p.group_name})`,
      text: `Hi ${recipient.display_name},\n\nPsst! Your Secret Santa is peeking at your wishlist for ${p.group_name} and would love a few gift ideas, links, or sizing notes!`,
    });
  }
  sendWebhook({
    event: 'wishlist_nudge',
    groupName: p.group_name,
    title: 'Wishlist Nudge Sent',
    message: `A Secret Santa in ${p.group_name} sent an anonymous wishlist nudge.`,
  });

  return res.json({ ok: true, nudgeCount: recipient.nudge_count + 1, lastNudgedAt: now });
});

app.patch('/api/my/participations/:participantId/gift-tracker', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const allowedStatuses = new Set(['planning', 'purchased', 'wrapped']);
  const giftStatus = allowedStatuses.has(req.body.giftStatus)
    ? req.body.giftStatus
    : p.gift_status;
  const giftNotes =
    req.body.giftNotes !== undefined ? String(req.body.giftNotes).slice(0, 1000) : p.gift_notes;
  const giftSpent =
    req.body.giftSpent !== undefined ? String(req.body.giftSpent).trim().slice(0, 40) : p.gift_spent;

  db.prepare(
    'UPDATE participants SET gift_status = ?, gift_notes = ?, gift_spent = ? WHERE id = ?'
  ).run(giftStatus, giftNotes, giftSpent, p.id);
  return res.json({ ok: true, giftStatus, giftNotes, giftSpent });
});

app.get('/api/my/participations/:participantId/wishlist', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const items = db
    .prepare(
      `SELECT * FROM wishlist_items
       WHERE participant_id = ?
       ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, id DESC`
    )
    .all(p.id);

  const messagesFromSanta = db
    .prepare(
      'SELECT id, sender_role, message, created_at FROM santa_messages WHERE recipient_participant_id = ? ORDER BY id ASC'
    )
    .all(p.id);

  return res.json({
    nudge: {
      count: p.nudge_count,
      lastNudgedAt: p.last_nudged_at,
    },
    preferences: {
      likes: p.likes,
      dislikes: p.dislikes,
      sizingNotes: p.sizing_notes,
    },
    items,
    messagesFromSanta,
  });
});

app.patch('/api/my/participations/:participantId/preferences', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const likes = String(req.body.likes ?? p.likes).trim().slice(0, 500);
  const dislikes = String(req.body.dislikes ?? p.dislikes).trim().slice(0, 500);
  const sizingNotes = String(req.body.sizingNotes ?? p.sizing_notes).trim().slice(0, 500);

  db.prepare('UPDATE participants SET likes = ?, dislikes = ?, sizing_notes = ? WHERE id = ?').run(
    likes,
    dislikes,
    sizingNotes,
    p.id
  );
  return res.json({ ok: true, preferences: { likes, dislikes, sizingNotes } });
});

app.post('/api/my/participations/:participantId/wishlist', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const title = (req.body.title || '').trim();
  if (!title) {
    return res.status(400).json({ error: 'Please give your wishlist item a title.' });
  }

  const description = (req.body.description || '').trim().slice(0, 1000);
  const url = normalizeUrl(req.body.url);
  const imageUrl = normalizeUrl(req.body.imageUrl);
  const price = (req.body.price || '').trim().slice(0, 40);
  const priority = ['high', 'medium', 'low'].includes(req.body.priority)
    ? req.body.priority
    : 'medium';

  const info = db
    .prepare(
      'INSERT INTO wishlist_items (participant_id, title, description, url, image_url, price, priority) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(p.id, title, description, url, imageUrl, price, priority);

  const item = db
    .prepare('SELECT * FROM wishlist_items WHERE id = ?')
    .get(info.lastInsertRowid);
  return res.status(201).json({ item });
});

app.patch('/api/my/participations/:participantId/wishlist/:itemId', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const itemId = Number(req.params.itemId);
  const existing = db
    .prepare('SELECT * FROM wishlist_items WHERE id = ? AND participant_id = ?')
    .get(itemId, p.id);
  if (!existing) return res.status(404).json({ error: 'Wishlist item not found.' });

  const title = (req.body.title ?? existing.title).trim();
  if (!title) return res.status(400).json({ error: 'Title cannot be empty.' });

  const description = (req.body.description ?? existing.description).trim().slice(0, 1000);
  const url = req.body.url !== undefined ? normalizeUrl(req.body.url) : existing.url;
  const imageUrl =
    req.body.imageUrl !== undefined ? normalizeUrl(req.body.imageUrl) : existing.image_url;
  const price = (req.body.price ?? existing.price).trim().slice(0, 40);
  const priority = ['high', 'medium', 'low'].includes(req.body.priority)
    ? req.body.priority
    : existing.priority;

  db.prepare(
    'UPDATE wishlist_items SET title = ?, description = ?, url = ?, image_url = ?, price = ?, priority = ? WHERE id = ?'
  ).run(title, description, url, imageUrl, price, priority, itemId);

  if (existing.image_url && existing.image_url !== imageUrl) {
    cleanupUploadedImage(existing.image_url);
  }

  const item = db.prepare('SELECT * FROM wishlist_items WHERE id = ?').get(itemId);
  return res.json({ item });
});

app.delete('/api/my/participations/:participantId/wishlist/:itemId', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const itemId = Number(req.params.itemId);
  const existing = db
    .prepare('SELECT image_url FROM wishlist_items WHERE id = ? AND participant_id = ?')
    .get(itemId, p.id);

  db.prepare('DELETE FROM wishlist_items WHERE id = ? AND participant_id = ?').run(itemId, p.id);
  if (existing?.image_url) cleanupUploadedImage(existing.image_url);
  return res.json({ ok: true });
});

// Anonymous Santa <-> Recipient Q&A
app.post('/api/my/participations/:participantId/messages/to-recipient', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p || !p.assigned_recipient_id) {
    return res.status(404).json({ error: 'No assigned recipient found.' });
  }
  const message = (req.body.message || '').trim().slice(0, 600);
  if (!message) return res.status(400).json({ error: 'Message cannot be empty.' });

  const info = db
    .prepare(
      "INSERT INTO santa_messages (group_id, recipient_participant_id, sender_role, message) VALUES (?, ?, 'santa', ?)"
    )
    .run(p.group_id, p.assigned_recipient_id, message);

  const recipient = db
    .prepare(
      `SELECT p.display_name, u.email AS user_email
       FROM participants p
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.id = ?`
    )
    .get(p.assigned_recipient_id);

  if (recipient?.user_email) {
    sendEmail({
      to: recipient.user_email,
      subject: `💬 Your Secret Santa asked a question (${p.group_name})`,
      text: `Hi ${recipient.display_name},\n\nYour Secret Santa sent you an anonymous message:\n"${message}"\n\nSign in to Noel Atelier → My Wishlist to reply!`,
    });
  }

  const saved = db
    .prepare('SELECT id, sender_role, message, created_at FROM santa_messages WHERE id = ?')
    .get(info.lastInsertRowid);
  return res.status(201).json({ message: saved });
});

app.post('/api/my/participations/:participantId/messages/to-santa', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });
  if (!p.drawn_at) {
    return res.status(400).json({ error: 'Names have not been drawn yet.' });
  }
  const message = (req.body.message || '').trim().slice(0, 600);
  if (!message) return res.status(400).json({ error: 'Message cannot be empty.' });

  const info = db
    .prepare(
      "INSERT INTO santa_messages (group_id, recipient_participant_id, sender_role, message) VALUES (?, ?, 'recipient', ?)"
    )
    .run(p.group_id, p.id, message);

  // Notify the Santa who drew this participant
  const santa = db
    .prepare(
      `SELECT p.display_name, u.email AS user_email
       FROM participants p
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.group_id = ? AND p.assigned_recipient_id = ?`
    )
    .get(p.group_id, p.id);

  if (santa?.user_email) {
    sendEmail({
      to: santa.user_email,
      subject: `💬 ${p.display_name} replied to your Secret Santa question!`,
      text: `Hi ${santa.display_name},\n\n${p.display_name} replied:\n"${message}"\n\nSign in to Noel Atelier to view your conversation.`,
    });
  }

  const saved = db
    .prepare('SELECT id, sender_role, message, created_at FROM santa_messages WHERE id = ?')
    .get(info.lastInsertRowid);
  return res.status(201).json({ message: saved });
});

// Group Noticeboard
app.get('/api/my/participations/:participantId/noticeboard', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const posts = db
    .prepare(
      `SELECT id, author_user_id, author_name, title, body, is_pinned, created_at
       FROM group_posts
       WHERE group_id = ?
       ORDER BY is_pinned DESC, id DESC`
    )
    .all(p.group_id);

  return res.json({
    groupName: p.group_name,
    posts: posts.map((post) => ({
      id: post.id,
      authorUserId: post.author_user_id,
      authorName: post.author_name,
      title: post.title,
      body: post.body,
      isPinned: Boolean(post.is_pinned),
      createdAt: post.created_at,
      canDelete: req.user.is_admin || post.author_user_id === req.user.id,
    })),
  });
});

app.post('/api/my/participations/:participantId/noticeboard', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const title = (req.body.title || '').trim().slice(0, 140);
  const body = (req.body.body || '').trim().slice(0, 1500);
  const isPinned = req.user.is_admin && Boolean(req.body.isPinned) ? 1 : 0;

  if (!title) return res.status(400).json({ error: 'Please give your notice a title.' });

  const info = db
    .prepare(
      'INSERT INTO group_posts (group_id, author_user_id, author_name, title, body, is_pinned) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(p.group_id, req.user.id, p.display_name, title, body, isPinned);

  const created = db.prepare('SELECT * FROM group_posts WHERE id = ?').get(info.lastInsertRowid);
  return res.status(201).json({
    post: {
      id: created.id,
      authorUserId: created.author_user_id,
      authorName: created.author_name,
      title: created.title,
      body: created.body,
      isPinned: Boolean(created.is_pinned),
      createdAt: created.created_at,
      canDelete: true,
    },
  });
});

app.delete('/api/my/participations/:participantId/noticeboard/:postId', requireAuth, (req, res) => {
  const p = getOwnedParticipant(Number(req.params.participantId), req.user.id);
  if (!p) return res.status(404).json({ error: 'Participation not found.' });

  const post = db
    .prepare('SELECT * FROM group_posts WHERE id = ? AND group_id = ?')
    .get(Number(req.params.postId), p.group_id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (!req.user.is_admin && post.author_user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own posts.' });
  }

  db.prepare('DELETE FROM group_posts WHERE id = ?').run(post.id);
  return res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Serve Built React Frontend in Production (Docker / Portainer)
// ---------------------------------------------------------------------------

const clientDistDir = path.resolve(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Noel Atelier] Secret Santa server running on http://0.0.0.0:${PORT}`);
});

function gracefulShutdown(signal) {
  console.log(`[Noel Atelier] Received ${signal}, shutting down cleanly…`);
  server.close(() => {
    try {
      db.close();
    } catch {
      // ignore if already closed
    }
    process.exit(0);
  });
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
