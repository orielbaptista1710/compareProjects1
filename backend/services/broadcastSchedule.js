// services/broadcastSchedule.js
//
// Starts scheduled broadcasts. The schedule lives in the database; this process
// keeps ONE timer, for the next one that is due, and none when nothing is planned.
// It is set again at startup, so a restart loses nothing (a message that came due
// while the server was down goes out then).
import Broadcast from '../models/Broadcast.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { runInBackground } from './broadcastService.js';

// Look again at least this often: another server may have saved an earlier one
const MAX_WAIT_MS = 15 * 60 * 1000;
const RETRY_MS = 60 * 1000;

let timer = null;

const wakeIn = (ms) => {
  clearTimeout(timer);
  timer = setTimeout(runDueBroadcasts, ms);
  timer.unref();
};

/** Starts everything that is due and sets the timer for the next one. Never throws. */
export const runDueBroadcasts = async () => {
  try {
    const due = await Broadcast.find({ status: 'scheduled', sendAt: { $lte: new Date() } })
      .select('_id').sort({ sendAt: 1 }).limit(20).lean();
    for (const { _id } of due) {
      // Only one server gets it, and not one that was cancelled meanwhile
      const { modifiedCount } = await Broadcast.updateOne({ _id, status: 'scheduled' }, { $set: { status: 'sending' } });
      if (modifiedCount) runInBackground(_id);
    }

    const next = await Broadcast.findOne({ status: 'scheduled' }).select('sendAt').sort({ sendAt: 1 }).lean();
    clearTimeout(timer);
    if (next) wakeIn(Math.min(Math.max(next.sendAt - Date.now(), 0), MAX_WAIT_MS));
  } catch (err) {
    logger.error('Scheduled broadcasts failed', safeErrorMeta(err));
    wakeIn(RETRY_MS);
  }
};
