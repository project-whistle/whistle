import type { Contact } from '../adapters/types';

/** Invented people with numbers that are reserved for fiction. The real address book is never read. */
export const simulatedContacts: Contact[] = [
  { name: 'Maya (test)', phone: '+1 212 555 0101' },
  { name: 'Chen (test)', phone: '+1 212 555 0102' },
  { name: 'Jo (test)', phone: '+1 212 555 0103' },
  { name: 'Robin (test)', phone: '+1 212 555 0104' },
  { name: 'Wei (test)', phone: '+1 212 555 0105' },
];

/** Who of them has an account in the simulation. The app itself is never told. */
export const accountOf = (phone: string): string | undefined =>
  simulatedContacts.slice(0, 2).find((contact) => contact.phone === phone)?.name;
