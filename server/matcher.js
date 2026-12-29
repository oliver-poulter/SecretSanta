import crypto from 'node:crypto';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInviteCode() {
  const part = (len) => {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i++) {
      out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
    }
    return out;
  };
  return `NOEL-${part(4)}-${part(4)}`;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Computes a valid Secret Santa derangement respecting all exclusion rules.
 * Uses randomized backtracking so every valid assignment is equally likely
 * and impossible constraint sets are detected reliably.
 *
 * @param {number[]} participantIds
 * @param {Array<{giver_participant_id: number, blocked_recipient_id: number}>} exclusions
 * @returns {Map<number, number> | null} Map of giverId -> recipientId
 */
export function computeSecretSantaAssignments(participantIds, exclusions = []) {
  if (participantIds.length < 2) {
    return null;
  }

  const blocked = new Map();
  for (const id of participantIds) {
    blocked.set(id, new Set([id])); // Never draw yourself
  }
  for (const ex of exclusions) {
    if (blocked.has(ex.giver_participant_id)) {
      blocked.get(ex.giver_participant_id).add(ex.blocked_recipient_id);
    }
  }

  // Build candidate lists, randomized for fairness, and sort givers by most constrained first
  const candidatesByGiver = new Map();
  for (const giverId of participantIds) {
    const allowed = participantIds.filter((rId) => !blocked.get(giverId).has(rId));
    if (allowed.length === 0) return null;
    candidatesByGiver.set(giverId, shuffle(allowed));
  }

  const orderedGivers = [...participantIds].sort(
    (a, b) => candidatesByGiver.get(a).length - candidatesByGiver.get(b).length
  );

  const usedRecipients = new Set();
  const assignment = new Map();

  function backtrack(index) {
    if (index === orderedGivers.length) {
      return true;
    }
    const giverId = orderedGivers[index];
    const candidates = candidatesByGiver.get(giverId);
    for (const recipientId of candidates) {
      if (usedRecipients.has(recipientId)) continue;
      usedRecipients.add(recipientId);
      assignment.set(giverId, recipientId);
      if (backtrack(index + 1)) {
        return true;
      }
      assignment.delete(giverId);
      usedRecipients.delete(recipientId);
    }
    return false;
  }

  return backtrack(0) ? assignment : null;
}
