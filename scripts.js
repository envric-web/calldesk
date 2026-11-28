// Call scripts, one per panel. Each step: `say` (read it out), then `opts` [[button, next step]] or `input` + `next`.
// `k` is the label saved with the answer; an optional 3rd item in an option presets the outcome. {me} becomes the caller's first name. 'end' is the wrap-up screen.
// Betteridge uses only the promises the owner confirmed (2026-11-26): no fees, top prices, free insured shipping,
// inspection at HQ in Canada, same-day wire after inspection, free offer today.

const TEXT_LINE = '(216) 800-8548';

export const SCRIPTS = {
  betteridge: {
    incoming: 'start',
    outgoing: 'callback',
    // each outcome tags the lead (app.js OUTCOME_STATUS): Call back later → Call Back, Left voicemail → Left Voicemail, Not interested / Dead lead → Dead Leads, Not answering → stays Call Now
    outcomes: ['Call back later', 'Not answering', 'Left voicemail', 'Not interested', 'Dead lead', 'Waiting on photos', 'Making an offer', 'Sending buyer options', 'Deal agreed'],
    steps: {
      start: { k: 'Wants', say: 'Thanks for calling Betteridge Watches, this is {me}. Are you looking to sell, trade, or buy a watch?',
        opts: [['Sell', 'watch'], ['Trade', 'watch'], ['Buy', 'b_watch'], ['Something else', 'other']] },
      callback: { k: 'Reached', say: 'Hi, this is {me} from Betteridge Watches, calling you back about your watch. Is now a good time?',
        opts: [['Yes, selling or trading', 'watch'], ['Yes, buying', 'b_watch'], ['Call later', 'end', 'Call back later'], ['Not interested', 'end', 'Not interested'], ['Left a voicemail', 'end', 'Left voicemail'], ['No answer', 'end', 'Not answering']] },
      watch: { k: 'Watch', say: 'Great. What brand and model is it? If you have the papers, the reference number is on them, or between the lugs.',
        input: 'e.g. Rolex Submariner 126610LN', next: 'bought' },
      bought: { k: 'Bought from', say: 'Where did you get it?',
        opts: [['Authorized dealer', 'box'], ['Pre-owned dealer', 'box'], ['Private sale', 'box'], ['Gift or inherited', 'box']] },
      box: { k: 'Box & papers', say: 'Do you still have the original box and papers?',
        opts: [['Both', 'cond'], ['Papers only', 'cond'], ['Box only', 'cond'], ['Neither', 'cond']] },
      cond: { k: 'Condition', say: 'How is the condition? Any scratches, dents, or recent service?',
        opts: [['Like new', 'price'], ['Light wear', 'price'], ['Heavy wear', 'price'], ['Not sure', 'price']] },
      price: { k: 'Hoping for', say: 'Do you have a price in mind?', input: 'e.g. $12,000 (optional)', next: 'how' },
      how: { say: `Here's how it works. Text or WhatsApp me a few photos at ${TEXT_LINE} and I'll get you a free offer today. If you accept, we send you free insured shipping, and if anything happens in transit, we cover it. Our team inspects it at our HQ in Canada and wires your payment the same day. No fees.`,
        opts: [['Next', 'photos']] },
      photos: { k: 'Photos', say: `Can you text me the photos now at ${TEXT_LINE}? The front, the back, the clasp, and the papers if you have them.`,
        opts: [['Sending now', 'end', 'Waiting on photos'], ['Will send later', 'end', 'Waiting on photos'], ['Not interested', 'end', 'Not interested']] },
      b_watch: { k: 'Looking for', say: 'Which watch are you looking for?', input: 'e.g. Rolex GMT-Master II', next: 'b_budget' },
      b_budget: { k: 'Budget', say: 'What budget do you have in mind?',
        opts: [['Under $10K', 'b_trade'], ['$10K–$20K', 'b_trade'], ['$20K–$50K', 'b_trade'], ['$50K+', 'b_trade']] },
      b_trade: { k: 'Trade-in', say: 'Will you be trading a watch in toward it?', opts: [['Yes', 'b_next'], ['No', 'b_next']] },
      b_next: { k: 'Text OK', say: `I'll text you photos and prices of what we have from ${TEXT_LINE}. Is this the best number to text?`,
        opts: [['Yes', 'end'], ['Other number (add a note)', 'end']] },
      other: { k: 'About', say: 'Sure, how can I help?', input: 'What they need', next: 'end' },
    },
    faq: [
      ['Why ship to Canada?', 'Our inspection team is at our HQ in Canada. Shipping is free and fully insured, and if anything happens in transit, we cover it.'],
      ['Can you give me a price now?', "I want to give you a real number, not a guess. With photos and the reference number I can get you an offer today."],
      ['Are there fees?', 'No fees at all.'],
      ['How do I get paid?', 'By wire, the same day we receive and inspect your watch.'],
      ['I got a better offer elsewhere.', 'We pay top prices. Send me what they offered and I\'ll see what we can do.'],
    ],
  },

  // Highline Digital (website-building leads). Draft: no prices or promises until the owner of Highline confirms them.
  highline: {
    incoming: 'start',
    outgoing: 'callback',
    outcomes: ['Call back later', 'Not answering', 'Left voicemail', 'Not interested', 'Dead lead', 'Meeting booked', 'Sending a quote'],
    steps: {
      start: { k: 'Wants', say: 'Thanks for calling Highline Digital, this is {me}. Are you looking for a new website, or help with the one you have?',
        opts: [['New website', 'biz'], ['Fix or redesign', 'biz'], ['Something else', 'other']] },
      callback: { k: 'Reached', say: "Hi, this is {me} from Highline Digital, calling about the website request you sent us. Is now a good time?",
        opts: [['Yes', 'biz'], ['Call later', 'end', 'Call back later'], ['Not interested', 'end', 'Not interested'], ['Left a voicemail', 'end', 'Left voicemail'], ['No answer', 'end', 'Not answering']] },
      biz: { k: 'Business', say: 'What does your business do, and where are you based?', input: 'e.g. Roofing, Cleveland', next: 'site' },
      site: { k: 'Has a site', say: 'Do you have a website now?',
        opts: [['Yes (add the address in notes)', 'goal'], ['No', 'goal'], ['Only social media', 'goal']] },
      goal: { k: 'Main goal', say: "What's the main thing you want the website to do for you?",
        opts: [['Get more calls', 'when'], ['Take bookings', 'when'], ['Sell online', 'when'], ['Look professional', 'when']] },
      when: { k: 'Timeline', say: 'When would you like it live?',
        opts: [['As soon as possible', 'budget'], ['This month', 'budget'], ['1–3 months', 'budget'], ['Just looking', 'budget']] },
      budget: { k: 'Budget', say: 'Do you have a budget in mind?', input: 'e.g. $2,000 (optional)', next: 'next' },
      next: { k: 'Next step', say: "The next step is a short call where we show you examples and a price. What day and time work for you?",
        opts: [['Booked a time', 'end', 'Meeting booked'], ['They\'ll get back to us', 'end']] },
      other: { k: 'About', say: 'Sure, how can I help?', input: 'What they need', next: 'end' },
    },
    faq: [],
  },

  // General script for any business without its own yet (e.g. a newly added panel).
  default: {
    incoming: 'start',
    outgoing: 'callback',
    outcomes: ['Call back later', 'Not answering', 'Left voicemail', 'Not interested', 'Dead lead', 'Meeting booked', 'Interested, sending info'],
    steps: {
      start: { k: 'Wants', say: 'Thanks for calling, this is {me}. How can I help you today?', input: 'What they want', next: 'when' },
      callback: { k: 'Reached', say: 'Hi, this is {me}, calling you back about your request. Is now a good time?',
        opts: [['Yes', 'need'], ['Call later', 'end', 'Call back later'], ['Not interested', 'end', 'Not interested'], ['Left a voicemail', 'end', 'Left voicemail'], ['No answer', 'end', 'Not answering']] },
      need: { k: 'Wants', say: 'Great. What are you looking for, and what made you reach out now?', input: 'What they want', next: 'when' },
      when: { k: 'Timeline', say: 'When are you hoping to get this done?',
        opts: [['As soon as possible', 'budget'], ['This month', 'budget'], ['1–3 months', 'budget'], ['Just looking', 'budget']] },
      budget: { k: 'Budget', say: 'Do you have a budget in mind?', input: 'e.g. $2,000 (optional)', next: 'next' },
      next: { k: 'Next step', say: "The next step is a short call to walk you through options and pricing. What day and time work for you?",
        opts: [['Booked a time', 'end', 'Meeting booked'], ["They'll get back to us", 'end']] },
    },
    faq: [],
  },
};
