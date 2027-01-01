// What the freelancer builds from a brief: deliverables with acceptance criteria,
// who does what, what each one waits on, the client's approval and any change
// to the agreed scope after that approval. Built only from Confirmed items.

import { Item, Review, brief, readinessLine, readyWhy } from './review';

export interface Deliverable {
  id: string;
  what: string;
  agreed: string | null; // the client's words, or null while a decision is needed
  accept: string; // how both sides know it is done
  owner: string;
  needs: string; // what it waits on
  due: string;
  status: 'Agreed' | 'Decision needed';
}

export interface Approval {
  version: number;
  by: string;
  at: string; // ISO date the freelancer recorded it
}

// How "done" is checked for each kind of decision. Plain and testable.
const ACCEPT: Record<string, string> = {
  shows: 'Every item the client named is on the site and readable on a phone.',
  pages: 'Each agreed page is live, linked from the menu and has its final text.',
  features: 'The agreed feature works end to end in a test run with the client.',
  photos: 'Every photo is placed, sized for the web and loads on a phone.',
  text: 'All page text is in place with no placeholder words left.',
  design: 'The client approves one design direction in writing before build.',
  devices: 'Checked on one phone and one computer; nothing is cut off or overlaps.',
  domain: 'The site opens on the agreed domain over https.',
  updates: 'The person who updates content has been shown how, or a plan is agreed.',
  users: 'Each type of user can do their main task in a test run.',
  core: 'The main flow works end to end in a test run with the client.',
  login: 'A user can sign up, log in, log out and reset a password.',
  data: 'Data is saved, exported and restored once in a test.',
  admin: 'The admin can add, edit and remove an item without help.',
  hosting: 'The app runs on the agreed hosting and the client has access.',
  platforms: 'The app installs and runs on each agreed platform.',
  notifications: 'Each agreed notification arrives on a test device.',
  publishing: 'The app is submitted to each agreed store listing.',
  deliverables: 'Every agreed item is delivered in the agreed formats.',
  concepts: 'The agreed number of concepts is presented; the client picks one.',
  colours: 'The colours are written down with their codes.',
  usage: 'The client has the rules for where and how to use the design.',
  files: 'The client receives every agreed file type and can open each one.',
  type: 'The agreed kind of content is delivered.',
  quantity: 'The agreed number of pieces is delivered.',
  audience: 'The client confirms the writing fits the agreed audience.',
  tone: 'The client confirms the tone matches one approved sample.',
  length: 'Each piece is within the agreed length.',
  seo: 'Each piece uses the agreed keywords and has a title and description.',
};

// Who supplies it. Anything else is the freelancer's work.
const CLIENT_SUPPLIES = new Set(['photos', 'text', 'domain', 'colours']);
// What a deliverable waits on, when it waits on another decision.
const NEEDS: Record<string, string[]> = {
  pages: ['text', 'photos'],
  shows: ['text', 'photos'],
  features: ['pages'],
  design: [],
  core: ['users'],
  admin: ['core'],
  publishing: ['platforms'],
  files: ['concepts'],
};
// These are terms of the deal, shown in the brief, not things to build.
const TERMS = new Set(['deadline', 'budget', 'done']);

export function deliverables(r: Review): Deliverable[] {
  const deadline = r.items.find((i) => i.decision.id === 'deadline');
  const due = deadline?.status === 'Confirmed' && deadline.quote ? `by "${deadline.quote}"` : 'To be confirmed';
  const byId = new Map(r.items.map((i) => [i.decision.id, i]));
  return r.items
    .filter((i) => !TERMS.has(i.decision.id) && i.status !== 'Not needed')
    .map((i: Item) => {
      const agreed = i.status === 'Confirmed' && i.quote ? i.quote : null;
      const waits = (NEEDS[i.decision.id] ?? [])
        .map((id) => byId.get(id))
        .filter((x): x is Item => !!x && x.status !== 'Not needed')
        .map((x) => `${x.decision.label}${x.status === 'Confirmed' ? '' : ' (not agreed yet)'}`);
      const supplied = CLIENT_SUPPLIES.has(i.decision.id);
      return {
        id: i.decision.id,
        what: i.decision.label,
        agreed,
        accept: agreed ? ACCEPT[i.decision.id] ?? 'The client confirms it matches the agreed words above.' : `Agree this first: ${i.decision.question}`,
        owner: supplied ? 'Client supplies, you place it' : 'You',
        needs: waits.length ? waits.join(', ') : 'Nothing',
        due,
        status: agreed ? 'Agreed' : 'Decision needed',
      };
    });
}

/** Decisions whose agreed value changed after the client approved an earlier version. */
export function changedSinceApproval(approved: Review, now: Review): Array<{ label: string; before: string; after: string }> {
  const show = (i: Item | undefined) => (!i ? 'not on the map' : i.status === 'Confirmed' && i.quote ? `"${i.quote}"` : i.status === 'Not needed' ? 'not needed' : 'to be confirmed');
  return now.items
    .map((i) => {
      const a = approved.items.find((x) => x.decision.id === i.decision.id);
      return { label: i.decision.label, before: show(a), after: show(i) };
    })
    .filter((c) => c.before !== c.after);
}

const cell = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');

/** The whole brief as Markdown: the same text is copied, downloaded and emailed, with the user's edits. */
export function briefDocument(
  r: Review,
  version: number,
  opts: { edits?: Record<string, string>; approval?: Approval | null; changed?: ReturnType<typeof changedSinceApproval> } = {},
): string {
  const edits = opts.edits ?? {};
  const lines = [`# Project brief v${version}: ${r.map.label}`, '', readinessLine(r), '', readyWhy(r), '', '| Item | Agreed | Source |', '|---|---|---|'];
  for (const b of brief(r)) {
    const v = edits[b.field];
    lines.push(`| ${cell(b.field)} | ${cell(v !== undefined ? `${v} (edited by you)` : b.value)} | ${cell(b.source)}${b.check ? ', check wording' : ''} |`);
  }
  lines.push('', '## Deliverables', '', '| Deliverable | Agreed | Done when | Who | Waits on | Due |', '|---|---|---|---|---|---|');
  for (const d of deliverables(r)) {
    lines.push(`| ${cell(d.what)} | ${cell(d.agreed ? `"${d.agreed}"` : 'Decision needed')} | ${cell(d.accept)} | ${cell(d.owner)} | ${cell(d.needs)} | ${cell(d.due)} |`);
  }
  lines.push('', '## Client approval', '');
  if (opts.approval) {
    lines.push(`Approved by ${opts.approval.by} on ${opts.approval.at.slice(0, 10)} for brief v${opts.approval.version} (recorded by the freelancer).`);
    if (opts.changed?.length) {
      lines.push('', `Changed since that approval (needs the client's OK again):`);
      for (const c of opts.changed) lines.push(`- ${c.label}: ${c.before} → ${c.after}`);
    }
  } else lines.push('Not approved yet.');
  return lines.join('\n');
}
