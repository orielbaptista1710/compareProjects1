// "Nearest first" ordering for public listing queries (?near=lat,lng).
import { LISTED_BY } from '../constants/roles.js';

// Sorts last: listings with no position, and those whose exact spot is private.
const FAR = 1e9;

/** "19.23,72.85" -> { lat, lng }, or null when it isn't a valid position. */
export const parseNear = (value) => {
  if (typeof value !== 'string') return null;
  const match = value.match(/^(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

/**
 * Aggregation expression that grows with the distance from `near`. A flat-earth
 * square is enough to order listings within a city.
 *
 * An owner's or agent's listing without showExactLocation never uses its real
 * position: asking from many points would otherwise reveal the hidden spot
 * (same rule as withoutExactSpotForIndividuals).
 */
export const distanceExpr = ({ lat, lng }) => ({
  $cond: [
    {
      $and: [
        { $isNumber: '$coordinates.lat' },
        { $isNumber: '$coordinates.lng' },
        {
          $or: [
            { $eq: ['$showExactLocation', true] },
            {
              $not: [{
                $in: [
                  { $toLower: { $trim: { input: { $ifNull: ['$listedBy', ''] } } } },
                  [LISTED_BY.OWNER, LISTED_BY.AGENT],
                ],
              }],
            },
          ],
        },
      ],
    },
    {
      $add: [
        { $pow: [{ $subtract: ['$coordinates.lat', lat] }, 2] },
        { $pow: [{ $multiply: [{ $subtract: ['$coordinates.lng', lng] }, Math.cos((lat * Math.PI) / 180)] }, 2] },
      ],
    },
    FAR,
  ],
});
