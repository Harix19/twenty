import { isDefined } from 'twenty-shared/utils';

export const getDmarcLookupDomains = (domain: string): string[] => {
  const psl = require('psl') as typeof import('psl');
  const organizationalDomain = psl.get(domain);

  if (!isDefined(organizationalDomain) || organizationalDomain === domain) {
    return [domain];
  }

  return [domain, organizationalDomain];
};
