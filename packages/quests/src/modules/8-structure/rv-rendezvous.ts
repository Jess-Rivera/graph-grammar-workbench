import { lit, rn, re } from 'graph-grammar'
import { beatModule, matchModule, branchMatchModule, type BeatDescriptor } from '../kit.ts'

// RENDEZVOUS — a patron does not always tell the party everything: they send them ON to a CONTACT
// who holds the rest of the briefing. Making that contact is its own little problem, and a CHOICE of
// which problem it is — the contact has to be FOUND (they are not where they should be), WAITED FOR
// (they are late), IDENTIFIED (you were given no name, just a place), or SPRUNG (they are in a cell
// and cannot talk until you break them out). Once reached, they hand over the lead the patron could
// not. So a flat "go to the place" becomes a real contact-and-extraction beat. Scoped to the quests
// where a withheld mid-mission briefing fits (investigation, the underworld, a hunt, a rescue).
export const modules: BeatDescriptor[] = [
  // SENT ON — the patron sends the party to a contact who holds the rest of the briefing.
  beatModule({
    key: 'rv-sent-to-contact',
    title: 'Sent on to a contact',
    stage: 'inciting',
    weight: 5,
    description:
      'The patron holds something back and sends the party on to a contact at an appointed place who will give them the rest of the brief. Seeds the contact the rendezvous beats then have to reach.',
    step: {
      action: 'directed',
      objective: 'take the patron’s direction to an appointed place, where a contact will give the rest of the brief',
      completion: 'the party knows where to go, but not yet who they are looking for or what they will say',
      interaction: 'dialogue',
    },
    nodes: [
      rn('contact', 'NPC', {
        setProps: { role: lit('contact'), 'role:contact': lit(true), name: lit('the patron’s contact') },
      }),
    ],
    edges: [re('e_contact', 'm', 'contact', { label: 'involves', directed: true })],
  }),
  // REACH THEM — making the contact is its own problem, and a CHOICE of which: find / wait / identify / spring.
  branchMatchModule({
    key: 'rv-reach-contact',
    title: 'Make the contact',
    stage: 'rising',
    weight: 6,
    uncapped: true,
    description:
      'The contact is not simply waiting in the open. Choose how to make them: run them to ground when they are not where they should be, lie low and wait out their lateness, pick them out when you were given no name, or break them out of a cell before they can talk.',
    prompt: 'the contact is not simply waiting — how do you make them?',
    match: {
      nodes: [
        {
          id: 'contact',
          label: 'NPC',
          where: [
            { key: 'role:contact', op: 'eq', value: true },
            { key: 'met', op: 'absent' },
          ],
          set: { met: lit(true) },
        },
      ],
    },
    about: { to: 'contact', label: 'involves' },
    options: [
      {
        step: {
          action: 'find',
          objective: 'the contact is not where they should be — ask around and run them to ground',
          completion: 'the contact is tracked down and the meeting is made',
          interaction: 'skillcheck',
        },
      },
      {
        step: {
          action: 'wait',
          objective: 'the contact is late — lie low at the meeting place and wait them out',
          completion: 'patience pays; the contact finally shows',
          interaction: 'wait',
        },
      },
      {
        step: {
          action: 'identify',
          objective: 'you were given a place but no name — work out which face here is your contact',
          completion: 'the right face is picked out, quietly, before any wrong one is tipped off',
          interaction: 'skillcheck',
        },
      },
      {
        step: {
          action: 'spring',
          objective: 'your contact is in a cell and cannot talk until you break them out',
          completion: 'the contact is sprung and clear enough to speak',
          interaction: 'stealth',
        },
      },
    ],
  }),
  // THE BRIEF — once reached, the contact hands over the lead the patron held back.
  matchModule({
    key: 'rv-contact-brief',
    title: 'The contact talks',
    stage: 'rising',
    weight: 5,
    uncapped: true,
    description:
      'With the contact made, they give the party what the patron would not — the real shape of the job, and a lead to follow. Fires only once the contact has actually been reached.',
    step: {
      action: 'debrief',
      objective: 'hear out the contact and take the lead the patron held back',
      completion: 'the real shape of the job is plain now, and there is a fresh lead to follow',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'contact',
          label: 'NPC',
          where: [
            { key: 'role:contact', op: 'eq', value: true },
            { key: 'met', op: 'eq', value: true },
            { key: 'briefed', op: 'absent' },
          ],
          set: { briefed: lit(true) },
        },
      ],
    },
    links: [{ to: 'contact', label: 'involves' }],
  }),
]
