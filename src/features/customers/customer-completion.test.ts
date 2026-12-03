import { describe, expect, it } from 'vitest';
import type { Customer } from './customer-api';
import {
  filesForCustomerPerson,
  hasCurrentSignedConsent,
  customerCompletion,
} from './customer-completion';
function fixture() {
  return {
    phone: '+79001234567',
    email: 'client@example.com',
    telegram: '@client',
    inn: '123456789012',
    identityDocuments: [
      { customerPersonId: 3, customerIdentityDocumentId: 10 },
    ],
    consents: [
      {
        customerPersonId: 3,
        customerIdentityDocumentId: 10,
        state: 'signed_uploaded',
        signedFileId: 'signed',
        placeholder: false,
      },
    ],
    documents: [
      {
        documentFileId: 'signed',
        kind: 'consent',
        customerPersonId: 3,
        state: 'available',
      },
      {
        documentFileId: 'passport',
        kind: 'identity',
        customerPersonId: 4,
        state: 'available',
      },
      {
        documentFileId: 'company',
        kind: 'charter',
        customerPersonId: null,
        state: 'available',
      },
    ],
  } as Customer;
}
describe('customer completeness metadata', () => {
  it('separates identity details, a passport scan and the signed consent', () => {
    const customer = fixture();
    expect(hasCurrentSignedConsent(customer, 3)).toBe(true);
    expect(
      customerCompletion(customer, 3).find(
        (row) => row.id === 'customer-identity',
      )!.complete,
    ).toBe(true);
    expect(
      customerCompletion(customer, 3).find(
        (row) => row.id === 'customer-files',
      )!.complete,
    ).toBe(false);
  });
  it('does not treat another person, an older identity or unavailable signature as complete', () => {
    const customer = fixture();
    expect(hasCurrentSignedConsent(customer, 4)).toBe(false);
    customer.consents[0].customerIdentityDocumentId = 9;
    expect(hasCurrentSignedConsent(customer, 3)).toBe(false);
    customer.consents[0].customerIdentityDocumentId = 10;
    customer.documents[0].state = 'pending_storage';
    expect(hasCurrentSignedConsent(customer, 3)).toBe(false);
  });
  it('scopes personal files and keeps company originals independent of the representative', () => {
    const customer = fixture();
    expect(filesForCustomerPerson(customer, 3, 'identity')).toEqual([]);
    expect(filesForCustomerPerson(customer, 4, 'identity')).toHaveLength(1);
    expect(filesForCustomerPerson(customer, 3, 'charter')).toEqual(
      filesForCustomerPerson(customer, 4, 'charter'),
    );
  });
});
