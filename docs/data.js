'use strict';
const CITIES = ['DFW', 'Dallas', 'Fort Worth', 'Plano', 'Frisco', 'McKinney', 'Arlington', 'Irving', 'Garland', 'Grand Prairie', 'Richardson', 'Carrollton', 'Allen', 'Prosper', 'Celina', 'Mansfield', 'Rockwall', 'Forney', 'Denton', 'Coppell', 'Little Elm', 'Flower Mound', 'Aledo', 'The Colony', 'Southlake', 'Keller', 'Lewisville', 'Grapevine', 'Addison', 'Cedar Hill'];

const CATEGORIES = ['General Contractors', 'Commercial Construction', 'Residential Builders', 'Multifamily Builders', 'Custom Home Builders', 'Industrial Contractors', 'Construction Management', 'Drywall Contractors', 'Insulation Contractors', 'Painting Contractors'];

// Extra phrases offered for every city, on top of the selected category.
const EXTRA_TERMS = ['General Contractors', 'Commercial Construction', 'Multifamily Builders', 'Home Builders', 'Construction Companies', 'Custom Home Builders', 'Commercial Contractors'];

const SOURCES = ['TEXO', 'Dallas Builders Association', 'AAGD', 'AGC', 'ABC', 'Houzz', 'Blue Book', 'BuildZoom', 'LinkedIn', 'Instagram', 'Google', 'Other'];

const ISSUES = ['No website', 'Website broken', 'Website looks outdated', 'Poor mobile experience', 'Slow website', 'Poor design', 'Difficult navigation', 'No clear contact information', 'Broken images or links', 'Unprofessional appearance', 'Other'];

const STATUSES = ['New Lead', 'Needs Research', 'Ready to Contact', 'Contacted', 'Responded', 'Interested', 'Proposal Sent', 'Won', 'Lost', 'Not a Fit'];

const GROUPS = { commercial: 'Commercial General Contractors', residential: 'Residential & Multifamily Builders', more: 'Additional Contractor Directories' };

// access: 'open' | 'account' (some features may need a login) | 'paid'
const DIRECTORIES = [
  { group: 'commercial', name: 'TEXO Association Contractor Directory', source: 'TEXO', access: 'open',
    url: 'https://web.texoassociation.org/directory/category/primary-type-of-contractor',
    desc: 'Established commercial general contractors, construction companies and potential subcontracting opportunities.',
    tip: 'Pick a building or work type to list member companies, or use Search / Advanced Search on the site to look up a name.' },
  { group: 'commercial', name: 'AGC of Texas', source: 'AGC', access: 'open',
    url: 'https://www.agctx.org/', extra: ['Member directory', 'https://web.agctx.org/atlas/directory/search'],
    desc: 'Contractors and construction companies that belong to AGC of Texas.',
    tip: 'Go straight to the member directory with the second button. Statewide, so check each company\'s city.' },
  { group: 'commercial', name: 'Associated Builders and Contractors', source: 'ABC', access: 'open',
    url: 'https://www.abc.org/', extra: ['Find Contractors', 'https://www.abc.org/Membership/Find-Contractors'],
    desc: 'Commercial contractors and trade partners.',
    tip: 'National site. Use the Find Contractors page and narrow to Texas where the site offers it.' },
  { group: 'commercial', name: 'The Blue Book', source: 'Blue Book', access: 'account',
    url: 'https://www.thebluebook.com/',
    desc: 'Commercial contractors, general contractors and subcontractors.',
    tip: 'Paste your copied search term into the site search and set the location to your city.' },
  { group: 'commercial', name: 'Dodge Construction Network', source: 'Other', access: 'paid',
    url: 'https://www.construction.com/',
    desc: 'Research construction companies and active projects.',
    tip: 'Project and company data is a subscription product. Public pages are mostly news and product information.' },
  { group: 'commercial', name: 'ConstructConnect', source: 'Other', access: 'paid',
    url: 'https://www.constructconnect.com/',
    desc: 'Research contractors and construction opportunities.',
    tip: 'Project leads are a subscription product. Expect a sign-up or demo request before you see listings.' },

  { group: 'residential', name: 'Dallas Builders Association: Member Directory', source: 'Dallas Builders Association', access: 'open',
    url: 'https://web.dallasbuilders.org/member-directory',
    desc: 'Residential builders, custom home builders and trade members.',
    tip: 'Browse by category or search a company name. The site may show a quick security check first.' },
  { group: 'residential', name: 'Dallas Builders Association: Residential Builders', source: 'Dallas Builders Association', access: 'open',
    url: 'https://web.dallasbuilders.org/member-directory/Search/builders-residential-787291',
    desc: 'Production and custom home builders.',
    tip: 'Opens the residential builder listing. Open each profile to look for a website link.' },
  { group: 'residential', name: 'Dallas Builders Association: Multifamily Builders', source: 'Dallas Builders Association', access: 'open',
    url: 'https://web.dallasbuilders.org/member-directory/Search/builders-multifamily-787296',
    desc: 'Multifamily contractors and apartment construction companies.',
    tip: 'Opens the multifamily builder listing. Open each profile to look for a website link.' },
  { group: 'residential', name: 'Apartment Association of Greater Dallas: General Contractors', source: 'AAGD', access: 'open',
    url: 'https://www.aagdallas.com/supplier-guide/general-contractor',
    desc: 'General contractors that serve apartment owners and managers.',
    tip: 'Opens the General Contractor section of the supplier guide. Scroll the list and check each company\'s site.' },

  { group: 'more', name: 'Houzz', source: 'Houzz', access: 'account',
    url: 'https://www.houzz.com/',
    desc: 'Home builders, remodelers and design-build firms with project photos.',
    tip: 'Look for the professionals search, then enter your category and city.' },
  { group: 'more', name: 'BuildZoom', source: 'BuildZoom', access: 'account',
    url: 'https://www.buildzoom.com/',
    desc: 'Contractor profiles by location.',
    tip: 'Search by contractor type and city. Skip the project request forms, which are for homeowners.' },
  { group: 'more', name: 'Dun & Bradstreet', source: 'Other', access: 'paid',
    url: 'https://www.dnb.com/',
    desc: 'Company profiles for checking size and background.',
    tip: 'Best for looking up a company you already found. Detailed reports are paid.' },
  { group: 'more', name: 'BBB', source: 'Other', access: 'open',
    url: 'https://www.bbb.org/',
    desc: 'Business profiles, which often list a company website.',
    tip: 'Enter your category in Find and your city in Near.' },
  { group: 'more', name: 'Angi', source: 'Other', access: 'account',
    url: 'https://www.angi.com/',
    desc: 'Home service and remodeling contractors.',
    tip: 'Built for homeowners, so it may ask for project details. Look for company list or review pages instead.' }
];

const ACCESS = { open: 'Public pages', account: 'May require an account', paid: 'Paid subscription for full access' };

const HASHTAGS = ['DFWConstruction', 'DallasConstruction', 'DallasContractor', 'DFWContractor', 'DallasBuilder', 'TexasConstruction', 'CommercialConstruction', 'MultifamilyConstruction', 'DallasHomeBuilder', 'FortWorthConstruction'];
const LI_COMPANIES = ['General Contractors', 'Commercial Construction', 'Multifamily Construction', 'Construction Management'];
const LI_PEOPLE = ['President', 'Owner', 'Director of Construction', 'Preconstruction Manager', 'Chief Estimator', 'Purchasing Manager', 'Subcontractor Relations Manager'];
