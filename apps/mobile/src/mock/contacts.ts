import type { Contact } from '../adapters/types';

/** Invented people with numbers that are reserved for fiction. The real address book is never read. */
export const simulatedContacts: Contact[] = [
  { name: 'Maya (test)', phone: '+12125550101' },
  { name: 'Chen (test)', phone: '+12125550102' },
  { name: 'Jo (test)', phone: '+12125550103' },
  { name: 'Robin (test)', phone: '+12125550104' },
  { name: 'Wei (test)', phone: '+12125550105' },
];

/** Who of them has an account in the simulation. The app itself is never told. */
export const accountOf = (phone: string): string | undefined =>
  simulatedContacts.slice(0, 2).find((contact) => contact.phone === phone)?.name;
