// utils/recordSource.js
import { RECORD_SOURCE } from '../constants/roles.js';

// The mobile app sends "X-Client: mobile"; the website sends nothing. Anyone can
// fake a header, so this is for information only: never base a permission on it.
export const recordSourceOf = (req) =>
  req.get('x-client')?.trim().toLowerCase() === RECORD_SOURCE.MOBILE
    ? RECORD_SOURCE.MOBILE
    : RECORD_SOURCE.WEB;
