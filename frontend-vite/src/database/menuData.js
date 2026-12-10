//database/menuData.js
export const menuItems = [
  {
    name: 'Avodah Loans',
    type: 'internal',
    path: '/apnaloan',
    // The loan page doesn't read `type` yet; the links land on /apnaloan until it does.
    menuTitle: 'Loans',
    items: [
      { name: 'Home loan', icon: 'home', description: 'Buy, build or renovate a home', path: '/apnaloan?type=home' },
      { name: 'Personal loan', icon: 'personal', description: 'For weddings, travel or emergencies', path: '/apnaloan?type=personal' },
      { name: 'Education loan', icon: 'education', description: 'Course fees in India or abroad', path: '/apnaloan?type=education' },
      { name: 'Gold loan', icon: 'gold', description: 'Quick funds against your gold', path: '/apnaloan?type=gold' },
      { name: 'Business loan', icon: 'business', description: 'Working capital or expansion', path: '/apnaloan?type=business' },
      { name: 'Car loan', icon: 'car', description: 'New or used cars', path: '/apnaloan?type=car' },
    ],
    // Side panel. The calculator is not built yet; the call-back link goes to Support for now.
    aside: {
      title: 'Know your EMI before you visit',
      text: 'Enter a price, rate and tenure to see your monthly payment.',
      cta: { name: 'EMI calculator', path: '/apnaloan#calculator' },
      link: { name: 'Request a call back', path: '/supportHelp' },
    },
  },
  { name: 'Home Interiors', type: 'internal', path: '/interior' },
  { name: 'Property Guide', type: 'internal', path: '/property-guide' },
  // { name: 'EMI Calculator', type: 'internal', path: '/apnaloan#calculator' },
  { name: 'Compare Now', type: 'internal', path: '/compare' },
  { name: 'Support & Help', type: 'internal', path: '/supportHelp' },
];
