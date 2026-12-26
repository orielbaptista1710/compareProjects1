// backend/constants/amenities.js
// The amenity / security choices in the filter panel. Listings spell the same thing in several
// ways, so each choice lists every stored spelling it stands for.
export const AMENITY_FILTERS = Object.freeze({
  'Swimming Pool': ['Swimming Pool'],
  'Gym': ['Gym', 'Gymnasium'],
  'Clubhouse': ['Clubhouse'],
  'Children Play Area': ['Children Play Area', "Children's Play Area"],
  'Lift': ['Lift', 'High Speed Elevators'],
  'Power Backup': ['Power Backup', 'Backup Generator'],
  'Garden / Park': ['Landscaped Garden', 'Garden', 'Park', 'Terrace Garden'],
  'Jogging Track': ['Jogging Track'],
  'Indoor Games': ['Indoor Games'],
  'Sports Courts': ['Badminton Court', 'Tennis Court', 'Basketball Court', 'Squash Court', 'Multipurpose Court'],
  'Yoga / Meditation': ['Yoga Deck', 'Yoga/Meditation Area', 'Yoga Area'],
  'Senior Citizen Area': ['Senior Citizen Corner', 'Senior Citizen Area'],
  'Party / Community Hall': ['Party Hall', 'Multipurpose Hall', 'Banquet Hall', 'Community Hall'],
  'Cafeteria': ['Cafeteria', 'Coffee Shop'],
  'Conference Room': ['Conference Room'],
  'Air Conditioning': ['Air Conditioning'],
  'High Speed Internet': ['High Speed Internet'],
  'Rain Water Harvesting': ['Rain Water Harvesting'],
  'Piped Gas': ['Piped Gas'],
  '24x7 Security': ['24x7 Security', '24 × 7 Security', '24×7 Security', '24 x 7 Security', '24/7 Security', 'Security Guards', 'Security Guard'],
  'CCTV Surveillance': ['CCTV Surveillance', 'CCTV Camera Security', 'CCTV'],
  'Gated Community': ['Gated Community', 'Gated  Community', 'Gated Society'],
  'Fire Safety': ['Fire Safety', 'Fire Safety System', 'Fire Safety Systems', 'Fire Fighting System', 'Fire Fighting Systems'],
  'Intercom': ['Intercom', 'Intercom Facility'],
});

// A choice as its stored spellings; anything else is matched as written.
export const amenitySpellings = (value) =>
  Object.hasOwn(AMENITY_FILTERS, value) ? AMENITY_FILTERS[value] : [value];
