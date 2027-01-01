// Decision Maps: for each project type, the decisions a builder needs before
// quoting. Weight 2 = blocking (it changes the price or the date), 1 = otherwise.

export interface Decision {
  id: string;
  label: string;
  weight: 1 | 2;
  question: string;
  briefField: string;
  /** wording that settles the decision */
  settle: RegExp[];
  /** wording that touches the decision without settling it */
  mention: RegExp[];
  /** why a mention alone is not enough, shown on the Unclear item */
  openReason: string;
}

export interface DecisionMap {
  id: string;
  label: string;
  detect: RegExp;
  decisions: Decision[];
}

const DATE =
  /\b\d{1,2}(st|nd|rd|th)?\s+(of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(st|nd|rd|th)?\b|\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b|\d{1,2}\s*(जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर)/i;
const MONEY = /(₹|\brs\.?|\binr)\s?\d[\d,.]*\s?(k|lakh|lakhs)?|\b\d[\d,.]*\s?(k|lakh|lakhs|rupees|inr)\b|\d[\d,.]*\s?(रुपये|रुपए|रुपया|हज़ार|हजार|लाख)/i;

const deadline: Decision = {
  id: 'deadline',
  label: 'Deadline',
  weight: 2,
  question: 'By what date must it be ready?',
  briefField: 'Deadline',
  settle: [DATE],
  mention: [/\b(deadline|asap|urgent|urgently|quickly|soon|next (week|month)|before|by (the )?(end|weekend))\b/i],
  openReason: 'no date',
};

const budget: Decision = {
  id: 'budget',
  label: 'Budget',
  weight: 2,
  question: 'What is the most you can spend, or is the figure you gave a rough one?',
  briefField: 'Budget',
  settle: [MONEY],
  mention: [/\b(budget|cost|price|afford|cheap|expensive|pay you)\b/i],
  openReason: 'no amount',
};

const done: Decision = {
  id: 'done',
  label: 'Done and revisions',
  weight: 1,
  question: 'How many rounds of changes are included, and who approves the final version?',
  briefField: 'Done means',
  settle: [/\b(1|2|3|one|two|three)\s+(rounds?\s+of\s+)?(revisions?|changes)\b/i, /\b(sign[- ]off|approved by|approves)\b/i],
  mention: [/\b(revisions?|changes|approve|approval|final)\b/i],
  openReason: 'no number of rounds or approver',
};

const design: Decision = {
  id: 'design',
  label: 'Design direction',
  weight: 1,
  question: 'Could you share two websites or designs whose look you like, so we mean the same thing?',
  briefField: 'Look and feel',
  settle: [/\b(brand (guide|guidelines|colou?rs)|our (logo|colou?rs)|reference(s)?:|like this (site|app))\b/i],
  mention: [/\b(design|look|modern|simple|clean|minimal|premium|elegant|stylish|attractive|beautiful|fancy|professional)\b/i],
  openReason: 'no reference for the look',
};

const website: DecisionMap = {
  id: 'website',
  label: 'Website',
  detect: /\b(website|web site|site|landing page|portfolio|homepage|web page)\b/i,
  decisions: [
    {
      id: 'shows',
      label: 'What the site shows',
      weight: 2,
      question: 'What must visitors find on the site?',
      briefField: 'Content shown',
      settle: [/\b(show|display|list|showcase)\b[^.,]*\b(menu|services|products|portfolio|work|projects|gallery|prices|courses|classes|team|rooms)\b/i],
      mention: [/\b(information|info|details|about us)\b/i],
      openReason: 'the content is not named',
    },
    {
      id: 'pages',
      label: 'Pages',
      weight: 2,
      question: 'Which pages do you need? For example Home, About, Services and Contact.',
      briefField: 'Pages',
      settle: [/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[- ]pages?\b/i, /\b(single[- ]page|landing page)\b/i, /\bpages?:/i],
      mention: [/\bpages?\b/i],
      openReason: 'how many pages and which',
    },
    {
      id: 'features',
      label: 'Key features',
      weight: 2,
      question: 'Should customers pay on the website, or is a form that reaches you enough?',
      briefField: 'Features',
      settle: [/\b(contact form|enquiry form|inquiry form|pay online|online payment|payment gateway|razorpay|booking calendar|book (a|an) (slot|appointment)|cash on delivery|pay on delivery|pay at (pickup|the shop|the store))\b/i],
      mention: [/\b(order|orders|ordering|book|booking|appointments?|form|pay|payment|register|sign ?up|login|blog)\b/i],
      openReason: 'pay on the site, or a form that reaches you?',
    },
    {
      id: 'photos',
      label: 'Content: photos',
      weight: 1,
      question: 'Who will provide the photos?',
      briefField: 'Photos',
      settle: [/\b(my|our|i|we|i'll|we'll|nephew|sister|brother|team|friend)\b[^.,]*\b(send|provide|give|share|shoot|click|take)\b[^.,]*\b(photos?|pictures?|images?|pics)\b/i],
      mention: [/\b(photos?|pictures?|images?|pics)\b/i],
      openReason: 'who supplies them',
    },
    {
      id: 'text',
      label: 'Content: text',
      weight: 1,
      question: 'Who will write the page text and descriptions?',
      briefField: 'Page text',
      settle: [/\b(i|we|i'll|we'll)\b[^.,]*\b(write|provide|send)\b[^.,]*\b(text|content|copy|descriptions?)\b/i, /\byou\b[^.,]*\bwrite\b/i],
      mention: [/\b(text|content|copy|descriptions?)\b/i],
      openReason: 'who writes it',
    },
    design,
    {
      id: 'devices',
      label: 'Devices',
      weight: 1,
      question: 'Should it work well on phones as well as computers?',
      briefField: 'Devices',
      settle: [/\b(mobile[- ]friendly|responsive|works? on (phones|mobile)|mobile and desktop)\b/i],
      mention: [/\b(mobile|phone|phones|tablet|desktop)\b/i],
      openReason: 'which devices',
    },
    deadline,
    budget,
    {
      id: 'domain',
      label: 'Domain and hosting',
      weight: 1,
      question: 'Do you already have a domain name and hosting?',
      briefField: 'Domain and hosting',
      settle: [/\b(have|own|already|bought)\b[^.]*\b(domain|hosting)\b/i, /\bwww\.[a-z0-9-]+\.[a-z.]+\b/i],
      mention: [/\b(domain|hosting|url)\b/i],
      openReason: 'whether you have them',
    },
    {
      id: 'updates',
      label: 'Updates after launch',
      weight: 1,
      question: 'After launch, who will change the content and prices: you or us?',
      briefField: 'Updates after launch',
      settle: [/\b(i|we)\b[^.,]*\b(update|edit|change)\b[^.,]*\b(myself|ourselves)\b/i, /\b(cms|admin panel)\b/i],
      mention: [/\b(update|updates|edit|maintain|maintenance)\b/i],
      openReason: 'who updates it',
    },
    done,
  ],
};

const webapp: DecisionMap = {
  id: 'webapp',
  label: 'Web app',
  detect: /\b(web app|web application|portal|dashboard|saas|platform|tool|system|software)\b/i,
  decisions: [
    {
      id: 'users',
      label: 'Users and roles',
      weight: 2,
      question: 'Who uses it, and do different people need different access (for example admin and staff)?',
      briefField: 'Users and roles',
      settle: [/\b(admins?|staff|managers?|students|teachers|customers|employees|members)\b[^.]*\b(and|,)\b[^.]*\b(admins?|staff|managers?|students|teachers|customers|employees|members)\b/i],
      mention: [/\b(users?|people|team|roles?|admin|staff|customers)\b/i],
      openReason: 'who uses it and with what access',
    },
    {
      id: 'core',
      label: 'Core features',
      weight: 2,
      question: 'What are the three things a user must be able to do on day one?',
      briefField: 'Core features',
      settle: [/\b(should|must|can|need to|able to)\b[^.]*\b(add|create|upload|track|book|assign|view|see|download|search|approve|generate)\b/i],
      mention: [/\b(features?|functions?|manage|handle|automate)\b/i],
      openReason: 'the actions are not named',
    },
    {
      id: 'login',
      label: 'Login',
      weight: 2,
      question: 'How should people log in: email and password, Google, or a one-time code?',
      briefField: 'Login',
      settle: [/\b(google login|sign in with google|otp|one[- ]time (code|password)|email and password|sso)\b/i],
      mention: [/\b(login|log in|sign ?in|sign ?up|accounts?|register)\b/i],
      openReason: 'how they log in',
    },
    {
      id: 'data',
      label: 'Data it keeps',
      weight: 1,
      question: 'What information must it save, and does any of it already live in a spreadsheet or another tool?',
      briefField: 'Data',
      settle: [/\b(excel|spreadsheet|google sheets?|csv)\b/i],
      mention: [/\b(data|records?|database|reports?|history)\b/i],
      openReason: 'what is saved and from where',
    },
    {
      id: 'admin',
      label: 'Admin screens',
      weight: 1,
      question: 'Do you need a screen to manage users and settings?',
      briefField: 'Admin',
      settle: [/\b(admin panel|admin dashboard|admin screen)\b/i],
      mention: [/\b(admin|manage users|settings)\b/i],
      openReason: 'what admins can do',
    },
    design,
    {
      id: 'devices',
      label: 'Devices',
      weight: 1,
      question: 'Will people use it mostly on phones or on computers?',
      briefField: 'Devices',
      settle: [/\b(mobile[- ]friendly|responsive|desktop only|on (phones|laptops))\b/i],
      mention: [/\b(mobile|phone|laptop|desktop|tablet)\b/i],
      openReason: 'which devices',
    },
    {
      id: 'hosting',
      label: 'Hosting and domain',
      weight: 1,
      question: 'Where should it run, and do you have a domain name?',
      briefField: 'Hosting',
      settle: [/\b(have|own|already)\b[^.]*\b(domain|server|hosting|aws|azure)\b/i],
      mention: [/\b(domain|hosting|server|cloud)\b/i],
      openReason: 'where it runs',
    },
    deadline,
    budget,
    done,
  ],
};

const mobile: DecisionMap = {
  id: 'mobile',
  label: 'Mobile app',
  detect: /\b(mobile app|app|android|ios|iphone|play store|app store)\b/i,
  decisions: [
    {
      id: 'platforms',
      label: 'Platforms',
      weight: 2,
      question: 'Should the app run on Android, iPhone, or both?',
      briefField: 'Platforms',
      settle: [/\b(android and (ios|iphone)|(ios|iphone) and android|both platforms|android only|only (on )?android|ios only)\b/i],
      mention: [/\b(android|ios|iphone|play store|app store)\b/i],
      openReason: 'which phones',
    },
    {
      id: 'core',
      label: 'Core features',
      weight: 2,
      question: 'What are the three things a user must be able to do in the first version?',
      briefField: 'Core features',
      settle: [/\b(should|must|can|need to|able to)\b[^.]*\b(see|book|order|track|log|add|pay|chat|scan|upload|get)\b/i],
      mention: [/\b(features?|functions?)\b/i],
      openReason: 'the actions are not named',
    },
    {
      id: 'login',
      label: 'Login',
      weight: 1,
      question: 'Do users need to log in? If so, with a phone code, Google, or email?',
      briefField: 'Login',
      settle: [/\b(otp|phone number login|google login|sign in with google|email and password)\b/i],
      mention: [/\b(login|log in|sign ?in|sign ?up|accounts?)\b/i],
      openReason: 'how they log in',
    },
    {
      id: 'notifications',
      label: 'Notifications',
      weight: 1,
      question: 'Should the app send reminders or notifications?',
      briefField: 'Notifications',
      settle: [/\b(push notifications?|reminders?)\b/i],
      mention: [/\b(notif\w*|alerts?)\b/i],
      openReason: 'when and what',
    },
    {
      id: 'admin',
      label: 'Admin screen',
      weight: 1,
      question: 'Do you need a screen to manage users and content?',
      briefField: 'Admin',
      settle: [/\b(admin panel|admin dashboard)\b/i],
      mention: [/\b(admin|manage)\b/i],
      openReason: 'what admins can do',
    },
    design,
    {
      id: 'publishing',
      label: 'Store publishing',
      weight: 1,
      question: 'Do you have Play Store and App Store developer accounts?',
      briefField: 'Store listing',
      settle: [/\b(have|own)\b[^.]*\bdeveloper accounts?\b/i],
      mention: [/\b(publish|listing|developer account|release)\b/i],
      openReason: 'whose store accounts',
    },
    deadline,
    budget,
    done,
  ],
};

const branding: DecisionMap = {
  id: 'branding',
  label: 'Design or branding',
  detect: /\b(logo|branding|brand identity|visiting cards?|business cards?|poster|flyer|brochure|packaging)\b/i,
  decisions: [
    {
      id: 'deliverables',
      label: 'Deliverables',
      weight: 2,
      question: 'Which items do you need: only a logo, or also cards, social media templates and a style guide?',
      briefField: 'Deliverables',
      settle: [/\b(logo)\b[^.]*\b(and|,)\b[^.]*\b(cards?|templates?|style guide|letterhead|packaging)\b/i, /\b(only|just) (a )?logo\b/i],
      mention: [/\b(logo|branding|identity|brand)\b/i],
      openReason: 'which items',
    },
    {
      id: 'concepts',
      label: 'Number of concepts',
      weight: 1,
      question: 'How many first ideas would you like to choose from?',
      briefField: 'Concepts',
      settle: [/\b(\d|two|three|four|five)\s+(concepts?|options?|ideas?)\b/i],
      mention: [/\b(concepts?|options?|ideas?)\b/i],
      openReason: 'how many',
    },
    { ...design, question: 'Could you share two brands whose look you like?' },
    {
      id: 'colours',
      label: 'Colours',
      weight: 1,
      question: 'Do you have colours in mind, or colours to avoid?',
      briefField: 'Colours',
      settle: [/\b(red|blue|green|yellow|orange|purple|pink|black|white|gold|teal|navy|maroon)\b/i],
      mention: [/\bcolou?rs?\b/i],
      openReason: 'which colours',
    },
    {
      id: 'usage',
      label: 'Where it is used',
      weight: 1,
      question: 'Where will it be used: print, signboards, social media, or all of them?',
      briefField: 'Usage',
      settle: [/\b(print|signboard|instagram|social media|website|packaging|t-?shirts?)\b/i],
      mention: [/\b(use|used|everywhere)\b/i],
      openReason: 'print, screen or both',
    },
    {
      id: 'files',
      label: 'File formats',
      weight: 1,
      question: 'Do you need the editable source files as well as PNG and PDF?',
      briefField: 'Files',
      settle: [/\b(svg|ai file|source files?|editable files?|png|pdf)\b/i],
      mention: [/\bfiles?\b/i],
      openReason: 'which formats',
    },
    deadline,
    budget,
    done,
  ],
};

const content: DecisionMap = {
  id: 'content',
  label: 'Content writing',
  detect: /\b(content|blog|articles?|posts?|copy|captions?|script|newsletter|write)\b/i,
  decisions: [
    {
      id: 'type',
      label: 'Type of content',
      weight: 2,
      question: 'What pieces do you need: blog posts, social posts, website copy, or scripts?',
      briefField: 'Content type',
      settle: [/\b(blog posts?|articles?|instagram (posts?|captions?)|website copy|product descriptions?|scripts?|newsletters?)\b/i],
      mention: [/\b(content|posts?|writing|copy)\b/i],
      openReason: 'which pieces',
    },
    {
      id: 'quantity',
      label: 'Quantity',
      weight: 2,
      question: 'How many pieces, and how often?',
      briefField: 'Quantity',
      settle: [/\b\d+\s+(posts?|articles?|blogs?|captions?|scripts?|pieces)\b/i, /\b(daily|weekly|per week|a week|per month|a month)\b/i],
      mention: [/\b(some|few|many|regular|regularly)\b/i],
      openReason: 'how many',
    },
    {
      id: 'audience',
      label: 'Topic and audience',
      weight: 1,
      question: 'Who is it for, and what should they do after reading?',
      briefField: 'Audience',
      settle: [/\b(for|target(ing)?)\b[^.]*\b(students|parents|doctors|founders|customers|beginners|professionals|women|men|kids)\b/i],
      mention: [/\b(audience|readers|topic|niche)\b/i],
      openReason: 'for whom',
    },
    {
      id: 'tone',
      label: 'Tone',
      weight: 1,
      question: 'What tone should it have: friendly, formal, or playful?',
      briefField: 'Tone',
      settle: [/\b(friendly|formal|playful|casual|witty|conversational)\b/i],
      mention: [/\b(tone|voice|style)\b/i],
      openReason: 'which tone',
    },
    {
      id: 'length',
      label: 'Length and format',
      weight: 1,
      question: 'How long should each piece be?',
      briefField: 'Length',
      settle: [/\b\d+\s*(words|word|minutes?|seconds?|characters)\b/i],
      mention: [/\b(long|short|length)\b/i],
      openReason: 'how long',
    },
    {
      id: 'seo',
      label: 'Keywords',
      weight: 1,
      question: 'Are there search keywords it must use?',
      briefField: 'Keywords',
      settle: [/\bkeywords?:/i],
      mention: [/\b(seo|keywords?|google ranking|rank)\b/i],
      openReason: 'which keywords',
    },
    deadline,
    budget,
    done,
  ],
};

export const MAPS: DecisionMap[] = [website, webapp, mobile, branding, content];

export function getMap(id: string): DecisionMap {
  return MAPS.find((m) => m.id === id) ?? website;
}

export function detectMap(request: string): DecisionMap {
  // Order matters: a mobile app request often says "app"; a website request often says "site".
  const order = [mobile, webapp, branding, website, content];
  let best: DecisionMap = website;
  let bestN = 0;
  for (const m of order) {
    const n = (request.match(new RegExp(m.detect.source, 'gi')) ?? []).length;
    if (n > bestN) {
      best = m;
      bestN = n;
    }
  }
  return best;
}
