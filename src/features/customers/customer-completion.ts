import type { Customer } from './customer-api';
type FileKind = Customer['documents'][number]['kind'];

/** Personal files are scoped to the chosen signatory; company originals have no person. */
export function filesForCustomerPerson(
  customer: Customer,
  personId: number | undefined,
  kind: FileKind,
) {
  return customer.documents.filter(
    (file) =>
      file.kind === kind &&
      (kind === 'charter'
        ? file.customerPersonId === null
        : file.customerPersonId === personId ||
          (kind === 'other' && file.customerPersonId === null)),
  );
}
export function hasCurrentSignedConsent(
  customer: Customer,
  personId: number | undefined,
): boolean {
  const identity = customer.identityDocuments.find(
    (row) => row.customerPersonId === personId,
  );
  return (
    !!identity &&
    customer.consents.some(
      (row) =>
        row.customerPersonId === personId &&
        row.customerIdentityDocumentId ===
          identity.customerIdentityDocumentId &&
        row.state === 'signed_uploaded' &&
        !row.placeholder &&
        customer.documents.some(
          (file) =>
            file.documentFileId === row.signedFileId &&
            file.state === 'available' &&
            file.customerPersonId === personId,
        ),
    )
  );
}
export function customerCompletion(
  customer: Customer,
  personId: number | undefined,
) {
  const identity = customer.identityDocuments.some(
    (row) => row.customerPersonId === personId,
  );
  const scan = filesForCustomerPerson(customer, personId, 'identity').some(
    (file) => file.state === 'available',
  );
  const consent = hasCurrentSignedConsent(customer, personId);
  return [
    {
      id: 'customer-contacts',
      label: 'Основные данные',
      complete: [
        customer.phone,
        customer.email,
        customer.telegram,
        customer.inn,
      ].every((value) => !!value?.trim()),
      text: 'Контакты и реквизиты',
    },
    {
      id: 'customer-identity',
      label: 'Реквизиты документа',
      complete: identity,
      text: !personId
        ? 'Выберите представителя'
        : identity
          ? 'Внесены'
          : 'Не внесены',
    },
    {
      id: 'customer-consent',
      label: 'Согласие',
      complete: consent,
      text: consent ? 'Подписанный файл прикреплён' : 'Требует заполнения',
    },
    {
      id: 'customer-files',
      label: 'Скан документа',
      complete: scan,
      text: scan ? 'Загружен' : 'Нет файла · справочно',
    },
  ];
}
