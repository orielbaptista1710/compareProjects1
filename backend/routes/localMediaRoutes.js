// routes/localMediaRoutes.js
//
// Upload and view listing files kept on this computer (services/localMediaStorage.js).
// Mounted by server.js in development only, when MEDIA_STORAGE=local.
//
//   PUT /api/local-media/<key>?size&expires&signature   the signed link is the permission
//   GET /api/local-media/<key>                          public, like the cloud bucket
import express from 'express';
import { MEDIA_KINDS } from '../constants/media.js';
import { localMediaLimiter } from '../middleware/rateLimiters.js';
import { LOCAL_MEDIA_ROOT, isValidLocalUpload, saveLocalFile } from '../services/localMediaStorage.js';

const LARGEST_FILE = Math.max(...Object.values(MEDIA_KINDS).map((kind) => kind.maxBytes));

const router = express.Router();
router.use(localMediaLimiter);

// Before the body is read, so an invalid link can't make us take in a file
const checkLink = (req, res, next) => {
  const { size, expires, signature } = req.query;
  const key = req.path.slice(1);
  if (!isValidLocalUpload({ key, contentType: req.get('content-type'), size, expires, signature })) {
    return res.status(403).json({ success: false, message: 'This upload link is not valid any more.' });
  }
  req.mediaKey = key;
  next();
};

router.put(/.*/, checkLink, express.raw({ type: () => true, limit: LARGEST_FILE }), async (req, res, next) => {
  if (req.body?.length !== Number(req.query.size)) {
    return res.status(400).json({ success: false, message: 'The file is not the size this link was made for.' });
  }
  try {
    await saveLocalFile(req.mediaKey, req.body);
    res.sendStatus(200);
  } catch (err) {
    if (err.code === 'EEXIST') return res.sendStatus(412); // same answer as R2
    next(err);
  }
});

router.use(express.static(LOCAL_MEDIA_ROOT, { index: false, redirect: false, maxAge: '1d' }));
router.use((req, res) => res.sendStatus(404));

export default router;
